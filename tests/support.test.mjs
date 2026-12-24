// POST /api/support, the support email, account deletion and export of tickets, the schema,
// and static checks on the support and legal pages.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, test } from 'node:test';
import { APP, call, makePro, query, setup, signIn } from './helpers.mjs';

const support = (await import('../api/support.js')).default;
const account = (await import('../api/account.js')).default;
const exportH = (await import('../api/export.js')).default;
const { applySchema, SCHEMA_PATCHES } = await import('../lib/server/db.js');
const { cleanMessage, cleanMeta, normalizeEmail, TOPICS, validateSupport } = await import('../lib/server/support.js');
const startMod = await import('../lib/server/auth/start.js');
const { supportEmailContent } = await import('../lib/server/email.js');

let n = 0;
const post = (body, extra = {}) => call(support, { method: 'POST', url: '/api/support', body, ip: `10.70.${Math.floor(++n / 250)}.${n % 250}`, ...extra });
const tickets = async () => (await query('SELECT * FROM support_tickets ORDER BY created_at')).rows;
const GOOD = { topic: 'bug', message: 'The rest timer did not beep today.' };
// Sign in through the dev code path even while a Resend key is set for the test.
async function signInNoMail(email) {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    return await signIn(email);
  } finally {
    if (key !== undefined) process.env.RESEND_API_KEY = key;
  }
}

async function withFetch(impl, fn) {
  const real = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init, payload: JSON.parse(init.body) });
    return impl(url, init);
  };
  try {
    await fn(sent);
  } finally {
    globalThis.fetch = real;
  }
}

