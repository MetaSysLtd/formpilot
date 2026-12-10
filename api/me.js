// GET /api/me -> { user|null, entitlement, foundersLeft, hasBilling }. Never 401.
// hasBilling: the user has a Stripe customer, so Manage billing should show (also for comp users).
// PATCH /api/me { name } -> update the display name.
import { one } from '../lib/server/db.js';
import { foundersLeft, getEntitlement } from '../lib/server/entitlements.js';
import { api, HttpError, readJson, sendJson } from '../lib/server/http.js';
import { getSessionUser, publicUser, requireUser } from '../lib/server/session.js';

export function cleanName(input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'string') throw new HttpError(400, 'invalid_name');
  const name = input.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length > 60) throw new HttpError(400, 'invalid_name');
  return name || null;
}

export default api({
  async GET(req, res) {
    const user = await getSessionUser(req);
    const [entitlement, left] = await Promise.all([getEntitlement(user), foundersLeft()]);
    return sendJson(res, 200, { user: publicUser(user), entitlement, foundersLeft: left, hasBilling: !!user?.stripe_customer_id });
  },
  async PATCH(req, res) {
    const user = await requireUser(req);
    const body = await readJson(req, 4096);
    if (!('name' in body)) throw new HttpError(400, 'invalid_name');
    const updated = await one('UPDATE users SET name = $2 WHERE id = $1 RETURNING id, email, name', [user.id, cleanName(body.name)]);
    return sendJson(res, 200, { user: publicUser(updated) });
  },
});
