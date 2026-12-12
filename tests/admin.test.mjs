// POST /api/admin: guard, CSRF, validation, waivers (comps), double billing, stats, tickets, audit.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, makePro, makeSubscription, query, setup, signIn } from './helpers.mjs';

const admin = (await import('../api/admin.js')).default;
const { untilArg } = await import('../api/admin.js');
const me = (await import('../api/me.js')).default;
const support = (await import('../api/support.js')).default;
const { cleanup } = await import('../api/cron/cleanup.js');

const ADMIN = 'owner@example.com';
let stripe;
let ip = 0;
// A fresh IP per call keeps the 120 per IP per hour limit out of the way, except where tested.
const op = (cookie, body, extra = {}) => call(admin, { method: 'POST', url: '/api/admin', cookie, body, ip: `10.9.${Math.floor(++ip / 250)}.${ip % 250}`, ...extra });
const dayKey = (offsetDays) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
const auditRows = async () => (await query('SELECT admin_email, action, target, detail FROM admin_audit ORDER BY id')).rows;

async function signInAdmin() {
  return signIn(ADMIN);
}

describe('admin guard', () => {
  beforeEach(async () => {
    ({ stripe } = await setup({ ADMIN_EMAILS: ` Owner@Example.com , second@example.com` }));
  });

  test('signed out 401, non-admin 403, admin ok (case and spaces ignored)', async () => {
    let r = await op(null, { op: 'whoami' });
    assert.equal(r.status, 401);
    assert.equal(r.body.error, 'signed_out');

    const user = await signIn('someone@example.com');
    r = await op(user.cookie, { op: 'whoami' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'not_admin');
    r = await op(user.cookie, { op: 'stats' });
    assert.equal(r.status, 403);

    const a = await signInAdmin();
    r = await op(a.cookie, { op: 'whoami' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { email: ADMIN });
  });

  test('empty ADMIN_EMAILS means nobody is an admin', async () => {
    await setup();
    const a = await signInAdmin();
    assert.equal((await op(a.cookie, { op: 'whoami' })).status, 403);
  });

  test('CSRF: X-FP, JSON and the app origin are required; GET is 405; unknown op 400', async () => {
    const a = await signInAdmin();
    assert.equal((await op(a.cookie, { op: 'whoami' }, { csrf: false })).status, 403);
    assert.equal((await op(a.cookie, { op: 'whoami' }, { headers: { 'content-type': 'text/plain' } })).status, 415);
    assert.equal((await op(a.cookie, { op: 'whoami' }, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await op(a.cookie, { op: 'whoami' }, { origin: APP })).status, 200);
    const g = await call(admin, { url: '/api/admin', cookie: a.cookie });
    assert.equal(g.status, 405);
    let r = await op(a.cookie, { op: 'dropTables' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'bad_op');
    r = await op(a.cookie, { op: 'toString' });
    assert.equal(r.body.error, 'bad_op');
    r = await op(a.cookie, {});
    assert.equal(r.body.error, 'bad_op');
  });

  test('rate limited per IP before the admin check', async () => {
    const user = await signIn('prober@example.com');
    let last;
    for (let i = 0; i < 121; i++) last = await call(admin, { method: 'POST', url: '/api/admin', cookie: user.cookie, body: { op: 'whoami' }, ip: '10.66.0.1' });
    assert.equal(last.status, 429);
  });

  test('a signed-in admin is not held to the per-IP probe limit (each action makes a few calls)', async () => {
    const a = await signInAdmin();
    let last;
    for (let i = 0; i < 130; i++) last = await call(admin, { method: 'POST', url: '/api/admin', cookie: a.cookie, body: { op: 'whoami' }, ip: '10.67.0.1' });
    assert.equal(last.status, 200);
    // a prober on the same IP is still limited
    const user = await signIn('prober2@example.com');
    for (let i = 0; i < 121; i++) last = await call(admin, { method: 'POST', url: '/api/admin', cookie: user.cookie, body: { op: 'whoami' }, ip: '10.67.0.1' });
    assert.equal(last.status, 429);
    // and the admin on that Wi-Fi still gets in
    assert.equal((await call(admin, { method: 'POST', url: '/api/admin', cookie: a.cookie, body: { op: 'whoami' }, ip: '10.67.0.1' })).status, 200);
  });

  test('body over 16 KB is refused', async () => {
    const a = await signInAdmin();
    const r = await op(a.cookie, { op: 'grantComp', email: 'x@example.com', note: 'n'.repeat(17000) });
    assert.equal(r.status, 413);
  });
});

describe('admin waivers', () => {
  beforeEach(async () => {
    ({ stripe } = await setup({ ADMIN_EMAILS: ADMIN }));
  });

  test('grant for an email with no account, then sign-in gets Pro; audited as comp.grant', async () => {
    const a = await signInAdmin();
    const until = dayKey(40);
    const r = await op(a.cookie, { op: 'grantComp', email: ' Cousin@Example.com ', until, note: 'family\u0007' });
    assert.equal(r.status, 200);
    assert.equal(r.body.comp.email, 'cousin@example.com');
    assert.equal(r.body.comp.until, `${until}T23:59:59.000Z`);
    assert.equal(r.body.comp.note, 'family');
    assert.equal(r.body.comp.active, true);
    assert.equal(r.body.comp.signedUp, false);
    assert.equal(r.body.comp.grantedBy, ADMIN);
    assert.equal(r.body.user, null);
    assert.equal(r.body.doubleBilling, false);

    const c = await signIn('cousin@example.com');
    const m = await call(me, { url: '/api/me', cookie: c.cookie });
    assert.deepEqual(m.body.entitlement, { pro: true, plan: 'comp', status: 'active', until: `${until}T23:59:59.000Z`, cancelAtPeriodEnd: false });

    const rows = await auditRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].admin_email, ADMIN);
    assert.equal(rows[0].action, 'comp.grant');
    assert.equal(rows[0].target, 'cousin@example.com');
    assert.deepEqual(rows[0].detail, { after: { until: `${until}T23:59:59.000Z`, note: 'family' } });
  });

  test('forever, validation of email, until and note', async () => {
    const a = await signInAdmin();
    let r = await op(a.cookie, { op: 'grantComp', email: 'forever@example.com', until: null });
    assert.equal(r.status, 200);
    assert.equal(r.body.comp.until, null);
    const bad = async (body, code) => {
      const x = await op(a.cookie, { op: 'grantComp', ...body });
      assert.equal(x.status, 400, JSON.stringify(body));
      assert.equal(x.body.error, code);
    };
    await bad({ email: 'nope' }, 'invalid_email');
    await bad({ email: 'x@example.com', until: dayKey(-1) }, 'invalid_until');
    await bad({ email: 'x@example.com', until: '2030-02-30' }, 'invalid_until');
    await bad({ email: 'x@example.com', until: '2030-1-5' }, 'invalid_until');
    await bad({ email: 'x@example.com', until: dayKey(3700) }, 'invalid_until');
    await bad({ email: 'x@example.com', until: 12345 }, 'invalid_until');
    await bad({ email: 'x@example.com', note: 'n'.repeat(201) }, 'invalid_note');
    await bad({ email: 'x@example.com', note: 5 }, 'invalid_note');
    // today is allowed
    r = await op(a.cookie, { op: 'grantComp', email: 'today@example.com', until: dayKey(0) });
    assert.equal(r.status, 200);
  });

  test('untilArg: end of the day UTC, today to 10 years ahead', () => {
    const now = new Date('2026-12-10T22:00:00Z');
    assert.equal(untilArg('2026-12-10', now).toISOString(), '2026-12-10T23:59:59.000Z');
    assert.equal(untilArg(null, now), null);
    assert.equal(untilArg('2036-12-10', now).toISOString(), '2036-12-10T23:59:59.000Z');
    assert.throws(() => untilArg('2036-12-11', now), /invalid_until/);
    assert.throws(() => untilArg('2026-12-09', now), /invalid_until/);
  });

  test('a second grant extends the same open row and audits before and after', async () => {
    const a = await signInAdmin();
    await op(a.cookie, { op: 'grantComp', email: 'aunt@example.com', until: dayKey(10), note: 'family' });
    const r = await op(a.cookie, { op: 'grantComp', email: 'aunt@example.com', until: null, note: 'family forever' });
    assert.equal(r.status, 200);
    assert.equal(r.body.comp.until, null);
    assert.equal((await query(`SELECT count(*)::int AS n FROM comps WHERE email = 'aunt@example.com' AND revoked_at IS NULL`)).rows[0].n, 1);
    const rows = await auditRows();
    assert.deepEqual(rows.map((x) => x.action), ['comp.grant', 'comp.extend']);
    assert.deepEqual(rows[1].detail, { before: { until: `${dayKey(10)}T23:59:59.000Z`, note: 'family' }, after: { until: null, note: 'family forever' } });
  });

  test('revoke: user goes back to free, 404 when there is nothing to revoke, envComp hint', async () => {
    await setup({ ADMIN_EMAILS: ADMIN, COMP_EMAILS: 'envfriend@example.com' });
    const a = await signInAdmin();
    const kid = await signIn('kid@example.com');
    await op(a.cookie, { op: 'grantComp', email: 'kid@example.com', until: null, note: 'family' });
    assert.equal((await call(me, { url: '/api/me', cookie: kid.cookie })).body.entitlement.pro, true);

    let r = await op(a.cookie, { op: 'revokeComp', email: 'kid@example.com' });
    assert.equal(r.status, 200);
    assert.equal(r.body.envComp, false);
    assert.equal(r.body.comp.active, false);
    assert.ok(r.body.comp.revokedAt);
    assert.equal(r.body.comp.revokedBy, ADMIN);
    assert.equal(r.body.comp.signedUp, true);
    assert.equal((await call(me, { url: '/api/me', cookie: kid.cookie })).body.entitlement.pro, false);

    r = await op(a.cookie, { op: 'revokeComp', email: 'kid@example.com' });
    assert.equal(r.status, 404);
    assert.equal(r.body.error, 'no_comp');

    // In both the table and COMP_EMAILS: revoke works and says to edit the env var too.
    await op(a.cookie, { op: 'grantComp', email: 'envfriend@example.com', until: null });
    r = await op(a.cookie, { op: 'revokeComp', email: 'envfriend@example.com' });
    assert.equal(r.status, 200);
    assert.equal(r.body.envComp, true);
    r = await op(a.cookie, { op: 'revokeComp', email: 'envfriend@example.com' });
    assert.equal(r.status, 404);
    assert.equal(r.body.envComp, true);

    const actions = (await auditRows()).map((x) => x.action);
    assert.deepEqual(actions, ['comp.grant', 'comp.revoke', 'comp.grant', 'comp.revoke']);
  });

  test('listComps: open ones by default, revoked on request, env list separately', async () => {
    await setup({ ADMIN_EMAILS: ADMIN, COMP_EMAILS: 'a@example.com, B@example.com' });
    const a = await signInAdmin();
    await op(a.cookie, { op: 'grantComp', email: 'one@example.com', until: null });
    await op(a.cookie, { op: 'grantComp', email: 'two@example.com', until: null });
    await op(a.cookie, { op: 'revokeComp', email: 'one@example.com' });
    let r = await op(a.cookie, { op: 'listComps' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.comps.map((c) => c.email), ['two@example.com']);
    assert.deepEqual(r.body.env.sort(), ['a@example.com', 'b@example.com']);
    r = await op(a.cookie, { op: 'listComps', includeRevoked: true });
    assert.equal(r.body.comps.length, 2);
  });
});

describe('admin users, double billing and stats', () => {
  beforeEach(async () => {
    ({ stripe } = await setup({ ADMIN_EMAILS: ADMIN }));
  });

  async function payingUser(email, { plan = 'yearly', status = 'active', days = 30 } = {}) {
    const u = await signIn(email);
    const cus = `cus_${u.userId.slice(0, 8)}`;
    const sid = `sub_${u.userId.slice(0, 8)}`;
    await query('UPDATE users SET stripe_customer_id = $2 WHERE id = $1', [u.userId, cus]);
    await makePro(u.userId, { plan, status, days });
    await query('UPDATE entitlements SET stripe_subscription_id = $2 WHERE user_id = $1', [u.userId, sid]);
    stripe.subs.set(sid, makeSubscription({ id: sid, customer: cus, userId: u.userId, plan, status, periodEnd: Math.floor(Date.now() / 1000) + days * 86400 }));
    return { ...u, cus, sid };
  }

  test('search: 3+ characters, substring, case-insensitive, LIKE characters are literal', async () => {
    const a = await signInAdmin();
    await signIn('alpha_one@example.com');
    await signIn('alphaxone@example.com');
    let r = await op(a.cookie, { op: 'searchUsers', q: 'ALPHA' });
    assert.equal(r.status, 200);
    assert.equal(r.body.users.length, 2);
    r = await op(a.cookie, { op: 'searchUsers', q: 'alpha_' });
    assert.deepEqual(r.body.users.map((u) => u.email), ['alpha_one@example.com']);
    const u = r.body.users[0];
    // Thin results: billing IDs, sync and waiver details only come from the audited userDetail.
    assert.deepEqual(Object.keys(u).sort(), ['email', 'id', 'name', 'pro', 'source']);
    assert.equal(u.source, null);
    assert.equal(u.pro, false);
    r = await op(a.cookie, { op: 'searchUsers', q: 'al' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_q');
  });

  test('userDetail: plan, source, live Stripe status; 404 for unknown; audited as user.view', async () => {
    const a = await signInAdmin();
    const p = await payingUser('payer@example.com', { plan: 'monthly' });
    const r = await op(a.cookie, { op: 'userDetail', email: 'PAYER@example.com' });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.email, 'payer@example.com');
    assert.equal(r.body.user.source, 'monthly');
    assert.equal(r.body.user.stripe.customerId, p.cus);
    assert.equal(r.body.user.stripe.subscriptionId, p.sid);
    assert.equal(r.body.stripeLive.status, 'active');
    assert.equal(r.body.stripeLive.cancelAtPeriodEnd, false);
    assert.equal(r.body.doubleBilling, false);
    const nf = await op(a.cookie, { op: 'userDetail', email: 'ghost@example.com' });
    assert.equal(nf.status, 404);
    assert.equal(nf.body.error, 'no_user');
    const rows = await auditRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].action, 'user.view');
    assert.equal(rows[0].target, 'payer@example.com');
  });

  test('userDetail reports a Stripe failure without failing', async () => {
    const a = await signInAdmin();
    await payingUser('flaky@example.com');
    stripe.failNext = Object.assign(new Error('down'), { type: 'StripeAPIError' });
    const r = await op(a.cookie, { op: 'userDetail', email: 'flaky@example.com' });
    assert.equal(r.status, 200);
    assert.equal(r.body.stripeError, 'payments_error');
    assert.equal(r.body.stripeLive, null);
  });

  test('comp plus a paid subscription: doubleBilling, then cancel at period end', async () => {
    const a = await signInAdmin();
    const p = await payingUser('wife@example.com', { plan: 'yearly' });
    const g = await op(a.cookie, { op: 'grantComp', email: 'wife@example.com', until: null, note: 'family' });
    assert.equal(g.body.doubleBilling, true);
    assert.equal(g.body.user.source, 'comp');
    assert.equal(g.body.user.comp.signedUp, true);

    let d = await op(a.cookie, { op: 'userDetail', email: 'wife@example.com' });
    assert.equal(d.body.doubleBilling, true);
    assert.equal(d.body.user.entitlement.plan, 'comp');

    const c = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'wife@example.com' });
    assert.equal(c.status, 200);
    assert.equal(c.body.ok, true);
    assert.deepEqual(c.body.subscriptions.map((s) => s.id), [p.sid]);
    assert.ok(c.body.subscriptions[0].currentPeriodEnd);
    const upd = stripe.calls.filter((x) => x.name === 'subscriptions.update');
    assert.equal(upd.length, 1);
    assert.deepEqual(upd[0].args, [p.sid, { cancel_at_period_end: true }]);
    assert.equal((await query('SELECT cancel_at_period_end FROM entitlements WHERE user_id = $1', [p.userId])).rows[0].cancel_at_period_end, true);

    d = await op(a.cookie, { op: 'userDetail', email: 'wife@example.com' });
    assert.equal(d.body.doubleBilling, false);
    assert.equal(d.body.stripeLive.cancelAtPeriodEnd, true);

    // Running it again does not call Stripe again for an already-cancelling subscription.
    const again = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'wife@example.com' });
    assert.equal(again.status, 200);
    assert.equal(stripe.calls.filter((x) => x.name === 'subscriptions.update').length, 1);

    const actions = (await auditRows()).map((x) => x.action);
    assert.deepEqual(actions, ['comp.grant', 'user.view', 'sub.cancel_at_period_end', 'user.view', 'sub.cancel_at_period_end']);
    const row = (await auditRows())[2];
    assert.equal(row.admin_email, ADMIN);
    assert.equal(row.target, 'wife@example.com');
  });

  test('cancelSubAtPeriodEnd refusals: no_user, not_comped, no_subscription, payments errors', async () => {
    const a = await signInAdmin();
    let r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'nobody@example.com' });
    assert.equal(r.status, 404);
    assert.equal(r.body.error, 'no_user');

    await payingUser('notcomped@example.com');
    r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'notcomped@example.com' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'not_comped');

    await signIn('freecomp@example.com');
    await op(a.cookie, { op: 'grantComp', email: 'freecomp@example.com', until: null });
    r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'freecomp@example.com' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'no_subscription');

    // A stored subscription Stripe no longer has counts as none.
    const gone = await signIn('gonesub@example.com');
    await makePro(gone.userId);
    await op(a.cookie, { op: 'grantComp', email: 'gonesub@example.com', until: null });
    r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'gonesub@example.com' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'no_subscription');

    await payingUser('broken@example.com');
    await op(a.cookie, { op: 'grantComp', email: 'broken@example.com', until: null });
    stripe.subscriptions.update = async () => {
      throw Object.assign(new Error('api down'), { type: 'StripeAPIError' });
    };
    r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'broken@example.com' });
    assert.equal(r.status, 502);
    assert.equal(r.body.error, 'payments_error');

    const { setStripe } = await import('../lib/server/stripe.js');
    setStripe(null);
    r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'broken@example.com' });
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'payments_not_configured');
  });

  test('a short waiver that ends before the renewal is not double billing; a set cancel date counts as ending', async () => {
    const a = await signInAdmin();
    // Yearly subscriber renewing in about 300 days gets a 30-day goodwill waiver.
    const p = await payingUser('sorry@example.com', { plan: 'yearly', days: 300 });
    let g = await op(a.cookie, { op: 'grantComp', email: 'sorry@example.com', until: dayKey(30) });
    assert.equal(g.body.doubleBilling, false);
    assert.equal((await op(a.cookie, { op: 'userDetail', email: 'sorry@example.com' })).body.doubleBilling, false);
    assert.equal((await op(a.cookie, { op: 'stats' })).body.compPaying, 0);
    // A waiver that lasts past the renewal is double billing.
    g = await op(a.cookie, { op: 'grantComp', email: 'sorry@example.com', until: dayKey(400) });
    assert.equal(g.body.doubleBilling, true);
    assert.equal((await op(a.cookie, { op: 'userDetail', email: 'sorry@example.com' })).body.doubleBilling, true);
    assert.equal((await op(a.cookie, { op: 'stats' })).body.compPaying, 1);

    // cancel_at set in Stripe (a custom cancel date): not double billing, and never overwritten.
    const live = await stripe.subscriptions.retrieve(p.sid);
    await stripe.subscriptions.update(p.sid, { cancel_at: (live.items.data[0].current_period_end || 0) - 86400 });
    const before = stripe.calls.filter((x) => x.name === 'subscriptions.update').length;
    const d = await op(a.cookie, { op: 'userDetail', email: 'sorry@example.com' });
    assert.equal(d.body.stripeLive.cancelAtPeriodEnd, true);
    assert.equal(d.body.doubleBilling, false);
    const c = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'sorry@example.com' });
    assert.equal(c.status, 200);
    assert.equal(stripe.calls.filter((x) => x.name === 'subscriptions.update').length, before);
  });

  test('a Stripe change that went through is audited even when the next one fails', async () => {
    const a = await signInAdmin();
    const p = await payingUser('two@example.com', { plan: 'monthly' });
    await op(a.cookie, { op: 'grantComp', email: 'two@example.com', until: null });
    // Make the list return two live subscriptions; the second update throws.
    const realList = stripe.subscriptions.list;
    const realUpdate = stripe.subscriptions.update;
    stripe.subscriptions.list = async (params) => {
      const r = await realList.call(stripe.subscriptions, params);
      return { data: [...r.data, makeSubscription({ id: 'sub_second', customer: p.cus, userId: p.userId })] };
    };
    stripe.subscriptions.update = async (sid, params) => {
      if (sid === 'sub_second') throw Object.assign(new Error('api down'), { type: 'StripeAPIError' });
      return realUpdate.call(stripe.subscriptions, sid, params);
    };
    const r = await op(a.cookie, { op: 'cancelSubAtPeriodEnd', email: 'two@example.com' });
    assert.equal(r.status, 502);
    const rows = (await auditRows()).filter((x) => x.action === 'sub.cancel_at_period_end');
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].detail.changed, [p.sid]);
    assert.equal(rows[0].detail.failed, true);
  });

  test('stats: one user per kind, comp plus paid counted once as comp and in compPaying', async () => {
    await setup({ ADMIN_EMAILS: ADMIN, COMP_EMAILS: 'envcomp@example.com', FOUNDERS_LIMIT: '50' });
    const a = await signInAdmin();
    await payingUser('m@example.com', { plan: 'monthly' });
    await payingUser('y@example.com', { plan: 'yearly' });
    await payingUser('t@example.com', { plan: 'monthly', status: 'trialing' });
    const l = await signIn('l@example.com');
    await query(`INSERT INTO entitlements (user_id, plan, status) VALUES ($1, 'lifetime', 'active')`, [l.userId]);
    await signIn('c@example.com');
    await op(a.cookie, { op: 'grantComp', email: 'c@example.com', until: null });
    await op(a.cookie, { op: 'grantComp', email: 'pending@example.com', until: null });
    await payingUser('cp@example.com', { plan: 'yearly' });
    await op(a.cookie, { op: 'grantComp', email: 'cp@example.com', until: null });
    await signIn('envcomp@example.com');
    const expired = await signIn('expired@example.com');
    await makePro(expired.userId, { days: -2 });
    await signIn('free@example.com');
    await call(support, { method: 'POST', url: '/api/support', body: { topic: 'bug', message: 'The timer stopped mid set.' }, ip: '10.50.0.1' });

    const r = await op(a.cookie, { op: 'stats' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      users: 10, // owner, m, y, t, l, c, cp, envcomp, expired, free
      pro: { monthly: 1, yearly: 1, lifetime: 1, comp: 3, trial: 1, total: 7, play: 0 },
      compPaying: 1,
      compsPending: 1,
      foundersLeft: 49,
      foundersLimit: 50,
      tickets: { open: 1 },
      ai: { spentTodayUsd: 0, budgetUsd: 5, reportsOpen: 0 },
    });
  });
});

