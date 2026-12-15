/*
 * Archivio online dei pazienti degli ultimi 15 giorni, cifrato end-to-end.
 *
 * - La password non lascia mai il computer. Da essa (PBKDF2-SHA256, 600 000 iterazioni)
 *   si ricavano due chiavi indipendenti con HKDF:
 *     · una chiave AES-GCM a 256 bit, solo in memoria, che cifra ogni paziente;
 *     · un "gettone" di accesso, che il server confronta con la sua impronta (AUTH_HASH).
 *   Il server non può quindi ricavare la chiave di cifratura dal gettone.
 * - Il server riceve solo identificativi casuali e dati cifrati: nomi, date e valori
 *   sono illeggibili senza la password.
 * - Ogni salvataggio rinnova la scadenza: il server cancella il paziente 15 giorni dopo
 *   l'ultimo salvataggio. L'app nasconde comunque i pazienti più vecchi di 15 giorni.
 *
 * Funziona nel browser e in Node (>= 19) con l'API Web Crypto standard.
 */
(function (root) {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;

  var VERSION = 1;
  var ITERATIONS = 600000;
  var RETENTION_DAYS = 15;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var MIN_PASSWORD = 12;
  var ID_RE = /^[A-Za-z0-9_-]{22,64}$/;
  // Solo indirizzi Cloudflare Workers: è ciò che la Content-Security-Policy di index.html permette.
  var URL_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.workers\.dev\/?$/;

  function subtle() {
    var c = root.crypto;
    if (!c || !c.subtle) throw new Error('Web Crypto non disponibile (serve https o localhost)');
    return c.subtle;
  }

  // ---------------------------------------------------------------- codifiche
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  function toB64(bytes) {
    var u = new Uint8Array(bytes), s = '';
    for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s);
  }
  function fromB64(str) {
    var s = atob(str), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function toB64Url(bytes) { return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function toHex(bytes) {
    var u = new Uint8Array(bytes), s = '';
    for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16);
    return s;
  }
  function randomBytes(n) { var u = new Uint8Array(n); root.crypto.getRandomValues(u); return u; }

  // ---------------------------------------------------------------- chiavi
  function newSalt() { return toB64(randomBytes(16)); }
  /** Identificativo casuale del paziente sul server: non dice nulla della persona. */
  function newId() { return toB64Url(randomBytes(18)); }

  /**
   * Ricava dalla password la chiave di cifratura e il gettone di accesso.
   * @returns {Promise<{key: CryptoKey, token: string}>}
   */
  function deriveKeys(password, saltB64, iterations) {
    var s = subtle();
    var salt = fromB64(saltB64);
    return s.importKey('raw', enc.encode(String(password).normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
      .then(function (pw) {
        return s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iterations || ITERATIONS }, pw, 256);
      })
      .then(function (master) { return s.importKey('raw', master, 'HKDF', false, ['deriveKey', 'deriveBits']); })
      .then(function (hk) {
        var none = new Uint8Array(0);
        return Promise.all([
          s.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: none, info: enc.encode('score2-ch archive enc v1') },
            hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
          s.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: none, info: enc.encode('score2-ch archive auth v1') }, hk, 256)
        ]);
      })
      .then(function (r) { return { key: r[0], token: toHex(r[1]) }; });
  }

  /** Impronta SHA-256 (esadecimale) del gettone: è il valore AUTH_HASH da dare al server. */
  function tokenHash(token) {
    return subtle().digest('SHA-256', enc.encode(token)).then(toHex);
  }

  // ---------------------------------------------------------------- cifratura
  /** Cifra un oggetto. L'identificativo è legato al testo cifrato (non si possono scambiare due pazienti). */
  function encrypt(key, id, obj) {
    var iv = randomBytes(12);
    return subtle().encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(id) }, key, enc.encode(JSON.stringify(obj)))
      .then(function (ct) { return 'v' + VERSION + '.' + toB64(iv) + '.' + toB64(ct); });
  }

  /** Decifra; la promessa fallisce se la password è sbagliata o i dati sono stati alterati. */
  function decrypt(key, id, blob) {
    var parts = String(blob).split('.');
    if (parts.length !== 3 || parts[0] !== 'v' + VERSION) return Promise.reject(new Error('Formato non riconosciuto'));
    return subtle().decrypt({ name: 'AES-GCM', iv: fromB64(parts[1]), additionalData: enc.encode(id) }, key, fromB64(parts[2]))
      .then(function (pt) { return JSON.parse(dec.decode(pt)); });
  }

  // ---------------------------------------------------------------- pazienti
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** Chiave per riconoscere lo stesso paziente: cognome, nome e data di nascita. */
  function patientKey(r) {
    if (!r || !r.lastName || !r.birthDate) return '';
    return norm(r.lastName) + '|' + norm(r.firstName) + '|' + String(r.birthDate).trim();
  }

  function savedTime(r) { var t = Date.parse(r && r.savedAt); return isFinite(t) ? t : NaN; }

  function expiresAt(r) {
    var t = savedTime(r);
    return isFinite(t) ? new Date(t + RETENTION_DAYS * DAY_MS) : null;
  }

  function isExpired(r, now) {
    var t = savedTime(r);
    return !isFinite(t) || (now || new Date()).getTime() - t > RETENTION_DAYS * DAY_MS;
  }

  /** Pazienti non scaduti, dal salvataggio più recente. */
  function visible(records, now) {
    return (records || []).filter(function (r) { return !isExpired(r, now); })
      .sort(function (a, b) { return savedTime(b) - savedTime(a); });
  }

  /** Se il paziente è già in archivio, restituisce il suo identificativo (per sovrascriverlo). */
  function findSame(records, r) {
    var k = patientKey(r);
    if (!k) return null;
    for (var i = 0; i < (records || []).length; i++) if (patientKey(records[i]) === k) return records[i];
    return null;
  }

  function isValidUrl(u) { return typeof u === 'string' && URL_RE.test(u.trim()); }
  function normalizeUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }

  // ---------------------------------------------------------------- server
  /**
   * Client per il server (Cloudflare Worker in server/worker.js).
   * `fetchFn` si può sostituire nei test.
   */
  function client(url, fetchFn) {
    var base = normalizeUrl(url);
    var f = fetchFn || function (u, o) { return root.fetch(u, o); };

    function call(method, path, token, body) {
      var headers = {};
      if (token) headers.Authorization = 'Bearer ' + token;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      return f(base + path, {
        method: method, headers: headers, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        body: body !== undefined ? JSON.stringify(body) : undefined
      }).then(function (res) {
        if (res.status === 401) { var e = new Error('unauthorized'); e.code = 'unauthorized'; throw e; }
        if (res.status === 429) { var l = new Error('locked'); l.code = 'locked'; throw l; }
        if (!res.ok) { var x = new Error('HTTP ' + res.status); x.code = 'server'; throw x; }
        return res.status === 204 ? null : res.json();
      }, function (err) { var n = new Error('network'); n.code = 'network'; n.cause = err; throw n; });
    }

    return {
      params: function () { return call('GET', '/v1/params'); },
      list: function (token) { return call('GET', '/v1/records', token).then(function (d) { return d.records || []; }); },
      put: function (token, id, blob) {
        if (!ID_RE.test(id)) return Promise.reject(new Error('id non valido'));
        return call('PUT', '/v1/records/' + id, token, { blob: blob });
      },
      remove: function (token, id) {
        if (!ID_RE.test(id)) return Promise.reject(new Error('id non valido'));
        return call('DELETE', '/v1/records/' + id, token);
      }
    };
  }

  /**
   * Sessione aperta con la password: tiene la chiave solo in memoria.
   * Decifra l'elenco all'apertura; salva e cancella tenendo l'elenco locale aggiornato.
   */
  function open(url, password, fetchFn) {
    var c = client(url, fetchFn);
    var keys = null, records = [];
    return c.params()
      .then(function (p) {
        if (!p || typeof p.salt !== 'string' || !p.salt) { var e = new Error('notConfigured'); e.code = 'notConfigured'; throw e; }
        return deriveKeys(password, p.salt, p.iterations);
      })
      .then(function (k) { keys = k; return c.list(keys.token); })
      .then(function (items) {
        return Promise.all(items.map(function (it) {
          return decrypt(keys.key, it.id, it.blob).then(function (r) { r.id = it.id; return r; }, function () { return null; });
        }));
      })
      .then(function (list) {
        records = list.filter(Boolean);
        var session = {
          records: function () { return visible(records); },
          /** Salva (o sovrascrive, se è lo stesso paziente) e restituisce il paziente salvato. */
          save: function (r) {
            var same = findSame(records, r);
            var id = same ? same.id : newId();
            var data = Object.assign({}, r, { v: VERSION, savedAt: new Date().toISOString() });
            delete data.id;
            return encrypt(keys.key, id, data)
              .then(function (blob) { return c.put(keys.token, id, blob); })
              .then(function () {
                data.id = id;
                records = records.filter(function (x) { return x.id !== id; }).concat([data]);
                return data;
              });
          },
          remove: function (id) {
            return c.remove(keys.token, id).then(function () {
              records = records.filter(function (x) { return x.id !== id; });
            });
          },
          close: function () { keys = null; records = []; }
        };
        return session;
      });
  }

  var api = {
    VERSION: VERSION,
    ITERATIONS: ITERATIONS,
    RETENTION_DAYS: RETENTION_DAYS,
    MIN_PASSWORD: MIN_PASSWORD,
    newSalt: newSalt,
    newId: newId,
    deriveKeys: deriveKeys,
    tokenHash: tokenHash,
    encrypt: encrypt,
    decrypt: decrypt,
    patientKey: patientKey,
    expiresAt: expiresAt,
    isExpired: isExpired,
    visible: visible,
    findSame: findSame,
    isValidUrl: isValidUrl,
    normalizeUrl: normalizeUrl,
    client: client,
    open: open
  };

  if (isNode) module.exports = api;
  else (root.ESCScore = root.ESCScore || {}).archive = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