describe('POST /api/support', () => {
  beforeEach(() => setup());

  test('signed out: stores the ticket, dev mode does not email', async () => {
    await withFetch(() => new Response('{}'), async (sent) => {
      const r = await post({ ...GOOD, email: ' Me@Example.com ', meta: { appVersion: 1, route: '#/support', plan: 'free', evil: 'x', extra: { a: 1 } } }, { headers: { 'user-agent': 'TestPhone/1.0' } });
      assert.equal(r.status, 200);
      assert.equal(r.body.ok, true);
      assert.equal(r.body.dev, true);
      assert.match(r.body.id, /^[0-9a-f-]{36}$/);
      assert.equal(sent.length, 0);
    });
    const [t] = await tickets();
    assert.equal(t.email, 'me@example.com');
    assert.equal(t.user_id, null);
    assert.equal(t.topic, 'bug');
    assert.equal(t.message, GOOD.message);
    assert.equal(t.status, 'open');
    assert.equal(t.emailed, false);
    // A signed-out plan is only a claim, stored apart from the server-checked plan.
    assert.deepEqual(t.meta, { appVersion: '1', route: '#/support', clientPlan: 'free', ua: 'TestPhone/1.0', signedIn: false });
  });

  test('signed out without an email is fine; a bad email is 400', async () => {
    assert.equal((await post({ ...GOOD })).status, 200);
    assert.equal((await post({ ...GOOD, email: '' })).status, 200);
    const r = await post({ ...GOOD, email: 'not-an-email' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_email');
    assert.equal((await tickets()).length, 2);
  });

  test('signed in uses the session email and ignores the body email', async () => {
    const u = await signIn('member@example.com');
    await makePro(u.userId, { plan: 'monthly' });
    const r = await post({ ...GOOD, email: 'someone-else@example.com', meta: { plan: 'lifetime' } }, { cookie: u.cookie });
    assert.equal(r.status, 200);
    const [t] = await tickets();
    assert.equal(t.email, 'member@example.com');
    assert.equal(t.user_id, u.userId);
    assert.equal(t.meta.signedIn, true);
    assert.equal(t.meta.plan, 'monthly'); // the server's plan, never the one the app claims
    assert.equal(t.meta.clientPlan, undefined);
  });

  test('topic and message validation', async () => {
    const bad = async (body, code) => {
      const r = await post(body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.body.error, code);
    };
    await bad({ message: GOOD.message }, 'invalid_topic');
    await bad({ topic: 'hack', message: GOOD.message }, 'invalid_topic');
    await bad({ topic: '__proto__', message: GOOD.message }, 'invalid_topic');
    await bad({ topic: 'bug' }, 'invalid_message');
    await bad({ topic: 'bug', message: '   short   ' }, 'invalid_message');
    await bad({ topic: 'bug', message: '\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u000b' }, 'invalid_message');
    await bad({ topic: 'bug', message: 'x'.repeat(4001) }, 'invalid_message');
    assert.equal((await post({ topic: 'other', message: 'x'.repeat(4000) })).status, 200);
    assert.equal((await tickets()).length, 1);
  });

  test('CSRF rules, GET 405, 16 KB body limit', async () => {
    assert.equal((await post(GOOD, { csrf: false })).status, 403);
    assert.equal((await post(GOOD, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await post(GOOD, { origin: APP })).status, 200);
    assert.equal((await call(support, { url: '/api/support' })).status, 405);
    assert.equal((await post({ ...GOOD, message: 'x'.repeat(17000) })).status, 413);
  });

  test('honeypot: answers ok and stores nothing', async () => {
    const r = await post({ ...GOOD, website: 'http://spam.example' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    assert.equal((await tickets()).length, 0);
  });

  test('the 6th message from one IP in an hour is 429; 11th from one person in a day is 429', async () => {
    const ip = '10.99.0.1';
    for (let i = 0; i < 5; i++) assert.equal((await post(GOOD, { ip })).status, 200);
    const r = await post(GOOD, { ip });
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'rate_limited');
    assert.equal((await tickets()).length, 5);

    const u = await signIn('chatty@example.com');
    for (let i = 0; i < 10; i++) assert.equal((await post(GOOD, { cookie: u.cookie })).status, 200);
    assert.equal((await post(GOOD, { cookie: u.cookie })).status, 429);
    // signed out with the same email counts as the same person only by email (not by account)
    for (let i = 0; i < 10; i++) assert.equal((await post({ ...GOOD, email: 'loud@example.com' })).status, 200);
    assert.equal((await post({ ...GOOD, email: 'LOUD@example.com' })).status, 429);
  });

  test('with RESEND_API_KEY: emails SUPPORT_EMAIL (or the default) with reply_to and escaped HTML', async () => {
    await setup({ RESEND_API_KEY: 're_test_key' });
    await withFetch(() => new Response('{"id":"em_1"}', { status: 200 }), async (sent) => {
      const r = await post({ topic: 'billing', message: 'Charged twice? <script>alert(1)</script> & more', email: 'payer@example.com', meta: { route: '<b>x</b>' } });
      assert.equal(r.status, 200);
      assert.equal(r.body.dev, undefined);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].url, 'https://api.resend.com/emails');
      assert.equal(sent[0].init.headers.Authorization, 'Bearer re_test_key');
      const p = sent[0].payload;
      assert.deepEqual(p.to, ['support@metasysltd.com']);
      assert.equal(p.reply_to, 'payer@example.com');
      assert.equal(p.from, 'FormPilot <hello@example.com>');
      assert.equal(p.subject, '[FormPilot] Support: Billing and Pro, payer@example.com');
      assert.ok(p.html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; more'));
      assert.ok(!p.html.includes('<script>'));
      assert.ok(!p.html.includes('<b>x</b>'));
      assert.ok(p.text.includes(r.body.id));
      assert.ok(p.text.includes('Charged twice? <script>alert(1)</script> & more'));
      assert.ok(!/—/.test(p.subject + p.text + p.html));
      assert.equal((await tickets())[0].emailed, true);

      assert.ok(p.text.includes('Who sent it: not signed in. The email was typed by the sender, not verified'));
      assert.equal(p.text.split('\n')[2], 'Email: payer@example.com');

      // Signed out with no email: nobody to reply to, so it is stored but not emailed.
      await post({ ...GOOD });
      assert.equal(sent.length, 1);

      process.env.SUPPORT_EMAIL = 'help@example.org';
      const u = await signInNoMail('helpme@example.com');
      await post({ ...GOOD, meta: { plan: 'lifetime' } }, { cookie: u.cookie });
      assert.deepEqual(sent[1].payload.to, ['help@example.org']);
      assert.equal(sent[1].payload.reply_to, 'helpme@example.com');
      assert.ok(sent[1].payload.text.includes('Who sent it: signed in, so the email is theirs'));
      assert.ok(sent[1].payload.text.includes('Plan: free'));
    });
  });

  test('support emails have their own caps so a flood cannot use up the sign-in email quota', async () => {
    await setup({ RESEND_API_KEY: 're_test_key' });
    const realErr = console.error;
    console.error = () => {};
    try {
      await withFetch(() => new Response('{"id":"em"}', { status: 200 }), async (sent) => {
        for (let i = 0; i < 25; i++) assert.equal((await post({ ...GOOD, email: `p${i}@example.com` })).status, 200);
        assert.equal(sent.length, 20); // signed-out share of the daily emails
        const u = await signInNoMail('real@example.com');
        assert.equal((await post(GOOD, { cookie: u.cookie })).status, 200);
        assert.equal(sent.length, 20); // hourly cap of 20 reached as well
      });
    } finally {
      console.error = realErr;
    }
    const all = await tickets();
    assert.equal(all.length, 26); // every ticket is still stored for the admin inbox
    assert.equal(all.filter((t) => t.emailed).length, 20);
  });

  test('IPv6 senders are limited per /64 network; signed-in users skip the shared cap', async () => {
    for (let i = 1; i <= 5; i++) assert.equal((await post(GOOD, { ip: `2001:db8:1:2::${i}` })).status, 200);
    assert.equal((await post(GOOD, { ip: '2001:db8:1:2:ffff::9' })).status, 429);
    assert.equal((await post(GOOD, { ip: '2001:db8:1:3::1' })).status, 200);
    const { SUPPORT_ALL_HOUR } = await import('../api/support.js');
    await query(`INSERT INTO rate_limits (key, window_start, count) VALUES ('support:all', to_timestamp(floor(extract(epoch FROM now()) / 3600) * 3600), $1)
      ON CONFLICT (key, window_start) DO UPDATE SET count = $1`, [SUPPORT_ALL_HOUR]);
    assert.equal((await post(GOOD)).status, 429);
    const u = await signIn('stillok@example.com');
    assert.equal((await post(GOOD, { cookie: u.cookie })).status, 200);
  });

  test('a failed email still answers 200 and keeps the ticket with emailed false', async () => {
    await setup({ RESEND_API_KEY: 're_test_key' });
    const realErr = console.error;
    const logged = [];
    console.error = (...a) => logged.push(a.join(' '));
    try {
      await withFetch(() => new Response('nope', { status: 500 }), async () => {
        const r = await post({ ...GOOD, email: 'fails@example.com' });
        assert.equal(r.status, 200);
        assert.equal(r.body.ok, true);
      });
    } finally {
      console.error = realErr;
    }
    const [t] = await tickets();
    assert.equal(t.emailed, false);
    assert.ok(logged.some((l) => l.includes('support email')));
  });

  test('production without RESEND_API_KEY stores the ticket and does not claim dev mode', async () => {
    await setup({ VERCEL_ENV: 'production' });
    const realErr = console.error;
    console.error = () => {};
    try {
      const r = await post(GOOD);
      assert.equal(r.status, 200);
      assert.equal(r.body.dev, undefined);
    } finally {
      console.error = realErr;
    }
    assert.equal((await tickets()).length, 1);
  });
});

describe('support helpers', () => {
  test('normalizeEmail moved and is still exported from lib/server/auth/start.js', () => {
    assert.equal(startMod.normalizeEmail, normalizeEmail);
    assert.equal(normalizeEmail(' A@Example.COM '), 'a@example.com');
    assert.equal(normalizeEmail('bad'), null);
    // invisible zero-width and bidi characters are refused (look-alike addresses)
    assert.equal(normalizeEmail('vic\u200btim@example.com'), null);
    assert.equal(normalizeEmail('victim@exa\u202emple.com'), null);
  });

  test('cleanMessage keeps newlines and tabs, strips other control characters', () => {
    assert.equal(cleanMessage('  hi\r\nthere\tok\u0000\u0007  '), 'hi\nthere\tok');
    assert.equal(cleanMessage(5), '');
  });

  test('cleanMeta keeps three keys as short strings', () => {
    assert.deepEqual(cleanMeta({ appVersion: 2, route: 'r'.repeat(80), plan: null, x: 'y' }), { appVersion: '2', route: 'r'.repeat(60) });
    assert.deepEqual(cleanMeta('nope'), {});
  });

  test('validateSupport and topics', () => {
    assert.deepEqual(Object.keys(TOPICS), ['account', 'billing', 'bug', 'workout', 'idea', 'other']);
    assert.equal(validateSupport({ ...GOOD, email: 'x@y.com' }, { email: 'Me@Site.com' }).email, 'me@site.com');
    assert.throws(() => validateSupport({ topic: 'bug', message: 'tiny' }, null), /invalid_message/);
  });

  test('support email content has no em dashes and escapes HTML', () => {
    const c = supportEmailContent({ id: 'abcdef12-0000', topic: 'idea', email: null, userId: null, meta: null, message: '"quoted" <i>' });
    assert.ok(c.html.includes('&quot;quoted&quot; &lt;i&gt;'));
    assert.ok(!/—/.test(c.subject + c.text + c.html));
  });
});

describe('support data in account deletion and export', () => {
  beforeEach(() => setup());

  test('deleting an account removes its tickets (by account and by email); others stay', async () => {
    const u = await signIn('leaver@example.com');
    await post(GOOD, { cookie: u.cookie });
    await post({ ...GOOD, email: 'leaver@example.com' });
    await post({ ...GOOD, email: 'stayer@example.com' });
    assert.equal((await tickets()).length, 3);
    const r = await call(account, { method: 'DELETE', cookie: u.cookie });
    assert.equal(r.status, 200);
    const left = await tickets();
    assert.deepEqual(left.map((t) => t.email), ['stayer@example.com']);
  });

  test("export includes the user's tickets", async () => {
    const u = await signIn('exporter@example.com');
    await post({ topic: 'idea', message: 'Please add a dark timer.' }, { cookie: u.cookie });
    await post({ topic: 'bug', message: 'Sent before signing in.', email: 'exporter@example.com' });
    await post({ topic: 'bug', message: 'Somebody else wrote this.', email: 'other@example.com' });
    const r = await call(exportH, { url: '/api/export', cookie: u.cookie });
    assert.equal(r.status, 200);
    // Only messages sent while signed in: a typed email is unverified, so a stranger's message
    // sent with this address is never handed out in an export.
    assert.equal(r.body.supportTickets.length, 1);
    for (const t of r.body.supportTickets) assert.deepEqual(Object.keys(t).sort(), ['createdAt', 'id', 'message', 'status', 'topic']);
    assert.deepEqual(r.body.supportTickets.map((t) => t.message), ['Please add a dark timer.']);
  });
});

describe('schema', () => {
  test('applySchema twice stays idempotent and creates the new tables', async () => {
    const { db } = await setup();
    await applySchema(db);
    await applySchema(db);
    const tables = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`)).rows.map((r) => r.table_name);
    for (const t of ['comps', 'admin_audit', 'support_tickets']) assert.ok(tables.includes(t), t);
    const patches = SCHEMA_PATCHES.join('\n');
    for (const t of ['comps', 'admin_audit', 'support_tickets']) assert.ok(patches.includes(`CREATE TABLE IF NOT EXISTS ${t}`), `patch for ${t}`);
    // one open comp per email
    await db.query(`INSERT INTO comps (email, granted_by) VALUES ('dup@example.com', 'a@example.com')`);
    await assert.rejects(db.query(`INSERT INTO comps (email, granted_by) VALUES ('dup@example.com', 'a@example.com')`));
    await db.query(`UPDATE comps SET revoked_at = now() WHERE email = 'dup@example.com'`);
    await db.query(`INSERT INTO comps (email, granted_by) VALUES ('dup@example.com', 'a@example.com')`);
  });
});

describe('static pages', () => {
  const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

  test('legal pages use support@metasysltd.com and no [CONTACT EMAIL] placeholder', async () => {
    for (const f of ['privacy.html', 'terms.html']) {
      const html = await read(f);
      assert.ok(html.includes('mailto:support@metasysltd.com'), f);
      assert.ok(!html.includes('[CONTACT EMAIL]'), f);
    }
  });

  test('welcome.html links to in-app support and the support email', async () => {
    const html = await read('welcome.html');
    assert.ok(html.includes('href="./#/support"'));
    assert.ok(html.includes('mailto:support@metasysltd.com'));
  });

  test('no em dashes in the new user-facing files', async () => {
    for (const f of ['support.js', 'admin.html', 'admin.js', 'privacy.html', 'terms.html', 'welcome.html']) {
      assert.ok(!(await read(f)).includes('—'), f);
    }
  });

  test('admin.html: noindex, no inline scripts or handlers, loads admin.js', async () => {
    const html = await read('admin.html');
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(html, /<title>FormPilot admin<\/title>/);
    assert.match(html, /<script src="admin\.js"( defer)?><\/script>/);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline script');
    assert.ok(!/\son[a-z]+\s*=/i.test(html), 'no inline event handlers');
    assert.ok(!/serviceWorker|adsbygoogle/.test(html));
  });

  test('support.js: mailto has no user data, honeypot field, posts with X-FP', async () => {
    const js = await read('support.js');
    assert.ok(js.includes("'mailto:support@metasysltd.com?subject=FormPilot%20help'"));
    assert.ok(js.includes('name="website"'));
    assert.ok(js.includes("'X-FP': '1'"));
  });
});
