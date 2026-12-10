// POST /api/auth/code { email, code } -> signs in with the 6-digit code from the sign-in email.
// For iPhone home-screen apps: they keep cookies apart from Safari, so tapping the emailed
// link would sign in Safari, not the app. Same session cookie as /api/auth/verify.
//
// Guessing limits:
// - Only the newest email's code is live (see /api/auth/start), with 5 tries, counted before the
//   check so parallel guesses cannot get past the limit. Wrong tries use up the code only: the
//   emailed link keeps working, so a stranger cannot kill it with junk codes.
// - CODE_FAILS_PER_DAY wrong codes for one email in a day turn code sign-in off for that email
//   until the next day (the link still works). That caps a guesser at a handful of tries a day.
// - Per IP and per IP+email hourly limits. Malformed codes are refused before anything is counted
//   for the email.
import { query, one } from '../../lib/server/db.js';
import { api, clientIp, HttpError, readJson, sendJson, sha256 } from '../../lib/server/http.js';
import { CODE_MAX_ATTEMPTS, codeMatches, normalizeCode } from '../../lib/server/logincode.js';
import { enforce, hit, peek } from '../../lib/server/ratelimit.js';
import { signInEmail } from '../../lib/server/session.js';
import { normalizeEmail } from './start.js';

export const CODE_LIMIT_PER_IP = 30;
export const CODE_LIMIT_PER_IP_EMAIL = 10;
export const CODE_FAILS_PER_DAY = 20;
const DAY = 86400;

export default api({
  async POST(req, res) {
    const body = await readJson(req, 4096);
    const email = normalizeEmail(body.email);
    if (!email) throw new HttpError(400, 'invalid_email');

    const ip = clientIp(req);
    await enforce(`code:ip:${ip}`, CODE_LIMIT_PER_IP);

    const code = normalizeCode(body.code);
    if (!code) throw new HttpError(400, 'invalid_code');

    const emailKey = sha256(email);
    await enforce(`code:ipemail:${sha256(`${ip}|${email}`)}`, CODE_LIMIT_PER_IP_EMAIL);
    const failKey = `code:fail:${emailKey}`;
    if ((await peek(failKey, DAY)) >= CODE_FAILS_PER_DAY) throw new HttpError(429, 'code_locked', null, { 'Retry-After': String(DAY) });

    const live = await query(
      `UPDATE login_tokens SET code_attempts = code_attempts + 1
       WHERE email = $1 AND used_at IS NULL AND expires_at > now()
         AND code_hash IS NOT NULL AND code_attempts < $2
       RETURNING token_hash, code_hash`,
      [email, CODE_MAX_ATTEMPTS],
    );
    const match = live.rows.find((r) => codeMatches(r.token_hash, code, r.code_hash));
    if (!match) {
      await hit(failKey, DAY);
      // out of tries: only the code dies; the emailed link keeps working
      await query(`UPDATE login_tokens SET code_hash = NULL WHERE email = $1 AND used_at IS NULL AND code_attempts >= $2`, [email, CODE_MAX_ATTEMPTS]);
      throw new HttpError(400, 'invalid_code');
    }

    const used = await one(
      `UPDATE login_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING email`,
      [match.token_hash],
    );
    if (!used) throw new HttpError(400, 'invalid_code');

    await signInEmail(res, used.email);
    return sendJson(res, 200, { ok: true });
  },
});
