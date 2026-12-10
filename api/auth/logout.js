// POST /api/auth/logout -> signs out on every device (bumps session_version) and clears the cookie.
import { query } from '../../lib/server/db.js';
import { api, sendJson } from '../../lib/server/http.js';
import { clearSessionCookie, getSessionUser } from '../../lib/server/session.js';

export default api({
  async POST(req, res) {
    const user = await getSessionUser(req);
    if (user) await query('UPDATE users SET session_version = session_version + 1 WHERE id = $1', [user.id]);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  },
});
