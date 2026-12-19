// Email checks. Each check says what it found and why, so an answer can be
// explained to the person who typed the address.

// Common providers, for typo suggestions and "free" addresses.
export const FREE_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.ca', 'yahoo.fr', 'yahoo.de', 'yahoo.co.in', 'ymail.com',
  'hotmail.com', 'hotmail.co.uk', 'hotmail.fr', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.de', 'gmx.net', 'web.de', 'mail.com', 'zoho.com', 'yandex.com', 'yandex.ru',
  'mail.ru', 'qq.com', '163.com', '126.com', 'fastmail.com', 'hey.com', 'tutanota.com', 'rediffmail.com', 'comcast.net', 'verizon.net',
  'att.net', 'sbcglobal.net', 'shaw.ca', 'rogers.com', 'sympatico.ca', 'btinternet.com', 'orange.fr', 'free.fr', 'laposte.net', 'libero.it',
]);

// Addresses that reach a team or a role rather than one person.
export const ROLE_NAMES = new Set([
  'admin', 'administrator', 'info', 'contact', 'hello', 'hi', 'sales', 'support', 'help', 'office', 'team', 'marketing', 'billing',
  'accounts', 'accounting', 'hr', 'jobs', 'careers', 'press', 'media', 'noreply', 'no-reply', 'donotreply', 'postmaster', 'hostmaster',
  'webmaster', 'abuse', 'security', 'privacy', 'legal', 'enquiries', 'inquiries', 'feedback', 'service', 'customerservice', 'orders',
]);

// Top-level domain slips that are almost always typos.
const TLD_FIXES = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', comm: 'com', om: 'com', cm: 'com', co: null, nte: 'net', ent: 'net', ner: 'net', orh: 'org', ogr: 'org', rog: 'org' };

const POPULAR = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'proton.me', 'protonmail.com', 'gmx.com', 'yahoo.co.uk', 'hotmail.co.uk', 'msn.com', 'comcast.net', 'me.com', 'ymail.com', 'googlemail.com'];

/** Edit distance that counts a swap of two neighbours as one change. */
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Splits and tidies an address. Returns null when it can't be an address at all.
 * The local part keeps its case (some servers care); the domain is lower-cased.
 */
export function parse(input) {
  const raw = String(input ?? '').trim().replace(/^mailto:/i, '');
  const at = raw.lastIndexOf('@');
  if (at < 1 || at === raw.length - 1) return null;
  const local = raw.slice(0, at);
  const domain = raw.slice(at + 1).toLowerCase().replace(/\.$/, '');
  return { address: `${local}@${domain}`, local, domain };
}

// A practical syntax check: what real mail systems accept, not every corner of RFC 5322.
export function syntaxProblem({ local, domain }) {
  if (local.length > 64) return 'The part before the @ is longer than 64 characters.';
  if (local.length + domain.length + 1 > 254) return 'The address is longer than 254 characters.';
  if (/\s/.test(local + domain)) return 'It has a space in it.';
  if (/^"/.test(local)) return 'Quoted addresses aren\'t accepted by most systems.';
  if (!/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local)) return 'The part before the @ has a character addresses can\'t use.';
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return 'The part before the @ has a dot in the wrong place.';
  if (!domain.includes('.')) return 'The part after the @ has no dot, like example.com.';
  const labels = domain.split('.');
  for (const l of labels) {
    if (!l) return 'The domain has a dot in the wrong place.';
    if (l.length > 63) return 'Part of the domain is longer than 63 characters.';
    if (!/^[a-z0-9-]+$/.test(l) && !/^xn--/.test(l)) return 'The domain has a character domains can\'t use.';
    if (l.startsWith('-') || l.endsWith('-')) return 'Part of the domain starts or ends with a dash.';
  }
  if (/^\d+$/.test(labels.at(-1))) return 'The domain ends in a number, which isn\'t a real ending.';
  if (labels.at(-1).length < 2) return 'The domain ending is too short.';
  return null;
}

