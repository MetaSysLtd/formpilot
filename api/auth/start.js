// POST /api/auth/start { email } -> emails a one-time sign-in link plus a typed 6-digit code
// (15 min). The code is for iPhone home-screen apps, which cannot use the link (see /api/auth/code).
// Only the newest code for an email works: a new request turns off the codes of older emails
// (their links still work), so extra requests do not give a code guesser more targets.
// More than EMAILS_PER_HOUR requests for one email in an hour still answer { ok: true } but send
// nothing, so a stranger cannot lock the owner out with a 429 (or flood their inbox).
import { query } from '../../lib/server/db.js';
import { sendMagicLink } from '../../lib/server/email.js';
import { appUrl, isProduction, mailConfig } from '../../lib/server/env.js';
import { api, clientIp, HttpError, randomToken, readJson, sendJson, sha256 } from '../../lib/server/http.js';
import { codeHash, makeCode } from '../../lib/server/logincode.js';
import { enforce, hit } from '../../lib/server/ratelimit.js';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
export const TOKEN_TTL_MINUTES = 15;
export const EMAILS_PER_HOUR = 5;

export function normalizeEmail(input) {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || /[\u0000-\u001f\u007f]/.test(email)) return null;
  if (!EMAIL_RE.test(email) || email.split('@')[0].length > 64) return null;
  return email;
}

export default api({
  async POST(req, res) {
    const body = await readJson(req, 4096);
    const email = normalizeEmail(body.email);
    if (!email) throw new HttpError(400, 'invalid_email');

    await enforce(`auth:ip:${clientIp(req)}`, 20);

    const { apiKey } = mailConfig();
    const devMode = !apiKey && !isProduction();
    if (!apiKey && !devMode) {
      console.error('[formpilot] RESEND_API_KEY is not set; cannot send sign-in emails');
      throw new HttpError(503, 'email_not_configured');
    }

    // Per-email email throttle: answer the same as a sent email, but do not send another one.
    if ((await hit(`auth:email:${sha256(email)}`)) > EMAILS_PER_HOUR) return sendJson(res, 200, { ok: true });

    const token = randomToken(32);
    const tokenHash = sha256(token);
    const code = makeCode();
    // one live code per email: older emails' codes stop working (their links do not)
    await query(`UPDATE login_tokens SET code_hash = NULL WHERE email = $1 AND used_at IS NULL AND code_hash IS NOT NULL`, [email]);
    await query(
      `INSERT INTO login_tokens (token_hash, email, expires_at, code_hash)
       VALUES ($1, $2, now() + make_interval(mins => $3), $4)`,
      [tokenHash, email, TOKEN_TTL_MINUTES, codeHash(tokenHash, code)],
    );
    if (Math.random() < 0.05) {
      query(`DELETE FROM login_tokens WHERE expires_at < now() - interval '1 day'`).catch(() => {});
    }

    const link = `${appUrl()}/api/auth/verify?t=${token}`;
    if (devMode) {
      if (process.env.NODE_ENV !== 'test') console.log(`[formpilot dev] magic link for ${email}: ${link} (code ${code})`);
      return sendJson(res, 200, { ok: true, devLink: link, devCode: code });
    }
    try {
      await sendMagicLink(email, link, code);
    } catch (err) {
      console.error('[formpilot] sign-in email failed:', err?.message || err);
      await query('DELETE FROM login_tokens WHERE token_hash = $1', [tokenHash]).catch(() => {});
      throw new HttpError(502, 'email_failed');
    }
    return sendJson(res, 200, { ok: true });
  },
});