describe('admin support inbox and audit log', () => {
  beforeEach(async () => {
    ({ stripe } = await setup({ ADMIN_EMAILS: ADMIN }));
  });

  const post = (body, n) => call(support, { method: 'POST', url: '/api/support', body, ip: `10.51.0.${n}` });

  test('listTickets filters by status and pages; setTicket resolves and reopens with audit', async () => {
    const a = await signInAdmin();
    const t1 = await post({ topic: 'bug', message: 'First message here.', email: 'one@example.com' }, 1);
    await new Promise((r) => setTimeout(r, 5));
    const t2 = await post({ topic: 'idea', message: 'Second message here.' }, 2);
    let r = await op(a.cookie, { op: 'listTickets' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.tickets.map((t) => t.id), [t2.body.id, t1.body.id]);
    const t = r.body.tickets[1];
    assert.deepEqual(Object.keys(t).sort(), ['createdAt', 'email', 'emailed', 'id', 'message', 'meta', 'resolvedAt', 'resolvedBy', 'status', 'topic', 'userId'].sort());
    assert.equal(t.email, 'one@example.com');
    assert.equal(t.meta.signedIn, false);

    r = await op(a.cookie, { op: 'setTicket', id: t1.body.id, status: 'resolved' });
    assert.equal(r.status, 200);
    assert.equal(r.body.ticket.status, 'resolved');
    assert.equal(r.body.ticket.resolvedBy, ADMIN);
    assert.ok(r.body.ticket.resolvedAt);
    assert.deepEqual((await op(a.cookie, { op: 'listTickets' })).body.tickets.map((x) => x.id), [t2.body.id]);
    assert.deepEqual((await op(a.cookie, { op: 'listTickets', status: 'resolved' })).body.tickets.map((x) => x.id), [t1.body.id]);
    assert.equal((await op(a.cookie, { op: 'listTickets', status: 'all' })).body.tickets.length, 2);
    const page = await op(a.cookie, { op: 'listTickets', status: 'all', limit: 1 });
    assert.deepEqual(page.body.tickets.map((x) => x.id), [t2.body.id]);
    const next = await op(a.cookie, { op: 'listTickets', status: 'all', limit: 1, before: page.body.tickets[0].createdAt });
    assert.deepEqual(next.body.tickets.map((x) => x.id), [t1.body.id]);

    r = await op(a.cookie, { op: 'setTicket', id: t1.body.id, status: 'open' });
    assert.equal(r.body.ticket.status, 'open');
    assert.equal(r.body.ticket.resolvedAt, null);
    assert.deepEqual((await auditRows()).map((x) => [x.action, x.target]), [['ticket.resolve', t1.body.id], ['ticket.reopen', t1.body.id]]);

    const bad = async (body, code, status = 400) => {
      const x = await op(a.cookie, body);
      assert.equal(x.status, status, JSON.stringify(body));
      assert.equal(x.body.error, code);
    };
    await bad({ op: 'listTickets', status: 'weird' }, 'invalid_status');
    await bad({ op: 'listTickets', limit: 0 }, 'invalid_limit');
    await bad({ op: 'listTickets', limit: 101 }, 'invalid_limit');
    await bad({ op: 'listTickets', before: 'yesterday' }, 'invalid_before');
    await bad({ op: 'setTicket', id: 'nope', status: 'resolved' }, 'invalid_id');
    await bad({ op: 'setTicket', id: t1.body.id, status: 'done' }, 'invalid_status');
    await bad({ op: 'setTicket', id: '00000000-0000-4000-8000-000000000000', status: 'resolved' }, 'no_ticket', 404);
  });

  test('audit op lists newest first with paging; every write op and userDetail leaves a row', async () => {
    const a = await signInAdmin();
    await signIn('fam@example.com');
    await op(a.cookie, { op: 'grantComp', email: 'fam@example.com', until: null, note: 'family' });
    await op(a.cookie, { op: 'grantComp', email: 'fam@example.com', until: dayKey(30), note: 'family' });
    await op(a.cookie, { op: 'userDetail', email: 'fam@example.com' });
    await op(a.cookie, { op: 'revokeComp', email: 'fam@example.com' });
    // read-only ops leave nothing
    await op(a.cookie, { op: 'stats' });
    await op(a.cookie, { op: 'listComps' });
    await op(a.cookie, { op: 'searchUsers', q: 'fam' });
    await op(a.cookie, { op: 'whoami' });

    const r = await op(a.cookie, { op: 'audit' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.entries.map((e) => e.action), ['comp.revoke', 'user.view', 'comp.extend', 'comp.grant']);
    assert.ok(r.body.entries.every((e) => e.adminEmail === ADMIN && e.target === 'fam@example.com' && e.createdAt));
    const first = await op(a.cookie, { op: 'audit', limit: 2 });
    assert.equal(first.body.entries.length, 2);
    assert.equal((await op(a.cookie, { op: 'audit', limit: 201 })).body.error, 'invalid_limit');
    const all = (await auditRows()).length;
    assert.equal(all, 4);
  });

  test('cleanup deletes old resolved tickets and old audit rows only', async () => {
    const a = await signInAdmin();
    await post({ topic: 'bug', message: 'Old resolved issue.' }, 3);
    await post({ topic: 'bug', message: 'Old open issue here.' }, 4);
    await query(`UPDATE support_tickets SET status = 'resolved', resolved_at = now() - interval '400 days' WHERE message = 'Old resolved issue.'`);
    await query(`UPDATE support_tickets SET created_at = now() - interval '400 days' WHERE message = 'Old open issue here.'`);
    await op(a.cookie, { op: 'grantComp', email: 'x@example.com', until: null });
    await query(`INSERT INTO admin_audit (admin_email, action, created_at) VALUES ($1, 'comp.grant', now() - interval '800 days')`, [ADMIN]);
    const out = await cleanup();
    assert.equal(out.support_tickets, 1);
    assert.equal(out.admin_audit, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM support_tickets')).rows[0].n, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM admin_audit')).rows[0].n, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM comps')).rows[0].n, 1);
  });
});
