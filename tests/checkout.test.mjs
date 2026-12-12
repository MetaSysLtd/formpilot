import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, makePro, PRICES, query, setup, signIn } from './helpers.mjs';

// /api/checkout and /api/portal now live in the billing router (api/billing/[action].js).
const billing = (await import('../api/billing/[action].js')).default;
const portal = (req, res) => { req.url = '/api/billing/portal'; return billing(req, res); };

let stripe;
const buy = (cookie, plan) => call(billing, { method: 'POST', url: '/api/billing/checkout', cookie, body: { plan } });
const sessionCalls = () => stripe.calls.filter((c) => c.name === 'checkout.sessions.create').map((c) => c.args[0]);

describe('POST /api/checkout', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('requires sign-in and a valid plan', async () => {
    assert.equal((await buy(undefined, 'monthly')).status, 401);
    const { cookie } = await signIn();
    for (const plan of ['weekly', '', undefined, 'comp']) {
      const r = await buy(cookie, plan);
      assert.equal(r.status, 400);
      assert.equal(r.body.error, 'invalid_plan');
    }
  });

  test('503 when Stripe is not configured', async () => {
    const { setStripe } = await import('../lib/server/stripe.js');
    const { cookie } = await signIn();
    delete process.env.STRIPE_PRICE_YEARLY;
    let r = await buy(cookie, 'yearly');
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'payments_not_configured');
    setStripe(null);
    r = await buy(cookie, 'monthly');
    assert.equal(r.status, 503);
  });

  test('subscription checkout: creates and reuses the customer, 7-day trial only for the first time', async () => {
    const { cookie, userId } = await signIn('buyer@example.com');
    const r = await buy(cookie, 'yearly');
    assert.equal(r.status, 200);
    assert.match(r.body.url, /^https:\/\/checkout\.stripe\.test\//);
    const p = sessionCalls()[0];
    assert.equal(p.mode, 'subscription');
    assert.deepEqual(p.line_items, [{ price: PRICES.yearly, quantity: 1 }]);
    assert.equal(p.client_reference_id, userId);
    assert.equal(p.allow_promotion_codes, true);
    assert.equal(p.success_url, `${APP}/#/account?checkout=success`);
    assert.equal(p.cancel_url, `${APP}/#/pro`);
    assert.equal(p.subscription_data.trial_period_days, 7);
    assert.equal(p.subscription_data.metadata.user_id, userId);
    const customer = (await query('SELECT stripe_customer_id FROM users WHERE id = $1', [userId])).rows[0].stripe_customer_id;
    assert.equal(p.customer, customer);
    assert.ok(customer);
    const createCall = stripe.calls.find((c) => c.name === 'customers.create');
    assert.equal(createCall.args[1].idempotencyKey, `fp-customer-${userId}`);

    // Opening checkout again reuses the customer.
    await buy(cookie, 'monthly');
    assert.equal(stripe.calls.filter((c) => c.name === 'customers.create').length, 1);
    assert.equal(sessionCalls()[1].customer, customer);
    assert.equal(sessionCalls()[1].subscription_data.trial_period_days, 7);

    // After a trial was used, no more trials.
    await query('UPDATE users SET had_trial = true WHERE id = $1', [userId]);
    await buy(cookie, 'monthly');
    assert.equal(sessionCalls()[2].subscription_data.trial_period_days, undefined);
    assert.equal(sessionCalls()[2].line_items[0].price, PRICES.monthly);
  });

  test('lifetime uses payment mode and is refused once founders are sold out', async () => {
    await setup({ FOUNDERS_LIMIT: '2' });
    const { setStripe } = await import('../lib/server/stripe.js');
    const { fakeStripe } = await import('./helpers.mjs');
    stripe = fakeStripe();
    setStripe(stripe);

    const buyer = await signIn('founder@example.com');
    let r = await buy(buyer.cookie, 'lifetime');
    assert.equal(r.status, 200);
    const p = sessionCalls()[0];
    assert.equal(p.mode, 'payment');
    assert.equal(p.subscription_data, undefined);
    assert.equal(p.payment_intent_data.metadata.plan, 'lifetime');
    assert.equal(p.metadata.user_id, buyer.userId);

    const x = await signIn('x@example.com');
    const y = await signIn('y@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status) VALUES ($1, 'lifetime', 'active'), ($2, 'lifetime', 'active')`, [x.userId, y.userId]);
    r = await buy(buyer.cookie, 'lifetime');
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'founders_sold_out');
    // Subscriptions are still on sale.
    assert.equal((await buy(buyer.cookie, 'monthly')).status, 200);
  });

  test('already Pro users are sent to the portal instead', async () => {
    const sub = await signIn('subbed@example.com');
    await makePro(sub.userId, { plan: 'monthly' });
    let r = await buy(sub.cookie, 'yearly');
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'already_subscribed');
    // Upgrading a subscription to lifetime is allowed.
    assert.equal((await buy(sub.cookie, 'lifetime')).status, 200);

    const life = await signIn('life@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status) VALUES ($1, 'lifetime', 'active')`, [life.userId]);
    r = await buy(life.cookie, 'lifetime');
    assert.equal(r.body.error, 'already_pro');

    await setup({ COMP_EMAILS: 'comp@example.com' });
    const comp = await signIn('comp@example.com');
    r = await buy(comp.cookie, 'monthly');
    assert.equal(r.body.error, 'already_pro');
  });

  test('recreates the customer when the stored one was deleted in Stripe', async () => {
    const { cookie, userId } = await signIn('gone@example.com');
    await query(`UPDATE users SET stripe_customer_id = 'cus_deleted' WHERE id = $1`, [userId]);
    const original = stripe.checkout.sessions.create;
    let first = true;
    stripe.checkout.sessions.create = async (params) => {
      if (first && params.customer === 'cus_deleted') {
        first = false;
        throw Object.assign(new Error('No such customer'), { code: 'resource_missing', param: 'customer' });
      }
      return original(params);
    };
    const r = await buy(cookie, 'monthly');
    assert.equal(r.status, 200);
    const row = (await query('SELECT stripe_customer_id FROM users WHERE id = $1', [userId])).rows[0];
    assert.notEqual(row.stripe_customer_id, 'cus_deleted');
  });

  test('Stripe failures become 502 payments_error', async () => {
    const { cookie } = await signIn('err@example.com');
    stripe.failNext = Object.assign(new Error('boom'), { type: 'StripeAPIError' });
    const r = await buy(cookie, 'monthly');
    assert.equal(r.status, 502);
    assert.equal(r.body.error, 'payments_error');
  });
});

describe('POST /api/portal', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('needs sign-in and a billing account, then returns the portal url', async () => {
    assert.equal((await call(portal, { method: 'POST' })).status, 401);
    const { cookie, userId } = await signIn('portal@example.com');
    let r = await call(portal, { method: 'POST', cookie });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'no_billing_account');
    await query(`UPDATE users SET stripe_customer_id = 'cus_portal' WHERE id = $1`, [userId]);
    r = await call(portal, { method: 'POST', cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.url, 'https://billing.stripe.test/session');
    const p = stripe.calls.find((c) => c.name === 'billingPortal.sessions.create').args[0];
    assert.deepEqual(p, { customer: 'cus_portal', return_url: `${APP}/#/account` });
  });
});
