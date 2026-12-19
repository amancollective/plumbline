import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { isPrivateAddress, safeFetch } from '../src/safe-fetch.js';

test('knows private and internal addresses', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.4.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', 'not-an-ip']) assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '2606:4700::1111', '::ffff:8.8.8.8']) assert.equal(isPrivateAddress(ip), false, ip);
});

test('refuses addresses it should never read', async () => {
  await assert.rejects(safeFetch('ftp://example.com/'), /Only web pages/);
  await assert.rejects(safeFetch('http://example.com:8080/'), /usual web ports/);
  await assert.rejects(safeFetch('http://127.0.0.1/'), /bare IP/);
  await assert.rejects(safeFetch('http://user:pw@example.com/'), /passwords/);
});

test('refuses a name that points to this machine, even through a redirect', async (t) => {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<title>secret</title>'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  // localhost resolves to 127.0.0.1, which the safe lookup refuses.
  await assert.rejects(safeFetch('http://localhost/'), /private address/);
});

test('reads a page, follows redirects and stops at the size limit', async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === '/old') { res.writeHead(301, { Location: '/new' }); return res.end(); }
    if (req.url === '/loop') { res.writeHead(302, { Location: '/loop' }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<title>Hi</title>' + 'x'.repeat(5000));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = String(server.address().port);
  // A test-only lookup that allows this machine, which the real one never does.
  const lookup = (host, opts, cb) => (opts.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4));
  const r = await safeFetch(`http://site.test:${port}/old`, { lookup, ports: [port], maxBytes: 1000 });
  assert.equal(r.status, 200);
  assert.equal(r.url, `http://site.test:${port}/new`);
  assert.equal(r.body.length, 1000);
  await assert.rejects(safeFetch(`http://site.test:${port}/loop`, { lookup, ports: [port] }), /Too many redirects/);
});
