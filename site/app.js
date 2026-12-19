// The Plumbline page: a quick email check that runs here, and a tester for
// your own Plumbline server.
import { checkOffline } from './src/email.js';

const $ = (s) => document.querySelector(s);

function badge(result) {
  const b = document.createElement('span');
  b.className = `badge ${result}`;
  b.textContent = result;
  return b;
}

const offline = $('#offline');
const offlineOut = $('#offline-result');
function runOffline() {
  const email = offline.elements.email.value.trim();
  offlineOut.replaceChildren();
  if (!email) return;
  const r = checkOffline(email);
  let result = r.result || 'valid';
  let reason = r.reason || 'The address is written correctly.';
  if (!r.result && r.suggestion) { result = 'risky'; reason = `This might be a typo. Did you mean ${r.suggestion}?`; }
  else if (!r.result && r.role) reason = 'Written correctly. It reaches a team or role rather than one person.';
  else if (!r.result && r.free) reason = 'Written correctly. It\'s from a free provider.';
  const p = document.createElement('p');
  p.textContent = reason;
  offlineOut.append(badge(result), p);
  if (r.suggestion) {
    const fix = document.createElement('button');
    fix.type = 'button';
    fix.className = 'btn';
    fix.textContent = `Use ${r.suggestion}`;
    fix.addEventListener('click', () => { offline.elements.email.value = r.suggestion; runOffline(); });
    offlineOut.append(fix);
  }
}
offline.addEventListener('input', runOffline);
offline.addEventListener('submit', (e) => e.preventDefault());

const live = $('#live');
const liveOut = $('#live-result');
try { live.elements.base.value = localStorage.getItem('plumbline-base') || ''; } catch { /* private mode */ }

// When this page is served by a Plumbline server, test against it.
fetch('health').then((r) => (r.ok ? r.json() : null)).then((j) => {
  if (j?.name === 'plumbline' && !live.elements.base.value) live.elements.base.value = location.origin;
}).catch(() => {});

live.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = live.elements;
  const base = f.base.value.trim().replace(/\/+$/, '');
  liveOut.hidden = false;
  if (!/^https?:\/\/[^\s]+$/.test(base)) { liveOut.textContent = 'Put in your Plumbline address first, starting with https://'; return; }
  const body = {};
  for (const k of ['email', 'phone', 'domain']) if (f[k].value.trim()) body[k] = f[k].value.trim();
  if (!Object.keys(body).length) { liveOut.textContent = 'Put in an email, a phone number or a domain to check.'; return; }
  try { localStorage.setItem('plumbline-base', base); } catch { /* private mode */ }
  liveOut.textContent = 'Checking…';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (f.key.value.trim()) headers.Authorization = `Bearer ${f.key.value.trim()}`;
    const r = await fetch(`${base}/v1/check`, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    try { liveOut.textContent = JSON.stringify(JSON.parse(text), null, 2); } catch { liveOut.textContent = text; }
  } catch {
    liveOut.textContent = 'Couldn\'t reach that address. Check it\'s right and that the server is running. A free Render server can take up to a minute to wake up.';
  }
});
