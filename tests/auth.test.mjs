import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, cookieFrom, query, setup, signIn } from './helpers.mjs';

const start = (await import('../lib/server/auth/start.js')).default;
const verify = (await import('../lib/server/auth/verify.js')).default;
const logout = (await import('../lib/server/auth/logout.js')).default;
const codeH = (await import('../lib/server/auth/code.js')).default;
const { magicLinkEmail } = await import('../lib/server/email.js');
const me = (await import('../api/me.js')).default;
const { makeSessionValue } = await import('../lib/server/session.js');

const startCall = (body, extra = {}) => call(start, { method: 'POST', url: '/api/auth/start', body, ...extra });
const codeCall = (body, extra = {}) => call(codeH, { method: 'POST', url: '/api/auth/code', body, ...extra });
const wrongCode = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0');
const verifyUrl = (link) => {
  const u = new URL(link);
  return u.pathname + u.search;
};

describe('POST /api/auth/start', () => {
  beforeEach(() => setup());

  test('rejects invalid emails', async () => {
    for (const email of ['', 'nope', 'a@b', 'x@y.c', 42, null, 'a b@c.com', `${'a'.repeat(65)}@ex.com`]) {
      const r = await startCall({ email });
      assert.equal(r.status, 400, `email ${email}`);
      assert.equal(r.body.error, 'invalid_email');
    }
  });

  test('returns a dev link without Resend, stores only a hash, answers the same for new and known emails', async () => {
    const a = await startCall({ email: '  Lifter@Example.com ' });
    assert.equal(a.status, 200);
    assert.equal(a.body.ok, true);
    assert.match(a.body.devLink, /^https:\/\/formpilot\.test\/api\/auth\/verify\?t=[A-Za-z0-9_-]{43}$/);
    const token = new URL(a.body.devLink).searchParams.get('t');
    const rows = (await query('SELECT token_hash, email, expires_at FROM login_tokens')).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].email, 'lifter@example.com');
    assert.notEqual(rows[0].token_hash, token);
    assert.equal(rows[0].token_hash.length, 64);
    const mins = (new Date(rows[0].expires_at) - Date.now()) / 60000;
    assert.ok(mins > 14 && mins <= 15.1, `expiry ${mins} min`);

    await signIn('known@example.com');
    const b = await startCall({ email: 'known@example.com' });
    assert.deepEqual(Object.keys(b.body).sort(), Object.keys(a.body).sort());
  });

  test('more than 5 requests per email per hour answer ok but send nothing (no lockout of the owner)', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await startCall({ email: 'spam@example.com' })).status, 200);
    const r = await startCall({ email: 'spam@example.com' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    assert.equal((await query(`SELECT count(*)::int AS n FROM login_tokens WHERE email = 'spam@example.com'`)).rows[0].n, 5);
    assert.equal((await startCall({ email: 'other@example.com' })).status, 200);
  });

  test('a new request turns off the codes of older emails, but their links still work', async () => {
    const a = await startCall({ email: 'two@example.com' });
    const b = await startCall({ email: 'two@example.com' });
    const old = await codeCall({ email: 'two@example.com', code: a.body.devCode });
    if (a.body.devCode !== b.body.devCode) assert.equal(old.status, 400);
    const v = await call(verify, { url: verifyUrl(a.body.devLink) });
    assert.equal(v.headers.location, `${APP}/#/account?signedin=1`);
    assert.equal((await query(`SELECT count(*)::int AS n FROM login_tokens WHERE email = 'two@example.com' AND code_hash IS NOT NULL AND used_at IS NULL`)).rows[0].n, 1);
  });

  test('rate limits 20 per IP per hour', async () => {
    for (let i = 0; i < 20; i++) assert.equal((await startCall({ email: `u${i}@example.com` }, { ip: '1.2.3.4' })).status, 200);
    assert.equal((await startCall({ email: 'u99@example.com' }, { ip: '1.2.3.4' })).status, 429);
    assert.equal((await startCall({ email: 'u99@example.com' }, { ip: '5.6.7.8' })).status, 200);
  });

  test('CSRF: needs X-FP, JSON content type and the app origin', async () => {
    let r = await startCall({ email: 'a@example.com' }, { headers: { 'x-fp': '0' } });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'csrf');
    r = await startCall({ email: 'a@example.com' }, { headers: { 'content-type': 'text/plain' } });
    assert.equal(r.status, 415);
    r = await startCall({ email: 'a@example.com' }, { origin: 'https://evil.example' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'bad_origin');
    r = await startCall({ email: 'a@example.com' }, { origin: APP, headers: { 'content-type': 'application/json; charset=utf-8' } });
    assert.equal(r.status, 200);
  });

  test('GET is not allowed', async () => {
    const r = await call(start, { method: 'GET' });
    assert.equal(r.status, 405);
    assert.equal(r.headers.allow, 'POST');
  });

  test('sends through Resend when RESEND_API_KEY is set (no dev link)', async () => {
    await setup({ RESEND_API_KEY: 're_test_key' });
    const realFetch = globalThis.fetch;
    const sent = [];
    globalThis.fetch = async (url, init) => {
      sent.push({ url, init });
      return new Response('{"id":"em_1"}', { status: 200 });
    };
    try {
      const r = await startCall({ email: 'mail@example.com' });
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { ok: true });
      assert.equal(sent.length, 1);
      assert.equal(sent[0].url, 'https://api.resend.com/emails');
      assert.equal(sent[0].init.headers.Authorization, 'Bearer re_test_key');
      const payload = JSON.parse(sent[0].init.body);
      assert.deepEqual(payload.to, ['mail@example.com']);
      assert.match(payload.text, /https:\/\/formpilot\.test\/api\/auth\/verify\?t=/);
      assert.ok(!/—/.test(payload.text + payload.html + payload.subject), 'no em dashes');

      globalThis.fetch = async () => new Response('nope', { status: 500 });
      const f = await startCall({ email: 'mail2@example.com' });
      assert.equal(f.status, 502);
      assert.equal(f.body.error, 'email_failed');
      assert.equal((await query(`SELECT count(*)::int AS n FROM login_tokens WHERE email = 'mail2@example.com'`)).rows[0].n, 0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test('production without RESEND_API_KEY refuses instead of leaking a link', async () => {
    await setup({ VERCEL_ENV: 'production' });
    const r = await startCall({ email: 'prod@example.com' });
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'email_not_configured');
    assert.equal(r.body.devLink, undefined);
  });
});

