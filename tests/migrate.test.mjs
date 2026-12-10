import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, query, setup } from './helpers.mjs';

const migrate = (await import('../api/migrate.js')).default;
const OLD = 'https://metasysltd.github.io';
const post = (body, extra = {}) => call(migrate, { method: 'POST', url: '/api/migrate', origin: OLD, body, ...extra });
const get = (code, extra = {}) => call(migrate, { url: `/api/migrate?code=${encodeURIComponent(code)}`, ...extra });

describe('/api/migrate', () => {
  beforeEach(() => setup());

  test('CORS preflight is allowed only from MIGRATE_ORIGINS', async () => {
    let r = await call(migrate, { method: 'OPTIONS', origin: OLD });
    assert.equal(r.status, 204);
    assert.equal(r.headers['access-control-allow-origin'], OLD);
    assert.match(r.headers['access-control-allow-headers'], /X-FP/);
    assert.match(r.headers['access-control-allow-methods'], /POST/);
    r = await call(migrate, { method: 'OPTIONS', origin: 'https://evil.example' });
    assert.equal(r.status, 403);
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  });

  test('POST from the old site stores the state under a hashed code for 48 h', async () => {
    const state = { onboarded: true, sessions: { '2026-12-01': { u: 5 } } };
    const r = await post({ state });
    assert.equal(r.status, 200);
    assert.equal(r.headers['access-control-allow-origin'], OLD);
    assert.match(r.body.code, /^[A-Za-z0-9_-]{22}$/);
    const rows = (await query('SELECT code_hash, expires_at FROM migrations')).rows;
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].code_hash, r.body.code);
    const hours = (new Date(rows[0].expires_at) - Date.now()) / 3600000;
    assert.ok(hours > 47.9 && hours <= 48.01, `ttl ${hours}`);
  });

  test('POST from other origins is refused', async () => {
    const r = await post({ state: { a: 1 } }, { origin: 'https://evil.example' });
    assert.equal(r.status, 403);
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    assert.equal((await query('SELECT count(*)::int AS n FROM migrations')).rows[0].n, 0);
  });

  test('MIGRATE_ORIGINS can be changed', async () => {
    await setup({ MIGRATE_ORIGINS: 'https://old.example, https://older.example/' });
    assert.equal((await post({ state: {} }, { origin: 'https://older.example' })).status, 200);
    assert.equal((await post({ state: {} })).status, 403);
  });

  test('validates state, caps size, rate limits 20 per IP per hour', async () => {
    assert.equal((await post({ state: [] })).body.error, 'invalid_state');
    assert.equal((await post({})).body.error, 'invalid_state');
    assert.equal((await post({ state: { b: 'x'.repeat(1.6 * 1024 * 1024) } })).status, 413);
    await setup();
    for (let i = 0; i < 20; i++) assert.equal((await post({ state: { i } }, { ip: '9.9.9.9' })).status, 200);
    const r = await post({ state: {} }, { ip: '9.9.9.9' });
    assert.equal(r.status, 429);
    assert.equal(r.headers['access-control-allow-origin'], OLD, 'errors still readable cross-origin');
  });

  test('GET returns the state once on the new site, then it is gone', async () => {
    const state = { name: 'brother', sessions: { a: 1 } };
    const { code } = (await post({ state })).body;
    let r = await get(code, { origin: OLD });
    assert.equal(r.status, 403, 'not readable from the old site');
    r = await get(code);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { state });
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    r = await get(code, { origin: APP });
    assert.equal(r.status, 404);
    assert.equal(r.body.error, 'not_found');
  });

  test('expired or bogus codes are not found', async () => {
    const { code } = (await post({ state: { a: 1 } })).body;
    await query(`UPDATE migrations SET expires_at = now() - interval '1 minute'`);
    assert.equal((await get(code)).status, 404);
    assert.equal((await get('short')).status, 404);
    assert.equal((await get('A'.repeat(22))).status, 404);
  });
});
