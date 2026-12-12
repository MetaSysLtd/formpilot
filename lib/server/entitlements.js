// Who is Pro, and the Stripe-to-database bookkeeping that decides it.
//
// Rule: pro = comp email (COMP_EMAILS env) OR active comp row (admin page, lib/server/comps.js)
// OR active lifetime row OR subscription status in (trialing, active, past_due) with
// current_period_end > now() OR Pro from Google Play (lib/server/play.js, play_purchases).
// A comp wins for display. Between the two paid stores: a lifetime wins, then a subscription
// that is not set to cancel, then the later end date.
// Rows written in the other Stripe mode (test rows while live keys are set, or the reverse)
// never count, so test purchases made before launch do not carry over.
import { createHmac } from 'node:crypto';
import { activeComp, compActive } from './comps.js';
import { one, query } from './db.js';
import { compEmails, foundersLimit, sessionSecret, stripeConfig } from './env.js';
import { HttpError } from './http.js';
import { cancelPlaySubscriptionsFor, playEntitlementFor } from './play.js';
import { getStripe, idOf } from './stripe.js';

export const PRO_STATUSES = new Set(['trialing', 'active', 'past_due']);
// Subscription statuses that can still bill the customer.
const LIVE_STATUSES = new Set(['trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused']);
const EMPTY = Object.freeze({ pro: false, plan: null, status: null, until: null, cancelAtPeriodEnd: false });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isComp(email) {
  return !!email && compEmails().has(String(email).toLowerCase());
}

/** true = live keys, false = test keys, null = unknown (no key or an unusual one). */
export function stripeMode() {
  const k = stripeConfig().secretKey;
  if (/^(sk|rk)_live_/.test(k)) return true;
  if (/^(sk|rk)_test_/.test(k)) return false;
  return null;
}

/** A row counts only when its Stripe mode matches the keys in use (or either is unknown). */
export function modeOk(row) {
  const m = stripeMode();
  return m === null || !row || row.livemode === null || row.livemode === undefined || row.livemode === m;
}

const MODE_SQL = '($1::boolean IS NULL OR livemode IS NULL OR livemode = $1::boolean)';

export function rowIsPro(row, now = new Date()) {
  if (!row || !modeOk(row)) return false;
  if (row.plan === 'lifetime') return row.status === 'active';
  const end = row.current_period_end ? new Date(row.current_period_end) : null;
  return PRO_STATUSES.has(row.status) && !!end && end > now;
}

/** The Stripe row's own view (5 keys), exactly as before Play existed. */
function stripeView(user, row, now) {
  if (!user || !row || !modeOk(row)) return { ...EMPTY };
  const end = row.current_period_end ? new Date(row.current_period_end) : null;
  return {
    pro: rowIsPro(row, now),
    plan: row.plan || null,
    status: row.status || null,
    until: row.plan === 'lifetime' || !end ? null : end.toISOString(),
    cancelAtPeriodEnd: !!row.cancel_at_period_end,
  };
}

/** Play's view (5 keys) from a PlaySummary (lib/server/play.js). */
const playView = (play) => ({ pro: true, plan: play.plan, status: play.status, until: play.until || null, cancelAtPeriodEnd: !!play.cancelAtPeriodEnd });

/**
 * Which paid store gives Pro: 'stripe' | 'play' | null (comps are not looked at here).
 * A lifetime wins (Stripe first), then the subscription not set to cancel, then the later end.
 */
export function paidStore(user, row, now = new Date(), play = null) {
  if (!user) return null;
  const stripePro = !!row && rowIsPro(row, now);
  const playPro = !!play && !!play.plan;
  if (stripePro && row.plan === 'lifetime') return 'stripe';
  if (playPro && play.plan === 'lifetime') return 'play';
  if (stripePro && !playPro) return 'stripe';
  if (playPro && !stripePro) return 'play';
  if (!stripePro && !playPro) return null;
  const sCancel = !!row.cancel_at_period_end, pCancel = !!play.cancelAtPeriodEnd;
  if (sCancel !== pCancel) return sCancel ? 'play' : 'stripe';
  const sEnd = row.current_period_end ? new Date(row.current_period_end).getTime() : 0;
  const pEnd = play.until ? new Date(play.until).getTime() : 0;
  return pEnd > sEnd ? 'play' : 'stripe';
}