describe('GET /api/auth/verify', () => {
  beforeEach(() => setup());

  test('signs in once, sets a secure session cookie and redirects', async () => {
    const s = await startCall({ email: 'New@Example.com' });
    const r = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(r.status, 302);
    assert.equal(r.headers.location, `${APP}/#/account?signedin=1`);
    const sc = [].concat(r.headers['set-cookie'])[0];
    for (const part of ['fp_session=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=7776000']) assert.ok(sc.includes(part), part);
    const users = (await query('SELECT email FROM users')).rows;
    assert.deepEqual(users, [{ email: 'new@example.com' }]);

    const again = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(again.status, 302);
    assert.equal(again.headers.location, `${APP}/#/account?signin=expired`);
    assert.equal(cookieFrom(again), null);
  });

  test('expired, unknown and malformed tokens redirect to signin=expired', async () => {
    const s = await startCall({ email: 'late@example.com' });
    await query(`UPDATE login_tokens SET expires_at = now() - interval '1 second'`);
    for (const url of [verifyUrl(s.body.devLink), `/api/auth/verify?t=${'A'.repeat(43)}`, '/api/auth/verify?t=short', '/api/auth/verify']) {
      const r = await call(verify, { url });
      assert.equal(r.status, 302);
      assert.equal(r.headers.location, `${APP}/#/account?signin=expired`, url);
    }
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0);
  });

  test('a HEAD request (link scanner) does not use up the token', async () => {
    const s = await startCall({ email: 'scan@example.com' });
    const h = await call(verify, { method: 'HEAD', url: verifyUrl(s.body.devLink) });
    assert.equal(h.status, 302);
    assert.equal(cookieFrom(h), null);
    const r = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(r.headers.location, `${APP}/#/account?signedin=1`);
  });

  test('same email signs in to the same user', async () => {
    const a = await signIn('same@example.com');
    const b = await signIn('SAME@example.com');
    assert.equal(a.userId, b.userId);
  });
});

