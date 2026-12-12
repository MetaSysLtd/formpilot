// Google Play billing: service-account JWT, purchase verification, acknowledgement, linked tokens,
// real-time developer notifications (OIDC push auth), voided purchases, Pro from Play in the
// entitlement and /api/me, and the reviewer sign-in. Google is a fake behind globalThis.fetch.
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { call, cookieFrom, makePro, query, setup, signIn } from './helpers.mjs';

const billing = (await import('../api/billing/[action].js')).default;
const me = (await import('../api/me.js')).default;
const codeH = (await import('../lib/server/auth/code.js')).default;
const play = await import('../lib/server/play.js');
const ent = await import('../lib/server/entitlements.js');
const { peek } = await import('../lib/server/ratelimit.js');
const { sha256 } = await import('../lib/server/http.js');

const PKG = 'com.metasysltd.formpilot';
const TOKEN_URI = 'https://oauth2.fake.test/token';
const SA_EMAIL = 'play-api@formpilot-test.iam.gserviceaccount.com';
const PUSH_EMAIL = 'rtdn-push@formpilot-test.iam.gserviceaccount.com';
const AUDIENCE = 'https://formpilot.test/api/billing/play-rtdn';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const DAY = 86400000;

// keys: the service account's (we sign, Google checks) and Google's (Google signs push tokens, we check)
const saKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const googleKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA_JSON = Buffer.from(
  JSON.stringify({ type: 'service_account', client_email: SA_EMAIL, private_key: saKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: TOKEN_URI }),
).toString('base64');
const KID = 'google-kid-1';
const jwkOf = (keys, kid) => ({ ...keys.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' });

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function signJwt(claims, { keys = googleKeys, kid = KID, alg = 'RS256' } = {}) {
  const head = b64({ alg, kid, typ: 'JWT' });
  const body = b64(claims);
  const sig = cryptoSign('RSA-SHA256', Buffer.from(`${head}.${body}`), keys.privateKey).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const nowSec = () => Math.floor(Date.now() / 1000);
const goodClaims = (over = {}) => ({ iss: 'https://accounts.google.com', aud: AUDIENCE, email: PUSH_EMAIL, email_verified: true, iat: nowSec(), exp: nowSec() + 3600, sub: '1', ...over });

// ---------------------------------------------------------------------------
// Fake Google

let google;
const realFetch = globalThis.fetch;
function json(status, body, headers = {}) {
  return new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}
function fakeGoogle() {
  const g = {
    subs: new Map(), // token -> subscriptionsv2 resource
    products: new Map(), // token -> products resource
    calls: [],
    tokenCalls: 0,
    certsCalls: 0,
    jwks: [jwkOf(googleKeys, KID)],
    failNext: null, // { match: RegExp, status }
    ackStatus: 200,
  };
  g.fetch = async (input, init = {}) => {
    const url = String(input);
    const method = (init.method || 'GET').toUpperCase();
    g.calls.push({ method, url, body: init.body, headers: init.headers });
    if (g.failNext && g.failNext.match.test(url)) {
      const f = g.failNext;
      g.failNext = null;
      if (f.network) throw new TypeError('fetch failed');
      return json(f.status, { error: { code: f.status, message: f.message || 'fail' } });
    }
    if (url === TOKEN_URI) {
      g.tokenCalls += 1;
      const p = new URLSearchParams(init.body);
      assert.equal(p.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
      const [h, c, s] = p.get('assertion').split('.');
      assert.ok(cryptoVerify('RSA-SHA256', Buffer.from(`${h}.${c}`), saKeys.publicKey, Buffer.from(s, 'base64url')), 'assertion signed by the service account key');
      const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
      assert.equal(claims.iss, SA_EMAIL);
      assert.equal(claims.aud, TOKEN_URI);
      assert.equal(claims.scope, 'https://www.googleapis.com/auth/androidpublisher');
      return json(200, { access_token: 'ya29.fake-token', expires_in: 3600, token_type: 'Bearer' });
    }
    if (url === CERTS) {
      g.certsCalls += 1;
      return json(200, { keys: g.jwks }, { 'cache-control': 'public, max-age=19000, must-revalidate' });
    }
    if (!url.startsWith(API)) throw new Error(`unexpected fetch ${url}`);
    assert.equal(init.headers.Authorization, 'Bearer ya29.fake-token');
    const path = url.slice(API.length);
    let m;
    if ((m = /^\/([^/]+)\/purchases\/subscriptionsv2\/tokens\/([^/:]+)$/.exec(path)) && method === 'GET') {
      assert.equal(decodeURIComponent(m[1]), PKG);
      const s = g.subs.get(decodeURIComponent(m[2]));
      return s ? json(200, s) : json(404, { error: { code: 404, message: 'not found' } });
    }
    if ((m = /^\/([^/]+)\/purchases\/products\/([^/]+)\/tokens\/([^/:]+)$/.exec(path)) && method === 'GET') {
      const p = g.products.get(decodeURIComponent(m[3]));
      return p && m[2] === 'pro_lifetime' ? json(200, p) : json(404, { error: { code: 404, message: 'not found' } });
    }
    if ((m = /^\/([^/]+)\/purchases\/(subscriptions|products)\/([^/]+)\/tokens\/([^/:]+):acknowledge$/.exec(path)) && method === 'POST') {
      if (g.ackStatus !== 200) return json(g.ackStatus, { error: { code: g.ackStatus, message: 'backend error' } });
      const tok = decodeURIComponent(m[4]);
      if (m[2] === 'subscriptions') g.subs.get(tok).acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
      else g.products.get(tok).acknowledgementState = 1;
      return json(200, undefined);
    }
    if ((m = /^\/([^/]+)\/purchases\/subscriptions\/([^/]+)\/tokens\/([^/:]+):cancel$/.exec(path)) && method === 'POST') {
      const s = g.subs.get(decodeURIComponent(m[3]));
      if (s) for (const li of s.lineItems) li.autoRenewingPlan = { autoRenewEnabled: false };
      return json(200, undefined);
    }
    return json(404, { error: { code: 404, message: `no route ${method} ${path}` } });
  };
  return g;
}
const apiCalls = (re) => google.calls.filter((c) => re.test(c.url));
const ackCalls = () => apiCalls(/:acknowledge$/);

function sub(token, { productId = 'pro_monthly', state = 'SUBSCRIPTION_STATE_ACTIVE', days = 30, autoRenew = true, acked = false, linked = null, test = false, order = 'GPA.1111-2222-3333-44444' } = {}) {
  const s = {
    kind: 'androidpublisher#subscriptionPurchaseV2',
    regionCode: 'PK',
    startTime: new Date(Date.now() - DAY).toISOString(),
    subscriptionState: state,
    latestOrderId: order,
    acknowledgementState: acked ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
    lineItems: [{ productId, expiryTime: new Date(Date.now() + days * DAY).toISOString(), autoRenewingPlan: { autoRenewEnabled: autoRenew } }],
  };
  if (linked) s.linkedPurchaseToken = linked;
  if (test) s.testPurchase = {};
  google.subs.set(token, s);
  return s;
}
function lifetime(token, { purchaseState = 0, acked = false, test = false } = {}) {
  const p = { kind: 'androidpublisher#productPurchase', purchaseTimeMillis: String(Date.now()), purchaseState, consumptionState: 0, orderId: 'GPA.9999-0000', acknowledgementState: acked ? 1 : 0, productId: 'pro_lifetime', regionCode: 'PK' };
  if (test) p.purchaseType = 0;
  google.products.set(token, p);
  return p;
}

const PLAY_ENV = { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: SA_JSON, PLAY_RTDN_AUDIENCE: AUDIENCE, PLAY_RTDN_SA_EMAIL: PUSH_EMAIL, FOUNDERS_LIMIT: '200' };
let stripe;
async function playSetup(extra = {}) {
  ({ stripe } = await setup({ ...PLAY_ENV, ...extra }));
  play.resetPlayCaches();
  play.setPlayApi(undefined);
  google = fakeGoogle();
  globalThis.fetch = google.fetch;
}
afterEach(() => {
  globalThis.fetch = realFetch;
});

const verify = (cookie, productId, purchaseToken, extra = {}) => call(billing, { method: 'POST', url: '/api/billing/play-verify', cookie, body: { productId, purchaseToken }, ...extra });
const meOf = async (cookie) => (await call(me, { url: '/api/me', cookie })).body;
const rowOf = async (token) => (await query('SELECT * FROM play_purchases WHERE purchase_token = $1', [token])).rows[0];
const TOK = (n) => `tok.${n}_abcdefghijklmnop`;

/** Send one RTDN push. */
function push(notification, { jwt = signJwt(goodClaims()), messageId = `m${Math.random().toString(36).slice(2)}`, packageName = PKG } = {}) {
  const data = Buffer.from(JSON.stringify({ version: '1.0', packageName, eventTimeMillis: String(Date.now()), ...notification })).toString('base64');
  return call(billing, {
    method: 'POST',
    url: '/api/billing/play-rtdn',
    csrf: false,
    headers: { 'content-type': 'application/json', ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
    body: { message: { data, messageId, publishTime: new Date().toISOString() }, subscription: 'projects/p/subscriptions/s' },
  });
}
const subNote = (purchaseToken, subscriptionId = 'pro_monthly', notificationType = 4) => ({ subscriptionNotification: { version: '1.0', notificationType, purchaseToken, subscriptionId } });

// =====================================================================

describe('service account access token', () => {
  beforeEach(() => playSetup());

  test('serviceJwt is an RS256 JWT for the androidpublisher scope, signed with the service account key', async () => {
    const { playServiceAccount } = await import('../lib/server/env.js');
    const sa = playServiceAccount();
    const jwt = play.serviceJwt(sa, 1_800_000_000);
    const [h, c, s] = jwt.split('.');
    assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'RS256', typ: 'JWT' });
    assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), {
      iss: SA_EMAIL,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: TOKEN_URI,
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    assert.ok(cryptoVerify('RSA-SHA256', Buffer.from(`${h}.${c}`), saKeys.publicKey, Buffer.from(s, 'base64url')));
  });

  test('the access token is fetched once and reused; a 401 from Google gets a fresh one', async () => {
    const u = await signIn('tokens@example.com');
    sub(TOK(1));
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(1))).status, 200);
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(1))).status, 200);
    assert.equal(google.tokenCalls, 1);
    google.failNext = { match: /subscriptionsv2/, status: 401 };
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(1))).status, 200);
    assert.equal(google.tokenCalls, 2);
  });
});

