// GET /api/auth/verify?t=<token> -> one-time sign-in, sets the session cookie, 302 to the app.
import { one } from '../../lib/server/db.js';
import { appUrl } from '../../lib/server/env.js';
import { api, getUrl, redirect, sha256 } from '../../lib/server/http.js';
import { signInEmail } from '../../lib/server/session.js';

export default api({
  async GET(req, res) {
    const base = appUrl();
    // Link scanners often send HEAD first; never spend the token on it.
    if (String(req.method).toUpperCase() === 'HEAD') return redirect(res, `${base}/#/account`);

    const token = getUrl(req).searchParams.get('t') || '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return redirect(res, `${base}/#/account?signin=expired`);

    const used = await one(
      `UPDATE login_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING email`,
      [sha256(token)],
    );
    if (!used) return redirect(res, `${base}/#/account?signin=expired`);

    await signInEmail(res, used.email);
    return redirect(res, `${base}/#/account?signedin=1`);
  },
});
