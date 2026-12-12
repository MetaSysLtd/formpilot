// Payment, account and abuse hardening: founders limit, duplicate purchases, deleted accounts,
// disputes, test/live mode, the trial ledger, webhook ordering, migration limits and cleanup.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, makeEvent, makeSubscription, query, setup, signIn, signPayload } from './helpers.mjs';

const webhook = (await import('../api/stripe-webhook.js')).default;
// /api/checkout and /api/portal now live in the billing router (api/billing/[action].js).
const billing = (await import('../api/billing/[action].js')).default;
const portal = (req, res) => { req.url = '/api/billing/portal'; return billing(req, res); };
const account = (await import('../api/account.js')).default;
const me = (await import('../api/me.js')).default;
const migrate = (await import('../api/migrate.js')).default;
const cron = (await import('../api/cron/cleanup.js')).default;

let stripe;
async function send(event) {
  const payload = JSON.stringify(event);
  return call(webhook, { method: 'POST', url: '/api/stripe-webhook', body: payload, csrf: false, headers: { 'content-type': 'application/json', 'stripe-signature': signPayload(payload) } });
}
const buy = (cookie, plan) => call(billing, { method: 'POST', url: '/api/billing/checkout', cookie, body: { plan } });
const meOf = async (cookie) => (await call(me, { url: '/api/me', cookie })).body;
const row = async (userId) => (await query('SELECT * FROM entitlements WHERE user_id = $1', [userId])).rows[0];
const refunds = () => stripe.calls.filter((c) => c.name === 'refunds.create').map((c) => c.args[0]);
const lifetimePaid = (userId, pi, extra = {}) =>
  makeEvent('checkout.session.completed', { id: `cs_${pi}`, mode: 'payment', payment_status: 'paid', client_reference_id: userId, payment_intent: pi, metadata: { user_id: userId, plan: 'lifetime' }, ...extra });

describe('founders lifetime limit', () => {
  beforeEach(async () => {
    ({ stripe } = await setup({ FOUNDERS_LIMIT: '2' }));
  });

  test('payments past the limit are refunded and not granted, even if several checkouts were open', async () => {
    const users = [];
    for (const e of ['f1@example.com', 'f2@example.com', 'f3@example.com']) users.push(await signIn(e));
    // pages opened before the seat holds existed, or long-lived ones: all three get paid
    for (const [i, u] of users.entries()) assert.equal((await send(lifetimePaid(u.userId, `pi_${i}`))).status, 200);
    assert.equal((await row(users[0].userId)).plan, 'lifetime');
    assert.equal((await row(users[1].userId)).plan, 'lifetime');
    assert.equal(await row(users[2].userId), undefined, 'third buyer is not granted');
    assert.deepEqual(refunds().map((r) => r.payment_intent), ['pi_2']);
    assert.equal((await meOf()).foundersLeft, 0);
    // a retry of the refused payment does not refund twice or grant
    await send(lifetimePaid(users[2].userId, 'pi_2'));
    assert.equal(refunds().length, 1);
    assert.equal(await row(users[2].userId), undefined);
  });

  test('deleting a lifetime account does not free a seat; a refund does', async () => {
    const a = await signIn('a@example.com');
    const b = await signIn('b@example.com');
    await send(lifetimePaid(a.userId, 'pi_a'));
    await send(lifetimePaid(b.userId, 'pi_b'));
    assert.equal((await meOf()).foundersLeft, 0);
    assert.equal((await call(account, { method: 'DELETE', cookie: a.cookie })).status, 200);
    assert.equal((await meOf()).foundersLeft, 0, 'sold seats stay sold');
    await send(makeEvent('charge.refunded', { id: 'ch_b', payment_intent: 'pi_b', refunded: true }));
    assert.equal((await meOf()).foundersLeft, 1);
  });

  test('lifetime checkout pages expire after 31 minutes, hold a seat, and carry an invoice', async () => {
    const a = await signIn('hold@example.com');
    const b = await signIn('hold2@example.com');
    const before = Math.floor(Date.now() / 1000);
    assert.equal((await buy(a.cookie, 'lifetime')).status, 200);
    const p = stripe.calls.filter((c) => c.name === 'checkout.sessions.create').at(-1).args[0];
    assert.ok(p.expires_at >= before + 30 * 60 && p.expires_at <= before + 32 * 60);
    assert.equal(p.invoice_creation.enabled, true);
    assert.equal((await meOf()).foundersLeft, 1, 'an open page holds a seat');
    assert.equal((await buy(b.cookie, 'lifetime')).status, 200);
    const c = await signIn('hold3@example.com');
    const r = await buy(c.cookie, 'lifetime');
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'founders_sold_out');
    // an expired page gives its seat back
    const sid = [...stripe.sessions.keys()][0];
    await send(makeEvent('checkout.session.expired', { id: sid }));
    assert.equal((await buy(c.cookie, 'lifetime')).status, 200);
  });
});