describe('POST /api/billing/play-verify', () => {
  beforeEach(() => playSetup());

  test('sign-in, CSRF, product and token checks', async () => {
    assert.equal((await verify(undefined, 'pro_monthly', TOK(1))).status, 401);
    const u = await signIn('checks@example.com');
    const csrf = await verify(u.cookie, 'pro_monthly', TOK(1), { csrf: false });
    assert.equal(csrf.status, 403);
    for (const productId of ['pro_weekly', '', null, 42, 'constructor']) {
      const r = await verify(u.cookie, productId, TOK(1));
      assert.equal(r.status, 400);
      assert.equal(r.body.error, 'invalid_product');
    }
    for (const t of ['short', 'has space in it', 'x'.repeat(4097), 12345678901, null, 'bad/slash/token']) {
      const r = await verify(u.cookie, 'pro_monthly', t);
      assert.equal(r.status, 400, String(t));
      assert.equal(r.body.error, 'invalid_token');
    }
    assert.equal(google.calls.length, 0);
  });

  test('503 play_not_configured without a service account', async () => {
    await playSetup({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '' });
    delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    const u = await signIn('noconf@example.com');
    const r = await verify(u.cookie, 'pro_monthly', TOK(1));
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'play_not_configured');
  });

  test('ACTIVE monthly: Pro, acknowledged once, linked to the user', async () => {
    const u = await signIn('monthly@example.com');
    sub(TOK(1), { days: 30 });
    const r = await verify(u.cookie, 'pro_monthly', TOK(1));
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    assert.equal(r.body.productId, 'pro_monthly');
    assert.equal(r.body.acknowledged, true);
    assert.equal(r.body.store, 'play');
    assert.deepEqual(Object.keys(r.body.entitlement).sort(), ['cancelAtPeriodEnd', 'plan', 'pro', 'status', 'until']);
    assert.equal(r.body.entitlement.pro, true);
    assert.equal(r.body.entitlement.plan, 'monthly');
    assert.equal(r.body.entitlement.status, 'active');
    assert.equal(r.body.entitlement.cancelAtPeriodEnd, false);
    assert.equal(r.body.entitlement.until, google.subs.get(TOK(1)).lineItems[0].expiryTime);
    assert.equal(ackCalls().length, 1);
    assert.match(ackCalls()[0].url, /\/purchases\/subscriptions\/pro_monthly\/tokens\/[^/]+:acknowledge$/);
    const row = await rowOf(TOK(1));
    assert.equal(row.user_id, u.userId);
    assert.equal(row.kind, 'subscription');
    assert.equal(row.state, 'SUBSCRIPTION_STATE_ACTIVE');
    assert.equal(row.acknowledged, true);
    assert.equal(row.order_id, 'GPA.1111-2222-3333-44444');
    // verifying again (restore) does not acknowledge twice
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(1))).status, 200);
    assert.equal(ackCalls().length, 1);
    // requirePro passes for server features
    await ent.requirePro({ id: u.userId, email: u.email });
  });

  test('ACTIVE yearly with auto-renew off shows cancelAtPeriodEnd; an already acknowledged purchase is not acknowledged again', async () => {
    const u = await signIn('yearly@example.com');
    sub(TOK(2), { productId: 'pro_yearly', days: 300, autoRenew: false, acked: true });
    const r = await verify(u.cookie, 'pro_yearly', TOK(2));
    assert.equal(r.status, 200);
    assert.equal(r.body.entitlement.plan, 'yearly');
    assert.equal(r.body.entitlement.cancelAtPeriodEnd, true);
    assert.equal(r.body.acknowledged, true);
    assert.equal(ackCalls().length, 0);
  });

  test('IN_GRACE_PERIOD is Pro as past_due; CANCELED before expiry is Pro until it ends', async () => {
    const a = await signIn('grace@example.com');
    sub(TOK(3), { state: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', days: 3 });
    let r = await verify(a.cookie, 'pro_monthly', TOK(3));
    assert.equal(r.status, 200);
    assert.equal(r.body.entitlement.status, 'past_due');
    assert.equal(r.body.entitlement.pro, true);

    const b = await signIn('cancelled@example.com');
    sub(TOK(4), { state: 'SUBSCRIPTION_STATE_CANCELED', days: 10, autoRenew: false });
    r = await verify(b.cookie, 'pro_monthly', TOK(4));
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.entitlement, { pro: true, plan: 'monthly', status: 'active', until: google.subs.get(TOK(4)).lineItems[0].expiryTime, cancelAtPeriodEnd: true });
  });

  test('EXPIRED, ON_HOLD, PAUSED and CANCELED after expiry are refused; PENDING says pending', async () => {
    const u = await signIn('refused@example.com');
    const cases = [
      ['SUBSCRIPTION_STATE_EXPIRED', -1, 'purchase_not_active'],
      ['SUBSCRIPTION_STATE_ON_HOLD', -1, 'purchase_not_active'],
      ['SUBSCRIPTION_STATE_PAUSED', 10, 'purchase_not_active'],
      ['SUBSCRIPTION_STATE_CANCELED', -1, 'purchase_not_active'],
      ['SUBSCRIPTION_STATE_PENDING', 30, 'purchase_pending'],
    ];
    let i = 10;
    for (const [state, days, error] of cases) {
      const t = TOK(i++);
      sub(t, { state, days });
      const r = await verify(u.cookie, 'pro_monthly', t);
      assert.equal(r.status, 409, state);
      assert.equal(r.body.error, error, state);
      if (error === 'purchase_not_active') assert.equal(r.body.state, state);
      assert.equal((await rowOf(t)).user_id, u.userId); // kept and linked: a later notification can turn Pro on
    }
    assert.equal(ackCalls().length, 0);
    assert.equal((await meOf(u.cookie)).entitlement.pro, false);
  });

  test('lifetime PURCHASED: Pro forever, acknowledged, never consumed, one founders seat', async () => {
    const u = await signIn('lifer@example.com');
    lifetime(TOK(20));
    const before = await ent.foundersLeft();
    const r = await verify(u.cookie, 'pro_lifetime', TOK(20));
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.entitlement, { pro: true, plan: 'lifetime', status: 'active', until: null, cancelAtPeriodEnd: false });
    assert.equal(r.body.acknowledged, true);
    assert.match(ackCalls()[0].url, /\/purchases\/products\/pro_lifetime\/tokens\/[^/]+:acknowledge$/);
    assert.equal(apiCalls(/consume/).length, 0);
    assert.equal(await ent.foundersLeft(), before - 1);
    assert.equal((await rowOf(TOK(20))).seat_claimed, true);
    // again: no second seat
    await verify(u.cookie, 'pro_lifetime', TOK(20));
    assert.equal(await ent.foundersLeft(), before - 1);
    assert.equal(apiCalls(/consume/).length, 0);
  });

  test('lifetime PENDING says pending, CANCELED is refused, a test purchase takes no seat', async () => {
    const u = await signIn('lifepend@example.com');
    lifetime(TOK(21), { purchaseState: 2 });
    let r = await verify(u.cookie, 'pro_lifetime', TOK(21));
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'purchase_pending');
    lifetime(TOK(22), { purchaseState: 1 });
    r = await verify(u.cookie, 'pro_lifetime', TOK(22));
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'purchase_not_active');
    assert.equal(r.body.state, 'CANCELED');

    const before = await ent.foundersLeft();
    lifetime(TOK(23), { test: true });
    r = await verify(u.cookie, 'pro_lifetime', TOK(23));
    assert.equal(r.status, 200);
    assert.equal((await rowOf(TOK(23))).test, true);
    assert.equal(await ent.foundersLeft(), before);
  });

  test('lifetime past the founders limit is still granted (Google already charged) and logged', async () => {
    await playSetup({ FOUNDERS_LIMIT: '1' });
    const a = await signIn('first@example.com');
    const b = await signIn('second@example.com');
    lifetime(TOK(24));
    lifetime(TOK(25));
    assert.equal((await verify(a.cookie, 'pro_lifetime', TOK(24))).status, 200);
    const warn = console.warn;
    const warned = [];
    console.warn = (...a2) => warned.push(a2.join(' '));
    try {
      const r = await verify(b.cookie, 'pro_lifetime', TOK(25));
      assert.equal(r.status, 200);
      assert.equal(r.body.entitlement.plan, 'lifetime');
    } finally {
      console.warn = warn;
    }
    assert.ok(warned.some((w) => /sold past the limit/.test(w)));
    assert.equal((await rowOf(TOK(25))).seat_claimed, false);
  });

  test('lifetime sets a running Stripe subscription to cancel at period end', async () => {
    const u = await signIn('switcher@example.com');
    await makePro(u.userId, { plan: 'monthly' });
    lifetime(TOK(26));
    const r = await verify(u.cookie, 'pro_lifetime', TOK(26));
    assert.equal(r.status, 200);
    assert.equal(r.body.entitlement.plan, 'lifetime');
    const upd = stripe.calls.filter((c) => c.name === 'subscriptions.update');
    assert.equal(upd.length, 1);
    assert.deepEqual(upd[0].args, ['sub_seed', { cancel_at_period_end: true }]);
    assert.equal((await query('SELECT cancel_at_period_end FROM entitlements WHERE user_id = $1', [u.userId])).rows[0].cancel_at_period_end, true);
    // a Stripe error is logged, not fatal
    const v = await signIn('switcher2@example.com');
    await makePro(v.userId, { plan: 'yearly' });
    lifetime(TOK(27));
    stripe.failNext = new Error('stripe down');
    const err = console.error;
    console.error = () => {};
    try {
      assert.equal((await verify(v.cookie, 'pro_lifetime', TOK(27))).status, 200);
    } finally {
      console.error = err;
    }
  });

  test('a purchase token linked to another account is refused and nothing changes', async () => {
    const a = await signIn('owner-a@example.com');
    const b = await signIn('thief-b@example.com');
    sub(TOK(30));
    assert.equal((await verify(a.cookie, 'pro_monthly', TOK(30))).status, 200);
    const calls = google.calls.length;
    const r = await verify(b.cookie, 'pro_monthly', TOK(30));
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'token_in_use');
    assert.equal((await rowOf(TOK(30))).user_id, a.userId);
    assert.equal(google.calls.length, calls); // refused before asking Google
    assert.equal((await meOf(b.cookie)).entitlement.pro, false);
  });

  test('after the account is deleted, the purchase can be restored into a new account', async () => {
    const a = await signIn('gone@example.com');
    lifetime(TOK(31));
    assert.equal((await verify(a.cookie, 'pro_lifetime', TOK(31))).status, 200);
    await query('DELETE FROM users WHERE id = $1', [a.userId]);
    assert.equal((await rowOf(TOK(31))).user_id, null);
    const b = await signIn('fresh@example.com');
    const left = await ent.foundersLeft();
    const r = await verify(b.cookie, 'pro_lifetime', TOK(31));
    assert.equal(r.status, 200);
    assert.equal(r.body.entitlement.plan, 'lifetime');
    assert.equal((await rowOf(TOK(31))).user_id, b.userId);
    assert.equal(await ent.foundersLeft(), left); // the seat was claimed once, by the first account
  });

  test('linkedPurchaseToken: the replaced purchase is revoked and the new one gives Pro', async () => {
    const u = await signIn('upgrader@example.com');
    sub(TOK(40), { productId: 'pro_monthly', days: 20 });
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(40))).status, 200);
    sub(TOK(41), { productId: 'pro_yearly', days: 365, linked: TOK(40) });
    google.subs.get(TOK(40)).subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
    const r = await verify(u.cookie, 'pro_yearly', TOK(41));
    assert.equal(r.status, 200);
    assert.equal(r.body.entitlement.plan, 'yearly');
    const old = await rowOf(TOK(40));
    assert.ok(old.revoked_at);
    assert.equal(old.revoke_reason, 'replaced');
    assert.equal((await rowOf(TOK(41))).linked_purchase_token, TOK(40));
    // verifying the old token again never brings it back
    const again = await verify(u.cookie, 'pro_monthly', TOK(40));
    assert.equal(again.status, 409);
    assert.equal(again.body.state, 'REVOKED');
  });

  test('product mismatch, unknown tokens and Google errors', async () => {
    const u = await signIn('errors@example.com');
    sub(TOK(50), { productId: 'pro_monthly' });
    let r = await verify(u.cookie, 'pro_yearly', TOK(50));
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'product_mismatch');
    assert.equal(await rowOf(TOK(50)), undefined);

    r = await verify(u.cookie, 'pro_monthly', TOK(51)); // Google answers 404
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_token');
    google.failNext = { match: /subscriptionsv2/, status: 410 };
    r = await verify(u.cookie, 'pro_monthly', TOK(50));
    assert.equal(r.body.error, 'invalid_token');
    r = await verify(u.cookie, 'pro_lifetime', TOK(50)); // a subscription token is not a lifetime purchase
    assert.equal(r.body.error, 'invalid_token');

    const err = console.error;
    console.error = () => {};
    try {
      google.failNext = { match: /subscriptionsv2/, status: 500 };
      r = await verify(u.cookie, 'pro_monthly', TOK(50));
      assert.equal(r.status, 502);
      assert.equal(r.body.error, 'play_error');
      google.failNext = { match: /subscriptionsv2/, network: true };
      r = await verify(u.cookie, 'pro_monthly', TOK(50));
      assert.equal(r.status, 502);
    } finally {
      console.error = err;
    }
  });

  test('a failed acknowledge still grants Pro, says acknowledged: false, and is retried next time', async () => {
    const u = await signIn('ackfail@example.com');
    sub(TOK(60));
    google.ackStatus = 503;
    const err = console.error;
    console.error = () => {};
    let r;
    try {
      r = await verify(u.cookie, 'pro_monthly', TOK(60));
    } finally {
      console.error = err;
    }
    assert.equal(r.status, 200);
    assert.equal(r.body.acknowledged, false);
    assert.equal(r.body.entitlement.pro, true);
    assert.equal((await rowOf(TOK(60))).acknowledged, false);
    google.ackStatus = 200;
    r = await verify(u.cookie, 'pro_monthly', TOK(60));
    assert.equal(r.body.acknowledged, true);
    assert.equal(ackCalls().length, 2);
    assert.equal((await rowOf(TOK(60))).acknowledged, true);
  });

  test('rate limited per user', async () => {
    const u = await signIn('spammy@example.com');
    sub(TOK(61));
    const { VERIFY_PER_HOUR } = await import('../lib/server/billing/play-verify.js');
    for (let i = 0; i < VERIFY_PER_HOUR; i++) assert.equal((await verify(u.cookie, 'pro_monthly', TOK(61))).status, 200);
    const r = await verify(u.cookie, 'pro_monthly', TOK(61));
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'rate_limited');
  });

  test('setPlayApi replaces the HTTP layer', async () => {
    const u = await signIn('faked@example.com');
    const seen = [];
    play.setPlayApi({
      getSubscription: async (pkg, token) => {
        seen.push(['get', pkg, token]);
        return { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', lineItems: [{ productId: 'pro_yearly', expiryTime: new Date(Date.now() + DAY).toISOString() }] };
      },
    });
    try {
      const r = await verify(u.cookie, 'pro_yearly', TOK(62));
      assert.equal(r.status, 200);
      assert.deepEqual(seen, [['get', PKG, TOK(62)]]);
      assert.equal(google.calls.length, 0);
    } finally {
      play.setPlayApi(undefined);
    }
  });
});

