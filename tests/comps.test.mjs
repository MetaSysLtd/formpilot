// Free Pro ("comps") from the comps table: entitlement before and after sign-up, expiry,
// revoke, the COMP_EMAILS fallback, and the pure helpers.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { call, makePro, query, setup, signIn } from './helpers.mjs';

const me = (await import('../api/me.js')).default;
const sync = (await import('../api/sync.js')).default;
// /api/checkout now lives in the billing router (api/billing/[action].js).
const billing = (await import('../api/billing/[action].js')).default;
const { activeComp, compActive, grantComp, listComps, openComp, revokeComp } = await import('../lib/server/comps.js');
const { computeEntitlement, entitlementSource, getEntitlement } = await import('../lib/server/entitlements.js');

const ADMIN = 'owner@example.com';
const meOf = async (cookie) => (await call(me, { url: '/api/me', cookie })).body.entitlement;
const FREE = { pro: false, plan: null, status: null, until: null, cancelAtPeriodEnd: false };

describe('comps table', () => {
  beforeEach(() => setup());

  test('a comp granted before sign-up applies the moment that email signs in', async () => {
    const until = new Date(Date.UTC(2030, 0, 31, 23, 59, 59));
    const g = await grantComp({ email: '  Mum@Example.com ', until, note: 'family', by: ADMIN });
    assert.equal(g.created, true);
    assert.equal(g.before, null);
    assert.equal(g.comp.email, 'mum@example.com');
    assert.equal(g.comp.signedUp, false);

    const mum = await signIn('mum@example.com');
    assert.deepEqual(await meOf(mum.cookie), { pro: true, plan: 'comp', status: 'active', until: until.toISOString(), cancelAtPeriodEnd: false });
    // requirePro passes, and checkout says already_pro
    assert.equal((await call(sync, { url: '/api/sync', cookie: mum.cookie })).status, 200);
    const c = await call(billing, { method: 'POST', url: '/api/billing/checkout', cookie: mum.cookie, body: { plan: 'monthly' } });
    assert.equal(c.status, 409);
    assert.equal(c.body.error, 'already_pro');
  });

  test('a comp granted after sign-up applies on the next read; forever has until null', async () => {
    const dad = await signIn('dad@example.com');
    assert.deepEqual(await meOf(dad.cookie), FREE);
    await grantComp({ email: 'dad@example.com', until: null, note: '', by: ADMIN });
    assert.deepEqual(await meOf(dad.cookie), { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false });
  });

  test('a second grant updates the same open row', async () => {
    await grantComp({ email: 'sis@example.com', until: null, note: 'a', by: ADMIN });
    const until = new Date(Date.UTC(2031, 5, 1, 23, 59, 59));
    const g = await grantComp({ email: 'SIS@example.com', until, note: 'b', by: ADMIN });
    assert.equal(g.created, false);
    assert.equal(g.before.until, null);
    assert.equal(g.before.note, 'a');
    assert.equal(g.comp.note, 'b');
    assert.equal(g.comp.until.toISOString(), until.toISOString());
    assert.equal((await query(`SELECT count(*)::int AS n FROM comps WHERE email = 'sis@example.com'`)).rows[0].n, 1);
  });

  test('revoked and expired comps never count; a new grant after revoke makes a new row', async () => {
    const bro = await signIn('bro@example.com');
    await grantComp({ email: 'bro@example.com', until: null, by: ADMIN });
    assert.equal((await meOf(bro.cookie)).pro, true);

    const r = await revokeComp({ email: 'bro@example.com', by: ADMIN });
    assert.ok(r.revokedAt instanceof Date);
    assert.equal(r.revokedBy, ADMIN);
    assert.deepEqual(await meOf(bro.cookie), FREE);
    assert.equal(await revokeComp({ email: 'bro@example.com', by: ADMIN }), null);
    assert.equal(await activeComp('bro@example.com'), null);

    await grantComp({ email: 'bro@example.com', until: null, by: ADMIN });
    assert.equal((await meOf(bro.cookie)).pro, true);
    assert.equal((await listComps({ includeRevoked: true })).length, 2);
    assert.equal((await listComps()).length, 1);

    await query(`UPDATE comps SET ends_at = now() - interval '1 minute' WHERE email = 'bro@example.com' AND revoked_at IS NULL`);
    assert.deepEqual(await meOf(bro.cookie), FREE);
    assert.equal(await activeComp('bro@example.com'), null);
    // the open (ended) row is still there for the admin page
    assert.ok(await openComp('bro@example.com'));
    assert.equal((await call(sync, { url: '/api/sync', cookie: bro.cookie })).status, 402);
  });

  test('a comp wins over a paid subscription for display, and the paid row comes back after revoke', async () => {
    const u = await signIn('payer@example.com');
    await makePro(u.userId, { plan: 'monthly' });
    await grantComp({ email: 'payer@example.com', until: null, by: ADMIN });
    assert.equal((await meOf(u.cookie)).plan, 'comp');
    await revokeComp({ email: 'payer@example.com', by: ADMIN });
    const e = await meOf(u.cookie);
    assert.equal(e.plan, 'monthly');
    assert.equal(e.pro, true);
  });

  test('/api/me paid: shows a subscription that still bills under a comp, and lifetime under a comp', async () => {
    const u = await signIn('trialer@example.com');
    await makePro(u.userId, { plan: 'yearly', status: 'trialing' });
    await grantComp({ email: 'trialer@example.com', until: null, by: ADMIN });
    let body = (await call(me, { url: '/api/me', cookie: u.cookie })).body;
    assert.equal(body.entitlement.plan, 'comp');
    assert.equal(body.paid.plan, 'yearly');
    assert.equal(body.paid.status, 'trialing');
    assert.equal(body.paid.willBill, true);
    await query('UPDATE entitlements SET cancel_at_period_end = true WHERE user_id = $1', [u.userId]);
    body = (await call(me, { url: '/api/me', cookie: u.cookie })).body;
    assert.equal(body.paid.willBill, false);

    const l = await signIn('founder@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status) VALUES ($1, 'lifetime', 'active')`, [l.userId]);
    await grantComp({ email: 'founder@example.com', until: null, by: ADMIN });
    body = (await call(me, { url: '/api/me', cookie: l.cookie })).body;
    assert.deepEqual(body.paid, { plan: 'lifetime', status: 'active', until: null, willBill: false, store: 'stripe' });
    assert.equal(body.store, 'comp');
    assert.equal(body.playSku, null);

    const f = await signIn('nopay@example.com');
    assert.equal((await call(me, { url: '/api/me', cookie: f.cookie })).body.paid, null);
  });

  test('COMP_EMAILS still works as a fallback', async () => {
    await setup({ COMP_EMAILS: 'Friend@Example.com' });
    const f = await signIn('friend@example.com');
    assert.deepEqual(await meOf(f.cookie), { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false });
  });
});

describe('entitlement helpers', () => {
  beforeEach(() => setup());

  const user = { id: 'u1', email: 'x@example.com' };
  const now = new Date('2026-12-10T12:00:00Z');
  const future = new Date('2027-01-10T00:00:00Z');
  const past = new Date('2026-12-01T00:00:00Z');

  test('computeEntitlement keeps 5 keys and only counts an active comp', () => {
    assert.deepEqual(computeEntitlement(user, null, now, { until: future, revokedAt: null }), {
      pro: true, plan: 'comp', status: 'active', until: future.toISOString(), cancelAtPeriodEnd: false,
    });
    assert.deepEqual(computeEntitlement(user, null, now, { until: null }), { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false });
    assert.deepEqual(computeEntitlement(user, null, now, { until: past }), FREE);
    assert.deepEqual(computeEntitlement(user, null, now, { until: null, revokedAt: past }), FREE);
    assert.deepEqual(computeEntitlement(null, null, now, { until: null }), FREE);
    // old 3-argument calls behave as before
    assert.equal(computeEntitlement(user, { plan: 'lifetime', status: 'active' }, now).plan, 'lifetime');
    assert.equal(compActive({ until: future }, now), true);
    assert.equal(compActive(null, now), false);
  });

  test('entitlementSource names where Pro comes from', () => {
    const sub = (plan, status = 'active') => ({ plan, status, current_period_end: future });
    assert.equal(entitlementSource(user, sub('monthly'), null, now), 'monthly');
    assert.equal(entitlementSource(user, sub('yearly'), null, now), 'yearly');
    assert.equal(entitlementSource(user, sub('monthly', 'trialing'), null, now), 'trial');
    assert.equal(entitlementSource(user, { plan: 'lifetime', status: 'active' }, null, now), 'lifetime');
    assert.equal(entitlementSource(user, sub('monthly', 'canceled'), null, now), null);
    assert.equal(entitlementSource(user, sub('monthly'), { until: null }, now), 'comp');
    assert.equal(entitlementSource(user, null, { until: past }, now), null);
    assert.equal(entitlementSource(null, null, null, now), null);
    process.env.COMP_EMAILS = 'x@example.com';
    assert.equal(entitlementSource(user, sub('monthly'), { until: null }, now), 'comp_env');
  });

  test('getEntitlement reads the comps table by email', async () => {
    await grantComp({ email: 'reader@example.com', until: null, by: ADMIN });
    assert.equal((await getEntitlement({ id: '00000000-0000-0000-0000-000000000000', email: 'reader@example.com' })).plan, 'comp');
  });
});