/**
 * Pure: entitlement for a user given their entitlements row (or null), their comp from the
 * comps table (or null) and their Pro from Google Play (a PlaySummary, or null). Always exactly
 * the 5 keys pro, plan, status, until, cancelAtPeriodEnd. Play maps to plan monthly, yearly or
 * lifetime. When neither store gives Pro, the Stripe row's view is returned as before (so
 * "Your Pro subscription has ended" still works).
 */
export function computeEntitlement(user, row, now = new Date(), comp = null, play = null) {
  if (user && isComp(user.email)) return { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false };
  if (user && compActive(comp, now)) {
    return { pro: true, plan: 'comp', status: 'active', until: comp.until ? new Date(comp.until).toISOString() : null, cancelAtPeriodEnd: false };
  }
  if (user && paidStore(user, row, now, play) === 'play') return playView(play);
  return stripeView(user, row, now);
}

export async function getEntitlementRow(userId) {
  return one('SELECT * FROM entitlements WHERE user_id = $1', [userId]);
}

/**
 * Everything that decides a user's Pro, read once: { row, comp, play, entitlement, source, store }.
 * For a COMP_EMAILS user the comps table is not read, and with { paid: false } nothing is read at
 * all (the paid rows only matter for showing what they pay for underneath, as /api/me does).
 */
export async function getEntitlementParts(user, now = new Date(), { paid = true } = {}) {
  if (!user) return { row: null, comp: null, play: null, entitlement: { ...EMPTY }, source: null, store: null };
  if (isComp(user.email)) {
    const [row, play] = paid ? await Promise.all([getEntitlementRow(user.id), playEntitlementFor(user.id, now)]) : [null, null];
    return { row, comp: null, play, entitlement: computeEntitlement(user, row, now), source: 'comp_env', store: 'comp' };
  }
  const [row, comp, play] = await Promise.all([getEntitlementRow(user.id), activeComp(user.email), playEntitlementFor(user.id, now)]);
  return {
    row,
    comp,
    play,
    entitlement: computeEntitlement(user, row, now, comp, play),
    source: entitlementSource(user, row, comp, now, play),
    store: entitlementStore(user, row, comp, now, play),
  };
}

export async function getEntitlement(user) {
  return (await getEntitlementParts(user, new Date(), { paid: false })).entitlement;
}

/**
 * Where a user's Pro comes from: 'comp_env' | 'comp' | 'lifetime' | 'yearly' | 'monthly' | 'trial' | null.
 * Comps come first, like the entitlement itself. trial = a subscription in status trialing.
 * Pro from Google Play counts by its plan (Play has no trials at launch).
 */
export function entitlementSource(user, row, comp, now = new Date(), play = null) {
  if (!user) return null;
  if (isComp(user.email)) return 'comp_env';
  if (compActive(comp, now)) return 'comp';
  const store = paidStore(user, row, now, play);
  if (store === 'play') return play.plan;
  if (store !== 'stripe') return null;
  if (row.plan === 'lifetime') return 'lifetime';
  if (row.status === 'trialing') return 'trial';
  if (row.plan === 'yearly' || row.plan === 'monthly') return row.plan;
  return null;
}

/** The store behind the shown entitlement: 'comp' | 'stripe' | 'play' | null. */
export function entitlementStore(user, row, comp, now = new Date(), play = null) {
  if (!user) return null;
  if (isComp(user.email) || compActive(comp, now)) return 'comp';
  return paidStore(user, row, now, play);
}

export async function requirePro(user) {
  const ent = await getEntitlement(user);
  if (!ent.pro) throw new HttpError(402, 'pro_required');
  return ent;
}

export async function lifetimeCount() {
  const r = await one(`SELECT count(*)::int AS n FROM entitlements WHERE plan = 'lifetime' AND status = 'active' AND ${MODE_SQL}`, [stripeMode()]);
  return r ? r.n : 0;
}

// ---------------------------------------------------------------------------
// Founders seats. A seat is claimed when a lifetime payment completes (never just for opening
// checkout), with a single conditional UPDATE on one counter row, so two webhooks at the same
// moment cannot both take the last seat. Deleting an account does not give its seat back.

const counterName = () => {
  const m = stripeMode();
  return `founders_sold:${m === true ? 'live' : m === false ? 'test' : 'any'}`;
};

