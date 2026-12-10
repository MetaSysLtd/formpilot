import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { call, makeSubscription, query, setup, signIn } from './helpers.mjs';

const account = (await import('../api/account.js')).default;
const exportH = (await import('../api/export.js')).default;
const sync = (await import('../api/sync.js')).default;
const me = (await import('../api/me.js')).default;

let stripe;
const count = async (table, userId) => (await query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [userId])).rows[0].n;

async function proUserWithData(email) {
  const u = await signIn(email);
  await query(`UPDATE users SET stripe_customer_id = $2, name = 'Sam' WHERE id = $1`, [u.userId, `cus_${u.userId.slice(0, 8)}`]);
  await query(
    `INSERT INTO entitlements (user_id, plan, status, current_period_end, stripe_subscription_id) VALUES ($1, 'monthly', 'active', now() + interval '20 days', 'sub_D')`,
    [u.userId],
  );
  stripe.subs.set('sub_D', makeSubscription({ id: 'sub_D', customer: `cus_${u.userId.slice(0, 8)}`, userId: u.userId }));
  const put = await call(sync, { method: 'PUT', cookie: u.cookie, body: { baseRev: 0, state: { sessions: { d: 1 } } } });
  assert.equal(put.status, 200);
  return u;
}

describe('DELETE /api/account', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('requires sign-in and the CSRF header', async () => {
    assert.equal((await call(account, { method: 'DELETE' })).status, 401);
    const u = await signIn('keep@example.com');
    assert.equal((await call(account, { method: 'DELETE', cookie: u.cookie, csrf: false })).status, 403);
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 1);
  });

  test('cancels the subscription now, deletes every row, clears the cookie', async () => {
    const u = await proUserWithData('leaver@example.com');
    const other = await proUserWithData('stayer@example.com');
    const r = await call(account, { method: 'DELETE', cookie: u.cookie });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    assert.match([].concat(r.headers['set-cookie'])[0], /^fp_session=;.*Max-Age=0/);
    assert.ok(stripe.calls.some((c) => c.name === 'subscriptions.cancel' && c.args[0] === 'sub_D'));

    assert.equal((await query('SELECT count(*)::int AS n FROM users WHERE id = $1', [u.userId])).rows[0].n, 0);
    assert.equal(await count('sync_state', u.userId), 0);
    assert.equal(await count('entitlements', u.userId), 0);
    assert.equal((await query(`SELECT count(*)::int AS n FROM login_tokens WHERE email = 'leaver@example.com'`)).rows[0].n, 0);
    // The old cookie no longer works.
    assert.equal((await call(me, { url: '/api/me', cookie: u.cookie })).body.user, null);
    // Other users are untouched.
    assert.equal(await count('sync_state', other.userId), 1);
    assert.equal(await count('entitlements', other.userId), 1);
  });

  test('if Stripe cannot cancel, nothing is deleted', async () => {
    const u = await proUserWithData('stuck@example.com');
    stripe.subscriptions.cancel = async () => {
      throw Object.assign(new Error('api down'), { type: 'StripeAPIError' });
    };
    const r = await call(account, { method: 'DELETE', cookie: u.cookie });
    assert.equal(r.status, 502);
    assert.equal(r.body.error, 'billing_cancel_failed');
    assert.equal(await count('sync_state', u.userId), 1);
  });

  test('free users without Stripe history delete without calling Stripe', async () => {
    const u = await signIn('free-leaver@example.com');
    const r = await call(account, { method: 'DELETE', cookie: u.cookie });
    assert.equal(r.status, 200);
    assert.equal(stripe.calls.length, 0);
  });
});

describe('GET /api/export', () => {
  beforeEach(async () => {
    ({ stripe } = await setup());
  });

  test('requires sign-in', async () => {
    assert.equal((await call(exportH, { url: '/api/export' })).status, 401);
  });

  test('downloads everything the server holds for the user', async () => {
    const u = await proUserWithData('exporter@example.com');
    const r = await call(exportH, { url: '/api/export', cookie: u.cookie });
    assert.equal(r.status, 200);
    assert.match(r.headers['content-disposition'], /^attachment; filename="formpilot-cloud-export-\d{4}-\d{2}-\d{2}\.json"$/);
    assert.equal(r.body.account.email, 'exporter@example.com');
    assert.equal(r.body.account.name, 'Sam');
    assert.equal(r.body.entitlement.pro, true);
    assert.equal(r.body.subscriptionRecord.stripeSubscriptionId, 'sub_D');
    assert.deepEqual(r.body.sync.state, { sessions: { d: 1 } });
    assert.equal(r.body.sync.rev, 1);
  });

  test('free user with nothing synced gets nulls', async () => {
    const u = await signIn('empty@example.com');
    const r = await call(exportH, { url: '/api/export', cookie: u.cookie });
    assert.equal(r.body.sync, null);
    assert.equal(r.body.subscriptionRecord, null);
    assert.equal(r.body.entitlement.pro, false);
  });
});
