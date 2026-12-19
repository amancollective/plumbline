import test from 'node:test';
import assert from 'node:assert/strict';
import { readHomepage, checkCompany } from '../src/company.js';
import { fakeDeps } from './fakes.js';

const HTML = `<!doctype html><html lang="en-GB"><head>
<title>Lumenhaus | Design software for small teams</title>
<meta property="og:site_name" content="Lumenhaus">
<meta name="description" content="We make &amp; ship design tools.">
<link rel="icon" href="/favicon.png"></head><body>
<a href="https://www.linkedin.com/company/lumenhaus/">LinkedIn</a>
<a href="https://twitter.com/intent/tweet?text=hi">Share</a>
<a href="https://x.com/lumenhaus">X</a>
<a href="https://github.com/lumenhaus">GitHub</a></body></html>`;

test('reads what a homepage says about the company', () => {
  const r = readHomepage(HTML, 'https://lumenhaus.example/');
  assert.equal(r.name, 'Lumenhaus');
  assert.equal(r.description, 'We make & ship design tools.');
  assert.equal(r.language, 'en-gb');
  assert.equal(r.icon, 'https://lumenhaus.example/favicon.png');
  assert.deepEqual(r.social, { linkedin: 'https://www.linkedin.com/company/lumenhaus/', x: 'https://x.com/lumenhaus', github: 'https://github.com/lumenhaus' });
});

test('takes the name from the title when there is no site name', () => {
  assert.equal(readHomepage('<title>Acme — Tools that last</title>', 'https://acme.example/').name, 'Acme');
  assert.equal(readHomepage('<p>nothing</p>', 'https://acme.example/').name, null);
});

test('finds the company from its domain', async () => {
  const r = await checkCompany('https://www.Lumenhaus.example/about', fakeDeps({ pages: { 'https://lumenhaus.example/': HTML } }));
  assert.equal(r.result, 'found');
  assert.equal(r.domain, 'lumenhaus.example');
  assert.equal(r.website, 'https://lumenhaus.example/');
});

test('tries www and plain http before giving up', async () => {
  const d = fakeDeps({ pages: { 'http://old.example/': '<title>Old Co</title>' } });
  const r = await checkCompany('old.example', d);
  assert.equal(r.name, 'Old Co');
  assert.deepEqual(d.calls.pages, ['https://old.example/', 'https://www.old.example/', 'http://old.example/']);
  assert.equal((await checkCompany('gone.example', fakeDeps())).result, 'not found');
  assert.equal((await checkCompany('not a domain', fakeDeps())).result, 'invalid');
});