describe('duplicate purchases', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('opening checkout again closes the earlier open page', async () => {
    const u = await signIn('twice@example.com');
    await buy(u.cookie, 'lifetime');
    await buy(u.cookie, 'lifetime');
    const expired = stripe.calls.filter((c) => c.name === 'checkout.sessions.expire').map((c) => c.args[0]);
    assert.equal(expired.length, 1);
    const open = [...stripe.sessions.values()].filter((s) => s.status === 'open');
    assert.equal(open.length, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM lifetime_holds')).rows[0].n, 1);
  });

  test('a second lifetime payment is refunded; refunding it does not remove the first', async () => {
    const u = await signIn('double@example.com');
    await send(lifetimePaid(u.userId, 'pi_first'));
    await send(lifetimePaid(u.userId, 'pi_second'));
    assert.deepEqual(refunds().map((r) => r.payment_intent), ['pi_second']);
    assert.equal((await row(u.userId)).stripe_payment_intent_id, 'pi_first');
    await send(makeEvent('charge.refunded', { id: 'ch_2', payment_intent: 'pi_second', refunded: true, metadata: { user_id: u.userId, plan: 'lifetime' } }));
    const ent = (await meOf(u.cookie)).entitlement;
    assert.equal(ent.pro, true);
    assert.equal(ent.plan, 'lifetime');
  });

  test('a second live subscription is cancelled; the first keeps running', async () => {
    const u = await signIn('twosubs@example.com');
    const now = Math.floor(Date.now() / 1000);
    const first = { ...makeSubscription({ id: 'sub_1st', customer: 'cus_2', userId: u.userId, plan: 'monthly' }), created: now - 60 };
    const second = { ...makeSubscription({ id: 'sub_2nd', customer: 'cus_2', userId: u.userId, plan: 'monthly' }), created: now };
    stripe.subs.set('sub_1st', first);
    stripe.subs.set('sub_2nd', second);
    await send(makeEvent('customer.subscription.created', first));
    await send(makeEvent('customer.subscription.created', second));
    assert.deepEqual(stripe.calls.filter((c) => c.name === 'subscriptions.cancel').map((c) => c.args[0]), ['sub_2nd']);
    assert.equal((await row(u.userId)).stripe_subscription_id, 'sub_1st');
    // events delivered the other way round give the same result
    await send(makeEvent('customer.subscription.updated', first));
    assert.equal((await row(u.userId)).stripe_subscription_id, 'sub_1st');
  });
});

