// Fetches a public web page with strict limits. Plumbline only ever reads
// homepages of company domains, so anything else is refused:
// private and internal addresses, odd ports, huge pages and slow servers.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(addr, prefix, 'ipv6');

/** True when an IP address is private, internal or otherwise not on the public internet. */
export function isPrivateAddress(ip) {
  // IPv4 written as IPv6 (::ffff:10.0.0.1) is checked as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) ip = mapped[1];
  const family = net.isIP(ip);
  if (!family) return true;
  if (family === 6 && /^::ffff:/i.test(ip)) return true;
  return blocked.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export class FetchRefused extends Error {}

// Every connection resolves the name itself and refuses private answers, so a
// redirect or a DNS change can't point Plumbline at an internal server.
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const ok = addresses.filter((a) => !isPrivateAddress(a.address));
    if (!ok.length) return callback(new FetchRefused(`${hostname} points to a private address.`));
    if (options.all) return callback(null, ok);
    callback(null, ok[0].address, ok[0].family);
  });
}

/**
 * @param {string} url
 * @param {{ timeout?: number, maxBytes?: number, maxRedirects?: number, lookup?: Function, ports?: string[] }} opts  (lookup and ports are for tests)
 * @returns {Promise<{ url: string, status: number, type: string, body: string }>}
 */
export function safeFetch(url, { timeout = 5000, maxBytes = 512 * 1024, maxRedirects = 3, lookup = safeLookup, ports = ['80', '443'] } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { return reject(new FetchRefused('Not a web address.')); }
    if (!['http:', 'https:'].includes(u.protocol)) return reject(new FetchRefused('Only web pages can be read.'));
    if (u.port && !ports.includes(u.port)) return reject(new FetchRefused('Only the usual web ports can be read.'));
    if (u.username || u.password) return reject(new FetchRefused('Addresses with passwords are refused.'));
    if (net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) return reject(new FetchRefused('Plumbline reads domains, not bare IP addresses.'));

    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.get(u, {
      lookup,
      timeout,
      headers: { 'User-Agent': 'Plumbline/1.0 (+https://github.com/amancollective/plumbline)', Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1', 'Accept-Language': 'en' },
    }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        if (maxRedirects <= 0) return reject(new FetchRefused('Too many redirects.'));
        let next;
        try { next = new URL(res.headers.location, u).toString(); } catch { return reject(new FetchRefused('A redirect pointed nowhere.')); }
        return safeFetch(next, { timeout, maxBytes, maxRedirects: maxRedirects - 1, lookup, ports }).then(resolve, reject);
      }
      const type = String(res.headers['content-type'] || '');
      if (type && !/html|xml|text\/plain/i.test(type)) { res.resume(); return resolve({ url: u.toString(), status, type, body: '' }); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) { chunks.push(c.subarray(0, c.length - (size - maxBytes))); res.destroy(); return; }
        chunks.push(c);
      });
      const done = () => resolve({ url: u.toString(), status, type, body: Buffer.concat(chunks).toString('utf8') });
      res.on('end', done);
      res.on('close', done);
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new FetchRefused('The site took too long to answer.')));
    req.on('error', reject);
  });
}
