import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPhone } from '../src/phone.js';

test('reads international numbers and gives standard formats', () => {
  const r = checkPhone('+44 20 7946 0958');
  assert.equal(r.result, 'valid');
  assert.equal(r.e164, '+442079460958');
  assert.equal(r.country, 'GB');
  assert.equal(r.line_type, 'landline');
  assert.equal(r.national, '020 7946 0958');
});

test('uses the country you give for local numbers', () => {
  const r = checkPhone('(415) 555-2671', 'us');
  assert.equal(r.result, 'valid');
  assert.equal(r.e164, '+14155552671');
});

test('knows mobiles and premium-rate numbers', () => {
  assert.equal(checkPhone('+61 412 345 678').line_type, 'mobile');
  const premium = checkPhone('+1 900 555 0199');
  assert.equal(premium.result, 'risky');
  assert.match(premium.reason, /premium-rate/);
});

test('explains numbers that can\'t be right', () => {
  assert.match(checkPhone('12345').reason, /country code/);
  assert.match(checkPhone('hello there').reason, /isn't a phone number/);
  assert.equal(checkPhone('+1 123 456 7890').result, 'invalid');
  assert.match(checkPhone('020 7946 0958', 'ZZ').reason, /isn't a country code/);
  assert.match(checkPhone('').reason, /No number/);
});