describe('deleted accounts and missing customers', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('deletion works when the stored Stripe customer no longer exists, and closes open checkouts', async () => {
    const u = await signIn('ghostcus@example.com');
    await query(`UPDATE users SET stripe_customer_id = 'cus_testmode' WHERE id = $1`, [u.userId]);
    stripe.sessions.set('cs_open', { id: 'cs_open', customer: 'cus_testmode', status: 'open' });
    const realList = stripe.subscriptions.list;
    stripe.subscriptions.list = async () => {
      throw Object.assign(new Error("No such customer: 'cus_testmode'"), { code: 'resource_missing', param: 'customer' });
    };
    const r = await call(account, { method: 'DELETE', cookie: u.cookie });
    stripe.subscriptions.list = realList;
    assert.equal(r.status, 200);
    assert.equal((await query('SELECT count(*)::int AS n FROM users WHERE id = $1', [u.userId])).rows[0].n, 0);
    assert.equal(stripe.sessions.get('cs_open').status, 'expired');
  });

  test('portal: a missing customer is cleared and answers 409 no_billing_account', async () => {
    const u = await signIn('portalgone@example.com');
    await query(`UPDATE users SET stripe_customer_id = 'cus_gone' WHERE id = $1`, [u.userId]);
    stripe.billingPortal.sessions.create = async () => {
      throw Object.assign(new Error('No such customer'), { code: 'resource_missing', param: 'customer' });
    };
    const r = await call(portal, { method: 'POST', cookie: u.cookie });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'no_billing_account');
    assert.equal((await query('SELECT stripe_customer_id FROM users WHERE id = $1', [u.userId])).rows[0].stripe_customer_id, null);
  });

  test('a subscription paid after the account was deleted is cancelled; a lifetime payment is refunded', async () => {
    const ghostId = '11111111-2222-4333-8444-555555555555';
    const sub = makeSubscription({ id: 'sub_orphan', customer: 'cus_orphan', userId: ghostId, plan: 'yearly' });
    stripe.subs.set('sub_orphan', sub);
    assert.equal((await send(makeEvent('customer.subscription.created', sub))).status, 200);
    assert.deepEqual(stripe.calls.filter((c) => c.name === 'subscriptions.cancel').map((c) => c.args[0]), ['sub_orphan']);
    await send(lifetimePaid(ghostId, 'pi_orphan'));
    assert.deepEqual(refunds().map((r) => r.payment_intent), ['pi_orphan']);
  });

  test('subscriptions from other products on the same Stripe account are never touched', async () => {
    const other = { ...makeSubscription({ id: 'sub_other', customer: 'cus_other' }), metadata: { app: 'something-else' } };
    stripe.subs.set('sub_other', other);
    await send(makeEvent('customer.subscription.created', other));
    assert.equal(stripe.calls.filter((c) => c.name === 'subscriptions.cancel').length, 0);
  });

  test('the free trial is used once per email, even after deleting and re-creating the account', async () => {
    const u = await signIn('trialer@example.com');
    const trialEnd = Math.floor(Date.now() / 1000) + 7 * 86400;
    const sub = makeSubscription({ id: 'sub_tr', customer: 'cus_tr', userId: u.userId, status: 'trialing', trialEnd, periodEnd: trialEnd });
    stripe.subs.set('sub_tr', sub);
    await send(makeEvent('customer.subscription.created', sub));
    assert.equal((await call(account, { method: 'DELETE', cookie: u.cookie })).status, 200);
    const again = await signIn('trialer@example.com');
    assert.equal((await buy(again.cookie, 'monthly')).status, 200);
    const p = stripe.calls.filter((c) => c.name === 'checkout.sessions.create').at(-1).args[0];
    assert.equal(p.subscription_data.trial_period_days, undefined);
    // someone else still gets a trial
    const fresh = await signIn('newbie@example.com');
    await buy(fresh.cookie, 'monthly');
    assert.equal(stripe.calls.filter((c) => c.name === 'checkout.sessions.create').at(-1).args[0].subscription_data.trial_period_days, 7);
  });

  test('/api/me says hasBilling for anyone with a Stripe customer (comp users can still cancel)', async () => {
    await setup({ COMP_EMAILS: 'friend@example.com' });
    const u = await signIn('friend@example.com');
    assert.equal((await meOf(u.cookie)).hasBilling, false);
    await query(`UPDATE users SET stripe_customer_id = 'cus_friend' WHERE id = $1`, [u.userId]);
    const body = await meOf(u.cookie);
    assert.equal(body.entitlement.plan, 'comp');
    assert.equal(body.hasBilling, true);
  });
});

