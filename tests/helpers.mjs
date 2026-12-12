// Shared test harness: env, one in-memory PGlite per process, fake Stripe, and a tiny
// request/response mock that calls the Vercel handlers directly.
import { Readable } from 'node:stream';
import Stripe from 'stripe';

export const APP = 'https://formpilot.test';
export const WEBHOOK_SECRET = 'whsec_test_formpilot';
export const PRICES = { monthly: 'price_monthly', yearly: 'price_yearly', lifetime: 'price_lifetime' };

// Phase 3 settings: every test starts with AI, Play billing and the reviewer sign-in switched off.
export const PHASE3_ENV = [
  'DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL', 'DEEPSEEK_BASE_URL', 'AI_FAKE', 'AI_SAFETY_CHECK', 'AI_DAILY_BUDGET_USD',
  'AI_PRICE_IN_PER_M', 'AI_PRICE_OUT_PER_M', 'AI_CAP_COACH', 'AI_CAP_PARSE', 'AI_CAP_REVIEW', 'AI_DISABLED_COUNTRIES',
  'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON', 'PLAY_PACKAGE_NAME', 'PLAY_RTDN_AUDIENCE', 'PLAY_RTDN_SA_EMAIL',
  'REVIEWER_EMAIL', 'REVIEWER_CODE',
];

export function resetEnv(extra = {}) {
  for (const k of ['DATABASE_URL', 'RESEND_API_KEY', 'VERCEL_ENV', 'COMP_EMAILS', 'MIGRATE_ORIGINS', 'FOUNDERS_LIMIT', 'MIGRATE_GLOBAL_PER_HOUR', 'MIGRATE_DISABLED', 'CRON_SECRET', 'ADMIN_EMAILS', 'SUPPORT_EMAIL', ...PHASE3_ENV]) delete process.env[k];
  Object.assign(process.env, {
    NODE_ENV: 'test',
    APP_URL: APP,
    SESSION_SECRET: 'test-secret-test-secret-test-secret-0123456789',
    MAIL_FROM: 'FormPilot <hello@example.com>',
    STRIPE_SECRET_KEY: 'sk_test_fake',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    STRIPE_PRICE_MONTHLY: PRICES.monthly,
    STRIPE_PRICE_YEARLY: PRICES.yearly,
    STRIPE_PRICE_LIFETIME: PRICES.lifetime,
    ...extra,
  });
}
resetEnv();

const { setDb, createPgliteDb, query } = await import('../lib/server/db.js');
const { setStripe } = await import('../lib/server/stripe.js');

// One database per process (PGlite takes several seconds to boot).
let dbPromise = globalThis.__fpTestDb;
if (!dbPromise) {
  dbPromise = createPgliteDb();
  globalThis.__fpTestDb = dbPromise;
}

/** Call in beforeEach: fresh env, empty tables, fresh fake Stripe. */
export async function setup(extraEnv = {}) {
  resetEnv(extraEnv);
  const db = await dbPromise;
  setDb(db);
  await db.query('TRUNCATE users, login_tokens, sync_state, entitlements, stripe_events, migrations, rate_limits, trial_ledger, counters, lifetime_sales, lifetime_holds, comps, admin_audit, support_tickets, ai_usage, ai_reports, play_purchases, play_events CASCADE');
  const stripe = fakeStripe();
  setStripe(stripe);
  return { db, stripe };
}

export { query };

// ---------------------------------------------------------------------------
// Fake Stripe: records calls; webhooks use the real signature code.

const realStripe = new Stripe('sk_test_fake_for_webhooks');
export function signPayload(payload, secret = WEBHOOK_SECRET) {
  return realStripe.webhooks.generateTestHeaderString({ payload, secret });
}

export function fakeStripe() {
  let n = 0;
  const id = (p) => `${p}_${++n}`;
  const calls = [];
  const subs = new Map(); // test-side store of subscription objects
  const sessions = new Map(); // checkout sessions created through the fake
  const stripeErr = (code, message, param) => Object.assign(new Error(message), { type: 'StripeInvalidRequestError', code, param });
  const fake = {
    calls,
    subs,
    sessions,
    failNext: null, // set to an Error to make the next API call throw it
    webhooks: realStripe.webhooks,
    _call(name, args) {
      calls.push({ name, args });
      if (fake.failNext) {
        const e = fake.failNext;
        fake.failNext = null;
        throw e;
      }
    },
    customers: {
      async create(params, opts) {
        fake._call('customers.create', [params, opts]);
        return { id: id('cus'), email: params.email };
      },
    },
    checkout: {
      sessions: {
        async create(params) {
          fake._call('checkout.sessions.create', [params]);
          const sid = id('cs_test');
          sessions.set(sid, { id: sid, customer: params.customer, status: 'open', metadata: params.metadata });
          return { id: sid, url: `https://checkout.stripe.test/${sid}` };
        },
        async list(params) {
          fake._call('checkout.sessions.list', [params]);
          return { data: [...sessions.values()].filter((cs) => cs.customer === params.customer && (!params.status || cs.status === params.status)).map((cs) => structuredClone(cs)) };
        },
        async expire(sid) {
          fake._call('checkout.sessions.expire', [sid]);
          const cs = sessions.get(sid);
          if (cs) cs.status = 'expired';
          return structuredClone(cs || { id: sid, status: 'expired' });
        },
      },
    },
    refunds: {
      async create(params, opts) {
        fake._call('refunds.create', [params, opts]);
        return { id: id('re'), status: 'succeeded', ...params };
      },
    },
    billingPortal: {
      sessions: {
        async create(params) {
          fake._call('billingPortal.sessions.create', [params]);
          return { id: id('bps'), url: 'https://billing.stripe.test/session' };
        },
      },
    },
    subscriptions: {
      async retrieve(sid) {
        fake._call('subscriptions.retrieve', [sid]);
        const s = subs.get(sid);
        if (!s) throw stripeErr('resource_missing', `No such subscription: '${sid}'`, 'id');
        return structuredClone(s);
      },
      async update(sid, params) {
        fake._call('subscriptions.update', [sid, params]);
        const s = subs.get(sid);
        if (s) Object.assign(s, params);
        return structuredClone(s || { id: sid, ...params });
      },
      async cancel(sid) {
        fake._call('subscriptions.cancel', [sid]);
        const s = subs.get(sid);
        if (s) s.status = 'canceled';
        return structuredClone(s || { id: sid, status: 'canceled' });
      },
      async list(params) {
        fake._call('subscriptions.list', [params]);
        return { data: [...subs.values()].filter((s) => s.customer === params.customer).map((s) => structuredClone(s)) };
      },
    },
  };
  return fake;
}

