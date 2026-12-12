// POST /api/billing/checkout { plan: 'monthly'|'yearly'|'lifetime' } -> { url } of a Stripe Checkout page.
// Served by api/billing/[action].js (moved from api/checkout.js; /api/checkout is rewritten here).
import { one, query } from '../db.js';
import { foundersLeft, getEntitlement, trialUsed } from '../entitlements.js';
import { appUrl, stripeConfig } from '../env.js';
import { api, HttpError, readJson, sendJson } from '../http.js';
import { requireUser } from '../session.js';
import { expireOpenSessions, getStripe, stripeFailure } from '../stripe.js';

const PLANS = new Set(['monthly', 'yearly', 'lifetime']);
export const TRIAL_DAYS = 7;
// Founders lifetime pages expire after 31 minutes (Stripe's minimum is 30), and hold a seat until then.
export const LIFETIME_SESSION_MINUTES = 31;

/** Reuse the user's Stripe customer or create one (idempotent per user). */
export async function ensureCustomer(stripe, user, { forceNew = false } = {}) {
  if (user.stripe_customer_id && !forceNew) return user.stripe_customer_id;
  const customer = await stripe.customers.create(
    { email: user.email, name: user.name || undefined, metadata: { user_id: user.id } },
    { idempotencyKey: `fp-customer-${user.id}${forceNew ? `-${Date.now()}` : ''}` },
  );
  const saved = await one(
    forceNew
      ? 'UPDATE users SET stripe_customer_id = $2 WHERE id = $1 RETURNING stripe_customer_id'
      : 'UPDATE users SET stripe_customer_id = $2 WHERE id = $1 AND stripe_customer_id IS NULL RETURNING stripe_customer_id',
    [user.id, customer.id],
  );
  if (saved) return saved.stripe_customer_id;
  const row = await one('SELECT stripe_customer_id FROM users WHERE id = $1', [user.id]);
  return row?.stripe_customer_id || customer.id;
}

const missingCustomer = (err) => err?.code === 'resource_missing' && /customer/i.test(String(err?.param || err?.message || ''));

export default api({
  async POST(req, res) {
    const user = await requireUser(req);
    const body = await readJson(req, 4096);
    const plan = body.plan;
    if (!PLANS.has(plan)) throw new HttpError(400, 'invalid_plan');

    const stripe = getStripe();
    const price = stripeConfig().prices[plan];
    if (!stripe || !price) throw new HttpError(503, 'payments_not_configured');

    const ent = await getEntitlement(user);
    if (ent.pro && (ent.plan === 'lifetime' || ent.plan === 'comp')) throw new HttpError(409, 'already_pro');
    if (ent.pro && plan !== 'lifetime') throw new HttpError(409, 'already_subscribed');
    // The user's own earlier lifetime page is closed below, so it does not count against them.
    if (plan === 'lifetime' && (await foundersLeft({ exceptUserId: user.id })) <= 0) throw new HttpError(409, 'founders_sold_out');

    const base = appUrl();
    const metadata = { user_id: user.id, plan };
    const params = {
      mode: plan === 'lifetime' ? 'payment' : 'subscription',
      line_items: [{ price, quantity: 1 }],
      client_reference_id: user.id,
      allow_promotion_codes: true,
      success_url: `${base}/#/account?checkout=success`,
      cancel_url: `${base}/#/pro`,
      metadata,
    };
    if (plan === 'lifetime') {
      params.payment_intent_data = { metadata };
      // a receipt in the billing portal and by email (the portal lists invoices only)
      params.invoice_creation = { enabled: true, invoice_data: { metadata } };
      params.expires_at = Math.floor(Date.now() / 1000) + LIFETIME_SESSION_MINUTES * 60;
    } else {
      params.subscription_data = { metadata };
      // one trial per person: the ledger survives deleting and re-creating the account
      if (!user.had_trial && !(await trialUsed(user.email))) params.subscription_data.trial_period_days = TRIAL_DAYS;
    }

    let session;
    try {
      params.customer = await ensureCustomer(stripe, user);
      await query('DELETE FROM lifetime_holds WHERE user_id = $1', [user.id]);
      await expireOpenSessions(stripe, params.customer);
      try {
        session = await stripe.checkout.sessions.create(params);
      } catch (err) {
        if (!missingCustomer(err)) throw err;
        // The stored customer was deleted in Stripe: make a fresh one and retry once.
        params.customer = await ensureCustomer(stripe, user, { forceNew: true });
        session = await stripe.checkout.sessions.create(params);
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw stripeFailure(err, 'checkout');
    }
    if (!session?.url) throw new HttpError(502, 'payments_error');
    if (plan === 'lifetime' && session.id) {
      await query(
        `INSERT INTO lifetime_holds (session_id, user_id, expires_at) VALUES ($1, $2, to_timestamp($3))
         ON CONFLICT (session_id) DO NOTHING`,
        [session.id, user.id, params.expires_at],
      );
    }
    return sendJson(res, 200, { url: session.url });
  },
});