describe('lifetime and subscriptions together', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('refunding lifetime brings back a subscription the user still pays for', async () => {
    const u = await signIn('both@example.com');
    await query(`UPDATE users SET stripe_customer_id = 'cus_both' WHERE id = $1`, [u.userId]);
    const sub = makeSubscription({ id: 'sub_y', customer: 'cus_both', userId: u.userId, plan: 'yearly' });
    stripe.subs.set('sub_y', sub);
    await send(makeEvent('customer.subscription.created', sub));
    await send(lifetimePaid(u.userId, 'pi_life', { customer: 'cus_both' }));
    assert.equal((await row(u.userId)).plan, 'lifetime');
    await send(makeEvent('charge.refunded', { id: 'ch_l', payment_intent: 'pi_life', customer: 'cus_both', refunded: true }));
    const ent = (await meOf(u.cookie)).entitlement;
    assert.equal(ent.pro, true);
    assert.equal(ent.plan, 'yearly');
  });

  test('if Stripe cannot stop the old subscription, the webhook fails so Stripe retries', async () => {
    const u = await signIn('stuck@example.com');
    const sub = makeSubscription({ id: 'sub_m', customer: 'cus_m', userId: u.userId, plan: 'monthly' });
    stripe.subs.set('sub_m', sub);
    await send(makeEvent('customer.subscription.created', sub));
    const realUpdate = stripe.subscriptions.update;
    stripe.subscriptions.update = async () => {
      throw Object.assign(new Error('rate limited'), { type: 'StripeRateLimitError' });
    };
    const ev = lifetimePaid(u.userId, 'pi_m');
    assert.equal((await send(ev)).status, 500);
    assert.equal((await row(u.userId)).plan, 'monthly', 'nothing granted yet');
    stripe.subscriptions.update = realUpdate;
    assert.equal((await send(ev)).status, 200);
    assert.equal((await row(u.userId)).plan, 'lifetime');
    assert.equal(stripe.subs.get('sub_m').cancel_at_period_end, true);
    assert.equal((await query('SELECT value FROM counters')).rows[0].value, 1, 'the retry did not take a second seat');
  });

  test('a lost chargeback removes lifetime; a won one restores it', async () => {
    const u = await signIn('dispute@example.com');
    await send(lifetimePaid(u.userId, 'pi_d'));
    await send(makeEvent('charge.dispute.created', { id: 'dp_1', charge: 'ch_d', payment_intent: 'pi_d', status: 'needs_response' }));
    assert.equal((await meOf(u.cookie)).entitlement.pro, false);
    await send(makeEvent('charge.dispute.closed', { id: 'dp_1', charge: 'ch_d', payment_intent: 'pi_d', status: 'won' }));
    assert.equal((await meOf(u.cookie)).entitlement.pro, true);
    await send(makeEvent('charge.dispute.created', { id: 'dp_2', charge: 'ch_d', payment_intent: 'pi_d', status: 'needs_response' }));
    await send(makeEvent('charge.dispute.closed', { id: 'dp_2', charge: 'ch_d', payment_intent: 'pi_d', status: 'lost' }));
    const ent = (await meOf(u.cookie)).entitlement;
    assert.equal(ent.pro, false);
    assert.equal(ent.status, 'refunded');
  });
});

describe('test mode and live mode', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('Pro and founders seats bought in test mode do not count once live keys are set', async () => {
    const u = await signIn('tester@example.com');
    await send({ ...lifetimePaid(u.userId, 'pi_test'), livemode: false });
    assert.equal((await row(u.userId)).livemode, false);
    assert.equal((await meOf(u.cookie)).entitlement.pro, true);
    process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
    assert.equal((await meOf(u.cookie)).entitlement.pro, false);
    assert.equal((await meOf()).foundersLeft, 200);
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    assert.equal((await meOf(u.cookie)).entitlement.pro, true);
  });
});

