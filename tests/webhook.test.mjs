import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { call, makeEvent, makeSubscription, query, setup, signIn, signPayload } from './helpers.mjs';

const webhook = (await import('../api/stripe-webhook.js')).default;
const me = (await import('../api/me.js')).default;
const { computeEntitlement } = await import('../lib/server/entitlements.js');

let stripe;
async function send(event, { signature } = {}) {
  const payload = JSON.stringify(event, null, 2);
  return call(webhook, {
    method: 'POST',
    url: '/api/stripe-webhook',
    body: payload,
    csrf: false,
    headers: { 'content-type': 'application/json', 'stripe-signature': signature ?? signPayload(payload) },
  });
}
const entitlement = async (cookie) => (await call(me, { url: '/api/me', cookie })).body.entitlement;
const row = async (userId) => (await query('SELECT * FROM entitlements WHERE user_id = $1', [userId])).rows[0];

describe('POST /api/stripe-webhook', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('exports bodyParser: false', async () => {
    const mod = await import('../api/stripe-webhook.js');
    assert.deepEqual(mod.config, { api: { bodyParser: false } });
  });

  test('rejects bad or missing signatures and changes nothing', async () => {
    const u = await signIn();
    const ev = makeEvent('checkout.session.completed', { mode: 'payment', client_reference_id: u.userId, metadata: { plan: 'lifetime' }, payment_status: 'paid' });
    let r = await send(ev, { signature: 't=1,v1=deadbeef' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'bad_signature');
    r = await send(ev, { signature: signPayload(JSON.stringify(ev), 'whsec_wrong') });
    assert.equal(r.status, 400);
    r = await call(webhook, { method: 'POST', body: JSON.stringify(ev), csrf: false, headers: { 'content-type': 'application/json' } });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'missing_signature');
    // Body altered after signing.
    const payload = JSON.stringify(ev);
    r = await call(webhook, {
      method: 'POST',
      body: payload.replace('lifetime', 'lifetimX'),
      csrf: false,
      headers: { 'content-type': 'application/json', 'stripe-signature': signPayload(payload) },
    });
    assert.equal(r.status, 400);
    assert.equal(await row(u.userId), undefined);
    assert.equal((await query('SELECT count(*)::int AS n FROM stripe_events')).rows[0].n, 0);
  });

  test('503 when the webhook secret is missing', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const r = await send(makeEvent('ping', {}));
    assert.equal(r.status, 503);
  });

  test('subscription checkout turns Pro on (trialing), marks the trial used; duplicate events are skipped', async () => {
    const u = await signIn('trial@example.com');
    const trialEnd = Math.floor(Date.now() / 1000) + 7 * 86400;
    stripe.subs.set('sub_A', makeSubscription({ id: 'sub_A', customer: 'cus_A', userId: u.userId, plan: 'yearly', status: 'trialing', trialEnd, periodEnd: trialEnd }));
    const ev = makeEvent('checkout.session.completed', { mode: 'subscription', subscription: 'sub_A', customer: 'cus_A', client_reference_id: u.userId, metadata: { user_id: u.userId, plan: 'yearly' } }, 'evt_dup');
    let r = await send(ev);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { received: true });
    const ent = await entitlement(u.cookie);
    assert.equal(ent.pro, true);
    assert.equal(ent.plan, 'yearly');
    assert.equal(ent.status, 'trialing');
    assert.equal(ent.until, new Date(trialEnd * 1000).toISOString());
    const user = (await query('SELECT had_trial, stripe_customer_id FROM users WHERE id = $1', [u.userId])).rows[0];
    assert.equal(user.had_trial, true);
    assert.equal(user.stripe_customer_id, 'cus_A');

    const retrieves = stripe.calls.filter((c) => c.name === 'subscriptions.retrieve').length;
    r = await send(ev);
    assert.equal(r.status, 200);
    assert.equal(r.body.duplicate, true);
    assert.equal(stripe.calls.filter((c) => c.name === 'subscriptions.retrieve').length, retrieves);
  });

  test('subscription lifecycle: active, past_due (still Pro), canceled (not Pro)', async () => {
    const u = await signIn('cycle@example.com');
    await query(`UPDATE users SET stripe_customer_id = 'cus_C' WHERE id = $1`, [u.userId]);
    const sub = makeSubscription({ id: 'sub_C', customer: 'cus_C', plan: 'monthly' }); // no metadata: matched by customer
    stripe.subs.set('sub_C', sub);
    await send(makeEvent('customer.subscription.created', sub));
    assert.deepEqual(
      { pro: (await entitlement(u.cookie)).pro, plan: (await entitlement(u.cookie)).plan },
      { pro: true, plan: 'monthly' },
    );

    sub.status = 'past_due';
    await send(makeEvent('invoice.payment_failed', { id: 'in_1', customer: 'cus_C', parent: { subscription_details: { subscription: 'sub_C' } } }));
    let ent = await entitlement(u.cookie);
    assert.equal(ent.status, 'past_due');
    assert.equal(ent.pro, true);

    sub.cancel_at_period_end = true;
    sub.status = 'active';
    await send(makeEvent('customer.subscription.updated', sub));
    ent = await entitlement(u.cookie);
    assert.equal(ent.cancelAtPeriodEnd, true);
    assert.equal(ent.pro, true);

    sub.status = 'canceled';
    await send(makeEvent('customer.subscription.deleted', sub));
    ent = await entitlement(u.cookie);
    assert.equal(ent.pro, false);
    assert.equal(ent.status, 'canceled');
  });

  test('re-reads the subscription so an out-of-order event cannot resurrect it', async () => {
    const u = await signIn('order@example.com');
    const live = makeSubscription({ id: 'sub_O', customer: 'cus_O', userId: u.userId, status: 'canceled' });
    stripe.subs.set('sub_O', live);
    // Stale "active" snapshot delivered late.
    const stale = { ...structuredClone(live), status: 'active' };
    await send(makeEvent('customer.subscription.updated', stale));
    assert.equal((await entitlement(u.cookie)).pro, false);
  });

  test('a late event about an old subscription does not override a newer live one', async () => {
    const u = await signIn('two-subs@example.com');
    const newSub = makeSubscription({ id: 'sub_new', customer: 'cus_T', userId: u.userId, status: 'active' });
    const oldSub = makeSubscription({ id: 'sub_old', customer: 'cus_T', userId: u.userId, status: 'canceled' });
    stripe.subs.set('sub_new', newSub);
    stripe.subs.set('sub_old', oldSub);
    await send(makeEvent('customer.subscription.created', newSub));
    await send(makeEvent('customer.subscription.deleted', oldSub));
    const r = await row(u.userId);
    assert.equal(r.stripe_subscription_id, 'sub_new');
    assert.equal((await entitlement(u.cookie)).pro, true);
  });

  test('lifetime purchase grants Pro forever, stops a running subscription, full refund removes it', async () => {
    const u = await signIn('founder@example.com');
    const sub = makeSubscription({ id: 'sub_L', customer: 'cus_L', userId: u.userId, plan: 'monthly' });
    stripe.subs.set('sub_L', sub);
    await send(makeEvent('customer.subscription.created', sub));

    const unpaid = makeEvent('checkout.session.completed', { mode: 'payment', payment_status: 'unpaid', client_reference_id: u.userId, customer: 'cus_L', payment_intent: 'pi_L', metadata: { user_id: u.userId, plan: 'lifetime' } });
    await send(unpaid);
    assert.equal((await row(u.userId)).plan, 'monthly');

    const paid = makeEvent('checkout.session.async_payment_succeeded', { ...unpaid.data.object, payment_status: 'paid' });
    await send(paid);
    let ent = await entitlement(u.cookie);
    assert.deepEqual(ent, { pro: true, plan: 'lifetime', status: 'active', until: null, cancelAtPeriodEnd: false });
    const upd = stripe.calls.find((c) => c.name === 'subscriptions.update');
    assert.deepEqual(upd.args, ['sub_L', { cancel_at_period_end: true }]);

    // Subscription events after lifetime do not downgrade it.
    sub.status = 'canceled';
    await send(makeEvent('customer.subscription.deleted', sub));
    assert.equal((await entitlement(u.cookie)).plan, 'lifetime');

    // Partial refund keeps lifetime.
    await send(makeEvent('charge.refunded', { id: 'ch_1', payment_intent: 'pi_L', customer: 'cus_L', refunded: false, amount: 3900, amount_refunded: 1000 }));
    assert.equal((await entitlement(u.cookie)).pro, true);
    // Full refund removes it.
    await send(makeEvent('charge.refunded', { id: 'ch_1', payment_intent: 'pi_L', customer: 'cus_L', refunded: true, amount: 3900, amount_refunded: 3900 }));
    ent = await entitlement(u.cookie);
    assert.equal(ent.pro, false);
    assert.equal(ent.status, 'refunded');
    // A refund of some other charge does nothing to other users.
    const v = await signIn('other-founder@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status, stripe_payment_intent_id) VALUES ($1, 'lifetime', 'active', 'pi_V')`, [v.userId]);
    await send(makeEvent('charge.refunded', { id: 'ch_2', payment_intent: 'pi_other', customer: 'cus_X', refunded: true }));
    assert.equal((await entitlement(v.cookie)).pro, true);
  });

  test('foundersLeft drops after a lifetime purchase', async () => {
    await setup({ FOUNDERS_LIMIT: '5' });
    const u = await signIn('count@example.com');
    await send(makeEvent('checkout.session.completed', { mode: 'payment', payment_status: 'paid', client_reference_id: u.userId, payment_intent: 'pi_C', metadata: { plan: 'lifetime' } }));
    assert.equal((await call(me, { url: '/api/me' })).body.foundersLeft, 4);
  });

  test('events for unknown users or unhandled types are acknowledged', async () => {
    let r = await send(makeEvent('customer.subscription.created', makeSubscription({ id: 'sub_ghost', customer: 'cus_ghost' })));
    assert.equal(r.status, 200);
    r = await send(makeEvent('product.updated', { id: 'prod_1' }));
    assert.equal(r.status, 200);
  });

  test('a processing failure answers 500 and forgets the event so the retry works', async () => {
    const u = await signIn('retry@example.com');
    stripe.subs.set('sub_R', makeSubscription({ id: 'sub_R', customer: 'cus_R', userId: u.userId }));
    const ev = makeEvent('checkout.session.completed', { mode: 'subscription', subscription: 'sub_R', client_reference_id: u.userId }, 'evt_retry');
    stripe.failNext = Object.assign(new Error('network'), { type: 'StripeConnectionError' });
    let r = await send(ev);
    assert.equal(r.status, 500);
    assert.equal((await query(`SELECT count(*)::int AS n FROM stripe_events WHERE id = 'evt_retry'`)).rows[0].n, 0);
    r = await send(ev);
    assert.equal(r.status, 200);
    assert.equal(r.body.duplicate, undefined);
    assert.equal((await entitlement(u.cookie)).pro, true);
  });
});

