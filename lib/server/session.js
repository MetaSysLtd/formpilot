// Signed session cookie: fp_session = base64url(userId).exp.sig
// sig = HMAC-SHA256(SESSION_SECRET, `${base64url(userId)}.${exp}.${session_version}`).
// session_version lives only in the signed payload, so bumping it in the database
// (logout) invalidates every cookie issued before, on every device.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { one } from './db.js';
import { secureCookies, sessionSecret } from './env.js';
import { addCookie, HttpError, parseCookies, serializeCookie } from './http.js';

export const SESSION_COOKIE = 'fp_session';
export const SESSION_MAX_AGE = 7776000; // 90 days
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const USER_COLUMNS = 'id, email, name, stripe_customer_id, had_trial, session_version, created_at';

function sign(payload) {
  return createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

export function makeSessionValue(user, nowMs = Date.now()) {
  const uid = Buffer.from(String(user.id), 'utf8').toString('base64url');
  const exp = Math.floor(nowMs / 1000) + SESSION_MAX_AGE;
  return `${uid}.${exp}.${sign(`${uid}.${exp}.${user.session_version}`)}`;
}

export function parseSessionValue(value) {
  if (typeof value !== 'string' || value.length > 512) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [uid, expStr, sig] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(uid) || !/^\d{1,12}$/.test(expStr) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return null;
  const userId = Buffer.from(uid, 'base64url').toString('utf8');
  if (!UUID_RE.test(userId)) return null;
  return { uid, userId, exp: Number(expStr), sig };
}

/** The signed-in user row, or null. Never throws for bad cookies. */
export async function getSessionUser(req) {
  const parsed = parseSessionValue(parseCookies(req)[SESSION_COOKIE]);
  if (!parsed) return null;
  if (parsed.exp * 1000 <= Date.now()) return null;
  const user = await one(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [parsed.userId]);
  if (!user) return null;
  const expected = Buffer.from(sign(`${parsed.uid}.${parsed.exp}.${user.session_version}`));
  const given = Buffer.from(parsed.sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return user;
}

export async function requireUser(req) {
  const user = await getSessionUser(req);
  if (!user) throw new HttpError(401, 'signed_out');
  return user;
}

export function setSessionCookie(res, user) {
  addCookie(res, serializeCookie(SESSION_COOKIE, makeSessionValue(user), { maxAge: SESSION_MAX_AGE, secure: secureCookies() }));
}

/** Upsert the user for a verified email (link or code) and set the session cookie. */
export async function signInEmail(res, email) {
  const user = await one(
    `INSERT INTO users (email) VALUES ($1)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id, session_version`,
    [String(email).toLowerCase()],
  );
  setSessionCookie(res, user);
  return user;
}

export function clearSessionCookie(res) {
  addCookie(res, serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: secureCookies() }));
}

export function publicUser(user) {
  return user ? { id: user.id, email: user.email, name: user.name || '' } : null;
}

export { USER_COLUMNS };