describe('POST /api/billing/play-rtdn', () => {
  beforeEach(() => playSetup());

  test('503 unless both RTDN settings are set; GET is 405', async () => {
    await playSetup();
    delete process.env.PLAY_RTDN_SA_EMAIL;
    let r = await push(subNote(TOK(1)));
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'play_not_configured');
    await playSetup();
    r = await call(billing, { method: 'GET', url: '/api/billing/play-rtdn' });
    assert.equal(r.status, 405);
  });

  test('a good token is accepted without CSRF headers; the purchase is fetched again and stored unlinked', async () => {
    sub(TOK(70));
    const r = await push(subNote(TOK(70)));
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    const row = await rowOf(TOK(70));
    assert.equal(row.user_id, null);
    assert.equal(row.state, 'SUBSCRIPTION_STATE_ACTIVE');
    assert.equal(ackCalls().length, 0); // nobody owns it yet: acknowledged when the app verifies it
    // the app verifies it later: linked and acknowledged
    const u = await signIn('later@example.com');
    const v = await verify(u.cookie, 'pro_monthly', TOK(70));
    assert.equal(v.status, 200);
    assert.equal(ackCalls().length, 1);
    assert.equal(google.certsCalls, 1);
  });

  test('every bad token is refused with 401 and changes nothing', async () => {
    sub(TOK(71));
    const bad = {
      missing: null,
      wrongAud: signJwt(goodClaims({ aud: 'https://evil.test/push' })),
      wrongEmail: signJwt(goodClaims({ email: 'someone@evil.test' })),
      wrongIss: signJwt(goodClaims({ iss: 'https://evil.test' })),
      unverified: signJwt(goodClaims({ email_verified: false })),
      unverifiedString: signJwt(goodClaims({ email_verified: 'true' })),
      expired: signJwt(goodClaims({ exp: nowSec() - 120, iat: nowSec() - 3720 })),
      future: signJwt(goodClaims({ iat: nowSec() + 3600, exp: nowSec() + 7200 })),
      badSignature: signJwt(goodClaims(), { keys: otherKeys }),
      unknownKid: signJwt(goodClaims(), { keys: otherKeys, kid: 'not-a-google-kid' }),
      algHs256: signJwt(goodClaims(), { alg: 'HS256' }),
      garbage: 'not.a.jwt',
    };
    for (const [name, jwt] of Object.entries(bad)) {
      const r = await push(subNote(TOK(71)), { jwt });
      assert.equal(r.status, 401, name);
      assert.equal(r.body.error, 'unauthorized', name);
    }
    const r = await call(billing, { method: 'POST', url: '/api/billing/play-rtdn', csrf: false, headers: { authorization: 'Basic abc', 'content-type': 'application/json' }, body: {} });
    assert.equal(r.status, 401);
    assert.equal(await rowOf(TOK(71)), undefined);
    assert.equal(apiCalls(/subscriptionsv2/).length, 0);
  });

  test('signing keys are cached; an unknown kid triggers one fresh look, which finds rotated keys', async () => {
    sub(TOK(72));
    assert.equal((await push(subNote(TOK(72)))).status, 200);
    assert.equal((await push(subNote(TOK(72)))).status, 200);
    assert.equal(google.certsCalls, 1);
    const rotated = signJwt(goodClaims(), { keys: otherKeys, kid: 'google-kid-2' });
    // an unknown kid right after a fetch: no new fetch (the guard), refused
    google.jwks = [jwkOf(googleKeys, KID), jwkOf(otherKeys, 'google-kid-2')];
    assert.equal((await push(subNote(TOK(72)), { jwt: rotated })).status, 401);
    assert.equal(google.certsCalls, 1);
    // once the guard has passed, an unknown kid fetches the keys again and the rotated key works
    play.setJwksRefetchGuard(0);
    assert.equal((await push(subNote(TOK(72)), { jwt: rotated })).status, 200);
    assert.equal(google.certsCalls, 2);
    // a kid Google does not have: one more look, then 401
    assert.equal((await push(subNote(TOK(72)), { jwt: signJwt(goodClaims(), { kid: 'nope' }) })).status, 401);
    assert.equal(google.certsCalls, 3);
  });

  test('duplicate message ids are handled once', async () => {
    sub(TOK(73));
    const a = await push(subNote(TOK(73)), { messageId: 'dup-1' });
    const b = await push(subNote(TOK(73)), { messageId: 'dup-1' });
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(b.body.duplicate, true);
    assert.equal(apiCalls(/subscriptionsv2/).length, 1);
  });

  test('a failure answers 500 and forgets the message so the retry works', async () => {
    sub(TOK(74));
    google.failNext = { match: /subscriptionsv2/, status: 500 };
    const err = console.error;
    console.error = () => {};
    let r;
    try {
      r = await push(subNote(TOK(74)), { messageId: 'retry-1' });
    } finally {
      console.error = err;
    }
    assert.equal(r.status, 500);
    assert.equal((await query(`SELECT count(*)::int AS n FROM play_events WHERE message_id = 'retry-1'`)).rows[0].n, 0);
    r = await push(subNote(TOK(74)), { messageId: 'retry-1' });
    assert.equal(r.status, 200);
    assert.ok(await rowOf(TOK(74)));
  });

  test('notifications update a linked purchase: renewal, expiry, and acknowledge when needed', async () => {
    const u = await signIn('lifecycle@example.com');
    sub(TOK(75), { days: 2 });
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(75))).status, 200);
    // renewed: new expiry
    google.subs.get(TOK(75)).lineItems[0].expiryTime = new Date(Date.now() + 32 * DAY).toISOString();
    assert.equal((await push(subNote(TOK(75), 'pro_monthly', 2))).status, 200);
    assert.equal((await meOf(u.cookie)).entitlement.until, google.subs.get(TOK(75)).lineItems[0].expiryTime);
    // auto-renew turned off in Google Play: still Pro, set to end
    google.subs.get(TOK(75)).subscriptionState = 'SUBSCRIPTION_STATE_CANCELED';
    google.subs.get(TOK(75)).lineItems[0].autoRenewingPlan.autoRenewEnabled = false;
    await push(subNote(TOK(75), 'pro_monthly', 3));
    let e = (await meOf(u.cookie)).entitlement;
    assert.equal(e.pro, true);
    assert.equal(e.cancelAtPeriodEnd, true);
    // expired: Pro ends
    google.subs.get(TOK(75)).subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
    google.subs.get(TOK(75)).lineItems[0].expiryTime = new Date(Date.now() - 1000).toISOString();
    await push(subNote(TOK(75), 'pro_monthly', 13));
    e = (await meOf(u.cookie)).entitlement;
    assert.equal(e.pro, false);

    // a purchase that was pending when verified turns active through a notification, and is acknowledged then
    const p = await signIn('pending@example.com');
    sub(TOK(76), { state: 'SUBSCRIPTION_STATE_PENDING' });
    assert.equal((await verify(p.cookie, 'pro_monthly', TOK(76))).status, 409);
    google.subs.get(TOK(76)).subscriptionState = 'SUBSCRIPTION_STATE_ACTIVE';
    const acks = ackCalls().length;
    await push(subNote(TOK(76), 'pro_monthly', 4));
    assert.equal((await meOf(p.cookie)).entitlement.pro, true);
    assert.equal(ackCalls().length, acks + 1);
  });

  test('one-time product notification and a voided purchase: Pro stops and the seat comes back', async () => {
    const u = await signIn('voided@example.com');
    lifetime(TOK(77));
    const before = await ent.foundersLeft();
    assert.equal((await push({ oneTimeProductNotification: { version: '1.0', notificationType: 1, purchaseToken: TOK(77), sku: 'pro_lifetime' } })).status, 200);
    assert.equal((await rowOf(TOK(77))).state, 'PURCHASED');
    assert.equal((await verify(u.cookie, 'pro_lifetime', TOK(77))).status, 200);
    assert.equal(await ent.foundersLeft(), before - 1);
    assert.equal((await meOf(u.cookie)).entitlement.plan, 'lifetime');

    const r = await push({ voidedPurchaseNotification: { purchaseToken: TOK(77), orderId: 'GPA.9999-0000', productType: 2, refundType: 1 } });
    assert.equal(r.status, 200);
    const row = await rowOf(TOK(77));
    assert.ok(row.revoked_at);
    assert.equal(row.revoke_reason, 'voided');
    assert.equal(row.seat_claimed, false);
    assert.equal((await meOf(u.cookie)).entitlement.pro, false);
    assert.equal(await ent.foundersLeft(), before);
    // verifying the voided token again never brings Pro back
    assert.equal((await verify(u.cookie, 'pro_lifetime', TOK(77))).status, 409);
  });

  test('a voided one-time token never seen before blocks a later verify', async () => {
    await push({ voidedPurchaseNotification: { purchaseToken: TOK(78), orderId: 'GPA.1', productType: 2, refundType: 1 } });
    const row = await rowOf(TOK(78));
    assert.equal(row.revoke_reason, 'voided');
    lifetime(TOK(78));
    const u = await signIn('voidfirst@example.com');
    const r = await verify(u.cookie, 'pro_lifetime', TOK(78));
    assert.equal(r.status, 409);
    assert.equal(r.body.state, 'REVOKED');
  });

  test('a voided subscription order (one refunded month) never blocks a subscription that is still active', async () => {
    const u = await signIn('voidsub@example.com');
    sub(TOK(81));
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(81))).status, 200);
    // Google refunds one renewal order; the subscription stays active and keeps renewing
    const r = await push({ voidedPurchaseNotification: { purchaseToken: TOK(81), orderId: 'GPA.1111-2222-3333-44444..1', productType: 1, refundType: 1 } });
    assert.equal(r.status, 200);
    let row = await rowOf(TOK(81));
    assert.equal(row.revoked_at, null);
    assert.equal((await meOf(u.cookie)).entitlement.pro, true);
    // a renewal and a restore still work
    google.subs.get(TOK(81)).lineItems[0].expiryTime = new Date(Date.now() + 60 * DAY).toISOString();
    assert.equal((await push(subNote(TOK(81), 'pro_monthly', 2))).status, 200);
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(81))).status, 200);
    assert.equal((await meOf(u.cookie)).entitlement.pro, true);
    // when Google revokes the subscription itself it reports EXPIRED, and Pro ends through the normal rule
    google.subs.get(TOK(81)).subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
    google.subs.get(TOK(81)).lineItems[0].expiryTime = new Date(Date.now() - 1000).toISOString();
    assert.equal((await push({ voidedPurchaseNotification: { purchaseToken: TOK(81), orderId: 'GPA.2', productType: 1, refundType: 1 } })).status, 200);
    row = await rowOf(TOK(81));
    assert.equal(row.state, 'SUBSCRIPTION_STATE_EXPIRED');
    assert.equal((await meOf(u.cookie)).entitlement.pro, false);
  });

  test('a voided subscription token Google does not know is ignored, and a later verify asks Google', async () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      assert.equal((await push({ voidedPurchaseNotification: { purchaseToken: TOK(82), orderId: 'GPA.3', productType: 1, refundType: 1 } })).status, 200);
    } finally {
      console.warn = warn;
    }
    assert.equal(await rowOf(TOK(82)), undefined);
  });

  test('test notifications, other packages, other products and unknown tokens are acknowledged and ignored', async () => {
    assert.equal((await push({ testNotification: { version: '1.0' } })).status, 200);
    sub(TOK(79));
    let r = await push(subNote(TOK(79)), { packageName: 'com.other.app' });
    assert.equal(r.status, 200);
    assert.equal(r.body.ignored, true);
    r = await push(subNote(TOK(79), 'some_other_sub'));
    assert.equal(r.status, 200);
    r = await push({ oneTimeProductNotification: { purchaseToken: TOK(79), sku: 'coins_100' } });
    assert.equal(r.status, 200);
    assert.equal(await rowOf(TOK(79)), undefined);
    const warn = console.warn;
    console.warn = () => {};
    try {
      r = await push(subNote(TOK(80))); // Google answers 404
    } finally {
      console.warn = warn;
    }
    assert.equal(r.status, 200);
    assert.equal(await rowOf(TOK(80)), undefined);
    // a malformed envelope
    r = await call(billing, { method: 'POST', url: '/api/billing/play-rtdn', csrf: false, headers: { authorization: `Bearer ${signJwt(goodClaims())}`, 'content-type': 'application/json' }, body: { nope: true } });
    assert.equal(r.status, 400);
  });

  test('the RTDN links a replacing purchase to the account of the purchase it replaces', async () => {
    const u = await signIn('switchplan@example.com');
    sub(TOK(81), { productId: 'pro_monthly' });
    assert.equal((await verify(u.cookie, 'pro_monthly', TOK(81))).status, 200);
    sub(TOK(82), { productId: 'pro_yearly', days: 365, linked: TOK(81) });
    assert.equal((await push(subNote(TOK(82), 'pro_yearly', 4))).status, 200);
    assert.equal((await rowOf(TOK(82))).user_id, u.userId);
    assert.equal((await rowOf(TOK(81))).revoke_reason, 'replaced');
    assert.equal((await meOf(u.cookie)).entitlement.plan, 'yearly');
  });
});

