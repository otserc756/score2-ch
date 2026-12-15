/*
 * Server dell'archivio (server/worker.js) con un KV finto in memoria.
 * Solo in Node: il Worker è un modulo ES e gira su Cloudflare, non nella pagina.
 */
(function () {
  'use strict';
  if (typeof require !== 'function') return;
  var h = require('./harness.js');
  var test = h.test, assert = h.assert, A = h.lib.archive;
  var path = require('node:path');
  var url = require('node:url');

  var workerP = import(url.pathToFileURL(path.join(__dirname, '..', 'server', 'worker.js')).href);
  var ORIGIN = 'https://otserc756.github.io';
  var BASE = 'https://score2-archivio.prova.workers.dev';
  var SALT = 'AAECAwQFBgcICQoLDA0ODw==';
  var PASSWORD = 'password dello studio';

  function fakeKV() {
    var data = new Map();
    return {
      data: data,
      get: async function (k) { var e = data.get(k); return e ? e.value : null; },
      put: async function (k, v, o) { data.set(k, { value: String(v), ttl: o && o.expirationTtl }); },
      delete: async function (k) { data.delete(k); },
      list: async function (o) {
        var keys = [...data.keys()].filter(function (k) { return k.startsWith((o && o.prefix) || ''); }).sort();
        return { keys: keys.map(function (name) { return { name: name }; }), list_complete: true };
      }
    };
  }

  // Il Worker usa le iterazioni vere (600 000): una sola derivazione, condivisa dai test.
  var keysP = A.deriveKeys(PASSWORD, SALT);
  async function setup() {
    var k = await keysP;
    var env = { RECORDS: fakeKV(), KDF_SALT: SALT, AUTH_HASH: await A.tokenHash(k.token) };
    var w = await workerP;
    function req(method, p, opts) {
      opts = opts || {};
      var headers = Object.assign({ Origin: ORIGIN, 'CF-Connecting-IP': opts.ip || '198.51.100.1' }, opts.headers || {});
      if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
      if (opts.origin === null) delete headers.Origin; else if (opts.origin) headers.Origin = opts.origin;
      return w.handle(new Request(BASE + p, { method: method, headers: headers, body: opts.body }), env);
    }
    return { env: env, token: k.token, req: req, handle: w.handle };
  }

  test('Worker: risponde solo all\'origine dell\'app, con CORS', async function () {
    var s = await setup();
    assert.equal((await s.req('GET', '/v1/params', { origin: null })).status, 403);
    assert.equal((await s.req('GET', '/v1/params', { origin: 'https://altro.example' })).status, 403);
    var pre = await s.req('OPTIONS', '/v1/records');
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'), ORIGIN);
    var p = await s.req('GET', '/v1/params');
    assert.equal(p.status, 200);
    assert.deepEqual(await p.json(), { salt: SALT, iterations: 600000, retentionDays: 15 });
  });

  test('Worker: senza configurazione risponde «notConfigured»', async function () {
    var s = await setup();
    delete s.env.AUTH_HASH;
    assert.equal((await s.req('GET', '/v1/params')).status, 503);
  });

  test('Worker: senza gettone valido niente dati; dopo 10 errori blocca l\'indirizzo', async function () {
    var s = await setup();
    assert.equal((await s.req('GET', '/v1/records')).status, 401);
    var wrong = 'f'.repeat(64);
    for (var i = 0; i < 9; i++) assert.equal((await s.req('GET', '/v1/records', { token: wrong })).status, 401);
    assert.equal((await s.req('GET', '/v1/records', { token: s.token })).status, 429, 'bloccato anche col gettone giusto');
    assert.equal((await s.req('GET', '/v1/records', { token: s.token, ip: '198.51.100.2' })).status, 200, 'altro indirizzo');
  });

  test('Worker: salva con scadenza di 15 giorni, elenca, cancella', async function () {
    var s = await setup();
    var id = A.newId();
    var put = await s.req('PUT', '/v1/records/' + id, { token: s.token, body: JSON.stringify({ blob: 'v1.AAAA.BBBB' }) });
    assert.equal(put.status, 204);
    assert.equal(s.env.RECORDS.data.get('r:' + id).ttl, 15 * 24 * 60 * 60);
    var list = await (await s.req('GET', '/v1/records', { token: s.token })).json();
    assert.deepEqual(list, { records: [{ id: id, blob: 'v1.AAAA.BBBB' }] });
    assert.equal((await s.req('DELETE', '/v1/records/' + id, { token: s.token })).status, 204);
    assert.equal(s.env.RECORDS.data.has('r:' + id), false);
  });

  test('Worker: rifiuta identificativi e contenuti non validi', async function () {
    var s = await setup();
    var o = { token: s.token };
    assert.equal((await s.req('PUT', '/v1/records/corto', Object.assign({ body: '{"blob":"v1.A.B"}' }, o))).status, 400);
    var id = A.newId();
    assert.equal((await s.req('PUT', '/v1/records/' + id, Object.assign({ body: 'non json' }, o))).status, 400);
    assert.equal((await s.req('PUT', '/v1/records/' + id, Object.assign({ body: '{"blob":"Mario Rossi"}' }, o))).status, 400);
    var big = 'v1.AAAA.' + 'A'.repeat(40000);
    assert.equal((await s.req('PUT', '/v1/records/' + id, Object.assign({ body: JSON.stringify({ blob: big }) }, o))).status, 413);
    assert.equal((await s.req('GET', '/v1/altro', o)).status, 404);
  });

  test('Worker + app: salvataggio e lettura cifrati di un paziente, da capo a fondo', async function () {
    var s = await setup();
    // fetch che passa le richieste dell'app direttamente al Worker
    function fetchFn(u, opts) {
      var headers = Object.assign({ Origin: ORIGIN }, opts.headers);
      return s.handle(new Request(u, { method: opts.method, headers: headers, body: opts.body }), s.env);
    }
    var session = await A.open(BASE, PASSWORD, fetchFn);
    var saved = await session.save({ lastName: 'Rossi', firstName: 'Mario', birthDate: '01.02.1960', fields: { sbp: '145' } });
    var stored = s.env.RECORDS.data.get('r:' + saved.id).value;
    assert.ok(stored.indexOf('Rossi') < 0 && stored.indexOf('145') < 0, 'sul server solo dati cifrati');
    var again = await A.open(BASE, PASSWORD, fetchFn);
    assert.equal(again.records()[0].fields.sbp, '145');
  });
})();