/** Suggests a likely intended domain, or null. */
export function suggestDomain(domain) {
  if (FREE_PROVIDERS.has(domain)) return null;
  const labels = domain.split('.');
  const tld = labels.at(-1);
  if (tld in TLD_FIXES && TLD_FIXES[tld]) {
    const fixed = [...labels.slice(0, -1), TLD_FIXES[tld]].join('.');
    if (POPULAR.includes(fixed) || labels.length === 2) return fixed;
  }
  let best = null, bestD = Infinity;
  for (const p of POPULAR) {
    const d = distance(domain, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  // One or two slips on a well-known provider, and not a real domain of its own.
  if (best && bestD > 0 && bestD <= (best.length > 9 ? 2 : 1)) return best;
  return null;
}

/**
 * The checks that need no network.
 * @param {string} input
 * @param {{ disposable?: (domain: string) => boolean }} deps
 */
export function checkOffline(input, { disposable = () => false } = {}) {
  const p = parse(input);
  if (!p) return { address: String(input ?? '').trim(), result: 'invalid', reason: 'It isn\'t an email address: it needs one @ with text on both sides.', syntax: false };
  const problem = syntaxProblem(p);
  const suggestion = suggestDomain(p.domain);
  const base = {
    address: p.address,
    domain: p.domain,
    syntax: !problem,
    suggestion: suggestion ? `${p.local}@${suggestion}` : null,
    free: FREE_PROVIDERS.has(p.domain),
    role: ROLE_NAMES.has(p.local.toLowerCase().replace(/[._-]/g, '')) || ROLE_NAMES.has(p.local.toLowerCase()),
    disposable: !problem && disposable(p.domain),
  };
  if (problem) return { ...base, result: 'invalid', reason: problem };
  return base;
}

/**
 * All email checks, including whether the domain can receive mail.
 * @param {string} input
 * @param {{ resolveMx: (d: string) => Promise<{exchange: string, priority: number}[]>, resolveAny?: (d: string) => Promise<boolean>, disposable?: (d: string) => boolean }} deps
 */
export async function checkEmail(input, deps) {
  const base = checkOffline(input, deps);
  if (base.result === 'invalid') return { ...base, mail_server: null, mailbox: 'not checked' };

  let mx = [];
  let mailServer = null;
  let dnsError = null;
  try {
    mx = (await deps.resolveMx(base.domain)) || [];
    // A single "." record means the domain says it takes no mail (RFC 7505).
    if (mx.length === 1 && (mx[0].exchange === '' || mx[0].exchange === '.')) mailServer = false;
    else if (mx.length) mailServer = true;
  } catch (e) {
    if (e && (e.code === 'ENOTFOUND' || e.code === 'ENODATA' || e.code === 'NXDOMAIN')) mailServer = null;
    else dnsError = e;
  }
  // Without MX records, mail falls back to the domain's own address.
  if (mailServer === null && !dnsError && deps.resolveAny) {
    try { mailServer = (await deps.resolveAny(base.domain)) ? true : false; } catch { mailServer = false; }
  }
  if (mailServer === null && !dnsError) mailServer = false;

  const out = { ...base, mail_server: dnsError ? null : mailServer, mx: mx.filter((r) => r.exchange && r.exchange !== '.').sort((a, b) => a.priority - b.priority).slice(0, 3).map((r) => r.exchange), mailbox: 'not checked' };

  if (dnsError) return { ...out, result: 'unknown', reason: 'Couldn\'t look up the domain just now. Try again in a minute.' };
  if (!mailServer) return { ...out, result: 'invalid', reason: base.suggestion ? `The domain can't receive email. Did you mean ${base.suggestion}?` : 'The domain can\'t receive email.' };
  if (base.disposable) return { ...out, result: 'risky', reason: 'It\'s a throwaway inbox that stops working soon.' };
  if (base.suggestion) return { ...out, result: 'risky', reason: `This might be a typo. Did you mean ${base.suggestion}?` };
  if (base.role) return { ...out, result: 'valid', reason: 'Looks good. It reaches a team or role rather than one person.' };
  return { ...out, result: 'valid', reason: base.free ? 'Looks good. It\'s a personal address from a free provider.' : 'Looks good. The domain receives email.' };
}