async function ensureCounter(name) {
  await query(
    `INSERT INTO counters (name, value)
     SELECT $2, count(*)::int FROM entitlements WHERE plan = 'lifetime' AND status = 'active' AND ${MODE_SQL}
     ON CONFLICT (name) DO NOTHING`,
    [stripeMode(), name],
  );
}

/** Seats sold so far: the counter, or the live rows if a row was added by hand. */
export async function foundersSold() {
  const name = counterName();
  const r = await one(
    `SELECT GREATEST(
       COALESCE((SELECT value FROM counters WHERE name = $2), 0),
       (SELECT count(*)::int FROM entitlements WHERE plan = 'lifetime' AND status = 'active' AND ${MODE_SQL})
     ) AS n`,
    [stripeMode(), name],
  );
  return r ? r.n : 0;
}

/** Seats held by open lifetime checkouts, optionally ignoring one user's own holds. */
export async function foundersHeld(exceptUserId = null) {
  const r = await one(
    `SELECT count(*)::int AS n FROM lifetime_holds WHERE expires_at > now() AND ($1::uuid IS NULL OR user_id <> $1::uuid)`,
    [exceptUserId],
  );
  return r ? r.n : 0;
}

export async function foundersLeft({ exceptUserId = null } = {}) {
  const [sold, held] = await Promise.all([foundersSold(), foundersHeld(exceptUserId)]);
  return Math.max(0, foundersLimit() - sold - held);
}

/** Take one seat. false when sold out. */
export async function claimSeat() {
  const name = counterName();
  await ensureCounter(name);
  const r = await one(
    `UPDATE counters SET value = value + 1
     WHERE name = $2 AND GREATEST(value,
       (SELECT count(*)::int FROM entitlements WHERE plan = 'lifetime' AND status = 'active' AND ${MODE_SQL})) < $3
     RETURNING value`,
    [stripeMode(), name, foundersLimit()],
  );
  return !!r;
}

/** Give one seat back (a refunded or voided lifetime purchase). */
export async function releaseSeat() {
  await query('UPDATE counters SET value = GREATEST(value - 1, 0) WHERE name = $1', [counterName()]);
}

// ---------------------------------------------------------------------------
// Trial ledger: survives account deletion, keyed by an HMAC of the lowercased email.

const trialKey = (email) => createHmac('sha256', sessionSecret()).update(`trial.${String(email || '').trim().toLowerCase()}`).digest('hex');

export async function trialUsed(email) {
  if (!email) return false;
  return !!(await one('SELECT 1 AS x FROM trial_ledger WHERE email_hmac = $1', [trialKey(email)]));
}

export async function markTrialUsed(email) {
  if (!email) return;
  await query('INSERT INTO trial_ledger (email_hmac) VALUES ($1) ON CONFLICT (email_hmac) DO NOTHING', [trialKey(email)]);
}

// ---------------------------------------------------------------------------
// Stripe bookkeeping (used by the webhook).

export function planForPrice(priceId, fallback) {
  const { prices } = stripeConfig();
  if (priceId && priceId === prices.monthly) return 'monthly';
  if (priceId && priceId === prices.yearly) return 'yearly';
  if (priceId && priceId === prices.lifetime) return 'lifetime';
  return fallback === 'monthly' || fallback === 'yearly' ? fallback : null;
}

/** Period end in seconds. Newer API versions keep it on subscription items. */
export function subscriptionPeriodEnd(sub) {
  const candidates = [sub.current_period_end];
  for (const item of sub.items?.data || []) candidates.push(item.current_period_end);
  if (sub.status === 'trialing') candidates.push(sub.trial_end);
  const nums = candidates.filter((n) => Number.isFinite(n) && n > 0);
  return nums.length ? Math.max(...nums) : null;
}

async function findUser({ userId, customerId }) {
  if (userId && UUID_RE.test(userId)) {
    const u = await one('SELECT id, email, stripe_customer_id FROM users WHERE id = $1', [userId]);
    if (u) return u;
  }
  if (customerId) return one('SELECT id, email, stripe_customer_id FROM users WHERE stripe_customer_id = $1', [customerId]);
  return null;
}

async function rememberCustomer(user, customerId) {
  if (customerId && !user.stripe_customer_id) {
    await query('UPDATE users SET stripe_customer_id = $2 WHERE id = $1 AND stripe_customer_id IS NULL', [user.id, customerId]);
  }
}

