// Runs Plumbline as a normal Node server, and serves the documentation page at /.
//   PORT                         port to listen on (default 8080)
//   PLUMBLINE_API_KEYS           comma-separated keys; when set, every request needs one
//   PLUMBLINE_PUBLIC_ORIGINS     websites whose forms may check one lead at a time without a key
//   PLUMBLINE_RATE_LIMIT         checks a minute for each key (default 120)
//   PLUMBLINE_PUBLIC_RATE_LIMIT  checks a minute for each visitor of a public website (default 20)
//   PLUMBLINE_TRUST_PROXY        set to 1 behind a proxy (Render, Fly, nginx) so limits count visitors, not the proxy

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, optionsFromEnv, nodeAdapter } from './src/handler.js';
import { liveDeps } from './src/check.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const BROWSER_SRC = new Set(['email.js']);

function staticFile(urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (rel.endsWith('/')) rel += 'index.html';
  const parts = rel.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p.startsWith('.'))) return null;
  if (parts[0] === 'src') return parts.length === 2 && BROWSER_SRC.has(parts[1]) ? path.join(here, 'src', parts[1]) : null;
  const file = path.join(here, 'site', ...parts);
  return file.startsWith(path.join(here, 'site') + path.sep) ? file : null;
}

export function createServer(options = optionsFromEnv(), { deps = liveDeps(), trustProxy = process.env.PLUMBLINE_TRUST_PROXY === '1' } = {}) {
  const api = nodeAdapter(createHandler({ ...options, deps }), { trustProxy });
  return http.createServer(async (req, res) => {
    try {
      const p = new URL(req.url, 'http://localhost').pathname;
      if (/^\/(api\/)?(v1\/check(\/batch)?|health)\/?$/.test(p)) return await api(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
      const file = staticFile(p);
      if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found. Checks are at /v1/check.'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Something went wrong.');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const options = optionsFromEnv();
  createServer(options).listen(port, process.env.HOST || '0.0.0.0', () => {
    console.log(`Plumbline is running at http://localhost:${port}`);
    console.log(`  Try: http://localhost:${port}/v1/check?email=maya@gmial.com`);
    if (!options.keys.length) console.log('  No API keys set, so anyone who can reach this server can use it. Set PLUMBLINE_API_KEYS before putting it online.');
    else console.log(`  API keys: ${options.keys.length} set.`);
  });
}
