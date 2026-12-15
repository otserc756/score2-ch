/*
 * Archivio online cifrato: chiavi, cifratura, riconoscimento del paziente, scadenza a 15 giorni
 * e sessione completa con un server finto in memoria.
 */
(function () {
  'use strict';
  var h = typeof require === 'function' ? require('./harness.js') : ESCTest;
  var test = h.test, assert = h.assert, L = h.lib;
  var A = L.archive;

  // Poche iterazioni: i test devono essere veloci (l'app ne usa 600 000)
  var FAST = 1000;
  var SALT = 'AAECAwQFBgcICQoLDA0ODw==';
  var DAY = 24 * 60 * 60 * 1000;

  function expectReject(p, msg) {
    return p.then(function () { throw new Error(msg || 'attesa una promessa rifiutata'); }, function () { /* ok */ });
  }

  test('Archivio: stessa password e sale danno la stessa chiave; password diversa, gettone diverso', function () {
    return Promise.all([
      A.deriveKeys('una password lunga', SALT, FAST),
      A.deriveKeys('una password lunga', SALT, FAST),
      A.deriveKeys('un\'altra password', SALT, FAST)
    ]).then(function (k) {
      assert.equal(k[0].token, k[1].token);
      assert.ok(k[0].token !== k[2].token);
      assert.ok(/^[0-9a-f]{64}$/.test(k[0].token));
    });
  });

  test('Archivio: l\'impronta del gettone è SHA-256 esadecimale e diversa dal gettone', function () {
    return A.deriveKeys('una password lunga', SALT, FAST).then(function (k) {
      return A.tokenHash(k.token).then(function (hash) {
        assert.ok(/^[0-9a-f]{64}$/.test(hash));
        assert.ok(hash !== k.token);
      });
    });
  });

  test('Archivio: cifra e decifra; il testo cifrato non contiene il nome', function () {
    var r = { lastName: 'Rossi', firstName: 'Mario', birthDate: '01.02.1960', fields: { sbp: '140' } };
    return A.deriveKeys('una password lunga', SALT, FAST).then(function (k) {
      var id = A.newId();
      return A.encrypt(k.key, id, r).then(function (blob) {
        assert.ok(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/.test(blob));
        assert.ok(blob.indexOf('Rossi') < 0);
        return A.decrypt(k.key, id, blob);
      }).then(function (back) { assert.deepEqual(back, r); });
    });
  });

  test('Archivio: password sbagliata o identificativo scambiato → non si decifra', function () {
    return Promise.all([
      A.deriveKeys('una password lunga', SALT, FAST),
      A.deriveKeys('password sbagliata!', SALT, FAST)
    ]).then(function (k) {
      var id = A.newId();
      return A.encrypt(k[0].key, id, { a: 1 }).then(function (blob) {
        return expectReject(A.decrypt(k[1].key, id, blob), 'decifrato con la password sbagliata')
          .then(function () { return expectReject(A.decrypt(k[0].key, A.newId(), blob), 'decifrato con un altro id'); })
          .then(function () { return expectReject(A.decrypt(k[0].key, id, blob.slice(0, -4) + 'AAAA'), 'dati alterati accettati'); });
      });
    });
  });

  test('Archivio: identificativi casuali nel formato atteso dal server', function () {
    var a = A.newId(), b = A.newId();
    assert.ok(/^[A-Za-z0-9_-]{22,64}$/.test(a), a);
    assert.ok(a !== b);
  });

  test('Archivio: stesso paziente riconosciuto da cognome, nome e data di nascita (maiuscole e accenti non contano)', function () {
    var list = [
      { id: '1', lastName: 'Rossi', firstName: 'Mario', birthDate: '01.02.1960' },
      { id: '2', lastName: 'Müller', firstName: 'Anna', birthDate: '03.04.1955' }
    ];
    assert.equal(A.findSame(list, { lastName: ' rossi ', firstName: 'MARIO', birthDate: '01.02.1960' }).id, '1');
    assert.equal(A.findSame(list, { lastName: 'Muller', firstName: 'anna', birthDate: '03.04.1955' }).id, '2');
    assert.equal(A.findSame(list, { lastName: 'Rossi', firstName: 'Mario', birthDate: '01.02.1961' }), null);
    assert.equal(A.findSame(list, { lastName: '', firstName: 'Mario', birthDate: '01.02.1960' }), null);
  });

  test('Archivio: scadenza 15 giorni dopo l\'ultimo salvataggio', function () {
    var now = new Date('2026-12-15T10:00:00Z');
    var fresh = { savedAt: new Date(now.getTime() - 14 * DAY).toISOString() };
    var old = { savedAt: new Date(now.getTime() - 16 * DAY).toISOString() };
    assert.equal(A.isExpired(fresh, now), false);
    assert.equal(A.isExpired(old, now), true);
    assert.equal(A.isExpired({}, now), true);
    assert.equal(A.expiresAt(fresh).getTime(), now.getTime() + DAY);
    assert.deepEqual(A.visible([old, fresh], now), [fresh]);
  });

  test('Archivio: solo indirizzi https di Cloudflare Workers', function () {
    assert.ok(A.isValidUrl('https://score2-archivio.nome.workers.dev'));
    assert.ok(A.isValidUrl('https://score2-archivio.nome.workers.dev/'));
    assert.equal(A.isValidUrl('http://score2-archivio.nome.workers.dev'), false);
    assert.equal(A.isValidUrl('https://esempio.ch'), false);
    assert.equal(A.isValidUrl('https://workers.dev.esempio.ch'), false);
    assert.equal(A.normalizeUrl(' https://a.b.workers.dev/ '), 'https://a.b.workers.dev');
  });

  // ---------------------------------------------------------------- sessione con server finto
  function fakeServer(password) {
    var store = {}, hash = null, requests = [];
    var ready = A.deriveKeys(password, SALT, FAST).then(function (k) { return A.tokenHash(k.token); }).then(function (x) { hash = x; });
    function reply(status, body) {
      return { ok: status >= 200 && status < 300, status: status, json: function () { return Promise.resolve(body); } };
    }
    function fetchFn(url, opts) {
      requests.push({ url: url, opts: opts });
      return ready.then(function () {
        var path = url.replace(/^https:\/\/[^/]+/, '');
        if (path === '/v1/params') return reply(200, { salt: SALT, iterations: FAST });
        var auth = (opts.headers.Authorization || '').replace('Bearer ', '');
        return A.tokenHash(auth).then(function (hh) {
          if (hh !== hash) return reply(401, { error: 'unauthorized' });
          if (path === '/v1/records') {
            return reply(200, { records: Object.keys(store).map(function (id) { return { id: id, blob: store[id] }; }) });
          }
          var id = path.split('/').pop();
          if (opts.method === 'PUT') { store[id] = JSON.parse(opts.body).blob; return reply(204); }
          if (opts.method === 'DELETE') { delete store[id]; return reply(204); }
          return reply(404, {});
        });
      });
    }
    return { fetch: fetchFn, store: store, requests: requests };
  }

  var SERVER = 'https://score2-archivio.prova.workers.dev';

  test('Archivio: salva, riapre da un altro computer, sovrascrive lo stesso paziente, cancella', function () {
    var srv = fakeServer('password dello studio');
    var mario = { lastName: 'Rossi', firstName: 'Mario', birthDate: '01.02.1960', visitDate: '10.12.2026', fields: { sbp: '150' } };
    var s1;
    return A.open(SERVER, 'password dello studio', srv.fetch)
      .then(function (s) { s1 = s; assert.deepEqual(s.records(), []); return s.save(mario); })
      .then(function (saved) {
        assert.equal(Object.keys(srv.store).length, 1);
        // Sul server niente nomi né valori
        var blob = srv.store[saved.id];
        assert.ok(blob.indexOf('Rossi') < 0 && blob.indexOf('150') < 0);
        srv.requests.forEach(function (r) { assert.ok((r.opts.body || '').indexOf('Rossi') < 0); });
        // Nuova visita dello stesso paziente: stesso id, sovrascritto
        return s1.save(Object.assign({}, mario, { firstName: 'mario', fields: { sbp: '130' } }));
      })
      .then(function () {
        assert.equal(Object.keys(srv.store).length, 1);
        return A.open(SERVER, 'password dello studio', srv.fetch);
      })
      .then(function (s2) {
        var list = s2.records();
        assert.equal(list.length, 1);
        assert.equal(list[0].fields.sbp, '130');
        assert.equal(list[0].lastName, 'Rossi');
        return s2.remove(list[0].id).then(function () {
          assert.equal(s2.records().length, 0);
          assert.equal(Object.keys(srv.store).length, 0);
        });
      });
  });

  test('Archivio: password sbagliata → errore «unauthorized»', function () {
    var srv = fakeServer('password dello studio');
    return A.open(SERVER, 'password sbagliata', srv.fetch).then(
      function () { throw new Error('aperto con la password sbagliata'); },
      function (e) { assert.equal(e.code, 'unauthorized'); }
    );
  });
})();
