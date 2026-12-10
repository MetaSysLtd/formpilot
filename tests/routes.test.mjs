import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { call, setup } from './helpers.mjs';

const router = (await import('../api/auth/[action].js')).default;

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
