import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, optionsFromEnv } from '../src/handler.js';
import { fakeDeps, MX } from './fakes.js';

const deps = fakeDeps({ mx: { 'lumenhaus.example': MX('mx.lumenhaus.example') }, pages: { 'https://lumenhaus.example/': '<title>Lumenhaus</title>' } });
const body = (r) => JSON.parse(r.body);

test('checks a lead from a link, JSON or a form', async () => {
  const h = createHandler({ deps });
  const a = await h({ method: 'GET', url: '/v1/check?email=maya@lumenhaus.example' });
  assert.equal(a.status, 200);
  assert.equal(body(a).email.result, 'valid');
  const b = await h({ method: 'POST', url: '/v1/check', headers: { 'content-type': 'application/json' }, body: '{"phone":"+44 20 7946 0958"}' });
  assert.equal(body(b).phone.result, 'valid');
  const c = await h({ method: 'POST', url: '/v1/check', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=maya%40lumenhaus.example&company=false' });
  assert.equal(body(c).company, undefined);
});

test('explains bad requests', async () => {
  const h = createHandler({ deps });
  assert.match(body(await h({ method: 'GET', url: '/v1/check' })).error, /at least one/);
  assert.match(body(await h({ method: 'POST', url: '/v1/check', body: '{"email":' })).error, /valid JSON/);
  assert.equal((await h({ method: 'GET', url: '/nope' })).status, 404);
  assert.equal((await h({ method: 'DELETE', url: '/v1/check' })).status, 405);
  assert.equal((await h({ method: 'OPTIONS', url: '/v1/check' })).status, 204);
});

test('checks up to 100 leads in a batch, in order', async () => {
  const h = createHandler({ deps });
  const items = [{ email: 'maya@lumenhaus.example' }, { phone: '12345' }, {}];
  const r = body(await h({ method: 'POST', url: '/v1/check/batch', body: JSON.stringify({ items }) }));
  assert.equal(r.count, 3);
  assert.deepEqual(r.results.map((x) => x.result), ['valid', 'invalid', 'invalid']);
  const big = await h({ method: 'POST', url: '/v1/check/batch', body: JSON.stringify({ items: new Array(101).fill({ email: 'a@b.co' }) }) });
  assert.equal(big.status, 400);
});

test('needs a key when keys are set, and lets listed websites check one lead', async () => {
  const h = createHandler({ deps, keys: ['k1', 'k2'], publicOrigins: ['https://acme.example'] });
  assert.equal((await h({ method: 'GET', url: '/v1/check?email=a@lumenhaus.example' })).status, 401);
  assert.equal((await h({ method: 'GET', url: '/v1/check?email=a@lumenhaus.example', headers: { authorization: 'Bearer nope' } })).status, 401);
  assert.equal((await h({ method: 'GET', url: '/v1/check?email=a@lumenhaus.example', headers: { authorization: 'Bearer k2' } })).status, 200);
  assert.equal((await h({ method: 'GET', url: '/v1/check?email=a@lumenhaus.example&key=k1' })).status, 200);
  const site = await h({ method: 'GET', url: '/v1/check?email=a@lumenhaus.example', headers: { origin: 'https://acme.example' } });
  assert.equal(site.status, 200);
  assert.equal(site.headers['Access-Control-Allow-Origin'], 'https://acme.example');
  assert.equal((await h({ method: 'POST', url: '/v1/check/batch', headers: { origin: 'https://acme.example' }, body: '{"items":[{"email":"a@b.co"}]}' })).status, 401);
  assert.equal((await h({ method: 'GET', url: '/v1/check?email=a@b.co', headers: { origin: 'https://evil.example' } })).status, 401);
});

test('limits how many checks each caller makes a minute', async () => {
  const h = createHandler({ deps, rateLimit: 2 });
  const go = () => h({ method: 'GET', url: '/v1/check?phone=%2B442079460958', ip: '1.2.3.4' });
  assert.equal((await go()).status, 200);
  assert.equal((await go()).status, 200);
  const third = await go();
  assert.equal(third.status, 429);
  assert.equal(third.headers['Retry-After'], '30');
  assert.equal((await h({ method: 'GET', url: '/v1/check?phone=%2B442079460958', ip: '5.6.7.8' })).status, 200);
});

test('says whether it is up', async () => {
  const r = body(await createHandler({ deps, keys: ['x'] })({ method: 'GET', url: '/health' }));
  assert.deepEqual([r.ok, r.keys_required], [true, true]);
});

test('reads settings from the environment', () => {
  assert.deepEqual(optionsFromEnv({ PLUMBLINE_API_KEYS: ' a, b ,', PLUMBLINE_PUBLIC_ORIGINS: 'https://acme.example/', PLUMBLINE_RATE_LIMIT: '30' }), { keys: ['a', 'b'], publicOrigins: ['https://acme.example'], rateLimit: 30, publicRateLimit: 20 });
});
