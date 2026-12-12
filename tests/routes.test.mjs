import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { call, setup, signIn } from './helpers.mjs';

const router = (await import('../api/auth/[action].js')).default;
const billing = (await import('../api/billing/[action].js')).default;

function countFunctions(dir) {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) n += countFunctions(p);
    else if (name.endsWith('.js')) n += 1;
  }
  return n;
}

describe('serverless function budget', () => {
  test('api/ has at most 12 functions (Vercel Hobby limit per deployment)', () => {
    const n = countFunctions(new URL('../api', import.meta.url).pathname);
    assert.ok(n <= 12, `api/ has ${n} functions; fold some into a shared [param].js router`);
  });

  test('billing is one router; the old checkout and portal functions are gone', () => {
    const api = (p) => new URL(`../api/${p}`, import.meta.url).pathname;
    assert.ok(existsSync(api('billing/[action].js')));
    assert.equal(existsSync(api('checkout.js')), false);
    assert.equal(existsSync(api('portal.js')), false);
    // the phase 3 plan: billing router plus api/ai.js still fit in 12
    const n = countFunctions(new URL('../api', import.meta.url).pathname) + (existsSync(api('ai.js')) ? 0 : 1);
    assert.ok(n <= 12, `with api/ai.js, api/ would have ${n} functions`);
  });
});

describe('api/billing/[action].js router', () => {
  beforeEach(setup);

  test('dispatches checkout, portal, play-verify and play-rtdn by the last path segment', async () => {
    const { cookie } = await signIn('router@example.test');
    const c = await call(billing, { method: 'POST', url: '/api/billing/checkout', cookie, body: { plan: 'monthly' } });
    assert.equal(c.status, 200);
    assert.match(c.body.url, /^https:\/\/checkout\.stripe\.test\//);
    const p = await call(billing, { method: 'POST', url: '/api/billing/portal', cookie, body: {} });
    assert.equal(p.status, 200); // the customer was created by checkout above
    const v = await call(billing, { method: 'POST', url: '/api/billing/play-verify', cookie, body: { productId: 'pro_monthly', purchaseToken: 'tok_abcdefghij' } });
    assert.equal(v.status, 503);
    assert.equal(v.body.error, 'play_not_configured');
    const n = await call(billing, { method: 'POST', url: '/api/billing/play-rtdn', body: {}, csrf: false });
    assert.equal(n.status, 503);
  });

  test('the old /api/checkout and /api/portal paths (rewritten here) still work', async () => {
    const { cookie } = await signIn('oldpaths@example.test');
    assert.equal((await call(billing, { method: 'POST', url: '/api/checkout', cookie, body: { plan: 'yearly' } })).status, 200);
    assert.equal((await call(billing, { method: 'POST', url: '/api/portal', cookie, body: {} })).status, 200);
  });

  test('falls back to req.query.action', async () => {
    const { mockReq, mockRes } = await import('./helpers.mjs');
    const req = mockReq({ method: 'POST', url: '/api/billing', headers: { 'x-fp': '1', 'content-type': 'application/json' }, body: { plan: 'monthly' } });
    req.query = { action: 'checkout' };
    const res = mockRes();
    await billing(req, res);
    assert.equal(res.statusCode, 401); // reached checkout, which needs sign-in
  });

  test('unknown or inherited names answer 404', async () => {
    for (const url of ['/api/billing/nope', '/api/billing/constructor', '/api/billing/__proto__', '/api/billing/hasOwnProperty', '/api/billing/']) {
      const r = await call(billing, { method: 'POST', url, body: {} });
      assert.equal(r.status, 404, url);
      assert.equal(r.body.error, 'not_found');
    }
  });

  test('the moved checkout module keeps its exports', async () => {
    const m = await import('../lib/server/billing/checkout.js');
    assert.equal(typeof m.ensureCustomer, 'function');
    assert.equal(m.TRIAL_DAYS, 7);
    assert.equal(m.LIFETIME_SESSION_MINUTES, 31);
  });
});

describe('api/auth/[action].js router', () => {
  beforeEach(setup);

  test('dispatches by the last path segment', async () => {
    const r = await call(router, { method: 'POST', url: '/api/auth/start', body: { email: 'route@example.test' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    const out = await call(router, { method: 'POST', url: '/api/auth/logout', body: {} });
    assert.equal(out.status, 200);
    const v = await call(router, { method: 'GET', url: '/api/auth/verify?t=short' });
    assert.equal(v.status, 302);
  });

  test('unknown or inherited names answer 404', async () => {
    for (const url of ['/api/auth/nope', '/api/auth/constructor', '/api/auth/__proto__', '/api/auth/']) {
      const r = await call(router, { method: 'POST', url, body: {} });
      assert.equal(r.status, 404, url);
    }
  });
});
