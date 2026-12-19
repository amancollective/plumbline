// Puts the checks together for one lead.
import dns from 'node:dns/promises';
import { createRequire } from 'node:module';
import { checkEmail, FREE_PROVIDERS, parse } from './email.js';
import { checkPhone } from './phone.js';
import { checkCompany } from './company.js';
import { safeFetch } from './safe-fetch.js';

const require = createRequire(import.meta.url);
let disposableSet = null;
let disposableWild = null;
export function isDisposable(domain) {
  if (!disposableSet) {
    disposableSet = new Set(require('disposable-email-domains'));
    disposableWild = require('disposable-email-domains/wildcard.json');
  }
  if (disposableSet.has(domain)) return true;
  return disposableWild.some((w) => domain === w || domain.endsWith(`.${w}`));
}

class Ttl {
  constructor(ms, max = 2000) { this.ms = ms; this.max = max; this.map = new Map(); }
  async get(key, fn) {
    const hit = this.map.get(key);
    if (hit && hit.at > Date.now() - this.ms) return hit.value;
    const value = await fn();
    this.map.set(key, { at: Date.now(), value });
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
    return value;
  }
}

/** The real network helpers, with short caches so one domain isn't looked up again and again. */
export function liveDeps() {
  const mxCache = new Ttl(10 * 60_000), aCache = new Ttl(10 * 60_000), pageCache = new Ttl(60 * 60_000, 500);
  return {
    resolveMx: (d) => mxCache.get(d, () => dns.resolveMx(d).catch((e) => { if (['ENOTFOUND', 'ENODATA'].includes(e.code)) return []; throw e; })),
    resolveAny: (d) => aCache.get(d, async () => {
      const [a, aaaa] = await Promise.allSettled([dns.resolve4(d), dns.resolve6(d)]);
      return (a.status === 'fulfilled' && a.value.length > 0) || (aaaa.status === 'fulfilled' && aaaa.value.length > 0);
    }),
    fetchPage: (url) => pageCache.get(url, () => safeFetch(url)),
    disposable: isDisposable,
  };
}

const RANK = { invalid: 0, unknown: 1, risky: 2, valid: 3 };

/**
 * Checks any of email, phone and domain in one go.
 * @param {{ email?: string, phone?: string, country?: string, domain?: string, company?: boolean }} input
 */
export async function checkLead(input, deps) {
  const out = {};
  const jobs = [];
  if (input.email != null && input.email !== '') jobs.push(checkEmail(input.email, deps).then((r) => { out.email = r; }));
  if (input.phone != null && input.phone !== '') out.phone = checkPhone(input.phone, input.country);
  let domain = input.domain;
  // With only an email, read the company from a work address's domain.
  if (!domain && input.email && input.company !== false) {
    const p = parse(input.email);
    if (p && !FREE_PROVIDERS.has(p.domain)) domain = p.domain;
  }
  if (domain) jobs.push(checkCompany(domain, deps).then((r) => { out.company = r; }));
  await Promise.all(jobs);
  if (out.email?.disposable && out.company) out.company = { ...out.company, result: 'skipped', reason: 'Not read, because the email is a throwaway inbox.' };

  const parts = [out.email, out.phone].filter(Boolean);
  const overall = parts.length ? parts.reduce((w, p) => (RANK[p.result] < RANK[w] ? p.result : w), 'valid') : (out.company ? (out.company.result === 'found' ? 'valid' : 'unknown') : 'unknown');
  return { result: overall, ...out };
}
