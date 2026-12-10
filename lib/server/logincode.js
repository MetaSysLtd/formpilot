// Typed 6-digit sign-in codes. An iPhone home-screen app keeps its cookies apart from
// Safari, so the emailed link would sign in Safari instead of the app. The same email also
// carries a code the user can type into the app. Only an HMAC of the code is stored, tied to
// the login token row, so a database leak alone cannot be brute-forced offline.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from './env.js';

export const CODE_MAX_ATTEMPTS = 5;

/** A uniformly random 6-digit code, as a string with leading zeros kept. */
export function makeCode() {
  return String(randomInt(0, 1000000)).padStart(6, '0');
}

export function codeHash(tokenHash, code) {
  return createHmac('sha256', sessionSecret()).update(`login-code.${tokenHash}.${code}`).digest('hex');
}

export function codeMatches(tokenHash, code, storedHash) {
  if (typeof storedHash !== 'string' || storedHash.length !== 64) return false;
  const a = Buffer.from(codeHash(tokenHash, code));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Accept "123456", "123 456" or "123-456". Returns the 6 digits or null. */
export function normalizeCode(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const s = String(input).replace(/[\s-]/g, '');
  return /^\d{6}$/.test(s) ? s : null;
}
