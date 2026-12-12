import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, test } from 'node:test';
import { setup } from './helpers.mjs';

const { splitSql, applySchema, readSchema } = await import('../lib/server/db.js');
const { parseCookies, readRawBody, HttpError, checkCsrf } = await import('../lib/server/http.js');
const { subscriptionPeriodEnd, planForPrice } = await import('../lib/server/entitlements.js');
const { normalizeEmail } = await import('../lib/server/auth/start.js');

describe('lib', () => {
  test('schema splits into statements and is idempotent', async () => {
    const { db } = await setup();
    const stmts = splitSql(await readSchema());
    assert.ok(stmts.length >= 10);
    assert.ok(stmts.every((s) => !s.includes('--')));
    await applySchema(db);
    await applySchema(db);
    const tables = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`)).rows.map((r) => r.table_name);
    assert.deepEqual(tables, ['admin_audit', 'ai_reports', 'ai_usage', 'comps', 'counters', 'entitlements', 'lifetime_holds', 'lifetime_sales', 'login_tokens', 'migrations', 'play_events', 'play_purchases', 'rate_limits', 'stripe_events', 'support_tickets', 'sync_state', 'trial_ledger', 'users']);
  });

  test('phase 3 columns exist and deleting a user keeps AI spend and Play purchases (user_id becomes NULL)', async () => {
    const { db } = await setup();
    const col = await db.query(`SELECT data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'ai_consent_at'`);
    assert.equal(col.rows[0]?.data_type, 'timestamp with time zone');
    const u = (await db.query(`INSERT INTO users (email) VALUES ('p3@example.com') RETURNING id`)).rows[0];
    await db.query(`INSERT INTO ai_usage (user_id, feature, status, cost_usd) VALUES ($1, 'coach', 'ok', 0.0011)`, [u.id]);
    await db.query(`INSERT INTO ai_reports (user_id, feature, reason, reply) VALUES ($1, 'coach', 'wrong', 'text')`, [u.id]);
    await db.query(`INSERT INTO play_purchases (purchase_token, user_id, product_id, kind, state) VALUES ('tok_1', $1, 'pro_yearly', 'subscription', 'SUBSCRIPTION_STATE_ACTIVE')`, [u.id]);
    await db.query('DELETE FROM users WHERE id = $1', [u.id]);
    const usage = (await db.query('SELECT user_id, cost_usd FROM ai_usage')).rows;
    assert.equal(usage.length, 1);
    assert.equal(usage[0].user_id, null);
    assert.equal(Number(usage[0].cost_usd), 0.0011);
    assert.equal((await db.query('SELECT user_id FROM play_purchases')).rows[0].user_id, null);
    assert.equal((await db.query('SELECT user_id FROM ai_reports')).rows[0].user_id, null);
  });

  test('phase 3 env getters: safe defaults when unset', async () => {
    await setup();
    const env = await import('../lib/server/env.js');
    assert.deepEqual(
      { configured: env.aiConfig().configured, model: env.aiConfig().model, safety: env.aiConfig().safetyCheck },
      { configured: false, model: 'deepseek-flash', safety: 'high' },
    );
    assert.deepEqual(env.aiCaps(), { coach: 20, parse: 5, review: 2 });
    assert.deepEqual(env.aiPrices(), { inPerM: 0.3, outPerM: 1.2 });
    assert.equal(env.aiDailyBudgetUsd(), 5);
    assert.equal(env.aiDisabledCountries().size, 0);
    assert.equal(env.playConfig().configured, false);
    assert.equal(env.playConfig().packageName, 'com.metasysltd.formpilot');
    assert.equal(env.playServiceAccount(), null);
    assert.equal(env.reviewerLogin(), null);
  });

  test('phase 3 env getters: AI_FAKE is refused in production, values are validated', async () => {
    const env = await import('../lib/server/env.js');
    await setup({ AI_FAKE: '1' });
    assert.equal(env.aiConfig().configured, true);
    assert.equal(env.aiConfig().fake, true);
    await setup({ AI_FAKE: '1', NODE_ENV: 'production' });
    const err = console.error;
    console.error = () => {};
    try {
      assert.equal(env.aiFake(), false);
      assert.equal(env.aiConfig().configured, false);
    } finally {
      console.error = err;
    }
    await setup({ AI_SAFETY_CHECK: 'nonsense', AI_CAP_COACH: '7', AI_CAP_PARSE: '-1', AI_DAILY_BUDGET_USD: 'x', AI_DISABLED_COUNTRIES: 'it, kr ,usa,', AI_PRICE_IN_PER_M: '0.15' });
    assert.equal(env.aiConfig().safetyCheck, 'high');
    assert.deepEqual(env.aiCaps(), { coach: 7, parse: 5, review: 2 });
    assert.equal(env.aiDailyBudgetUsd(), 5);
    assert.deepEqual([...env.aiDisabledCountries()].sort(), ['IT', 'KR']);
    assert.equal(env.aiPrices().inPerM, 0.15);
    await setup({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify({ client_email: 'sa@p.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n' })).toString('base64') });
    assert.equal(env.playServiceAccount().clientEmail, 'sa@p.iam.gserviceaccount.com');
    assert.equal(env.playConfig().configured, true);
    await setup({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: 'not-json' });
    assert.throws(() => env.playServiceAccount(), (e) => e.setting === 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  });

  test('reviewerLogin: both set, 6 digits, not trivial, never an admin', async () => {
    const env = await import('../lib/server/env.js');
    await setup({ REVIEWER_EMAIL: ' Reviewer@Example.com ', REVIEWER_CODE: '482915' });
    assert.deepEqual(env.reviewerLogin(), { email: 'reviewer@example.com', code: '482915' });
    for (const code of ['12345', '1234567', 'abcdef', '111111', '123456']) {
      await setup({ REVIEWER_EMAIL: 'reviewer@example.com', REVIEWER_CODE: code });
      assert.equal(env.reviewerLogin(), null, code);
    }
    await setup({ REVIEWER_EMAIL: 'reviewer@example.com' });
    assert.equal(env.reviewerLogin(), null);
    await setup({ REVIEWER_EMAIL: 'reviewer@example.com', REVIEWER_CODE: '482915', ADMIN_EMAILS: 'reviewer@example.com' });
    assert.equal(env.reviewerLogin(), null);
  });

  test('parseCookies', () => {
    assert.deepEqual(parseCookies({ headers: { cookie: 'a=1; fp_session=x.y.z; b="q%20r"' } }), { a: '1', fp_session: 'x.y.z', b: 'q r' });
    assert.deepEqual(parseCookies({ headers: {} }), {});
  });

  test('readRawBody honours the limit and Content-Length', async () => {
    const mk = (buf, headers = {}) => Object.assign(Readable.from([buf]), { headers });
    assert.equal((await readRawBody(mk(Buffer.from('hello')), 10)).toString(), 'hello');
    await assert.rejects(readRawBody(mk(Buffer.alloc(11)), 10), (e) => e instanceof HttpError && e.status === 413);
    await assert.rejects(readRawBody(mk(Buffer.alloc(1), { 'content-length': '999' }), 10), (e) => e.status === 413);
  });

  test('checkCsrf rejects the literal "null" origin', () => {
    const req = { headers: { 'x-fp': '1', 'content-type': 'application/json', origin: 'null' } };
    assert.throws(() => checkCsrf(req, ['https://formpilot.test']), (e) => e.code === 'bad_origin');
  });

  test('subscription period end works with old and new Stripe shapes', () => {
    assert.equal(subscriptionPeriodEnd({ current_period_end: 100, items: { data: [] } }), 100);
    assert.equal(subscriptionPeriodEnd({ items: { data: [{ current_period_end: 200 }, { current_period_end: 300 }] } }), 300);
    assert.equal(subscriptionPeriodEnd({ status: 'trialing', trial_end: 400, items: { data: [{ current_period_end: 350 }] } }), 400);
    assert.equal(subscriptionPeriodEnd({ items: { data: [] } }), null);
  });

  test('planForPrice', async () => {
    await setup();
    assert.equal(planForPrice('price_monthly'), 'monthly');
    assert.equal(planForPrice('price_yearly'), 'yearly');
    assert.equal(planForPrice('price_unknown', 'yearly'), 'yearly');
    assert.equal(planForPrice('price_unknown', 'lifetime'), null);
  });

  test('normalizeEmail', () => {
    assert.equal(normalizeEmail(' A.B+gym@Example.COM '), 'a.b+gym@example.com');
    assert.equal(normalizeEmail('a@b.co'), 'a@b.co');
    assert.equal(normalizeEmail('bad<x>@example.com'), null);
    assert.equal(normalizeEmail('x@example.com\n'), 'x@example.com');
    assert.equal(normalizeEmail('x\u0000y@example.com'), null);
  });
});