describe('sessions', () => {
  beforeEach(() => setup());
  const whoami = async (cookie) => (await call(me, { url: '/api/me', cookie })).body.user;

  test('valid cookie identifies the user', async () => {
    const { cookie, email } = await signIn('me@example.com');
    assert.equal((await whoami(cookie)).email, email);
  });

  test('tampered, swapped, expired or foreign cookies are ignored', async () => {
    const a = await signIn('a@example.com');
    const b = await signIn('b@example.com');
    const [, value] = a.cookie.split('=');
    const [uid, exp, sig] = value.split('.');
    const bUid = Buffer.from(b.userId).toString('base64url');
    const flip = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    const cases = [
      `fp_session=${uid}.${exp}.${flip}`,
      `fp_session=${bUid}.${exp}.${sig}`,
      `fp_session=${uid}.${Number(exp) + 1000}.${sig}`,
      `fp_session=${uid}.${exp}`,
      'fp_session=garbage',
      `fp_session=${Buffer.from('not-a-uuid').toString('base64url')}.${exp}.${sig}`,
    ];
    for (const c of cases) assert.equal(await whoami(c), null, c);

    const expired = makeSessionValue({ id: a.userId, session_version: 1 }, Date.now() - 91 * 86400 * 1000);
    assert.equal(await whoami(`fp_session=${expired}`), null);
    const otherSecret = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = 'another-secret-another-secret-another-secret!';
    const forged = makeSessionValue({ id: a.userId, session_version: 1 });
    process.env.SESSION_SECRET = otherSecret;
    assert.equal(await whoami(`fp_session=${forged}`), null);
  });

  test('logout clears the cookie and signs out every device', async () => {
    const first = await signIn('multi@example.com');
    const second = await signIn('multi@example.com');
    const r = await call(logout, { method: 'POST', url: '/api/auth/logout', cookie: first.cookie });
    assert.equal(r.status, 200);
    const sc = [].concat(r.headers['set-cookie'])[0];
    assert.match(sc, /^fp_session=;/);
    assert.match(sc, /Max-Age=0/);
    assert.equal(await whoami(first.cookie), null);
    assert.equal(await whoami(second.cookie), null);
    const third = await signIn('multi@example.com');
    assert.equal((await whoami(third.cookie)).email, 'multi@example.com');
  });

  test('logout needs the CSRF header', async () => {
    const { cookie } = await signIn('csrf@example.com');
    const r = await call(logout, { method: 'POST', cookie, csrf: false });
    assert.equal(r.status, 403);
    assert.equal((await whoami(cookie)).email, 'csrf@example.com');
  });
});

