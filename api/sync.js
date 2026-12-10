// GET /api/sync -> { rev, state, updatedAt }
// PUT /api/sync { baseRev, state } -> { rev } or 409 { rev, state } when baseRev is stale.
// Signed in (401) and Pro (402) only. Optimistic concurrency on `rev`.
import { one } from '../lib/server/db.js';
import { requirePro } from '../lib/server/entitlements.js';
import { api, HttpError, MAX_SYNC_BYTES, readJson, sendJson } from '../lib/server/http.js';
import { requireUser } from '../lib/server/session.js';

async function current(userId) {
  const row = await one('SELECT rev, state, updated_at FROM sync_state WHERE user_id = $1', [userId]);
  return row
    ? { rev: row.rev, state: row.state, updatedAt: new Date(row.updated_at).toISOString() }
    : { rev: 0, state: null, updatedAt: null };
}

export default api({
  async GET(req, res) {
    const user = await requireUser(req);
    await requirePro(user);
    return sendJson(res, 200, await current(user.id));
  },
  async PUT(req, res) {
    const user = await requireUser(req);
    await requirePro(user);
    const body = await readJson(req, MAX_SYNC_BYTES);
    const { baseRev, state } = body;
    if (!Number.isInteger(baseRev) || baseRev < 0) throw new HttpError(400, 'invalid_base_rev');
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new HttpError(400, 'invalid_state');
    const json = JSON.stringify(state);

    const row =
      baseRev === 0
        ? await one(
            `INSERT INTO sync_state (user_id, rev, state, updated_at) VALUES ($1, 1, $2::jsonb, now())
             ON CONFLICT (user_id) DO NOTHING RETURNING rev, updated_at`,
            [user.id, json],
          )
        : await one(
            `UPDATE sync_state SET rev = rev + 1, state = $3::jsonb, updated_at = now()
             WHERE user_id = $1 AND rev = $2 RETURNING rev, updated_at`,
            [user.id, baseRev, json],
          );
    if (!row) {
      const cur = await current(user.id);
      return sendJson(res, 409, { error: 'conflict', rev: cur.rev, state: cur.state, updatedAt: cur.updatedAt });
    }
    return sendJson(res, 200, { rev: row.rev, updatedAt: new Date(row.updated_at).toISOString() });
  },
});