const boolOrNull = (v) => (typeof v === 'boolean' ? v : null);

/** Only objects FormPilot created: our metadata and one of our prices. Other products on the same
 * Stripe account are never touched. */
function isOurSubscription(sub) {
  return UUID_RE.test(String(sub?.metadata?.user_id || '')) && !!planForPrice(sub.items?.data?.[0]?.price?.id, null);
}

/** Refund a payment in full. Idempotent per payment. Throws on Stripe errors (the webhook retries). */
async function refundPayment(paymentIntentId, reason) {
  const stripe = getStripe();
  if (!paymentIntentId) return { refunded: false };
  if (!stripe?.refunds?.create) {
    console.error(`[formpilot] cannot refund ${paymentIntentId} (${reason}): Stripe is not configured; refund it in the dashboard`);
    return { refunded: false };
  }
  try {
    await stripe.refunds.create(
      { payment_intent: paymentIntentId, metadata: { formpilot_reason: reason } },
      { idempotencyKey: `fp-refund-${paymentIntentId}` },
    );
  } catch (err) {
    if (err?.code === 'charge_already_refunded') return { refunded: true };
    throw err;
  }
  console.warn(`[formpilot] refunded ${paymentIntentId}: ${reason}`);
  return { refunded: true };
}

/** Best effort: refund what the latest invoice of a subscription we are cancelling took. */
async function refundSubscriptionPayment(stripe, sub, reason) {
  try {
    const invId = idOf(sub.latest_invoice);
    if (!invId) return;
    const inv = typeof sub.latest_invoice === 'object' ? sub.latest_invoice : await stripe.invoices?.retrieve?.(invId);
    if (!inv || !(inv.amount_paid > 0)) return;
    const pi = idOf(inv.payment_intent), ch = idOf(inv.charge);
    if (!pi && !ch) {
      console.error(`[formpilot] cancelled subscription ${sub.id} (${reason}); refund invoice ${invId} by hand in the Stripe dashboard`);
      return;
    }
    await stripe.refunds.create(pi ? { payment_intent: pi, metadata: { formpilot_reason: reason } } : { charge: ch, metadata: { formpilot_reason: reason } }, { idempotencyKey: `fp-refund-${pi || ch}` });
  } catch (err) {
    if (err?.code === 'charge_already_refunded') return;
    console.error(`[formpilot] could not refund the payment of subscription ${sub.id} (${reason}); refund it by hand:`, err?.message || err);
  }
}

/** Cancel a subscription now (and refund its payment). Throws if the cancel fails, so Stripe retries. */
async function cancelUnwanted(sub, reason) {
  const stripe = getStripe();
  if (!stripe) return;
  try {
    await stripe.subscriptions.cancel(sub.id);
  } catch (err) {
    if (err?.code !== 'resource_missing' && !/canceled/i.test(String(err?.message))) throw err;
  }
  console.warn(`[formpilot] cancelled subscription ${sub.id}: ${reason}`);
  await refundSubscriptionPayment(stripe, sub, reason);
}

const createdMs = (sub) => (Number.isFinite(sub?.created) ? sub.created * 1000 : null);

