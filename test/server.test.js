import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';
import { fakeDeps, MX } from './fakes.js';

test('serves checks, the page and nothing else', async (t) => {
  const server = createServer({ keys: [], publicOrigins: [], rateLimit: 0, publicRateLimit: 0 }, { deps: fakeDeps({ mx: { 'lumenhaus.example': MX('mx') } }) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(`${base}/v1/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'maya@lumenhaus.example', company: false }) });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).email.result, 'valid');
  const page = await fetch(`${base}/`);
  assert.match(await page.text(), /One API call to know if a lead is real/);
  assert.equal((await fetch(`${base}/src/email.js`)).status, 200);
  assert.equal((await fetch(`${base}/src/handler.js`)).status, 404);
  assert.equal((await fetch(`${base}/%2e%2e/package.json`)).status, 404);
  assert.equal((await fetch(`${base}/health`)).status, 200);
});
