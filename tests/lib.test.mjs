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
    assert.deepEqual(tables, ['admin_audit', 'comps', 'counters', 'entitlements', 'lifetime_holds', 'lifetime_sales', 'login_tokens', 'migrations', 'rate_limits', 'stripe_events', 'support_tickets', 'sync_state', 'trial_ledger', 'users']);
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
