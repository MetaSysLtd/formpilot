// DELETE /api/account -> cancels any live Stripe subscription now, closes open Checkout pages,
// turns off renewal of Google Play subscriptions (best effort, never blocks the deletion), deletes
// every row the server holds for the user (support messages and AI reports included), and clears
// the cookie.
// Kept after deletion: an HMAC of the email in trial_ledger (if a trial was used), so a new
// account with the same email does not get a second free trial; the founders seat count; and,
// with no link to any account (user_id set to NULL), the AI usage counters (no message text, they
// keep the day's AI spend right) and Google Play purchase records (so a Play purchase can be
// restored into a new account). The day's AI request counts are also kept for up to 2 days under an
// HMAC of the email (lib/server/ai/usage.js carryOver), so deleting and signing up again with the
// same email does not reset the daily AI caps.
import { carryOver } from '../lib/server/ai/usage.js';
import { query } from '../lib/server/db.js';
import { markTrialUsed } from '../lib/server/entitlements.js';
import { api, HttpError, sendJson } from '../lib/server/http.js';
import { clearSessionCookie, requireUser } from '../lib/server/session.js';
import { expireOpenSessions, getStripe, idOf } from '../lib/server/stripe.js';

const LIVE = new Set(['trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused']);
const gone = (err) => err?.code === 'resource_missing';
const alreadyCanceled = (err) => gone(err) || /canceled/i.test(String(err?.message));

/** Turn off auto-renew of the user's Google Play subscriptions. Best effort: never throws. */
async function cancelPlay(user) {
  try {
    const play = await import('../lib/server/play.js');
    if (typeof play.cancelPlaySubscriptionsFor !== 'function') return;
    const r = await play.cancelPlaySubscriptionsFor(user.id);
    if (r && r.failed) console.error(`[formpilot] could not stop ${r.failed} Google Play subscription(s) before account deletion`);
  } catch (err) {
    if (err?.code === 'ERR_MODULE_NOT_FOUND' && String(err.message || '').includes('play.js')) return;
    console.error('[formpilot] could not stop Google Play subscriptions before account deletion:', err?.message || err);
  }
}

async function cancelSubscriptions(user) {
  const ids = new Set();
  const row = (await query('SELECT stripe_subscription_id FROM entitlements WHERE user_id = $1', [user.id])).rows[0];
  if (row?.stripe_subscription_id) ids.add(row.stripe_subscription_id);
  if (!user.stripe_customer_id && ids.size === 0) return;

  const stripe = getStripe();
  if (!stripe) {
    if (ids.size) throw new HttpError(503, 'payments_not_configured');
    return;
  }
  try {
    if (user.stripe_customer_id) {
      try {
        const list = await stripe.subscriptions.list({ customer: user.stripe_customer_id, status: 'all', limit: 100 });
        for (const sub of list.data || []) if (LIVE.has(sub.status)) ids.add(sub.id);
      } catch (err) {
        // The customer no longer exists (deleted in Stripe, or a test-mode id under live keys):
        // it has nothing left to cancel. Still try the stored subscription id below.
        if (!gone(err)) throw err;
      }
    }
    for (const id of ids) {
      try {
        await stripe.subscriptions.cancel(idOf(id));
      } catch (err) {
        // Already canceled or gone is fine; anything else stops the deletion.
        if (!alreadyCanceled(err)) throw err;
      }
    }
  } catch (err) {
    console.error('[formpilot] could not cancel subscription before account deletion:', err?.message || err);
    throw new HttpError(502, 'billing_cancel_failed');
  }
  // An open Checkout page paid after deletion would bill an account that no longer exists.
  if (user.stripe_customer_id) await expireOpenSessions(stripe, user.stripe_customer_id);
}

export default api({
  async DELETE(req, res) {
    const user = await requireUser(req);
    await cancelSubscriptions(user);
    await cancelPlay(user);
    if (user.had_trial) await markTrialUsed(user.email);
    // Support messages go too: by account, and signed-out ones typed with the same email (those
    // are unverified, but deleting more is the safe side). Free Pro gifts in the comps table stay:
    // they are the owner's list, keyed by email. Admin audit rows stay (see privacy.html).
    await query('DELETE FROM support_tickets WHERE user_id = $1 OR email = $2', [user.id, user.email]);
    // AI reports hold reply text and maybe the user's message: they go too. ai_usage and
    // play_purchases keep their rows with user_id NULL (ON DELETE SET NULL).
    await query('DELETE FROM ai_reports WHERE user_id = $1', [user.id]);
    await carryOver(user.id, user.email);
    // sync_state and entitlements go with the user (ON DELETE CASCADE).
    await query('DELETE FROM users WHERE id = $1', [user.id]);
    await query('DELETE FROM login_tokens WHERE email = $1', [user.email]);
    await query('DELETE FROM lifetime_holds WHERE user_id = $1', [user.id]);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  },
});
