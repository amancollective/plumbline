// Vercel runs this file for /v1/check, /v1/check/batch and /health (see vercel.json).
import { createHandler, optionsFromEnv, nodeAdapter } from '../src/handler.js';
import { liveDeps } from '../src/check.js';

const handle = nodeAdapter(createHandler({ ...optionsFromEnv(), deps: liveDeps() }), { trustProxy: true });

export default async function check(req, res) {
  const u = new URL(req.url, 'http://localhost');
  if (!/\/(v1\/check|health)/.test(u.pathname)) {
    const path = u.searchParams.get('path');
    if (path === 'batch') req.url = '/v1/check/batch' + u.search;
    else if (path === 'health') req.url = '/health';
    else req.url = '/v1/check' + u.search;
  }
  return handle(req, res);
}
