import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEmail, checkOffline, parse, syntaxProblem, suggestDomain, distance } from '../src/email.js';
import { fakeDeps, MX } from './fakes.js';

const deps = fakeDeps({ mx: { 'gmail.com': MX('gmail-smtp-in.l.google.com'), 'lumenhaus.example': MX('mx.lumenhaus.example'), 'mailinator.com': MX('mail.mailinator.com'), 'nomail.example': [{ exchange: '', priority: 0 }] }, a: { 'a-only.example': true } });

test('splits and tidies an address', () => {
  assert.deepEqual(parse(' Maya@Lumenhaus.Example. '), { address: 'Maya@lumenhaus.example', local: 'Maya', domain: 'lumenhaus.example' });
  assert.equal(parse('mailto:a@b.co').address, 'a@b.co');
  assert.equal(parse('no-at-sign'), null);
  assert.equal(parse('@example.com'), null);
});

test('explains syntax problems in plain words', () => {
  const p = (s) => syntaxProblem(parse(s));
  assert.equal(p('maya@example.com'), null);
  assert.match(p('maya@example'), /no dot/);
  assert.match(p('ma ya@example.com'), /space/);
  assert.match(p('.maya@example.com'), /dot in the wrong place/);
  assert.match(p('maya@exa_mple.com'), /character/);
  assert.match(p('maya@example.123'), /number/);
  assert.match(p(`${'a'.repeat(65)}@example.com`), /64/);
});

test('suggests fixes for common domain typos', () => {
  assert.equal(suggestDomain('gmial.com'), 'gmail.com');
  assert.equal(suggestDomain('hotmial.com'), 'hotmail.com');
  assert.equal(suggestDomain('yahoo.con'), 'yahoo.com');
  assert.equal(suggestDomain('acme.con'), 'acme.com');
  assert.equal(suggestDomain('gmail.com'), null);
  assert.equal(suggestDomain('lumenhaus.example'), null);
  assert.equal(distance('gmail', 'gmial'), 1);
});

test('marks team addresses and free providers', () => {
  assert.equal(checkOffline('sales@acme.io').role, true);
  assert.equal(checkOffline('no-reply@acme.io').role, true);
  assert.equal(checkOffline('maya@acme.io').role, false);
  assert.equal(checkOffline('maya@gmail.com').free, true);
});

test('a good work address is valid', async () => {
  const r = await checkEmail('maya@lumenhaus.example', deps);
  assert.equal(r.result, 'valid');
  assert.equal(r.mail_server, true);
  assert.deepEqual(r.mx, ['mx.lumenhaus.example']);
  assert.equal(r.mailbox, 'not checked');
});

test('a throwaway inbox is risky', async () => {
  const r = await checkEmail('x@mailinator.com', deps);
  assert.equal(r.result, 'risky');
  assert.match(r.reason, /throwaway/);
});

test('a typo on a domain with no mail is invalid, with the fix', async () => {
  const r = await checkEmail('maya@gmial.com', deps);
  assert.equal(r.result, 'invalid');
  assert.equal(r.suggestion, 'maya@gmail.com');
  assert.match(r.reason, /Did you mean maya@gmail.com/);
});

test('a domain that says it takes no mail is invalid', async () => {
  const r = await checkEmail('a@nomail.example', deps);
  assert.equal(r.result, 'invalid');
  assert.equal(r.mail_server, false);
});

test('a domain with only an address record can still receive mail', async () => {
  assert.equal((await checkEmail('a@a-only.example', deps)).result, 'valid');
});

test('a DNS failure gives unknown, not invalid', async () => {
  const r = await checkEmail('a@dns-down.example', deps);
  assert.equal(r.result, 'unknown');
  assert.equal(r.mail_server, null);
});

test('bad syntax never reaches DNS', async () => {
  const d = fakeDeps();
  const r = await checkEmail('not an email', d);
  assert.equal(r.result, 'invalid');
  assert.equal(d.calls.mx.length, 0);
});