/** Write a subscription's current state into the user's entitlements row. */
export async function applySubscription(sub, userIdHint = null, { livemode = null } = {}) {
  const customerId = idOf(sub.customer);
  const user = await findUser({ userId: sub.metadata?.user_id || userIdHint, customerId });
  if (!user) {
    // The account was deleted (for example while a checkout page was still open). Nobody can
    // reach the billing portal for this subscription any more, so stop it instead of billing forever.
    if (isOurSubscription(sub) && LIVE_STATUSES.has(sub.status) && !sub.cancel_at_period_end) {
      await cancelUnwanted(sub, 'account no longer exists');
      return { applied: false, reason: 'no_user', canceled: true };
    }
    console.warn(`[formpilot] subscription ${sub.id} has no matching user; ignored`);
    return { applied: false, reason: 'no_user' };
  }
  await rememberCustomer(user, customerId);
  if (sub.trial_start || sub.trial_end || sub.status === 'trialing') {
    await query('UPDATE users SET had_trial = true WHERE id = $1', [user.id]);
    await markTrialUsed(user.email);
  }

  const existing = await getEntitlementRow(user.id);
  const incomingLive = LIVE_STATUSES.has(sub.status) && !sub.cancel_at_period_end;
  if (existing?.plan === 'lifetime' && existing.status === 'active' && modeOk(existing)) {
    // A subscription started after lifetime was granted (an old checkout page paid later) would
    // bill a lifetime member: stop it. The one that was running before lifetime ends at period end.
    const c = createdMs(sub);
    if (incomingLive && c && c > new Date(existing.updated_at).getTime()) {
      await cancelUnwanted(sub, 'already has founders lifetime');
      return { applied: false, reason: 'lifetime', canceled: true };
    }
    return { applied: false, reason: 'lifetime' };
  }
  const end = subscriptionPeriodEnd(sub);
  const incoming = {
    plan: planForPrice(sub.items?.data?.[0]?.price?.id, sub.metadata?.plan) || existing?.plan || null,
    status: sub.status,
    current_period_end: end ? new Date(end * 1000) : null,
    livemode: boolOrNull(livemode),
  };
  if (existing?.stripe_subscription_id && existing.stripe_subscription_id !== sub.id && rowIsPro(existing)) {
    // A late event about an old subscription must not override a newer, live one.
    if (!rowIsPro(incoming)) return { applied: false, reason: 'stale' };
    // Two live subscriptions (two checkout pages paid): keep the older one, cancel the newer.
    const stripe = getStripe();
    let other = null;
    try {
      other = stripe ? await stripe.subscriptions.retrieve(existing.stripe_subscription_id) : null;
    } catch (err) {
      if (err?.code !== 'resource_missing') throw err;
    }
    if (other && LIVE_STATUSES.has(other.status)) {
      const a = createdMs(sub), b = createdMs(other);
      const incomingIsNewer = a === null || b === null || a > b || (a === b && String(sub.id) > String(other.id));
      if (incomingIsNewer) {
        await cancelUnwanted(sub, 'a second subscription for the same account');
        return { applied: false, reason: 'duplicate', canceled: true };
      }
      await cancelUnwanted(other, 'a second subscription for the same account');
    }
  }
  await query(
    `INSERT INTO entitlements (user_id, plan, status, current_period_end, stripe_subscription_id, stripe_payment_intent_id, cancel_at_period_end, livemode, updated_at)
     VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, now())
     ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, status = EXCLUDED.status,
       current_period_end = EXCLUDED.current_period_end, stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       stripe_payment_intent_id = NULL, cancel_at_period_end = EXCLUDED.cancel_at_period_end,
       livemode = COALESCE(EXCLUDED.livemode, entitlements.livemode), updated_at = now()`,
    [user.id, incoming.plan, incoming.status, incoming.current_period_end, sub.id, !!(sub.cancel_at_period_end || sub.cancel_at), incoming.livemode],
  );
  return { applied: true, userId: user.id };
}

/**
 * Grant founders lifetime for a completed payment. Safe to run again for the same payment.
 * Refunds instead of granting when: the account is gone, the user already has lifetime from
 * another payment, or the founders seats are sold out. A running subscription is set to end at
 * period end first; if Stripe refuses, this throws so the webhook answers 500 and Stripe retries.
 */
