// Company details from the company's own homepage: no data provider, no key.
// It reads what the site says about itself, so it's only as good as the site.

const decode = (s) => String(s ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" })[e])
  .replace(/\s+/g, ' ').trim();

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5]);
  return out;
}

/** Reads name, description, language, icon and social links from a page's HTML. */
export function readHomepage(html, pageUrl) {
  const head = html.slice(0, 200_000);
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const meta = (key) => metas.find((m) => (m.property || m.name || '').toLowerCase() === key)?.content || '';
  const title = decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  const siteName = meta('og:site_name') || meta('application-name');
  // "Acme | Tools for builders" -> "Acme", when the site gives no name of its own.
  const fromTitle = title.split(/\s+[|·–—:-]\s+/)[0].trim();
  const name = (siteName || fromTitle || '').slice(0, 120) || null;
  const description = (meta('og:description') || meta('description') || meta('twitter:description')).slice(0, 400) || null;
  const lang = (head.match(/<html\b[^>]*\blang\s*=\s*["']?([a-zA-Z-]+)/i)?.[1] || '').toLowerCase() || null;

  const links = [...head.matchAll(/<a\b[^>]*>/gi)].map((m) => attrs(m[0]).href).filter(Boolean);
  const social = {};
  const SOCIAL = { linkedin: /^https?:\/\/([a-z]+\.)?linkedin\.com\/(company|school|showcase)\/[^/?#]+/i, x: /^https?:\/\/(www\.)?(twitter|x)\.com\/(?!intent|share|home)[A-Za-z0-9_]{1,15}\/?$/i, facebook: /^https?:\/\/(www\.)?facebook\.com\/(?!sharer|share|dialog)[^/?#]+\/?$/i, instagram: /^https?:\/\/(www\.)?instagram\.com\/[^/?#]+\/?$/i, github: /^https?:\/\/(www\.)?github\.com\/[^/?#]+\/?$/i, youtube: /^https?:\/\/(www\.)?youtube\.com\/(@|c\/|channel\/)[^/?#]+/i };
  for (const href of links) for (const [k, re] of Object.entries(SOCIAL)) if (!social[k] && re.test(href)) social[k] = href.split('?')[0];

  let icon = null;
  const iconLink = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0])).find((l) => /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(l.rel || ''));
  try { icon = new URL(iconLink?.href || '/favicon.ico', pageUrl).toString(); } catch { icon = null; }
  if (icon && !/^https?:/i.test(icon)) icon = null;

  return { name, description, language: lang, icon, social };
}

/**
 * @param {string} domain
 * @param {{ fetchPage: (url: string) => Promise<{url: string, status: number, body: string}> }} deps
 */
export async function checkCompany(domain, { fetchPage }) {
  const d = String(domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return { domain: d, result: 'invalid', reason: 'That isn\'t a domain, like example.com.' };
  let page = null, lastError = null;
  for (const url of [`https://${d}/`, `https://www.${d}/`, `http://${d}/`]) {
    try {
      page = await fetchPage(url);
      if (page.status >= 200 && page.status < 400 && page.body) break;
      page = null;
    } catch (e) { lastError = e; }
  }
  if (!page) return { domain: d, result: 'not found', website: null, reason: lastError?.message?.includes('private') ? 'The domain points to a private address, so it wasn\'t read.' : 'No website answered at this domain.' };
  const info = readHomepage(page.body, page.url);
  const finalHost = new URL(page.url).hostname.replace(/^www\./, '');
  return {
    domain: d,
    result: info.name ? 'found' : 'website only',
    website: page.url,
    redirected_to: finalHost !== d ? finalHost : null,
    ...info,
    reason: info.name ? 'Read from the company\'s own homepage.' : 'The website answered but doesn\'t say its name.',
  };
}
