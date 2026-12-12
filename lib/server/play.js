// Google Play billing on the server: verifying purchases with the Play Developer API, the purchase
// records in play_purchases, Pro from Play, and checking Google-signed push tokens for real-time
// developer notifications (RTDN).
//
// Rules (docs/PHASE3-SPEC.md section 9):
// - purchaseToken is the key of every purchase, never orderId.
// - Subscriptions are Pro while ACTIVE, IN_GRACE_PERIOD or CANCELED (cancelled but not expired yet:
//   Google says users keep access until the paid period ends) and expiry_time is in the future.
//   The one-time pro_lifetime product is Pro while PURCHASED. A revoked row (voided, replaced) never is.
// - Purchases are acknowledged right after Pro is granted (Google refunds unacknowledged purchases
//   after 3 days). pro_lifetime is never consumed.
// - Notifications only say that something changed: the purchase is always fetched again from Google.
//
// Access to the Play Developer API uses a service account (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON): a JWT
// signed with node:crypto (RS256) is exchanged for an OAuth access token, cached until shortly
// before it expires. No extra npm dependency.
import { createPublicKey, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import { one, query } from './db.js';
import { claimSeat, getEntitlementRow, releaseSeat, rowIsPro } from './entitlements.js';
import { PLAY_PRODUCTS, playConfig, playServiceAccount } from './env.js';
import { HttpError } from './http.js';
import { getStripe } from './stripe.js';

export const PLAY_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
export const PLAY_API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const HTTP_TIMEOUT_MS = 10000;

const SUBSCRIPTION_SKUS = new Set([PLAY_PRODUCTS.monthly, PLAY_PRODUCTS.yearly]);
const ALL_SKUS = new Set(Object.values(PLAY_PRODUCTS));
const PLAN_OF = { [PLAY_PRODUCTS.monthly]: 'monthly', [PLAY_PRODUCTS.yearly]: 'yearly', [PLAY_PRODUCTS.lifetime]: 'lifetime' };
export const TOKEN_RE = /^[A-Za-z0-9._-]{10,4096}$/;

const SUB_PRO_STATES = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED']);
// Subscriptions that can still renew (and bill) when auto-renew is on.
const SUB_RENEWING_STATES = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_ON_HOLD', 'SUBSCRIPTION_STATE_PAUSED']);
const PENDING_STATES = new Set(['SUBSCRIPTION_STATE_PENDING', 'PENDING']);
const PRODUCT_STATES = { 0: 'PURCHASED', 1: 'CANCELED', 2: 'PENDING' };

/** SQL boolean over unqualified play_purchases columns: this row gives Pro right now. */
export const PLAY_PRO_SQL = `(revoked_at IS NULL AND ((kind = 'onetime' AND state = 'PURCHASED') OR (kind = 'subscription' AND state IN ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED') AND expiry_time > now())))`;

/** The same rule as PLAY_PRO_SQL, in JS, for one row. */
export function playRowIsPro(row, now = new Date()) {
  if (!row || row.revoked_at) return false;
  if (row.kind === 'onetime') return row.state === 'PURCHASED';
  if (row.kind !== 'subscription' || !SUB_PRO_STATES.has(row.state) || !row.expiry_time) return false;
  return new Date(row.expiry_time) > now;
}

export const planOfSku = (sku) => PLAN_OF[sku] || null;
export const isPlaySku = (sku) => typeof sku === 'string' && ALL_SKUS.has(sku);
const kindOfSku = (sku) => (SUBSCRIPTION_SKUS.has(sku) ? 'subscription' : sku === PLAY_PRODUCTS.lifetime ? 'onetime' : null);
const iso = (v) => (v ? new Date(v).toISOString() : null);

// ---------------------------------------------------------------------------
// Pro from Play

/** A row's view in the 5-key entitlement style, plus the product and flags. */
export function playSummaryOf(row) {
  const plan = planOfSku(row.product_id);
  if (!plan) return null;
  const base = { productId: row.product_id, test: !!row.test, autoRenewing: !!row.auto_renewing };
  if (row.kind === 'onetime') return { plan: 'lifetime', status: 'active', until: null, cancelAtPeriodEnd: false, ...base, autoRenewing: false };
  const grace = row.state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD';
  const canceled = row.state === 'SUBSCRIPTION_STATE_CANCELED';
  return {
    plan,
    status: grace ? 'past_due' : 'active',
    until: iso(row.expiry_time),
    cancelAtPeriodEnd: canceled || !row.auto_renewing,
    ...base,
    autoRenewing: canceled ? false : !!row.auto_renewing,
  };
}

/** Pick the row that gives Pro: lifetime first, then the subscription with the latest expiry. */
export function bestPlayRow(rows, now = new Date()) {
  const live = (rows || []).filter((r) => playRowIsPro(r, now) && planOfSku(r.product_id));
  const life = live.find((r) => r.kind === 'onetime');
  if (life) return life;
  return live.filter((r) => r.kind === 'subscription').sort((a, b) => new Date(b.expiry_time) - new Date(a.expiry_time))[0] || null;
}

/**
 * Pro from Google Play for a user, or null.
 * PlaySummary = { plan: 'monthly'|'yearly'|'lifetime', status: 'active'|'past_due', until, cancelAtPeriodEnd, productId, test, autoRenewing }
 */
let warnedNoTable = false;
export async function playEntitlementFor(userId, now = new Date()) {
  if (!userId) return null;
  let r;
  try {
    r = await query(
      `SELECT product_id, kind, state, expiry_time, auto_renewing, test, revoked_at FROM play_purchases WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
  } catch (err) {
    // 42P01 undefined_table: the code is deployed but `npm run db:migrate` has not run yet. Stripe and
    // free Pro keep working; Pro from Google Play is off until the migration runs.
    if (err?.code !== '42P01') throw err;
    if (!warnedNoTable) {
      warnedNoTable = true;
      console.error('[formpilot] play_purchases table is missing: run `npm run db:migrate`. Pro from Google Play is off until then.');
    }
    return null;
  }
  const best = bestPlayRow(r.rows, now);
  return best ? playSummaryOf(best) : null;
}

// ---------------------------------------------------------------------------
// Service account access token

/** Base64url JSON. */
const b64json = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** The signed JWT a service account exchanges for an access token (RS256, 1 hour). */
export function serviceJwt(sa, nowSec = Math.floor(Date.now() / 1000)) {
  const head = b64json({ alg: 'RS256', typ: 'JWT' });
  const claims = b64json({ iss: sa.clientEmail, scope: PLAY_SCOPE, aud: sa.tokenUri, iat: nowSec, exp: nowSec + 3600 });
  const sig = cryptoSign('RSA-SHA256', Buffer.from(`${head}.${claims}`), sa.privateKey).toString('base64url');
  return `${head}.${claims}.${sig}`;
}

export class PlayApiError extends Error {
  constructor(status, detail = '') {
    super(`Google Play API ${status || 'network error'}${detail ? `: ${detail}` : ''}`);
    this.name = 'PlayApiError';
    this.status = status;
  }
}

let tokenCache = null; // { key, token, expMs }
let jwksCache = null; // { keys: Map(kid -> jwk), expMs, fetchedMs }

/** Tests: forget the cached access token and Google's signing keys. */
export function resetPlayCaches() {
  tokenCache = null;
  jwksCache = null;
  jwksMinRefetchMs = 30000;
}

async function timedFetch(url, init) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  } catch (err) {
    throw new PlayApiError(0, err?.name === 'TimeoutError' ? 'timeout' : err?.message || 'fetch failed');
  }
}

async function accessToken() {
  const sa = playServiceAccount();
  if (!sa) throw new HttpError(503, 'play_not_configured');
  const key = `${sa.clientEmail}|${sa.tokenUri}`;
  if (tokenCache && tokenCache.key === key && tokenCache.expMs - 60000 > Date.now()) return tokenCache.token;
  const res = await timedFetch(sa.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: serviceJwt(sa) }).toString(),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data.access_token !== 'string') {
    throw new PlayApiError(res.status, `token exchange failed (${data?.error || 'no token'})`);
  }
  const ttl = Number.isFinite(data.expires_in) ? data.expires_in : 3600;
  tokenCache = { key, token: data.access_token, expMs: Date.now() + ttl * 1000 };
  return data.access_token;
}

/** One call to the Play Developer API. A 401 clears the cached token and tries once more. */
async function googleCall(method, path, body) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await accessToken();
    const init = { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await timedFetch(`${PLAY_API_BASE}${path}`, init);
    if (res.status === 401 && attempt === 0) {
      tokenCache = null;
      continue;
    }
    const text = await res.text().catch(() => '');
    if (!res.ok) {
      let msg = '';
      try {
        msg = JSON.parse(text)?.error?.message || '';
      } catch {
        /* not JSON */
      }
      throw new PlayApiError(res.status, String(msg).slice(0, 200));
    }
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      throw new PlayApiError(res.status, 'invalid JSON');
    }
  }
  throw new PlayApiError(401, 'unauthorized');
}

const enc = encodeURIComponent;
const realApi = {
  getSubscription: (pkg, token) => googleCall('GET', `/${enc(pkg)}/purchases/subscriptionsv2/tokens/${enc(token)}`),
  getProduct: (pkg, productId, token) => googleCall('GET', `/${enc(pkg)}/purchases/products/${enc(productId)}/tokens/${enc(token)}`),
  acknowledgeSubscription: (pkg, productId, token) => googleCall('POST', `/${enc(pkg)}/purchases/subscriptions/${enc(productId)}/tokens/${enc(token)}:acknowledge`, {}),
  acknowledgeProduct: (pkg, productId, token) => googleCall('POST', `/${enc(pkg)}/purchases/products/${enc(productId)}/tokens/${enc(token)}:acknowledge`, {}),
  cancelSubscription: (pkg, productId, token) => googleCall('POST', `/${enc(pkg)}/purchases/subscriptions/${enc(productId)}/tokens/${enc(token)}:cancel`),
};
let apiOverride = null;
/** Tests: replace the HTTP layer (any of the realApi methods). Pass undefined to restore. */
export function setPlayApi(fake) {
  apiOverride = fake || null;
}
const playApi = () => (apiOverride ? { ...realApi, ...apiOverride } : realApi);

function requireConfigured() {
  // playServiceAccount() throws ConfigError (503 server_not_configured) when the value is unreadable
  if (!playConfig().configured || !playServiceAccount()) throw new HttpError(503, 'play_not_configured');
}

// ---------------------------------------------------------------------------
// Reading a purchase from Google

/**
 * Fetch a purchase and turn it into play_purchases columns. productId is the product we expect
 * (verify) or the one the notification names (RTDN). Throws PlayApiError for Google errors and
 * HttpError(400, 'product_mismatch') when the purchase is for another product.
 */
async function fetchPurchase(token, productId, kind) {
  const { packageName } = playConfig();
  if (kind === 'subscription') {
    const g = await playApi().getSubscription(packageName, token);
    const items = Array.isArray(g?.lineItems) ? g.lineItems : [];
    const ids = items.map((li) => li?.productId).filter(Boolean);
    let pid = productId;
    if (!pid || !ids.includes(pid)) {
      if (productId) throw new HttpError(400, 'product_mismatch');
      pid = ids.find((id) => SUBSCRIPTION_SKUS.has(id)) || null;
    }
    if (!pid || !SUBSCRIPTION_SKUS.has(pid)) throw new HttpError(400, 'product_mismatch');
    const expiries = items.map((li) => Date.parse(li?.expiryTime)).filter(Number.isFinite);
    return {
      productId: pid,
      kind,
      state: typeof g.subscriptionState === 'string' ? g.subscriptionState.slice(0, 64) : 'SUBSCRIPTION_STATE_UNSPECIFIED',
      expiryTime: expiries.length ? new Date(Math.max(...expiries)) : null,
      autoRenewing: items.some((li) => li?.autoRenewingPlan?.autoRenewEnabled === true),
      acknowledged: g.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
      linkedPurchaseToken: typeof g.linkedPurchaseToken === 'string' && TOKEN_RE.test(g.linkedPurchaseToken) ? g.linkedPurchaseToken : null,
      orderId: typeof g.latestOrderId === 'string' ? g.latestOrderId.slice(0, 200) : null,
      test: !!g.testPurchase,
    };
  }
  const g = await playApi().getProduct(packageName, productId, token);
  if (typeof g?.productId === 'string' && g.productId && g.productId !== productId) throw new HttpError(400, 'product_mismatch');
  return {
    productId,
    kind: 'onetime',
    state: PRODUCT_STATES[g?.purchaseState] || 'PENDING',
    expiryTime: null,
    autoRenewing: false,
    acknowledged: g?.acknowledgementState === 1,
    linkedPurchaseToken: null,
    orderId: typeof g?.orderId === 'string' ? g.orderId.slice(0, 200) : null,
    test: g?.purchaseType === 0,
  };
}

/**
 * Write the fetched purchase. With userId: link it to that user unless another user owns it
 * (returns null then). Without: keep whatever user the row already has (RTDN).
 */
async function savePurchase(token, p, userId = null) {
  return one(
    `INSERT INTO play_purchases (purchase_token, user_id, product_id, kind, state, expiry_time, auto_renewing, acknowledged,
       linked_purchase_token, order_id, test, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
     ON CONFLICT (purchase_token) DO UPDATE SET
       user_id = COALESCE(play_purchases.user_id, EXCLUDED.user_id),
       product_id = EXCLUDED.product_id, kind = EXCLUDED.kind, state = EXCLUDED.state, expiry_time = EXCLUDED.expiry_time,
       auto_renewing = EXCLUDED.auto_renewing, acknowledged = play_purchases.acknowledged OR EXCLUDED.acknowledged,
       linked_purchase_token = COALESCE(EXCLUDED.linked_purchase_token, play_purchases.linked_purchase_token),
       order_id = COALESCE(EXCLUDED.order_id, play_purchases.order_id), test = EXCLUDED.test, updated_at = now()
     WHERE $12::boolean OR play_purchases.user_id IS NULL OR play_purchases.user_id = EXCLUDED.user_id
     RETURNING *`,
    [token, userId, p.productId, p.kind, p.state, p.expiryTime, p.autoRenewing, p.acknowledged, p.linkedPurchaseToken, p.orderId, p.test, !userId],
  );
}

/** An upgrade, downgrade or re-subscribe replaces the old purchase: it no longer gives Pro. */
async function replaceLinked(row) {
  const old = row.linked_purchase_token;
  if (!old || old === row.purchase_token) return row;
  let out = row;
  if (!row.user_id) {
    // the notification came before the app verified the new purchase: keep it with the same account
    out =
      (await one(
        `UPDATE play_purchases SET user_id = (SELECT user_id FROM play_purchases WHERE purchase_token = $2), updated_at = now()
         WHERE purchase_token = $1 AND user_id IS NULL RETURNING *`,
        [row.purchase_token, old],
      )) || row;
  }
  await query(`UPDATE play_purchases SET revoked_at = now(), revoke_reason = 'replaced', updated_at = now() WHERE purchase_token = $1 AND revoked_at IS NULL`, [old]);
  return out;
}

async function acknowledge(row) {
  const { packageName } = playConfig();
  try {
    if (row.kind === 'subscription') await playApi().acknowledgeSubscription(packageName, row.product_id, row.purchase_token);
    else await playApi().acknowledgeProduct(packageName, row.product_id, row.purchase_token);
  } catch (err) {
    // Google answers 400 "already acknowledged" when another request got there first
    if (!(err instanceof PlayApiError && err.status === 400 && /acknowledg/i.test(err.message))) {
      console.error(`[formpilot] Play acknowledge failed for ${row.product_id} (will retry on the next verify or notification):`, err?.message || err);
      return false;
    }
  }
  await query('UPDATE play_purchases SET acknowledged = true, updated_at = now() WHERE purchase_token = $1', [row.purchase_token]);
  return true;
}

/** Founders seat, and stop the Play and Stripe subscriptions, once a lifetime purchase gives Pro. */
async function lifetimeExtras(row) {
  if (!row.test && !row.seat_claimed) {
    const mark = await one(`UPDATE play_purchases SET seat_claimed = true WHERE purchase_token = $1 AND seat_claimed = false RETURNING purchase_token`, [row.purchase_token]);
    if (mark && !(await claimSeat())) {
      await query('UPDATE play_purchases SET seat_claimed = false WHERE purchase_token = $1', [row.purchase_token]);
      console.warn(`[formpilot] Play founders lifetime sold past the limit (order ${row.order_id || 'unknown'}). Pro was granted; refund it in Play Console if you want.`);
    }
  }
  if (!row.user_id) return;
  // a Play subscription on the same account stops renewing too (lifetime replaces it). Never throws.
  await cancelPlaySubscriptionsFor(row.user_id);
  const ent = await getEntitlementRow(row.user_id);
  if (!ent?.stripe_subscription_id || ent.plan === 'lifetime' || ent.cancel_at_period_end || !rowIsPro(ent)) return;
  const stripe = getStripe();
  if (!stripe) return;
  try {
    await stripe.subscriptions.update(ent.stripe_subscription_id, { cancel_at_period_end: true });
    await query('UPDATE entitlements SET cancel_at_period_end = true, updated_at = now() WHERE user_id = $1 AND stripe_subscription_id = $2', [row.user_id, ent.stripe_subscription_id]);
  } catch (err) {
    console.error(`[formpilot] could not stop Stripe subscription ${ent.stripe_subscription_id} after a Play lifetime purchase:`, err?.message || err);
  }
}

/** A lifetime purchase that stopped giving Pro gives its founders seat back. */
async function releaseSeatIfLost(row) {
  if (row.kind !== 'onetime' || !row.seat_claimed || (row.state === 'PURCHASED' && !row.revoked_at)) return;
  const r = await one('UPDATE play_purchases SET seat_claimed = false WHERE purchase_token = $1 AND seat_claimed = true RETURNING purchase_token', [row.purchase_token]);
  if (r) await releaseSeat();
}

/** After saving: replaced purchases, acknowledgement, lifetime extras. Returns { row, acknowledged }. */
async function afterSave(row) {
  row = await replaceLinked(row);
  const fresh = (await one('SELECT * FROM play_purchases WHERE purchase_token = $1', [row.purchase_token])) || row;
  const pro = playRowIsPro(fresh);
  let acknowledged = !!fresh.acknowledged;
  // Only purchases that belong to an account are acknowledged: one nobody can use is better
  // refunded by Google after 3 days. The app verifies (and so links) right after buying.
  if (pro && !acknowledged && fresh.user_id) acknowledged = await acknowledge(fresh);
  if (pro && fresh.kind === 'onetime') await lifetimeExtras(fresh);
  await releaseSeatIfLost(fresh);
  return { row: fresh, pro, acknowledged };
}

const googleGone = (err) => err instanceof PlayApiError && [400, 404, 410].includes(err.status);

/**
 * POST /api/billing/play-verify core. Links the purchase to the user and grants Pro, or throws
 * HttpError: 400 invalid_product / invalid_token / product_mismatch, 409 token_in_use /
 * purchase_pending / purchase_not_active, 502 play_error, 503 play_not_configured.
 */
export async function verifyPurchase(userId, productId, token) {
  const kind = kindOfSku(productId);
  if (!kind) throw new HttpError(400, 'invalid_product');
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw new HttpError(400, 'invalid_token');
  requireConfigured();

  const owner = await one('SELECT user_id FROM play_purchases WHERE purchase_token = $1', [token]);
  if (owner?.user_id && owner.user_id !== userId) throw new HttpError(409, 'token_in_use');

  let fetched;
  try {
    fetched = await fetchPurchase(token, productId, kind);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (googleGone(err)) throw new HttpError(400, 'invalid_token');
    console.error('[formpilot] Play verify failed:', err?.message || err);
    throw new HttpError(502, 'play_error');
  }
  const saved = await savePurchase(token, fetched, userId);
  if (!saved) throw new HttpError(409, 'token_in_use');
  const { row, pro, acknowledged } = await afterSave(saved);
  if (!pro) {
    if (!row.revoked_at && PENDING_STATES.has(row.state)) throw new HttpError(409, 'purchase_pending');
    throw new HttpError(409, 'purchase_not_active', { state: row.revoked_at ? 'REVOKED' : row.state });
  }
  return { ok: true, productId: row.product_id, acknowledged, row };
}

/**
 * RTDN core: fetch the purchase again and store it (a purchase no account has verified yet is kept
 * with user_id NULL; play-verify links it later). Returns { row, pro, acknowledged }, or null when
 * Google no longer knows the token or the product is not ours.
 */
export async function refreshPurchase(token, { productId, kind }) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const k = kind || kindOfSku(productId);
  if (k === 'onetime' && productId !== PLAY_PRODUCTS.lifetime) return null;
  if (k === 'subscription' && productId && !SUBSCRIPTION_SKUS.has(productId)) return null;
  if (k !== 'onetime' && k !== 'subscription') return null;
  requireConfigured();
  let fetched;
  try {
    fetched = await fetchPurchase(token, k === 'subscription' ? null : productId, k);
  } catch (err) {
    if (err instanceof HttpError && err.code === 'product_mismatch') return null;
    if (googleGone(err)) {
      console.warn(`[formpilot] Play notification for a purchase Google no longer knows (HTTP ${err.status}); ignored`);
      return null;
    }
    throw err;
  }
  const saved = await savePurchase(token, fetched, null);
  return saved ? afterSave(saved) : null;
}

/**
 * A voided purchase (refund or chargeback).
 * Subscriptions (productType 1): a void is about one order, for example one refunded month, and the
 * subscription itself can stay active and keep renewing under the same token. So the subscription is
 * fetched again and Google's own state decides: a revoked subscription comes back EXPIRED and loses
 * Pro through the normal rule (Google also sends SUBSCRIPTION_REVOKED). It is never marked revoked
 * here, which would block every later renewal.
 * One-time products (pro_lifetime): Pro from it stops now. Unknown tokens are remembered as revoked.
 */
export async function voidPurchase(token, productType = null) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return { revoked: false };
  if (productType === 1) {
    const r = await refreshPurchase(token, { kind: 'subscription' });
    return { revoked: false, refreshed: !!r, pro: !!r?.pro };
  }
  let row = await one(
    `UPDATE play_purchases SET revoked_at = now(), revoke_reason = 'voided', updated_at = now()
     WHERE purchase_token = $1 AND revoked_at IS NULL RETURNING *`,
    [token],
  );
  if (!row) {
    // not seen yet: store it revoked, so a later verify of the same token cannot grant Pro
    row = await one(
      `INSERT INTO play_purchases (purchase_token, product_id, kind, state, revoked_at, revoke_reason)
       VALUES ($1, $2, 'onetime', 'VOIDED', now(), 'voided') ON CONFLICT (purchase_token) DO NOTHING RETURNING *`,
      [token, PLAY_PRODUCTS.lifetime],
    );
    return { revoked: !!row, known: false };
  }
  await releaseSeatIfLost(row);
  return { revoked: true, known: true, userId: row.user_id };
}

/**
 * Turn off auto-renew for every live Play subscription of a user (account deletion). Never throws.
 * Returns { cancelled, failed }.
 */
export async function cancelPlaySubscriptionsFor(userId) {
  const out = { cancelled: 0, failed: 0 };
  let rows = [];
  try {
    rows = (
      await query(
        `SELECT purchase_token, product_id, state FROM play_purchases
         WHERE user_id = $1 AND kind = 'subscription' AND revoked_at IS NULL AND auto_renewing = true`,
        [userId],
      )
    ).rows.filter((r) => SUB_RENEWING_STATES.has(r.state) && SUBSCRIPTION_SKUS.has(r.product_id));
  } catch (err) {
    console.error('[formpilot] could not read Play subscriptions before account deletion:', err?.message || err);
    return out;
  }
  if (!rows.length) return out;
  let configured = false;
  try {
    configured = playConfig().configured && !!playServiceAccount();
  } catch {
    configured = false;
  }
  if (!configured) {
    out.failed = rows.length;
    console.error(`[formpilot] ${rows.length} Google Play subscription(s) could not be cancelled: Play billing is not configured. Cancel them in Play Console.`);
    return out;
  }
  const { packageName } = playConfig();
  for (const r of rows) {
    try {
      await playApi().cancelSubscription(packageName, r.product_id, r.purchase_token);
      await query('UPDATE play_purchases SET auto_renewing = false, updated_at = now() WHERE purchase_token = $1', [r.purchase_token]);
      out.cancelled += 1;
    } catch (err) {
      out.failed += 1;
      console.error(`[formpilot] could not cancel a Google Play subscription (${r.product_id}) before account deletion; cancel it in Play Console:`, err?.message || err);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Google-signed OIDC tokens on Pub/Sub push requests

const MAX_JWT = 8192;
// An unknown kid makes one fresh fetch of Google's keys, but not more often than this, so junk
// tokens cannot make every request fetch them.
let jwksMinRefetchMs = 30000;
/** Tests: change the guard between forced fetches of Google's keys. */
export function setJwksRefetchGuard(ms) {
  jwksMinRefetchMs = ms;
}

async function loadJwks() {
  let res;
  try {
    res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  } catch (err) {
    console.error('[formpilot] could not fetch Google signing keys:', err?.message || err);
    throw new HttpError(503, 'jwks_unavailable');
  }
  const data = res.ok ? await res.json().catch(() => null) : null;
  if (!data || !Array.isArray(data.keys)) {
    console.error(`[formpilot] could not read Google signing keys (HTTP ${res.status})`);
    throw new HttpError(503, 'jwks_unavailable');
  }
  const keys = new Map();
  for (const k of data.keys) if (k && typeof k.kid === 'string' && k.kty === 'RSA') keys.set(k.kid, k);
  const m = /max-age=(\d+)/i.exec(res.headers?.get?.('cache-control') || '');
  const ttl = m ? Math.min(Number(m[1]), 86400) : 3600;
  jwksCache = { keys, expMs: Date.now() + ttl * 1000, fetchedMs: Date.now() };
  return jwksCache;
}

async function googleKey(kid) {
  if (!jwksCache || jwksCache.expMs <= Date.now()) await loadJwks();
  let jwk = jwksCache.keys.get(kid);
  if (!jwk && Date.now() - jwksCache.fetchedMs >= jwksMinRefetchMs) {
    await loadJwks(); // keys rotate: one fresh look for an unknown kid
    jwk = jwksCache.keys.get(kid);
  }
  return jwk || null;
}

const unauthorized = () => new HttpError(401, 'unauthorized');

function decodePart(part) {
  try {
    const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Verify the OIDC token Pub/Sub sends with an authenticated push subscription. Throws
 * HttpError(401, 'unauthorized') on any problem. Returns the claims.
 */
export async function verifyPushToken(jwt, { audience, email }, nowMs = Date.now()) {
  if (typeof jwt !== 'string' || jwt.length > MAX_JWT) throw unauthorized();
  const parts = jwt.split('.');
  if (parts.length !== 3 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) throw unauthorized();
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (!header || !claims || header.alg !== 'RS256' || typeof header.kid !== 'string') throw unauthorized();
  const jwk = await googleKey(header.kid);
  if (!jwk) throw unauthorized();
  let ok = false;
  try {
    const key = createPublicKey({ key: jwk, format: 'jwk' });
    ok = cryptoVerify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
  } catch {
    ok = false;
  }
  if (!ok) throw unauthorized();
  const now = Math.floor(nowMs / 1000);
  if (!GOOGLE_ISSUERS.has(claims.iss)) throw unauthorized();
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience || !aud.includes(audience)) throw unauthorized();
  if (!email || String(claims.email || '').toLowerCase() !== email) throw unauthorized();
  if (claims.email_verified !== true) throw unauthorized();
  if (!Number.isFinite(claims.exp) || claims.exp + 60 <= now) throw unauthorized();
  if (Number.isFinite(claims.iat) && claims.iat > now + 300) throw unauthorized();
  return claims;
}
