// Phone checks with libphonenumber's full rules, so line types are known.
import { parsePhoneNumberWithError, isSupportedCountry } from 'libphonenumber-js/max';

const TYPES = {
  MOBILE: 'mobile', FIXED_LINE: 'landline', FIXED_LINE_OR_MOBILE: 'landline or mobile', TOLL_FREE: 'toll free',
  PREMIUM_RATE: 'premium rate', SHARED_COST: 'shared cost', VOIP: 'internet (VoIP)', PERSONAL_NUMBER: 'personal number',
  PAGER: 'pager', UAN: 'company number', VOICEMAIL: 'voicemail',
};

const REASONS = {
  INVALID_COUNTRY: 'The number has no country code. Start it with + and the country code, or send a country like US.',
  NOT_A_NUMBER: 'That isn\'t a phone number.',
  TOO_SHORT: 'The number is too short.',
  TOO_LONG: 'The number is too long.',
  INVALID_LENGTH: 'The number has the wrong number of digits.',
};

/**
 * @param {string} input
 * @param {string} [country]  two-letter country to assume when the number has no + code
 */
export function checkPhone(input, country) {
  const raw = String(input ?? '').trim();
  const cc = country ? String(country).trim().toUpperCase() : undefined;
  if (cc && !isSupportedCountry(cc)) return { input: raw, result: 'invalid', reason: `"${cc}" isn't a country code Plumbline knows. Use two letters, like US or GB.` };
  if (!raw) return { input: raw, result: 'invalid', reason: 'No number given.' };
  if (/[a-z]{3,}/i.test(raw.replace(/ext\.?|x/gi, ''))) return { input: raw, result: 'invalid', reason: REASONS.NOT_A_NUMBER };
  let p;
  try { p = parsePhoneNumberWithError(raw, cc); } catch (e) {
    return { input: raw, result: 'invalid', reason: REASONS[e.message] || REASONS.NOT_A_NUMBER };
  }
  const valid = p.isValid();
  const type = p.getType();
  const base = {
    input: raw,
    e164: p.number,
    international: p.formatInternational(),
    national: p.formatNational(),
    country: p.country || null,
    calling_code: `+${p.countryCallingCode}`,
    line_type: type ? TYPES[type] || type.toLowerCase() : 'unknown',
    extension: p.ext || null,
  };
  if (!valid) return { ...base, result: 'invalid', reason: p.isPossible() ? 'The number has the right length but isn\'t in use in that country\'s numbering plan.' : 'The number doesn\'t fit that country\'s numbering plan.' };
  if (type === 'PREMIUM_RATE') return { ...base, result: 'risky', reason: 'It\'s a premium-rate number, which costs callers extra.' };
  if (type === 'VOIP') return { ...base, result: 'valid', reason: 'Valid. It\'s an internet number, which can be set up quickly and thrown away.' };
  return { ...base, result: 'valid', reason: `Valid ${base.line_type} number${base.country ? ` in ${base.country}` : ''}.` };
}