describe('entitlement rule', () => {
  beforeEach(() => setup());
  const user = { id: 'u', email: 'Someone@Example.com' };
  const future = new Date(Date.now() + 86400000);
  const past = new Date(Date.now() - 1000);

  test('subscription statuses and period end', () => {
    for (const status of ['trialing', 'active', 'past_due']) {
      assert.equal(computeEntitlement(user, { plan: 'monthly', status, current_period_end: future }).pro, true, status);
      assert.equal(computeEntitlement(user, { plan: 'monthly', status, current_period_end: past }).pro, false, `${status} expired`);
    }
    for (const status of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']) {
      assert.equal(computeEntitlement(user, { plan: 'yearly', status, current_period_end: future }).pro, false, status);
    }
    assert.equal(computeEntitlement(user, { plan: 'yearly', status: 'active', current_period_end: null }).pro, false);
  });

  test('lifetime and refunds', () => {
    assert.equal(computeEntitlement(user, { plan: 'lifetime', status: 'active' }).pro, true);
    assert.equal(computeEntitlement(user, { plan: 'lifetime', status: 'refunded' }).pro, false);
    assert.equal(computeEntitlement(null, null).pro, false);
  });

  test('comp emails win over any row, case-insensitively', () => {
    process.env.COMP_EMAILS = ' someone@example.com ,x@y.com';
    const e = computeEntitlement(user, { plan: 'monthly', status: 'canceled', current_period_end: past });
    assert.deepEqual(e, { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false });
    process.env.COMP_EMAILS = '';
    assert.equal(computeEntitlement(user, null).pro, false);
  });
});