describe('Pro from Play in the entitlement and /api/me', () => {
  beforeEach(() => playSetup());

  test('deployed before `npm run db:migrate`: Stripe Pro and /api/me keep working without play_purchases', async () => {
    const u = await signIn('premigrate@example.com');
    await makePro(u.userId, { plan: 'monthly' });
    const logs = [];
    const err = console.error;
    console.error = (...a) => logs.push(a.join(' '));
    await query('ALTER TABLE play_purchases RENAME TO play_purchases_hidden');
    let r;
    try {
      r = await call(me, { url: '/api/me', cookie: u.cookie });
      assert.equal(r.status, 200);
      assert.equal(r.body.entitlement.pro, true);
      assert.equal(r.body.entitlement.plan, 'monthly');
      assert.equal(await play.playEntitlementFor(u.userId), null);
    } finally {
      await query('ALTER TABLE play_purchases_hidden RENAME TO play_purchases');
      console.error = err;
    }
    assert.ok(logs.some((l) => l.includes('npm run db:migrate')));
  });

  test('/api/me: store, playSku, paid.store and the 5-key entitlement', async () => {
    const u = await signIn('meplay@example.com');
    let body = await meOf(u.cookie);
    assert.equal(body.store, null);
    assert.equal(body.playSku, null);
    assert.equal(body.paid, null);

    sub(TOK(90), { productId: 'pro_yearly', days: 200 });
    await verify(u.cookie, 'pro_yearly', TOK(90));
    body = await meOf(u.cookie);
    assert.deepEqual(Object.keys(body.entitlement).sort(), ['cancelAtPeriodEnd', 'plan', 'pro', 'status', 'until']);
    assert.equal(body.entitlement.plan, 'yearly');
    assert.equal(body.store, 'play');
    assert.equal(body.playSku, 'pro_yearly');
    assert.deepEqual(body.paid, { plan: 'yearly', status: 'active', until: body.entitlement.until, willBill: true, store: 'play' });
    assert.equal(body.hasBilling, false);

    // a comp shows first; Play stays underneath as paid, with its sku for the manage link
    const { grantComp } = await import('../lib/server/comps.js');
    await grantComp({ email: u.email, until: null, by: 'owner@example.com' });
    body = await meOf(u.cookie);
    assert.equal(body.entitlement.plan, 'comp');
    assert.equal(body.store, 'comp');
    assert.equal(body.playSku, 'pro_yearly');
    assert.equal(body.paid.store, 'play');

    // signed out: unchanged shape
    const out = (await call(me, { url: '/api/me' })).body;
    assert.equal('store' in out, false);
    assert.equal(out.paid, null);
  });

  test('a Stripe subscriber shows paid.store stripe; a Play lifetime has no renewal', async () => {
    const s = await signIn('stripeuser@example.com');
    await makePro(s.userId, { plan: 'monthly' });
    let body = await meOf(s.cookie);
    assert.equal(body.store, 'stripe');
    assert.equal(body.paid.store, 'stripe');
    assert.equal(body.playSku, null);

    const l = await signIn('playlife@example.com');
    lifetime(TOK(91));
    await verify(l.cookie, 'pro_lifetime', TOK(91));
    body = await meOf(l.cookie);
    assert.deepEqual(body.paid, { plan: 'lifetime', status: 'active', until: null, willBill: false, store: 'play' });
    assert.equal(body.playSku, 'pro_lifetime');
  });

  test('computeEntitlement precedence: comp, lifetime, renewing subscription, later end; ended Stripe view kept', () => {
    const now = new Date('2030-01-01T00:00:00Z');
    const user = { id: 'u', email: 'x@example.com' };
    const at = (d) => new Date(now.getTime() + d * DAY);
    const stripeSub = (over = {}) => ({ plan: 'monthly', status: 'active', current_period_end: at(10), cancel_at_period_end: false, ...over });
    const playSub = (over = {}) => ({ plan: 'yearly', status: 'active', until: at(100).toISOString(), cancelAtPeriodEnd: false, productId: 'pro_yearly', test: false, autoRenewing: true, ...over });
    const playLife = { plan: 'lifetime', status: 'active', until: null, cancelAtPeriodEnd: false, productId: 'pro_lifetime', test: false, autoRenewing: false };
    const C = (row, play, comp = null) => ent.computeEntitlement(user, row, now, comp, play);
    const store = (row, play, comp = null) => ent.entitlementStore(user, row, comp, now, play);
    const source = (row, play, comp = null) => ent.entitlementSource(user, row, comp, now, play);

    // Play only
    assert.deepEqual(C(null, playSub()), { pro: true, plan: 'yearly', status: 'active', until: at(100).toISOString(), cancelAtPeriodEnd: false });
    assert.equal(store(null, playSub()), 'play');
    assert.equal(source(null, playSub()), 'yearly');
    // a lifetime wins: Stripe lifetime over a Play subscription, Play lifetime over a Stripe subscription
    assert.equal(C({ plan: 'lifetime', status: 'active' }, playSub()).plan, 'lifetime');
    assert.equal(store({ plan: 'lifetime', status: 'active' }, playSub()), 'stripe');
    assert.equal(store({ plan: 'lifetime', status: 'active' }, playLife), 'stripe');
    assert.equal(store(stripeSub(), playLife), 'play');
    assert.equal(source(stripeSub(), playLife), 'lifetime');
    // the one not set to cancel wins
    assert.equal(store(stripeSub({ cancel_at_period_end: true }), playSub()), 'play');
    assert.equal(store(stripeSub(), playSub({ cancelAtPeriodEnd: true })), 'stripe');
    assert.equal(C(stripeSub(), playSub({ cancelAtPeriodEnd: true })).plan, 'monthly');
    // both renewing: the later end
    assert.equal(store(stripeSub({ current_period_end: at(200) }), playSub()), 'stripe');
    assert.equal(store(stripeSub(), playSub()), 'play');
    // comps first
    assert.equal(C(stripeSub(), playLife, { until: null }).plan, 'comp');
    assert.equal(store(null, playLife, { until: null }), 'comp');
    assert.equal(source(null, playLife, { until: null }), 'comp');
    // neither gives Pro: the Stripe row's view, exactly as before
    const ended = stripeSub({ status: 'canceled', current_period_end: at(-5) });
    assert.deepEqual(C(ended, null), { pro: false, plan: 'monthly', status: 'canceled', until: at(-5).toISOString(), cancelAtPeriodEnd: false });
    assert.equal(store(ended, null), null);
    assert.equal(source(ended, null), null);
    // older callers (2 to 4 arguments) behave as before
    assert.equal(ent.computeEntitlement(user, stripeSub(), now).plan, 'monthly');
    assert.equal(ent.entitlementSource(user, stripeSub({ status: 'trialing' }), null, now), 'trial');
    assert.equal(ent.entitlementStore(null, null, null, now), null);
  });

  test('playEntitlementFor picks lifetime first, then the latest expiry; PLAY_PRO_SQL agrees', async () => {
    const u = await signIn('rows@example.com');
    const ins = (token, over) =>
      query(
        `INSERT INTO play_purchases (purchase_token, user_id, product_id, kind, state, expiry_time, auto_renewing, revoked_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [token, u.userId, over.product_id, over.kind, over.state, over.expiry_time ?? null, over.auto_renewing ?? true, over.revoked_at ?? null],
      );
    assert.equal(await play.playEntitlementFor(u.userId), null);
    await ins(TOK(92), { product_id: 'pro_monthly', kind: 'subscription', state: 'SUBSCRIPTION_STATE_ACTIVE', expiry_time: new Date(Date.now() + 5 * DAY) });
    await ins(TOK(93), { product_id: 'pro_yearly', kind: 'subscription', state: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', expiry_time: new Date(Date.now() + 9 * DAY) });
    await ins(TOK(94), { product_id: 'pro_yearly', kind: 'subscription', state: 'SUBSCRIPTION_STATE_EXPIRED', expiry_time: new Date(Date.now() + 99 * DAY) });
    let p = await play.playEntitlementFor(u.userId);
    assert.equal(p.productId, 'pro_yearly');
    assert.equal(p.status, 'past_due');
    await ins(TOK(95), { product_id: 'pro_lifetime', kind: 'onetime', state: 'PURCHASED', revoked_at: new Date() });
    assert.equal((await play.playEntitlementFor(u.userId)).plan, 'yearly');
    await ins(TOK(96), { product_id: 'pro_lifetime', kind: 'onetime', state: 'PURCHASED', auto_renewing: false });
    p = await play.playEntitlementFor(u.userId);
    assert.deepEqual(p, { plan: 'lifetime', status: 'active', until: null, cancelAtPeriodEnd: false, productId: 'pro_lifetime', test: false, autoRenewing: false });
    const n = (await query(`SELECT array_agg(purchase_token ORDER BY purchase_token) AS t FROM play_purchases WHERE ${play.PLAY_PRO_SQL}`)).rows[0].t;
    assert.deepEqual(n, [TOK(92), TOK(93), TOK(96)]);
  });

  test('checkout on the website: a Play subscriber is already subscribed, a Play lifetime member is already Pro', async () => {
    const s = await signIn('playsub@example.com');
    sub(TOK(97));
    await verify(s.cookie, 'pro_monthly', TOK(97));
    let r = await call(billing, { method: 'POST', url: '/api/billing/checkout', cookie: s.cookie, body: { plan: 'yearly' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'already_subscribed');
    const l = await signIn('playlifer@example.com');
    lifetime(TOK(98));
    await verify(l.cookie, 'pro_lifetime', TOK(98));
    r = await call(billing, { method: 'POST', url: '/api/billing/checkout', cookie: l.cookie, body: { plan: 'lifetime' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.error, 'already_pro');
  });

  test('a Stripe lifetime purchase turns off auto-renew of a Play subscription', async () => {
    const u = await signIn('webfounder@example.com');
    sub(TOK(99));
    await verify(u.cookie, 'pro_monthly', TOK(99));
    const r = await ent.grantLifetime(u.userId, { paymentIntentId: 'pi_web_life' });
    assert.equal(r.applied, true);
    assert.equal(apiCalls(/:cancel$/).length, 1);
    assert.equal((await rowOf(TOK(99))).auto_renewing, false);
    assert.equal((await meOf(u.cookie)).entitlement.plan, 'lifetime');
  });
});

describe('cancelPlaySubscriptionsFor (account deletion)', () => {
  beforeEach(() => playSetup());

  test('buying lifetime on Google Play turns off renewal of a Play subscription on the same account', async () => {
    const u = await signIn('upgrade@example.com');
    sub(TOK(110));
    lifetime(TOK(111));
    await verify(u.cookie, 'pro_monthly', TOK(110));
    assert.equal(apiCalls(/:cancel$/).length, 0);
    await verify(u.cookie, 'pro_lifetime', TOK(111));
    assert.equal(apiCalls(/:cancel$/).length, 1);
    assert.match(apiCalls(/:cancel$/)[0].url, /\/purchases\/subscriptions\/pro_monthly\/tokens\//);
    assert.equal((await rowOf(TOK(110))).auto_renewing, false);
    assert.equal((await meOf(u.cookie)).entitlement.plan, 'lifetime');
  });

  test('cancels live auto-renewing subscriptions only, and never throws', async () => {
    const u = await signIn('deleting@example.com');
    sub(TOK(100));
    sub(TOK(101), { productId: 'pro_yearly', autoRenew: false });
    lifetime(TOK(102));
    // lifetime first: a lifetime verified after a subscription turns its renewal off by itself (next test)
    await verify(u.cookie, 'pro_lifetime', TOK(102));
    await verify(u.cookie, 'pro_monthly', TOK(100));
    await verify(u.cookie, 'pro_yearly', TOK(101));
    let out = await play.cancelPlaySubscriptionsFor(u.userId);
    assert.deepEqual(out, { cancelled: 1, failed: 0 });
    assert.equal(apiCalls(/:cancel$/).length, 1);
    assert.match(apiCalls(/:cancel$/)[0].url, /\/purchases\/subscriptions\/pro_monthly\/tokens\//);
    assert.equal((await rowOf(TOK(100))).auto_renewing, false);
    // nothing left to cancel
    out = await play.cancelPlaySubscriptionsFor(u.userId);
    assert.deepEqual(out, { cancelled: 0, failed: 0 });

    // Google fails: counted, logged, no throw
    const v = await signIn('deleting2@example.com');
    sub(TOK(103));
    await verify(v.cookie, 'pro_monthly', TOK(103));
    const err = console.error;
    console.error = () => {};
    try {
      google.failNext = { match: /:cancel$/, status: 500 };
      out = await play.cancelPlaySubscriptionsFor(v.userId);
      assert.deepEqual(out, { cancelled: 0, failed: 1 });
      // not configured
      delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
      out = await play.cancelPlaySubscriptionsFor(v.userId);
      assert.deepEqual(out, { cancelled: 0, failed: 1 });
      // a bad user id
      out = await play.cancelPlaySubscriptionsFor('not-a-uuid');
      assert.deepEqual(out, { cancelled: 0, failed: 0 });
    } finally {
      console.error = err;
    }
  });
});

describe('reviewer sign-in (REVIEWER_EMAIL + REVIEWER_CODE)', () => {
  const REVIEWER = 'play-reviewer@example.com';
  const codeCall = (body) => call(codeH, { method: 'POST', url: '/api/auth/code', body });
  const fails = (email) => peek(`code:fail:${sha256(email)}`, 86400);

  test('off unless both are set: the fixed code is an ordinary wrong code', async () => {
    await playSetup({ REVIEWER_EMAIL: REVIEWER });
    let r = await codeCall({ email: REVIEWER, code: '482915' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_code');
    await playSetup({ REVIEWER_CODE: '482915' });
    r = await codeCall({ email: REVIEWER, code: '482915' });
    assert.equal(r.status, 400);
  });

  test('both set: that email signs in with that code, nobody else does', async () => {
    await playSetup({ REVIEWER_EMAIL: REVIEWER, REVIEWER_CODE: '482915' });
    const log = console.log;
    const lines = [];
    console.log = (...a) => lines.push(a.join(' '));
    let r;
    try {
      r = await codeCall({ email: ' Play-Reviewer@Example.com ', code: '482 915' });
    } finally {
      console.log = log;
    }
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    const cookie = cookieFrom(r);
    assert.ok(cookie);
    assert.equal((await meOf(cookie)).user.email, REVIEWER);
    assert.ok(lines.some((l) => l === '[formpilot] reviewer sign-in'));
    assert.ok(!lines.some((l) => l.includes('482915')));
    // another email with the reviewer code: the normal path, refused and counted
    r = await codeCall({ email: 'someone@example.com', code: '482915' });
    assert.equal(r.status, 400);
    assert.equal(await fails('someone@example.com'), 1);
  });

  test('a wrong code for the reviewer email falls through and counts; junk codes cannot lock the reviewer out', async () => {
    await playSetup({ REVIEWER_EMAIL: REVIEWER, REVIEWER_CODE: '482915' });
    const r = await codeCall({ email: REVIEWER, code: '482916' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'invalid_code');
    assert.equal(await fails(REVIEWER), 1);
    const { CODE_FAILS_PER_DAY } = await import('../lib/server/auth/code.js');
    await query(`UPDATE rate_limits SET count = $2 WHERE key = $1`, [`code:fail:${sha256(REVIEWER)}`, CODE_FAILS_PER_DAY]);
    // the daily lock is on for every other code...
    const locked = await codeCall({ email: REVIEWER, code: '482916' });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error, 'code_locked');
    // ...but the right fixed code still signs the reviewer in
    const log = console.log;
    console.log = () => {};
    let ok;
    try {
      ok = await codeCall({ email: REVIEWER, code: '482915' });
    } finally {
      console.log = log;
    }
    assert.equal(ok.status, 200);
    assert.ok(cookieFrom(ok));
  });

  test('never for an admin email, and never with a trivial code', async () => {
    await playSetup({ REVIEWER_EMAIL: REVIEWER, REVIEWER_CODE: '482915', ADMIN_EMAILS: REVIEWER });
    assert.equal((await codeCall({ email: REVIEWER, code: '482915' })).status, 400);
    await playSetup({ REVIEWER_EMAIL: REVIEWER, REVIEWER_CODE: '123456' });
    assert.equal((await codeCall({ email: REVIEWER, code: '123456' })).status, 400);
    await playSetup({ REVIEWER_EMAIL: REVIEWER, REVIEWER_CODE: '12345' });
    assert.equal((await codeCall({ email: REVIEWER, code: '012345' })).status, 400);
  });
});

describe('verifyPushToken (unit)', () => {
  beforeEach(() => playSetup());

  test('accepts the plain issuer form and a 60 s clock skew on exp', async () => {
    const c = await play.verifyPushToken(signJwt(goodClaims({ iss: 'accounts.google.com', exp: nowSec() - 30 })), { audience: AUDIENCE, email: PUSH_EMAIL });
    assert.equal(c.email, PUSH_EMAIL);
    await assert.rejects(play.verifyPushToken(signJwt(goodClaims()), { audience: '', email: PUSH_EMAIL }), /unauthorized/);
  });

  test('the JWK import works for Google-style keys', () => {
    const k = createPublicKey({ key: jwkOf(googleKeys, KID), format: 'jwk' });
    assert.equal(k.asymmetricKeyType, 'rsa');
  });
});

// =====================================================================
// play.js (window.FPPlay), loaded with node:vm like tests/merge.test.mjs
// =====================================================================
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const PLAY_JS = readFileSync(new URL('../play.js', import.meta.url), 'utf8');

function loadPure() {
  const ctx = { module: { exports: {} }, console, URLSearchParams, Intl };
  vm.createContext(ctx);
  vm.runInContext(PLAY_JS, ctx, { filename: 'play.js' });
  return ctx.module.exports;
}

/** A fake browser with a fake Play billing service and a fake server. */
function loadBrowser({ search, referrer = '', dgs = true, signedIn = true, online = true, verify = () => ({ status: 200, body: { ok: true } }), show, purchases = [] } = {}) {
  const store = new Map(), session = new Map();
  const storage = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  const toasts = [], posts = [], completes = [];
  let refreshed = 0;
  // the Play app always starts at ?source=twa; Digital Goods alone is plain Chrome on Android
  if (search === undefined) search = dgs ? '?source=twa' : '';
  const win = {
    location: { search, hash: '#/pro' },
    document: { referrer, getElementById: () => null },
    navigator: { onLine: online, language: 'en-US' },
    localStorage: storage(store),
    sessionStorage: storage(session),
    FP_CONFIG: { api: '' },
    FPApp: { toast: (t) => toasts.push(t) },
    FPAccount: { user: () => (signedIn ? { id: 'u1', email: 'a@example.com' } : null), refresh: async () => { refreshed += 1; return true; } },
    addEventListener() {},
  };
  if (dgs) {
    win.getDigitalGoodsService = async (url) => {
      assert.equal(url, 'https://play.google.com/billing');
      return {
        getDetails: async (ids) => {
          assert.deepEqual([...ids], ['pro_monthly', 'pro_yearly', 'pro_lifetime']);
          return [
            { itemId: 'pro_monthly', title: 'Pro monthly', price: { currency: 'USD', value: '2.99' }, subscriptionPeriod: 'P1M' },
            { itemId: 'pro_yearly', title: 'Pro yearly', price: { currency: 'USD', value: '19.99' }, subscriptionPeriod: 'P1Y' },
            { itemId: 'pro_lifetime', title: 'Founders lifetime', price: { currency: 'USD', value: '39.00' } },
            { itemId: 'someone_elses', price: { currency: 'USD', value: '1' } },
          ];
        },
        listPurchases: async () => purchases,
        consume: async () => assert.fail('never consume'),
        acknowledge: async () => assert.fail('never acknowledge on the client'),
      };
    };
    win.PaymentRequest = class {
      constructor(methods, total) {
        this.methods = methods;
        this.total = total;
      }
      async show() {
        if (show) return show(this);
        return { details: { purchaseToken: 'tok_from_play_123456' }, complete: async (how) => completes.push(how) };
      }
    };
  }
  const ctx = {
    window: win,
    module: { exports: {} },
    console,
    URLSearchParams,
    Intl,
    AbortController,
    setTimeout: () => 0,
    clearTimeout: () => {},
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      posts.push({ url, body, headers: init.headers });
      const r = verify(body);
      if (r === 'network') throw new TypeError('fetch failed');
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
    },
  };
  vm.createContext(ctx);
  vm.runInContext(PLAY_JS, ctx, { filename: 'play.js' });
  return { FPPlay: win.FPPlay, win, store, session, toasts, posts, completes, refreshed: () => refreshed };
}

describe('play.js (FPPlay)', () => {
  test('pure helpers: TWA signals, prices, disclosure, manage link', () => {
    const P = loadPure();
    assert.equal(P.detectTwa({}), false);
    assert.equal(P.detectTwa({ search: '?source=twa' }), true);
    assert.equal(P.detectTwa({ search: '?source=web' }), false);
    assert.equal(P.detectTwa({ referrer: 'android-app://com.metasysltd.formpilot/' }), true);
    assert.equal(P.detectTwa({ referrer: 'https://google.com' }), false);
    // Chrome on Android and ChromeOS has getDigitalGoodsService on every page: never proof on its own
    assert.equal(P.detectTwa({ hasDgs: true }), false);
    assert.equal(P.detectTwa({ stored: '1' }), true);

    const it = P.toItem({ itemId: 'pro_yearly', price: { currency: 'USD', value: '19.99' }, subscriptionPeriod: 'P1Y' }, 'en-US');
    assert.equal(it.price, '$19.99');
    assert.equal(it.plan, 'yearly');
    assert.equal(it.periodText, 'a year');
    assert.equal(P.toItem({ itemId: 'pro_monthly', price: { currency: 'PKR', value: '850' }, subscriptionPeriod: 'P1M' }, 'en-US').price, 'PKR 850.00');
    assert.equal(P.toItem({ itemId: 'other', price: { currency: 'USD', value: '1' } }), null);
    assert.equal(P.toItem({ itemId: 'pro_monthly', price: { currency: 'bad', value: '1' } }), null);

    assert.equal(
      P.disclosure('yearly', it),
      '$19.99 a year. Renews automatically until you cancel. Cancel any time in Google Play under Payments and subscriptions. If you cancel, Pro stays on until the end of the period you paid for.',
    );
    assert.equal(P.disclosure('lifetime', { price: '$39.00' }), '$39.00 once. No subscription. Pro for as long as FormPilot runs.');
    assert.equal(P.manageUrl('pro_monthly'), 'https://play.google.com/store/account/subscriptions?sku=pro_monthly&package=com.metasysltd.formpilot');
    assert.equal(P.manageUrl(), 'https://play.google.com/store/account/subscriptions?package=com.metasysltd.formpilot');
    assert.equal(P.manageUrl('<x>'), 'https://play.google.com/store/account/subscriptions?package=com.metasysltd.formpilot');
    assert.match(P.manageHtml('pro_yearly'), /^<a class="btn block" href="https:\/\/play\.google\.com\/store\/account\/subscriptions\?sku=pro_yearly&amp;package=com\.metasysltd\.formpilot" target="_blank" rel="noopener">Manage or cancel in Google Play<\/a>$/);
    assert.equal(P.plansHtml({ pro: true }), '');
    assert.match(P.plansHtml({ signedIn: true, foundersLeft: 12 }), /data-fpplay-plans/);
  });

  test('no em dashes, no Stripe text and no hard-coded prices in play.js', () => {
    assert.equal(PLAY_JS.includes('—'), false);
    const code = PLAY_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.equal(/stripe/i.test(code), false);
    assert.equal(/\$\s?\d/.test(code), false);
  });

  test('outside the Android app nothing happens', async () => {
    const b = loadBrowser({ dgs: false });
    assert.equal(b.FPPlay.isTwa(), false);
    assert.equal(await b.FPPlay.available(), false);
    assert.deepEqual({ ...(await b.FPPlay.purchase('yearly')) }, { ok: false, error: 'not_twa' });
    assert.equal(b.posts.length, 0);
  });

  test('plain Chrome on Android (Digital Goods present, no app signal) is the website: no Play billing', async () => {
    const b = loadBrowser({ search: '', dgs: true });
    assert.equal(b.FPPlay.isTwa(), false);
    assert.equal(b.session.get('formpilot.twa'), undefined);
    assert.equal(await b.FPPlay.available(), false);
    assert.deepEqual({ ...(await b.FPPlay.purchase('yearly')) }, { ok: false, error: 'not_twa' });
  });

  test('?source=twa is remembered for the app session (sessionStorage), not in localStorage', () => {
    const b = loadBrowser({ search: '?source=twa', dgs: false });
    assert.equal(b.FPPlay.isTwa(), true);
    assert.equal(b.session.get('formpilot.twa'), '1');
    assert.equal([...b.store.keys()].length, 0);
    b.win.location.search = '';
    assert.equal(b.FPPlay.isTwa(), true);
  });

  test('details: prices from Google Play only, cached', async () => {
    const b = loadBrowser();
    const d = await b.FPPlay.details();
    assert.equal(d.ok, true);
    assert.deepEqual(Object.keys(d.items).sort(), ['lifetime', 'monthly', 'yearly']);
    assert.equal(d.items.monthly.price, '$2.99');
    assert.equal(d.items.monthly.periodText, 'a month');
    assert.equal(d.items.lifetime.period, null);
  });

  test('purchase: Payment Request with the sku, then verify on the server, refresh and thank', async () => {
    let req;
    const b = loadBrowser({ show: async (r) => { req = r; return { details: { purchaseToken: 'tok_from_play_123456' }, complete: async () => {} }; } });
    const r = await b.FPPlay.purchase('yearly');
    assert.equal(r.ok, true);
    assert.equal(req.methods[0].supportedMethods, 'https://play.google.com/billing');
    assert.equal(req.methods[0].data.sku, 'pro_yearly');
    assert.equal(b.posts.length, 1);
    assert.equal(b.posts[0].url, '/api/billing/play-verify');
    assert.deepEqual({ ...b.posts[0].body }, { productId: 'pro_yearly', purchaseToken: 'tok_from_play_123456' });
    assert.equal(b.posts[0].headers['X-FP'], '1');
    assert.equal(b.refreshed(), 1);
    assert.ok(b.toasts.includes('You are Pro now. Thank you!'));
    assert.equal(b.store.has('formpilot.playPending'), false);
  });

  test('purchase: complete() says success or fail; network errors keep the token for later', async () => {
    let b = loadBrowser();
    await b.FPPlay.purchase('monthly');
    assert.deepEqual([...b.completes], ['success']);

    b = loadBrowser({ verify: () => ({ status: 409, body: { error: 'token_in_use' } }) });
    let r = await b.FPPlay.purchase('monthly');
    assert.equal(r.ok, false);
    assert.equal(r.error, 'token_in_use');
    assert.deepEqual([...b.completes], ['fail']);
    assert.ok(b.toasts.some((t) => /belongs to another FormPilot account/.test(t)));
    assert.equal(b.store.has('formpilot.playPending'), false);

    b = loadBrowser({ verify: () => ({ status: 409, body: { error: 'purchase_pending' } }) });
    r = await b.FPPlay.purchase('monthly');
    assert.ok(b.toasts.some((t) => /payment is pending/.test(t)));
    assert.equal(JSON.parse(b.store.get('formpilot.playPending')).length, 1);

    b = loadBrowser({ verify: () => 'network' });
    r = await b.FPPlay.purchase('lifetime');
    assert.equal(r.ok, false);
    assert.ok(b.toasts.some((t) => /purchase went through/.test(t)));
    const pending = JSON.parse(b.store.get('formpilot.playPending'));
    assert.equal(pending[0].sku, 'pro_lifetime');
    assert.equal(pending[0].token, 'tok_from_play_123456');
  });

  test('purchase: cancelled sheet, signed out, offline', async () => {
    let b = loadBrowser({ show: async () => { throw Object.assign(new Error('closed'), { name: 'AbortError' }); } });
    let r = await b.FPPlay.purchase('yearly');
    assert.equal(r.cancelled, true);
    assert.equal(b.posts.length, 0);

    b = loadBrowser({ signedIn: false });
    r = await b.FPPlay.purchase('monthly');
    assert.equal(r.error, 'signed_out');
    assert.equal(b.win.location.hash, '#/account');
    assert.equal(JSON.parse(b.store.get('formpilot.pendingPlan')).plan, 'monthly');

    b = loadBrowser({ online: false });
    r = await b.FPPlay.purchase('monthly');
    assert.equal(r.error, 'offline');
  });

  test('restore: verifies every listed purchase of ours', async () => {
    const b = loadBrowser({ purchases: [{ itemId: 'pro_yearly', purchaseToken: 'tok_restore_0000001' }, { itemId: 'coins', purchaseToken: 'tok_x_000000000' }] });
    const r = await b.FPPlay.restore();
    assert.equal(r.restored, 1);
    assert.equal(b.posts.length, 1);
    assert.equal(b.posts[0].body.productId, 'pro_yearly');
    assert.ok(b.toasts.includes('Restored your Google Play purchase.'));
    const none = loadBrowser({ purchases: [] });
    await none.FPPlay.restore();
    assert.ok(none.toasts.includes('No Google Play purchases found for this Google account.'));
  });
});

describe('/api/me for a COMP_EMAILS user', () => {
  test('still shows what they pay for underneath, Stripe or Play', async () => {
    await playSetup({ COMP_EMAILS: 'family@example.com,family2@example.com' });
    const s = await signIn('family@example.com');
    await makePro(s.userId, { plan: 'yearly' });
    let body = await meOf(s.cookie);
    assert.equal(body.entitlement.plan, 'comp');
    assert.equal(body.store, 'comp');
    assert.equal(body.paid.store, 'stripe');
    const p = await signIn('family2@example.com');
    sub(TOK(110));
    assert.equal((await verify(p.cookie, 'pro_monthly', TOK(110))).status, 200);
    body = await meOf(p.cookie);
    assert.equal(body.entitlement.plan, 'comp');
    assert.equal(body.paid.store, 'play');
    assert.equal(body.playSku, 'pro_monthly');
  });
});