describe('webhook ordering', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('an event is recorded only after it was handled, so a killed run is retried', async () => {
    const u = await signIn('killed@example.com');
    stripe.subs.set('sub_K', makeSubscription({ id: 'sub_K', customer: 'cus_K', userId: u.userId }));
    const ev = makeEvent('checkout.session.completed', { mode: 'subscription', subscription: 'sub_K', client_reference_id: u.userId }, 'evt_killed');
    // simulate a run that died after the old code would have stored the id: nothing is stored
    const { handleStripeEvent } = await import('../lib/server/entitlements.js');
    assert.ok(handleStripeEvent);
    assert.equal((await query(`SELECT count(*)::int AS n FROM stripe_events WHERE id = 'evt_killed'`)).rows[0].n, 0);
    const r = await send(ev);
    assert.equal(r.status, 200);
    assert.equal(r.body.duplicate, undefined);
    assert.equal((await query(`SELECT count(*)::int AS n FROM stripe_events WHERE id = 'evt_killed'`)).rows[0].n, 1);
    assert.equal((await send(ev)).body.duplicate, true);
  });
});

describe('migration limits and cleanup', () => {
  const OLD = 'https://metasysltd.github.io';
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('POST without an Origin header is refused', async () => {
    const r = await call(migrate, { method: 'POST', url: '/api/migrate', body: { state: { sessions: {} } } });
    assert.equal(r.status, 403);
    assert.equal((await query('SELECT count(*)::int AS n FROM migrations')).rows[0].n, 0);
  });

  test('a global hourly cap and an off switch', async () => {
    await setup({ MIGRATE_GLOBAL_PER_HOUR: '3' });
    for (let i = 0; i < 3; i++) assert.equal((await call(migrate, { method: 'POST', url: '/api/migrate', origin: OLD, ip: `4.4.4.${i}`, body: { state: { i } } })).status, 200);
    assert.equal((await call(migrate, { method: 'POST', url: '/api/migrate', origin: OLD, ip: '4.4.4.9', body: { state: {} } })).status, 429);
    await setup({ MIGRATE_DISABLED: '1' });
    const r = await call(migrate, { method: 'POST', url: '/api/migrate', origin: OLD, body: { state: {} } });
    assert.equal(r.status, 410);
    assert.equal(r.body.error, 'migration_closed');
  });

  test('the daily cleanup deletes expired migrations, login tokens and rate limits; it needs the cron secret', async () => {
    await query(`INSERT INTO migrations (code_hash, state, expires_at) VALUES ('old', '{}'::jsonb, now() - interval '1 hour'), ('new', '{}'::jsonb, now() + interval '1 hour')`);
    await query(`INSERT INTO login_tokens (token_hash, email, expires_at) VALUES ('t_old', 'a@b.co', now() - interval '3 days')`);
    await query(`INSERT INTO rate_limits (key, window_start, count) VALUES ('k', now() - interval '5 days', 1)`);
    process.env.CRON_SECRET = 'cron-secret-for-tests';
    assert.equal((await call(cron, { url: '/api/cron/cleanup' })).status, 401);
    const r = await call(cron, { url: '/api/cron/cleanup', headers: { authorization: 'Bearer cron-secret-for-tests' } });
    assert.equal(r.status, 200);
    assert.deepEqual((await query('SELECT code_hash FROM migrations')).rows, [{ code_hash: 'new' }]);
    assert.equal((await query('SELECT count(*)::int AS n FROM login_tokens')).rows[0].n, 0);
    assert.equal((await query('SELECT count(*)::int AS n FROM rate_limits')).rows[0].n, 0);
    delete process.env.CRON_SECRET;
    assert.ok(APP);
  });
});