export async function grantLifetime(userId, { paymentIntentId = null, customerId = null, sessionId = null, livemode = null } = {}) {
  if (sessionId) await query('DELETE FROM lifetime_holds WHERE session_id = $1', [sessionId]);
  const user = await findUser({ userId, customerId });
  if (!user) {
    console.warn('[formpilot] lifetime purchase has no matching user; refunding');
    await refundPayment(paymentIntentId, 'account no longer exists');
    return { applied: false, reason: 'no_user' };
  }
  await rememberCustomer(user, customerId);
  const existing = await getEntitlementRow(user.id);
  if (existing?.plan === 'lifetime' && existing.status === 'active' && modeOk(existing)) {
    if (!paymentIntentId || !existing.stripe_payment_intent_id || existing.stripe_payment_intent_id === paymentIntentId) {
      return { applied: true, userId: user.id, already: true };
    }
    await refundPayment(paymentIntentId, 'already has founders lifetime');
    return { applied: false, reason: 'duplicate' };
  }

  const sale = paymentIntentId ? await one('SELECT status FROM lifetime_sales WHERE payment_intent_id = $1', [paymentIntentId]) : null;
  if (sale?.status === 'refused' || sale?.status === 'refunded') return { applied: false, reason: 'sold_out' };
  if (!sale) {
    if (!(await claimSeat())) {
      if (paymentIntentId) {
        await query(`INSERT INTO lifetime_sales (payment_intent_id, user_id, status) VALUES ($1, $2, 'refused') ON CONFLICT (payment_intent_id) DO NOTHING`, [paymentIntentId, user.id]);
      }
      await refundPayment(paymentIntentId, 'founders seats sold out');
      return { applied: false, reason: 'sold_out' };
    }
    if (paymentIntentId) {
      const ins = await one(
        `INSERT INTO lifetime_sales (payment_intent_id, user_id, status) VALUES ($1, $2, 'active') ON CONFLICT (payment_intent_id) DO NOTHING RETURNING payment_intent_id`,
        [paymentIntentId, user.id],
      );
      if (!ins) await releaseSeat(); // the same payment was handled at the same moment
    }
  }

  if (existing?.stripe_subscription_id && existing.plan !== 'lifetime' && rowIsPro(existing) && !existing.cancel_at_period_end) {
    const stripe = getStripe();
    if (stripe) {
      try {
        await stripe.subscriptions.update(existing.stripe_subscription_id, { cancel_at_period_end: true });
      } catch (err) {
        if (err?.code !== 'resource_missing') {
          console.error(`[formpilot] could not stop subscription ${existing.stripe_subscription_id} after lifetime purchase:`, err?.message || err);
          throw err;
        }
      }
    }
  }
  await query(
    `INSERT INTO entitlements (user_id, plan, status, current_period_end, stripe_subscription_id, stripe_payment_intent_id, cancel_at_period_end, livemode, updated_at)
     VALUES ($1, 'lifetime', 'active', NULL, NULL, $2, false, $3, now())
     ON CONFLICT (user_id) DO UPDATE SET plan = 'lifetime', status = 'active', current_period_end = NULL,
       stripe_subscription_id = NULL, stripe_payment_intent_id = EXCLUDED.stripe_payment_intent_id,
       cancel_at_period_end = false, livemode = COALESCE(EXCLUDED.livemode, entitlements.livemode), updated_at = now()`,
    [user.id, paymentIntentId, boolOrNull(livemode)],
  );
  // A Google Play subscription would keep billing a lifetime member: turn its auto-renew off
  // (best effort, never throws; Pro from it simply ends at its paid-up date).
  await cancelPlaySubscriptionsFor(user.id);
  return { applied: true, userId: user.id };
}

/** The lifetime row a payment belongs to: by payment intent, or by the buyer when the row has none. */
async function lifetimeRowFor(pi, metadata, customerId) {
  let row = pi ? await one(`SELECT user_id, status, stripe_payment_intent_id FROM entitlements WHERE plan = 'lifetime' AND stripe_payment_intent_id = $1`, [pi]) : null;
  if (!row && metadata?.plan === 'lifetime') {
    const user = await findUser({ userId: metadata.user_id, customerId });
    if (user) {
      const r = await one(`SELECT user_id, status, stripe_payment_intent_id FROM entitlements WHERE plan = 'lifetime' AND user_id = $1`, [user.id]);
      // Never revoke lifetime bought with a different payment (a refunded duplicate, say).
      if (r && (!r.stripe_payment_intent_id || !pi || r.stripe_payment_intent_id === pi)) row = r;
    }
  }
  return row;
}

async function markSale(pi, status) {
  if (!pi) return;
  const prev = await one(`UPDATE lifetime_sales SET status = $2 WHERE payment_intent_id = $1 AND status = 'active' RETURNING payment_intent_id`, [pi, status]);
  if (prev) await releaseSeat();
}

/** After lifetime ends, a subscription the user still pays for takes over again. */
async function restoreSubscription(userId) {
  const stripe = getStripe();
  const u = await one('SELECT id, stripe_customer_id FROM users WHERE id = $1', [userId]);
  if (!stripe || !u?.stripe_customer_id) return;
  let list;
  try {
    list = await stripe.subscriptions.list({ customer: u.stripe_customer_id, status: 'all', limit: 20 });
  } catch (err) {
    if (err?.code === 'resource_missing') return;
    throw err;
  }
  const live = (list?.data || []).filter((sub) => PRO_STATUSES.has(sub.status)).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  if (live) await applySubscription(live, userId);
}

