import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { call, makePro, query, setup, signIn } from './helpers.mjs';

const me = (await import('../api/me.js')).default;
const sync = (await import('../api/sync.js')).default;

const getSync = (cookie) => call(sync, { url: '/api/sync', cookie });
const putSync = (cookie, body) => call(sync, { method: 'PUT', url: '/api/sync', cookie, body });

describe('GET/PATCH /api/me', () => {
  beforeEach(() => setup({ FOUNDERS_LIMIT: '200' }));

  test('signed out: user null, not pro, never 401', async () => {
    const r = await call(me, { url: '/api/me' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      user: null,
      entitlement: { pro: false, plan: null, status: null, until: null, cancelAtPeriodEnd: false },
      foundersLeft: 200,
      hasBilling: false,
      paid: null,
      admin: false,
    });
    assert.equal(r.headers['cache-control'], 'no-store');
  });

  test('signed in: user and entitlement; PATCH updates the name', async () => {
    const { cookie, userId } = await signIn('named@example.com');
    let r = await call(me, { url: '/api/me', cookie });
    assert.deepEqual(r.body.user, { id: userId, email: 'named@example.com', name: '' });

    r = await call(me, { method: 'PATCH', url: '/api/me', cookie, body: { name: '  Sam \n  Lee ' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.name, 'Sam Lee');
    r = await call(me, { url: '/api/me', cookie });
    assert.equal(r.body.user.name, 'Sam Lee');

    assert.equal((await call(me, { method: 'PATCH', cookie, body: { name: 'x'.repeat(61) } })).status, 400);
    assert.equal((await call(me, { method: 'PATCH', cookie, body: { name: 5 } })).status, 400);
    assert.equal((await call(me, { method: 'PATCH', cookie, body: {} })).status, 400);
    assert.equal((await call(me, { method: 'PATCH', body: { name: 'Anon' } })).status, 401);
    r = await call(me, { method: 'PATCH', cookie, body: { name: '' } });
    assert.equal(r.body.user.name, '');
  });

  test('foundersLeft counts active lifetime rows only', async () => {
    await setup({ FOUNDERS_LIMIT: '3' });
    const a = await signIn('l1@example.com');
    const b = await signIn('l2@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status) VALUES ($1, 'lifetime', 'active'), ($2, 'lifetime', 'refunded')`, [a.userId, b.userId]);
    const r = await call(me, { url: '/api/me' });
    assert.equal(r.body.foundersLeft, 2);
  });
});

describe('/api/sync', () => {
  beforeEach(() => setup());

  test('401 when signed out, 402 for free users', async () => {
    let r = await getSync();
    assert.equal(r.status, 401);
    assert.equal(r.body.error, 'signed_out');
    const { cookie, userId } = await signIn('free@example.com');
    r = await getSync(cookie);
    assert.equal(r.status, 402);
    assert.equal(r.body.error, 'pro_required');
    r = await putSync(cookie, { baseRev: 0, state: { a: 1 } });
    assert.equal(r.status, 402);

    // An expired subscription is not Pro either.
    await makePro(userId, { days: -1 });
    assert.equal((await getSync(cookie)).status, 402);
    await makePro(userId, { status: 'canceled', days: 10 });
    assert.equal((await getSync(cookie)).status, 402);
  });

  test('empty state, first push, pull, then optimistic concurrency with 409', async () => {
    const { cookie, userId } = await signIn('pro@example.com');
    await makePro(userId);
    let r = await getSync(cookie);
    assert.deepEqual(r.body, { rev: 0, state: null, updatedAt: null });

    const s1 = { sessions: { '2026-12-01': { u: 1, sets: { squat: [[40, 8]] } } }, updatedAt: 1 };
    r = await putSync(cookie, { baseRev: 0, state: s1 });
    assert.equal(r.status, 200);
    assert.equal(r.body.rev, 1);
    assert.ok(r.body.updatedAt);

    r = await getSync(cookie);
    assert.equal(r.body.rev, 1);
    assert.deepEqual(r.body.state, s1);

    // Second device still thinks rev is 0: conflict, gets the server copy.
    r = await putSync(cookie, { baseRev: 0, state: { other: true } });
    assert.equal(r.status, 409);
    assert.equal(r.body.rev, 1);
    assert.deepEqual(r.body.state, s1);

    r = await putSync(cookie, { baseRev: 1, state: { v: 2 } });
    assert.equal(r.body.rev, 2);
    r = await putSync(cookie, { baseRev: 1, state: { v: 'stale' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.rev, 2);
    assert.deepEqual(r.body.state, { v: 2 });
    r = await putSync(cookie, { baseRev: 7, state: { v: 'future' } });
    assert.equal(r.status, 409);
  });

  test('validates input and caps the body at 1.5 MB', async () => {
    const { cookie, userId } = await signIn('big@example.com');
    await makePro(userId, { status: 'trialing' });
    for (const body of [{ state: {} }, { baseRev: -1, state: {} }, { baseRev: 1.5, state: {} }, { baseRev: '0', state: {} }]) {
      assert.equal((await putSync(cookie, body)).body.error, 'invalid_base_rev');
    }
    for (const state of [null, [], 'x', 5]) assert.equal((await putSync(cookie, { baseRev: 0, state })).body.error, 'invalid_state');
    assert.equal((await call(sync, { method: 'PUT', cookie, body: '{bad json' })).body.error, 'invalid_json');

    const big = { blob: 'x'.repeat(1.5 * 1024 * 1024) };
    const r = await putSync(cookie, { baseRev: 0, state: big });
    assert.equal(r.status, 413);
    assert.equal(r.body.error, 'too_large');
    const ok = await putSync(cookie, { baseRev: 0, state: { blob: 'x'.repeat(1024 * 1024) } });
    assert.equal(ok.status, 200);
  });

  test('past_due within the period still syncs; comp emails sync without a subscription', async () => {
    const a = await signIn('late-payer@example.com');
    await makePro(a.userId, { status: 'past_due', days: 3 });
    assert.equal((await getSync(a.cookie)).status, 200);

    await setup({ COMP_EMAILS: 'friend@example.com, Brother@Example.com' });
    const b = await signIn('brother@example.com');
    assert.equal((await getSync(b.cookie)).status, 200);
    const m = await call(me, { url: '/api/me', cookie: b.cookie });
    assert.deepEqual(m.body.entitlement, { pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false });
  });

  test('PUT needs CSRF header', async () => {
    const { cookie, userId } = await signIn('csrf-sync@example.com');
    await makePro(userId);
    const r = await call(sync, { method: 'PUT', cookie, body: { baseRev: 0, state: {} }, csrf: false });
    assert.equal(r.status, 403);
  });
});
