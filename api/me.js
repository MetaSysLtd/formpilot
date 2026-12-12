// GET /api/me -> { user|null, entitlement, foundersLeft, hasBilling, paid, admin, store, playSku }. Never 401.
// hasBilling: the user has a Stripe customer, so Manage billing should show (also for comp users).
// paid: what the user pays for underneath any free Pro (the entitlement shows the comp first):
// { plan: 'monthly'|'yearly'|'lifetime', status, until, willBill, store: 'stripe'|'play' } or null.
// willBill is true when a subscription will still charge them, so the app never says "No renewal
// needed" while it does (for Play: auto-renew on and not lifetime).
// store: where the shown entitlement comes from ('comp'|'stripe'|'play'|null).
// playSku: the Google Play product that gives Pro (pro_monthly|pro_yearly|pro_lifetime) or null, for
// the "Manage or cancel in Google Play" link. store and playSku are sent only when signed in.
// admin: the signed-in email is in ADMIN_EMAILS. The app never shows ads to an admin, so no ad
// script runs in a page that holds an admin's session cookie.
// PATCH /api/me { name } -> update the display name.
import { one } from '../lib/server/db.js';
import { isAdminEmail, rowWillBill } from '../lib/server/admin.js';
import { foundersLeft, getEntitlementParts, paidStore, rowIsPro } from '../lib/server/entitlements.js';
import { api, HttpError, readJson, sendJson } from '../lib/server/http.js';
import { getSessionUser, publicUser, requireUser } from '../lib/server/session.js';

export function cleanName(input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'string') throw new HttpError(400, 'invalid_name');
  const name = input.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length > 60) throw new HttpError(400, 'invalid_name');
  return name || null;
}

/** The paid Stripe plan underneath any comp, or null. */
export function paidOf(row, now = new Date()) {
  if (!row || !rowIsPro(row, now) || !['monthly', 'yearly', 'lifetime'].includes(row.plan)) return null;
  const end = row.current_period_end ? new Date(row.current_period_end) : null;
  return {
    plan: row.plan,
    status: row.status || null,
    until: row.plan === 'lifetime' || !end ? null : end.toISOString(),
    willBill: rowWillBill(row, now),
    store: 'stripe',
  };
}

/** The paid Google Play plan (a PlaySummary from lib/server/play.js) as `paid`, or null. */
export function paidOfPlay(play) {
  if (!play || !['monthly', 'yearly', 'lifetime'].includes(play.plan)) return null;
  return {
    plan: play.plan,
    status: play.status || null,
    until: play.plan === 'lifetime' ? null : play.until || null,
    willBill: play.plan !== 'lifetime' && !!play.autoRenewing,
    store: 'play',
  };
}

export default api({
  async GET(req, res) {
    const user = await getSessionUser(req);
    const now = new Date();
    const [parts, left] = await Promise.all([getEntitlementParts(user, now), foundersLeft()]);
    const body = { user: publicUser(user), entitlement: parts.entitlement, foundersLeft: left, hasBilling: !!user?.stripe_customer_id, paid: null, admin: !!user && isAdminEmail(user.email) };
    if (user) {
      const which = paidStore(user, parts.row, now, parts.play);
      body.paid = which === 'play' ? paidOfPlay(parts.play) : which === 'stripe' ? paidOf(parts.row, now) : null;
      body.store = parts.store;
      body.playSku = parts.play?.productId || null;
    }
    return sendJson(res, 200, body);
  },
  async PATCH(req, res) {
    const user = await requireUser(req);
    const body = await readJson(req, 4096);
    if (!('name' in body)) throw new HttpError(400, 'invalid_name');
    const updated = await one('UPDATE users SET name = $2 WHERE id = $1 RETURNING id, email, name', [user.id, cleanName(body.name)]);
    return sendJson(res, 200, { user: publicUser(updated) });
  },
});
