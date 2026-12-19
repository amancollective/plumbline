// Fake network helpers, so tests never touch DNS or the web.
export function fakeDeps({ mx = {}, a = {}, pages = {}, disposable = ['mailinator.com', 'tempmail.dev'] } = {}) {
  const calls = { mx: [], pages: [] };
  return {
    calls,
    async resolveMx(d) {
      calls.mx.push(d);
      if (d === 'dns-down.example') throw Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
      if (d in mx) return mx[d];
      return [];
    },
    async resolveAny(d) { return Boolean(a[d]); },
    async fetchPage(url) {
      calls.pages.push(url);
      if (url in pages) return { url, status: 200, body: pages[url] };
      throw new Error('no answer');
    },
    disposable: (d) => disposable.includes(d),
  };
}

export const MX = (host) => [{ exchange: host, priority: 10 }];