/** Full refund of a lifetime charge removes lifetime. Partial refunds keep it. */
export async function refundLifetime(charge) {
  if (!charge.refunded) return { applied: false, reason: 'partial' };
  const pi = idOf(charge.payment_intent);
  await markSale(pi, 'refunded');
  const row = await lifetimeRowFor(pi, charge.metadata, idOf(charge.customer));
  if (!row) return { applied: false, reason: 'not_lifetime' };
  await query(`UPDATE entitlements SET status = 'refunded', updated_at = now() WHERE user_id = $1`, [row.user_id]);
  await restoreSubscription(row.user_id);
  return { applied: true, userId: row.user_id };
}

/** A chargeback on a lifetime payment: Pro stops while it is open; it comes back if we win. */
export async function disputeLifetime(dispute, closed) {
  const pi = idOf(dispute.payment_intent);
  if (!pi) return { applied: false, reason: 'no_payment_intent' };
  const row = await lifetimeRowFor(pi, dispute.metadata, null);
  if (!closed) {
    if (!row) return { applied: false, reason: 'not_lifetime' };
    await query(`UPDATE entitlements SET status = 'disputed', updated_at = now() WHERE user_id = $1 AND status = 'active'`, [row.user_id]);
    return { applied: true, userId: row.user_id };
  }
  if (dispute.status === 'won' || dispute.status === 'warning_closed') {
    if (row) await query(`UPDATE entitlements SET status = 'active', updated_at = now() WHERE user_id = $1 AND status = 'disputed'`, [row.user_id]);
    return { applied: !!row, reason: 'won' };
  }
  if (dispute.status === 'lost') {
    await markSale(pi, 'refunded');
    if (!row) return { applied: false, reason: 'not_lifetime' };
    await query(`UPDATE entitlements SET status = 'refunded', updated_at = now() WHERE user_id = $1 AND status IN ('active', 'disputed')`, [row.user_id]);
    await restoreSubscription(row.user_id);
    return { applied: true, userId: row.user_id };
  }
  return { applied: false, reason: 'open' };
}

async function freshSubscription(stripe, idOrObj) {
  const id = idOf(idOrObj);
  if (!id) return null;
  try {
    return await stripe.subscriptions.retrieve(id);
  } catch (err) {
    if (err?.code === 'resource_missing') return typeof idOrObj === 'object' ? idOrObj : null;
    throw err;
  }
}

/** Route one verified Stripe event. Throws to make Stripe retry. Every branch is safe to repeat. */
export async function handleStripeEvent(event) {
  const stripe = getStripe();
  const obj = event.data?.object || {};
  const livemode = boolOrNull(event.livemode);
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const userId = obj.client_reference_id || obj.metadata?.user_id || null;
      const customerId = idOf(obj.customer);
      if (obj.mode === 'subscription' && obj.subscription) {
        const sub = await freshSubscription(stripe, obj.subscription);
        return sub ? applySubscription(sub, userId, { livemode }) : { applied: false };
      }
      if (obj.mode === 'payment' && obj.metadata?.plan === 'lifetime') {
        if (obj.payment_status !== 'paid' && obj.payment_status !== 'no_payment_required') {
          return { applied: false, reason: 'unpaid' };
        }
        return grantLifetime(userId, { paymentIntentId: idOf(obj.payment_intent), customerId, sessionId: obj.id || null, livemode });
      }
      return { applied: false, reason: 'ignored' };
    }
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed':
      if (obj.id) await query('DELETE FROM lifetime_holds WHERE session_id = $1', [obj.id]);
      return { applied: true, reason: 'hold_released' };
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      // Re-read the subscription: events can arrive out of order.
      const sub = (await freshSubscription(stripe, obj)) || obj;
      return applySubscription(sub, null, { livemode });
    }
    case 'invoice.payment_failed': {
      const subId = idOf(obj.subscription) || idOf(obj.parent?.subscription_details?.subscription);
      if (!subId) return { applied: false, reason: 'no_subscription' };
      const sub = await freshSubscription(stripe, subId);
      return sub ? applySubscription(sub, null, { livemode }) : { applied: false };
    }
    case 'charge.refunded':
      return refundLifetime(obj);
    case 'charge.dispute.created':
      return disputeLifetime(obj, false);
    case 'charge.dispute.closed':
      return disputeLifetime(obj, true);
    default:
      return { applied: false, reason: 'unhandled' };
  }
}
