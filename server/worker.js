/*
 * Server dell'archivio online: un Cloudflare Worker con un namespace KV.
 *
 * Conserva solo identificativi casuali e dati già cifrati nel browser (vedi src/archive/archive.js):
 * non vede mai nomi, date o valori, né la password o la chiave di cifratura.
 * Ogni paziente scade da solo 15 giorni dopo l'ultimo salvataggio (scadenza nativa di KV).
 *
 * Variabili del Worker (Impostazioni → Variabili e segreti):
 *   RECORDS          binding KV (obbligatorio)
 *   AUTH_HASH        segreto: impronta del gettone di accesso, generata dall'app (obbligatorio)
 *   KDF_SALT         testo: sale per la password, generato dall'app (obbligatorio)
 *   ALLOWED_ORIGINS  testo: origini ammesse, separate da virgola
 *                    (predefinito: https://otserc756.github.io)
 */

const RETENTION_SECONDS = 15 * 24 * 60 * 60;
const ITERATIONS = 600000;
const MAX_BLOB = 32 * 1024;
const MAX_RECORDS = 500;
const ID_RE = /^[A-Za-z0-9_-]{22,64}$/;
const BLOB_RE = /^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/;
const DEFAULT_ORIGINS = 'https://otserc756.github.io';
// Tentativi sbagliati: dopo MAX_FAILS errori da uno stesso indirizzo, blocco per LOCK_SECONDS
const MAX_FAILS = 10;
const LOCK_SECONDS = 15 * 60;

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const list = String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function respond(status, body, origin) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  };
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Max-Age'] = '600';
    headers.Vary = 'Origin';
  }
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Confronto a tempo costante di due stringhe esadecimali. */
function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

/** null se autorizzato, altrimenti la risposta d'errore. */
async function authorize(request, env, origin) {
  const failKey = 'fail:' + (await sha256Hex(clientIp(request))).slice(0, 32);
  const fails = Number(await env.RECORDS.get(failKey)) || 0;
  if (fails >= MAX_FAILS) return respond(429, { error: 'locked' }, origin);

  const m = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization') || '');
  const expected = String(env.AUTH_HASH || '').trim().toLowerCase();
  if (m && expected && sameHex(await sha256Hex(m[1]), expected)) {
    if (fails > 0) await env.RECORDS.delete(failKey);
    return null;
  }

  await env.RECORDS.put(failKey, String(fails + 1), { expirationTtl: LOCK_SECONDS });
  return respond(401, { error: 'unauthorized' }, origin);
}

async function listRecords(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.RECORDS.list({ prefix: 'r:', cursor });
    const values = await Promise.all(page.keys.map((k) => env.RECORDS.get(k.name)));
    page.keys.forEach((k, i) => { if (values[i]) out.push({ id: k.name.slice(2), blob: values[i] }); });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

async function countRecords(env) {
  let n = 0, cursor;
  do {
    const page = await env.RECORDS.list({ prefix: 'r:', cursor });
    n += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return n;
}

export async function handle(request, env) {
  const origin = allowedOrigin(request, env);
  // Il server risponde solo alla pagina dell'app
  if (!origin) return respond(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') return respond(204, null, origin);

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');

  if (!env.RECORDS || !env.KDF_SALT || !env.AUTH_HASH) return respond(503, { error: 'notConfigured' }, origin);

  if (path === '/v1/params' && request.method === 'GET') {
    return respond(200, { salt: env.KDF_SALT, iterations: ITERATIONS, retentionDays: RETENTION_SECONDS / 86400 }, origin);
  }

  if (path === '/v1/records' && request.method === 'GET') {
    const denied = await authorize(request, env, origin);
    if (denied) return denied;
    return respond(200, { records: await listRecords(env) }, origin);
  }

  const m = /^\/v1\/records\/([^/]+)$/.exec(path);
  if (m) {
    const id = m[1];
    if (!ID_RE.test(id)) return respond(400, { error: 'id' }, origin);
    if (request.method === 'PUT') {
      const denied = await authorize(request, env, origin);
      if (denied) return denied;
      const text = await request.text();
      if (text.length > MAX_BLOB + 100) return respond(413, { error: 'tooLarge' }, origin);
      let body;
      try { body = JSON.parse(text); } catch (e) { return respond(400, { error: 'json' }, origin); }
      if (!body || typeof body.blob !== 'string' || body.blob.length > MAX_BLOB || !BLOB_RE.test(body.blob)) {
        return respond(400, { error: 'blob' }, origin);
      }
      const exists = (await env.RECORDS.get('r:' + id)) !== null;
      if (!exists && (await countRecords(env)) >= MAX_RECORDS) return respond(507, { error: 'full' }, origin);
      await env.RECORDS.put('r:' + id, body.blob, { expirationTtl: RETENTION_SECONDS });
      return respond(204, null, origin);
    }
    if (request.method === 'DELETE') {
      const denied = await authorize(request, env, origin);
      if (denied) return denied;
      await env.RECORDS.delete('r:' + id);
      return respond(204, null, origin);
    }
  }

  return respond(404, { error: 'notFound' }, origin);
}

export default { fetch: (request, env) => handle(request, env) };
