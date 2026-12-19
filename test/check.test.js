import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLead, isDisposable } from '../src/check.js';
import { fakeDeps, MX } from './fakes.js';

const deps = fakeDeps({
  mx: { 'lumenhaus.example': MX('mx.lumenhaus.example'), 'gmail.com': MX('gmail-smtp-in.l.google.com'), 'mailinator.com': MX('m.mailinator.com') },
  pages: { 'https://lumenhaus.example/': '<title>Lumenhaus | Design</title>' },
});

test('checks email, phone and company together', async () => {
  const r = await checkLead({ email: 'maya@lumenhaus.example', phone: '+44 20 7946 0958' }, deps);
  assert.equal(r.result, 'valid');
  assert.equal(r.email.result, 'valid');
  assert.equal(r.phone.result, 'valid');
  assert.equal(r.company.name, 'Lumenhaus');
});

test('the overall result is the weakest of email and phone', async () => {
  const r = await checkLead({ email: 'maya@lumenhaus.example', phone: '12345' }, deps);
  assert.equal(r.result, 'invalid');
});

test('free addresses don\'t trigger a company lookup', async () => {
  const d = fakeDeps({ mx: { 'gmail.com': MX('g') } });
  const r = await checkLead({ email: 'maya@gmail.com' }, d);
  assert.equal(r.company, undefined);
  assert.equal(d.calls.pages.length, 0);
});

test('company lookup can be turned off', async () => {
  const r = await checkLead({ email: 'maya@lumenhaus.example', company: false }, deps);
  assert.equal(r.company, undefined);
});

test('a throwaway inbox skips the company', async () => {
  const d = fakeDeps({ mx: { 'mailinator.com': MX('m') }, pages: { 'https://mailinator.com/': '<title>Mailinator</title>' } });
  const r = await checkLead({ email: 'x@mailinator.com' }, d);
  assert.equal(r.result, 'risky');
  assert.equal(r.company.result, 'skipped');
});

test('the real disposable list is loaded', () => {
  assert.equal(isDisposable('mailinator.com'), true);
  assert.equal(isDisposable('lumenhaus.example'), false);
});
