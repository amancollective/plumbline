// The HTTP side of Plumbline, independent of any server framework.
// It takes a plain request object and returns a plain response object, so the
// same code runs in Node's own server, on Vercel and in the tests.
import crypto from 'node:crypto';
import { checkLead } from './check.js';

const VERSION = '1.0.0';
const MAX_BODY = 512 * 1024;
const MAX_BATCH = 100;
const FIELDS = ['email', 'phone', 'country', 'domain', 'company'];

class RateLimit {
  constructor(perMinute) { this.per = perMinute; this.hits = new Map(); }
  take(key) {
    if (!this.per) return true;
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter((t) => t > now - 60_000);
    if (list.length >= this.per) { this.hits.set(key, list); return false; }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) this.hits.delete(this.hits.keys().next().value);
    return true;
  }
}

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function pick(src) {
  const out = {};
  for (const f of FIELDS) if (src[f] !== undefined && src[f] !== null) out[f] = f === 'company' ? !/^(0|false|no)$/i.test(String(src[f])) : String(src[f]).slice(0, 500);
  return out;
}

/**
 * @param {{ keys?: string[], publicOrigins?: string[], rateLimit?: number, publicRateLimit?: number, deps: object }} options
 */
export function createHandler({ keys = [], publicOrigins = [], rateLimit = 120, publicRateLimit = 20, deps }) {
  const keyed = new RateLimit(rateLimit);
  const open = new RateLimit(publicRateLimit);

  return async function handle(req) {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '').replace(/^\/api(?=\/)/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();
    const origin = req.headers?.origin || '';
    const publicOrigin = origin && publicOrigins.includes(origin);
    const cors = { 'Access-Control-Allow-Origin': publicOrigin ? origin : '*', Vary: 'Origin' };
    const json = (status, data, extra = {}) => ({ status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cors, ...extra }, body: JSON.stringify(data, null, 2) });

    if (method === 'OPTIONS') return { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' }, body: '' };
    if (route === '/health') return json(200, { ok: true, name: 'plumbline', version: VERSION, keys_required: keys.length > 0 });
    if (!['/v1/check', '/v1/check/batch'].includes(route)) return json(404, { error: 'Nothing here. Checks are at /v1/check, and /health says whether the server is up.' });

    // Who is asking: a key, a website on the public list, or (with no keys set) anyone.
    const auth = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('key') || '';
    let who;
    if (keys.length) {
      if (auth && keys.some((k) => same(k, auth))) who = `key:${crypto.createHash('sha256').update(auth).digest('hex').slice(0, 12)}`;
      else if (publicOrigin && route === '/v1/check') who = `site:${origin}:${req.ip || ''}`;
      else return json(401, { error: auth ? 'That API key isn\'t one this server knows.' : 'Send your API key in an "Authorization: Bearer ..." header.' });
    } else who = `ip:${req.ip || 'unknown'}`;
    const limiter = who.startsWith('site:') ? open : keyed;
    if (!limiter.take(who)) return json(429, { error: 'Too many checks in the last minute. Wait a moment and try again.' }, { 'Retry-After': '30' });

    let data = {};
    if (method === 'GET') data = Object.fromEntries(url.searchParams);
    else if (method === 'POST') {
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '');
      if (raw.length > MAX_BODY) return json(413, { error: 'That request is too big. Send under 512 KB.' });
      const type = String(req.headers?.['content-type'] || '');
      if (/application\/x-www-form-urlencoded/.test(type)) data = Object.fromEntries(new URLSearchParams(raw));
      else {
        try { data = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'The body isn\'t valid JSON. Check for a missing comma or quote.' }); }
      }
      if (!data || typeof data !== 'object') return json(400, { error: 'Send an object, like {"email": "maya@example.com"}.' });
    } else return json(405, { error: 'Use GET or POST.' }, { Allow: 'GET, POST, OPTIONS' });

    try {
      if (route === '/v1/check/batch') {
        if (method !== 'POST') return json(405, { error: 'Send batches with POST.' });
        const items = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(items) || !items.length) return json(400, { error: 'Send {"items": [{"email": "..."}, ...]}.' });
        if (items.length > MAX_BATCH) return json(400, { error: `Send up to ${MAX_BATCH} items at a time.` });
        const results = new Array(items.length);
        let next = 0;
        const worker = async () => { while (next < items.length) { const i = next++; const input = pick(items[i] || {}); results[i] = Object.keys(input).length ? await checkLead(input, deps) : { result: 'invalid', error: 'Nothing to check in this item.' }; } };
        await Promise.all(Array.from({ length: 5 }, worker));
        return json(200, { count: results.length, results });
      }
      const input = pick(data);
      if (!input.email && !input.phone && !input.domain) return json(400, { error: 'Send at least one of email, phone or domain.' });
      return json(200, await checkLead(input, deps));
    } catch (e) {
      console.error(e);
      return json(500, { error: 'Something went wrong running the checks.' });
    }
  };
}

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const num = (v, d) => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Math.max(0, Math.floor(Number(v))));

/** Reads the settings from environment variables. */
export function optionsFromEnv(env = process.env) {
  return {
    keys: list(env.PLUMBLINE_API_KEYS),
    publicOrigins: list(env.PLUMBLINE_PUBLIC_ORIGINS).map((o) => o.replace(/\/+$/, '')),
    rateLimit: num(env.PLUMBLINE_RATE_LIMIT, 120),
    publicRateLimit: num(env.PLUMBLINE_PUBLIC_RATE_LIMIT, 20),
  };
}

/** Connects the handler to Node's http request and response objects. */
export function nodeAdapter(handle, { trustProxy = false } = {}) {
  return async (req, res) => {
    let body = '';
    if (req.method === 'POST') {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) body = req.body;
      else if (req.body && typeof req.body === 'object') body = JSON.stringify(req.body);
      else {
        const chunks = [];
        let size = 0;
        for await (const c of req) { size += c.length; if (size > MAX_BODY + 1) break; chunks.push(c); }
        body = Buffer.concat(chunks);
      }
    }
    const fwd = trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
    const out = await handle({ method: req.method, url: req.url, headers: req.headers, body, ip: fwd || req.socket?.remoteAddress || '' });
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  };
}