describe('POST /api/auth/code', () => {
  beforeEach(() => setup());
  const whoami = async (cookie) => (await call(me, { url: '/api/me', cookie })).body.user;

  test('start returns a 6-digit dev code and stores only a hash of it', async () => {
    const s = await startCall({ email: 'code@example.com' });
    assert.match(s.body.devCode, /^\d{6}$/);
    const row = (await query('SELECT code_hash, code_attempts FROM login_tokens')).rows[0];
    assert.equal(row.code_hash.length, 64);
    assert.ok(!row.code_hash.includes(s.body.devCode));
    assert.equal(row.code_attempts, 0);
  });

  test('the right code signs in with the same session cookie and works once', async () => {
    const s = await startCall({ email: 'Code@Example.com' });
    const r = await codeCall({ email: ' code@example.com ', code: s.body.devCode });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    const sc = [].concat(r.headers['set-cookie'])[0];
    for (const part of ['fp_session=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=7776000']) assert.ok(sc.includes(part), part);
    assert.equal((await whoami(cookieFrom(r))).email, 'code@example.com');

    const again = await codeCall({ email: 'code@example.com', code: s.body.devCode });
    assert.equal(again.status, 400);
    assert.equal(again.body.error, 'invalid_code');
    assert.equal(cookieFrom(again), null);
    // the link from the same email is spent too
    const v = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(v.headers.location, `${APP}/#/account?signin=expired`);
  });

  test('accepts "123 456" style input and signs in to the same user as the link', async () => {
    const a = await signIn('both@example.com');
    const s = await startCall({ email: 'both@example.com' });
    const spaced = `${s.body.devCode.slice(0, 3)} ${s.body.devCode.slice(3)}`;
    const r = await codeCall({ email: 'both@example.com', code: spaced });
    assert.equal(r.status, 200);
    assert.equal((await whoami(cookieFrom(r))).id, a.userId);
  });

  test('a wrong code fails; 5 wrong codes kill the code but not the emailed link', async () => {
    const s = await startCall({ email: 'guess@example.com' });
    const bad = wrongCode(s.body.devCode);
    for (let i = 0; i < 5; i++) {
      const r = await codeCall({ email: 'guess@example.com', code: bad });
      assert.equal(r.status, 400, `try ${i + 1}`);
      assert.equal(r.body.error, 'invalid_code');
      assert.equal(cookieFrom(r), null);
    }
    const right = await codeCall({ email: 'guess@example.com', code: s.body.devCode });
    assert.equal(right.status, 400);
    assert.equal(right.body.error, 'invalid_code');
    assert.equal(cookieFrom(right), null);
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0);
    // junk codes from a stranger must not lock the owner out of the link
    const v = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(v.headers.location, `${APP}/#/account?signedin=1`);
  });

  test('4 wrong codes still leave the right code working', async () => {
    const s = await startCall({ email: 'typo@example.com' });
    for (let i = 0; i < 4; i++) assert.equal((await codeCall({ email: 'typo@example.com', code: wrongCode(s.body.devCode) })).status, 400);
    const r = await codeCall({ email: 'typo@example.com', code: s.body.devCode });
    assert.equal(r.status, 200);
  });

  test('an expired code is refused', async () => {
    const s = await startCall({ email: 'old@example.com' });
    await query(`UPDATE login_tokens SET expires_at = now() - interval '1 second'`);
    const r = await codeCall({ email: 'old@example.com', code: s.body.devCode });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_code');
    assert.equal(cookieFrom(r), null);
  });

  test('a token already used through the link refuses its code', async () => {
    const s = await startCall({ email: 'linked@example.com' });
    const v = await call(verify, { url: verifyUrl(s.body.devLink) });
    assert.equal(v.headers.location, `${APP}/#/account?signedin=1`);
    const r = await codeCall({ email: 'linked@example.com', code: s.body.devCode });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_code');
  });

  test("a code only works for the email it was sent to", async () => {
    const s = await startCall({ email: 'owner@example.com' });
    await startCall({ email: 'thief@example.com' });
    const r = await codeCall({ email: 'thief@example.com', code: s.body.devCode });
    // the thief's own code is different with near certainty; if they collide, skip the check
    const thiefRow = (await query(`SELECT token_hash, code_hash FROM login_tokens WHERE email = 'thief@example.com'`)).rows[0];
    const { codeMatches } = await import('../lib/server/logincode.js');
    if (!codeMatches(thiefRow.token_hash, s.body.devCode, thiefRow.code_hash)) assert.equal(r.status, 400);
  });

  test('rejects bad input', async () => {
    let r = await codeCall({ email: 'nope', code: '123456' });
    assert.equal(r.body.error, 'invalid_email');
    for (const code of ['', '12345', '1234567', 'abcdef', null, undefined, {}]) {
      r = await codeCall({ email: 'x@example.com', code });
      assert.equal(r.status, 400, String(code));
      assert.equal(r.body.error, 'invalid_code');
    }
  });

  test('CSRF rules match the other POSTs and GET is not allowed', async () => {
    const s = await startCall({ email: 'csrfcode@example.com' });
    let r = await codeCall({ email: 'csrfcode@example.com', code: s.body.devCode }, { headers: { 'x-fp': '0' } });
    assert.equal(r.status, 403);
    r = await codeCall({ email: 'csrfcode@example.com', code: s.body.devCode }, { headers: { 'content-type': 'text/plain' } });
    assert.equal(r.status, 415);
    r = await codeCall({ email: 'csrfcode@example.com', code: s.body.devCode }, { origin: 'https://evil.example' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, 'bad_origin');
    assert.equal((await query('SELECT code_attempts FROM login_tokens')).rows[0].code_attempts, 0);
    r = await call(codeH, { method: 'GET' });
    assert.equal(r.status, 405);
    r = await codeCall({ email: 'csrfcode@example.com', code: s.body.devCode }, { origin: APP });
    assert.equal(r.status, 200);
  });

  test('rate limited per IP, per IP and email, and 20 wrong codes a day lock code sign-in for that email', async () => {
    const { CODE_FAILS_PER_DAY } = await import('../lib/server/auth/code.js');
    // 10 tries an hour from one IP for one email
    for (let i = 0; i < 10; i++) await codeCall({ email: 'pair@example.com', code: '000000' }, { ip: '9.9.9.4' });
    let r = await codeCall({ email: 'pair@example.com', code: '000000' }, { ip: '9.9.9.4' });
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'rate_limited');
    // malformed codes are refused without counting against the email
    for (let i = 0; i < 25; i++) await codeCall({ email: 'flood@example.com', code: 'abc' }, { ip: `8.8.${i}.1` });
    const s = await startCall({ email: 'flood@example.com' });
    r = await codeCall({ email: 'flood@example.com', code: s.body.devCode }, { ip: '7.7.7.7' });
    assert.equal(r.status, 200, 'malformed junk does not lock the owner out');
    // wrong codes from many IPs: after the daily cap, even the right code is refused, but the link works
    const s2 = await startCall({ email: 'locked@example.com' });
    const bad = wrongCode(s2.body.devCode);
    for (let i = 0; i < CODE_FAILS_PER_DAY; i++) await codeCall({ email: 'locked@example.com', code: bad }, { ip: `6.6.${i}.1` });
    const s3 = await startCall({ email: 'locked@example.com' });
    r = await codeCall({ email: 'locked@example.com', code: s3.body.devCode }, { ip: '5.5.5.5' });
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'code_locked');
    const v = await call(verify, { url: verifyUrl(s3.body.devLink) });
    assert.equal(v.headers.location, `${APP}/#/account?signedin=1`);
    // per IP
    for (let i = 0; i < 30; i++) await codeCall({ email: `ip${i}@example.com`, code: '000000' }, { ip: '9.9.9.3' });
    r = await codeCall({ email: 'fresh@example.com', code: '000000' }, { ip: '9.9.9.3' });
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'rate_limited');
  });

  test('the email shows the code prominently plus the link, with no em dashes', () => {
    const { subject, text, html } = magicLinkEmail('https://formpilot.test/api/auth/verify?t=abc', '042917');
    assert.match(subject, /042917/);
    assert.match(text, /042917/);
    assert.match(text, /https:\/\/formpilot\.test\/api\/auth\/verify\?t=abc/);
    assert.match(html, /042 917/);
    assert.match(html, /href="https:\/\/formpilot\.test\/api\/auth\/verify\?t=abc"/);
    assert.ok(!/\u2014/.test(subject + text + html));
  });
});