/** A subscription object in the current API shape (period end on the item). */
export function makeSubscription({ id = 'sub_1', customer = 'cus_1', userId, plan = 'monthly', status = 'active', periodEnd, trialEnd = null, cancelAtPeriodEnd = false } = {}) {
  const end = periodEnd ?? Math.floor(Date.now() / 1000) + 30 * 86400;
  return {
    id,
    object: 'subscription',
    customer,
    status,
    cancel_at_period_end: cancelAtPeriodEnd,
    cancel_at: null,
    trial_start: trialEnd ? Math.floor(Date.now() / 1000) : null,
    trial_end: trialEnd,
    metadata: userId ? { user_id: userId, plan } : {},
    items: { data: [{ id: `si_${id}`, current_period_end: end, price: { id: PRICES[plan] } }] },
  };
}

export function makeEvent(type, object, eventId) {
  return { id: eventId || `evt_${Math.random().toString(36).slice(2)}`, object: 'event', type, data: { object } };
}

// ---------------------------------------------------------------------------
// HTTP mocks

export function mockReq({ method = 'GET', url = '/', headers = {}, body } = {}) {
  let chunks = [];
  if (body !== undefined) chunks = [Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))];
  const req = Readable.from(chunks);
  req.method = method;
  req.url = url;
  req.headers = Object.fromEntries(Object.entries(headers).filter(([, v]) => v !== undefined).map(([k, v]) => [k.toLowerCase(), v]));
  req.socket = { remoteAddress: '10.0.0.1' };
  return req;
}

export function mockRes() {
  const headers = {};
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  const res = {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    body: '',
    done,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    writeHead(status, h = {}) {
      res.statusCode = status;
      for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
      return res;
    },
    end(chunk) {
      if (chunk) res.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      res.headersSent = true;
      res.writableEnded = true;
      resolveDone();
    },
    headers,
  };
  return res;
}

/**
 * Call a handler. State-changing methods get X-FP and JSON content type by default
 * (pass csrf:false to leave them off).
 */
export async function call(handler, { method = 'GET', url = '/api/x', body, cookie, origin, headers = {}, csrf = true, ip } = {}) {
  const h = { ...headers };
  if (csrf && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    h['x-fp'] ??= '1';
    h['content-type'] ??= 'application/json';
  }
  if (cookie) h.cookie = cookie;
  if (origin) h.origin = origin;
  if (ip) h['x-real-ip'] = ip;
  const req = mockReq({ method, url, headers: h, body });
  const res = mockRes();
  await handler(req, res);
  let json = null;
  try {
    json = res.body ? JSON.parse(res.body) : null;
  } catch {
    json = null;
  }
  return { status: res.statusCode, headers: res.headers, body: json, text: res.body };
}

/** Cookie header value from a response's Set-Cookie. */
export function cookieFrom(r) {
  const sc = r.headers['set-cookie'];
  const list = Array.isArray(sc) ? sc : sc ? [sc] : [];
  const fp = list.find((c) => c.startsWith('fp_session='));
  return fp ? fp.split(';')[0] : null;
}

const startH = (await import('../lib/server/auth/start.js')).default;
const verifyH = (await import('../lib/server/auth/verify.js')).default;

/** Full magic-link sign-in. Returns { cookie, userId, email }. */
export async function signIn(email = 'lifter@example.com') {
  const s = await call(startH, { method: 'POST', url: '/api/auth/start', body: { email } });
  if (s.status !== 200 || !s.body.devLink) throw new Error(`start failed: ${s.status} ${s.text}`);
  const v = await call(verifyH, { url: new URL(s.body.devLink).pathname + new URL(s.body.devLink).search });
  const cookie = cookieFrom(v);
  if (!cookie) throw new Error(`verify failed: ${v.status} ${v.headers.location}`);
  const row = (await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()])).rows[0];
  return { cookie, userId: row.id, email: email.toLowerCase() };
}

/** Give a user an active subscription row directly. */
export async function makePro(userId, { plan = 'yearly', status = 'active', days = 30 } = {}) {
  await query(
    `INSERT INTO entitlements (user_id, plan, status, current_period_end, stripe_subscription_id)
     VALUES ($1, $2, $3, now() + make_interval(days => $4), 'sub_seed')
     ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, status = EXCLUDED.status, current_period_end = EXCLUDED.current_period_end`,
    [userId, plan, status, days],
  );
}
