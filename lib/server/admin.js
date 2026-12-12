// Admin page helpers: the admin guard, the audit log, user summaries for search and stats, and the
// AI numbers (phase 3). Every admin request is checked here on the server; the admin page itself is
// never trusted.
import { compActive, compOut } from './comps.js';
import { one, query } from './db.js';
import * as ENT from './entitlements.js';
import { computeEntitlement, entitlementSource, foundersLeft, isComp, modeOk, PRO_STATUSES, rowIsPro } from './entitlements.js';
import { adminEmails, aiCaps, aiConfig, aiDailyBudgetUsd, compEmails, foundersLimit } from './env.js';
import { HttpError } from './http.js';
import { requireUser } from './session.js';

export const AUDIT_ACTIONS = Object.freeze([
  'comp.grant',
  'comp.extend',
  'comp.revoke',
  'sub.cancel_at_period_end',
  'ticket.resolve',
  'ticket.reopen',
  'ai_report.resolve',
  'ai_report.reopen',
  'user.view',
]);

// ---------------------------------------------------------------------------
// Google Play (lib/server/play.js, Builder C). Loaded lazily so the admin page keeps working, without
// Play numbers, when that module is missing.

// Same rule as PLAY_PRO_SQL in lib/server/play.js (docs/PHASE3-SPEC.md 9.3), used only as a fallback.
const PLAY_PRO_FALLBACK_SQL = `revoked_at IS NULL AND ((kind = 'onetime' AND state = 'PURCHASED') OR (kind = 'subscription' AND state IN
  ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED') AND expiry_time > now()))`;

let playMod;
/** lib/server/play.js, or null when it does not exist (yet). */
export async function playModule() {
  if (playMod !== undefined) return playMod;
  try {
    playMod = await import('./play.js');
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND' || !String(err.message || '').includes('play.js')) throw err;
    playMod = null;
  }
  return playMod;
}

const playProSql = (mod) => (mod && typeof mod.PLAY_PRO_SQL === 'string' && mod.PLAY_PRO_SQL ? mod.PLAY_PRO_SQL : PLAY_PRO_FALLBACK_SQL);

/** The user's Play summary (PlaySummary) when they have Play rows, else null. Never throws. */
async function playFor(parts, mod) {
  if (!parts.hasPlay || !mod || typeof mod.playEntitlementFor !== 'function') return null;
  try {
    return (await mod.playEntitlementFor(parts.user.id)) || null;
  } catch (err) {
    console.error('[formpilot] admin could not read Play purchases:', err?.message || err);
    return null;
  }
}

/** 'comp' | 'stripe' | 'play' | null: where the shown entitlement comes from. */
export function storeOf(user, row, comp, now = new Date(), play = null) {
  if (typeof ENT.entitlementStore === 'function') return ENT.entitlementStore(user, row, comp, now, play);
  if (!user) return null;
  if (isComp(user.email) || compActive(comp, now)) return 'comp';
  if (rowIsPro(row, now)) return 'stripe';
  return play ? 'play' : null;
}

export function isAdminEmail(email) {
  return !!email && adminEmails().has(String(email).trim().toLowerCase());
}

/** The signed-in admin user. 401 signed_out when signed out, 403 not_admin otherwise. */
export async function requireAdmin(req) {
  const user = await requireUser(req);
  if (!isAdminEmail(user.email)) throw new HttpError(403, 'not_admin');
  return user;
}

/** Record one admin action. `detail` holds before/after values and notes, never secrets. */
export async function audit(adminEmail, action, target = null, detail = null) {
  await query(`INSERT INTO admin_audit (admin_email, action, target, detail) VALUES ($1, $2, $3, $4::jsonb)`, [
    String(adminEmail).toLowerCase(),
    action,
    target === null || target === undefined ? null : String(target),
    detail === null || detail === undefined ? null : JSON.stringify(detail),
  ]);
}

const iso = (d) => (d ? new Date(d).toISOString() : null);

export async function auditEntries({ limit = 100, before = null } = {}) {
  const r = await query(
    `SELECT * FROM admin_audit WHERE ($2::timestamptz IS NULL OR created_at < $2::timestamptz)
     ORDER BY created_at DESC, id DESC LIMIT $1`,
    [limit, before],
  );
  return r.rows.map((row) => ({
    id: Number(row.id),
    adminEmail: row.admin_email,
    action: row.action,
    target: row.target,
    detail: row.detail ?? null,
    createdAt: iso(row.created_at),
  }));
}

// ---------------------------------------------------------------------------
// User summaries

// One row per user with their entitlement row, sync info and open comp, all prefixed so the
// joined tables never clash.
const SUMMARY_SQL = `
  SELECT u.id, u.email, u.name, u.created_at, u.stripe_customer_id, u.ai_consent_at,
    EXISTS (SELECT 1 FROM play_purchases pp WHERE pp.user_id = u.id) AS has_play,
    e.user_id AS e_user_id, e.plan AS e_plan, e.status AS e_status, e.current_period_end AS e_current_period_end,
    e.stripe_subscription_id AS e_stripe_subscription_id, e.cancel_at_period_end AS e_cancel_at_period_end,
    e.livemode AS e_livemode, e.updated_at AS e_updated_at,
    s.rev AS s_rev, s.updated_at AS s_updated_at,
    c.id AS c_id, c.email AS c_email, c.ends_at AS c_ends_at, c.note AS c_note, c.granted_by AS c_granted_by,
    c.created_at AS c_created_at, c.updated_at AS c_updated_at
  FROM users u
  LEFT JOIN entitlements e ON e.user_id = u.id
  LEFT JOIN sync_state s ON s.user_id = u.id
  LEFT JOIN comps c ON c.email = u.email AND c.revoked_at IS NULL`;

function splitRow(r) {
  const user = { id: r.id, email: r.email, name: r.name, created_at: r.created_at, stripe_customer_id: r.stripe_customer_id };
  const row = r.e_user_id
    ? {
        user_id: r.e_user_id,
        plan: r.e_plan,
        status: r.e_status,
        current_period_end: r.e_current_period_end,
        stripe_subscription_id: r.e_stripe_subscription_id,
        cancel_at_period_end: r.e_cancel_at_period_end,
        livemode: r.e_livemode,
        updated_at: r.e_updated_at,
      }
    : null;
  const comp = r.c_id
    ? {
        id: r.c_id,
        email: r.c_email,
        until: r.c_ends_at ? new Date(r.c_ends_at) : null,
        note: r.c_note || '',
        grantedBy: r.c_granted_by,
        createdAt: r.c_created_at,
        updatedAt: r.c_updated_at,
        revokedAt: null,
        revokedBy: null,
        signedUp: true,
        source: 'db',
      }
    : null;
  return { user, row, comp, sync: { rev: r.s_rev ?? null, updatedAt: r.s_updated_at || null }, hasPlay: !!r.has_play, aiConsentAt: r.ai_consent_at || null, play: null };
}

/** True when the entitlements row is a subscription that will still bill (not set to cancel). */
export function rowWillBill(row, now = new Date()) {
  return !!row && row.plan !== 'lifetime' && PRO_STATUSES.has(row.status) && rowIsPro(row, now) && !row.cancel_at_period_end;
}

/** True when the user has free Pro from either the comps table or COMP_EMAILS. */
export const hasComp = (user, comp, now = new Date()) => isComp(user?.email) || compActive(comp, now);

/**
 * True when the free Pro lasts at least until the subscription's next renewal, so a renewal
 * charge really would be paid on top of free Pro. A short goodwill waiver that ends before the
 * renewal is not double billing: nothing is charged while it lasts. An unknown renewal date
 * counts as covered, to stay on the safe side.
 */
export function compCoversRenewal(user, comp, periodEnd, now = new Date()) {
  if (isComp(user?.email)) return true;
  if (!compActive(comp, now)) return false;
  if (!comp.until || !periodEnd) return true;
  return new Date(comp.until) >= new Date(periodEnd);
}

/** Double billing from our own record: free Pro that covers the next renewal of a billing row. */
export const rowDoubleBilling = (user, row, comp, now = new Date()) =>
  hasComp(user, comp, now) && rowWillBill(row, now) && compCoversRenewal(user, comp, row.current_period_end, now);

/** Fill parts.play (the Play summary) for users with Play rows. */
async function withPlay(parts, mod) {
  parts.play = await playFor(parts, mod);
  return parts;
}

function summarize({ user, row, comp, sync, play }, now = new Date()) {
  const stripe =
    user.stripe_customer_id || row
      ? {
          customerId: user.stripe_customer_id || null,
          subscriptionId: row?.stripe_subscription_id || null,
          status: row?.status || null,
          plan: row?.plan || null,
          currentPeriodEnd: iso(row?.current_period_end),
          cancelAtPeriodEnd: !!row?.cancel_at_period_end,
          livemode: row?.livemode ?? null,
        }
      : null;
  return {
    id: user.id,
    email: user.email,
    name: user.name || '',
    createdAt: iso(user.created_at),
    entitlement: computeEntitlement(user, row, now, comp, play),
    source: entitlementSource(user, row, comp, now, play),
    store: storeOf(user, row, comp, now, play),
    stripe,
    lastSyncAt: iso(sync.updatedAt),
    syncRev: sync.rev,
    comp: comp ? compOut(comp, now) : null,
    compEnv: isComp(user.email),
  };
}

/** Full summary (UserSummary) plus the raw pieces, for one email. Null when there is no account. */
export async function userByEmail(email) {
  const r = await one(`${SUMMARY_SQL} WHERE u.email = $1`, [String(email).toLowerCase()]);
  if (!r) return null;
  const parts = await withPlay(splitRow(r), await playModule());
  return { ...parts, summary: summarize(parts) };
}

const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Case-insensitive substring search on email, newest first, at most 20. Results are a thin
 * summary (who, and where Pro comes from). Billing IDs, sync data and waiver details only come
 * from userDetail, which is audited as user.view.
 */
export async function searchUsers(q) {
  const r = await query(`${SUMMARY_SQL} WHERE u.email LIKE $1 ESCAPE '\\' ORDER BY u.created_at DESC LIMIT 20`, [
    `%${likeEscape(q.toLowerCase())}%`,
  ]);
  const mod = await playModule();
  const parts = await Promise.all(r.rows.map((x) => withPlay(splitRow(x), mod)));
  return parts.map((p) => {
    const s = summarize(p);
    return { id: s.id, email: s.email, name: s.name, pro: s.entitlement.pro, source: s.source };
  });
}

/** Numbers for the stats card. Each Pro user counts once, by entitlementSource (comps first). */
export async function stats() {
  const now = new Date();
  const env = [...compEmails()].join(',');
  const mod = await playModule();
  const [users, candidates, pending, tickets, left, ai] = await Promise.all([
    one('SELECT count(*)::int AS n FROM users'),
    query(
      `${SUMMARY_SQL} WHERE e.user_id IS NOT NULL OR c.id IS NOT NULL OR u.email = ANY(string_to_array($1::text, ','))
         OR EXISTS (SELECT 1 FROM play_purchases WHERE play_purchases.user_id = u.id AND (${playProSql(mod)}))`,
      [env],
    ),
    one(
      `SELECT count(*)::int AS n FROM comps c
       WHERE c.revoked_at IS NULL AND (c.ends_at IS NULL OR c.ends_at > now())
         AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = c.email)`,
    ),
    one(`SELECT count(*)::int AS n FROM support_tickets WHERE status = 'open'`),
    foundersLeft(),
    aiHeadline(),
  ]);
  const pro = { monthly: 0, yearly: 0, lifetime: 0, comp: 0, trial: 0, total: 0, play: 0 };
  let compPaying = 0;
  const parts = await Promise.all(candidates.rows.map((r) => withPlay(splitRow(r), mod)));
  for (const { user, row, comp, play } of parts) {
    const source = entitlementSource(user, row, comp, now, play);
    if (!source) continue;
    const kind = source === 'comp_env' ? 'comp' : source;
    if (!Object.hasOwn(pro, kind) || kind === 'play') continue;
    pro[kind] += 1;
    pro.total += 1;
    if (storeOf(user, row, comp, now, play) === 'play') pro.play += 1;
    if (kind === 'comp' && row && modeOk(row) && rowDoubleBilling(user, row, comp, now)) compPaying += 1;
  }
  return {
    users: users?.n || 0,
    pro,
    compPaying,
    compsPending: pending?.n || 0,
    foundersLeft: left,
    foundersLimit: foundersLimit(),
    tickets: { open: tickets?.n || 0 },
    ai,
  };
}

// ---------------------------------------------------------------------------
// AI (phase 3): spend, usage and reports. Never any message text except in reports, which users
// send on purpose.

const TODAY_SQL = `created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`;
const usd = (n) => Math.round((Number(n) || 0) * 1e6) / 1e6;

async function aiSpentToday() {
  const r = await one(`SELECT COALESCE(sum(cost_usd), 0)::float8 AS usd FROM ai_usage WHERE ${TODAY_SQL}`);
  return usd(r?.usd);
}

/** The small AI block in stats. */
async function aiHeadline() {
  const [spent, open] = await Promise.all([aiSpentToday(), one(`SELECT count(*)::int AS n FROM ai_reports WHERE status = 'open'`)]);
  return { spentTodayUsd: spent, budgetUsd: aiDailyBudgetUsd(), reportsOpen: open?.n || 0 };
}

/** The AI section of the admin page (aiStats op). */
export async function aiStats(now = new Date()) {
  let cfg = null;
  try {
    cfg = aiConfig();
  } catch {
    cfg = null;
  }
  const [spent, perFeature, perDay, lastError, consented, open] = await Promise.all([
    aiSpentToday(),
    query(
      `SELECT feature, count(*)::int AS calls,
         count(*) FILTER (WHERE status = 'ok')::int AS ok,
         count(*) FILTER (WHERE status = 'refused')::int AS refused,
         count(*) FILTER (WHERE status IN ('error', 'invalid', 'resting'))::int AS errors,
         count(*) FILTER (WHERE status = 'local')::int AS local,
         COALESCE(sum(cost_usd), 0)::float8 AS cost
       FROM ai_usage WHERE ${TODAY_SQL} GROUP BY feature`,
    ),
    query(
      `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d, count(*)::int AS calls, COALESCE(sum(cost_usd), 0)::float8 AS cost
       FROM ai_usage WHERE created_at >= ((date_trunc('day', now() AT TIME ZONE 'UTC') - interval '13 days') AT TIME ZONE 'UTC')
       GROUP BY d`,
    ),
    one(
      `SELECT error, updated_at FROM ai_usage WHERE error IS NOT NULL AND (status IN ('error', 'invalid') OR error IN ('balance', 'input_refused_unclear'))
       ORDER BY updated_at DESC, id DESC LIMIT 1`,
    ),
    one('SELECT count(*)::int AS n FROM users WHERE ai_consent_at IS NOT NULL'),
    one(`SELECT count(*)::int AS n FROM ai_reports WHERE status = 'open'`),
  ]);
  const today = {};
  for (const f of ['coach', 'review', 'parse']) today[f] = { calls: 0, ok: 0, refused: 0, errors: 0, local: 0, costUsd: 0 };
  for (const r of perFeature.rows) {
    if (!Object.hasOwn(today, r.feature)) continue;
    today[r.feature] = { calls: r.calls, ok: r.ok, refused: r.refused, errors: r.errors, local: r.local, costUsd: usd(r.cost) };
  }
  const byDay = new Map(perDay.rows.map((r) => [r.d, r]));
  const days = [];
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = 13; i >= 0; i--) {
    const date = new Date(base - i * 86400000).toISOString().slice(0, 10);
    const r = byDay.get(date);
    days.push({ date, calls: r ? r.calls : 0, costUsd: r ? usd(r.cost) : 0 });
  }
  return {
    configured: !!cfg && cfg.configured,
    fake: !!cfg && cfg.fake,
    model: cfg ? cfg.model : null,
    safetyCheck: cfg ? cfg.safetyCheck : null,
    budgetUsd: aiDailyBudgetUsd(),
    spentTodayUsd: spent,
    caps: aiCaps(),
    today,
    days,
    lastError: lastError ? { at: iso(lastError.updated_at), error: lastError.error } : null,
    consentedUsers: consented?.n || 0,
    reports: { open: open?.n || 0 },
  };
}

/** AiReportOut (docs/PHASE3-SPEC.md 5.7). */
export function aiReportOut(r) {
  return {
    id: r.id,
    email: r.email || null,
    userId: r.user_id || null,
    feature: r.feature,
    reason: r.reason,
    note: r.note || '',
    reply: r.reply,
    prompt: r.prompt || '',
    meta: r.meta ?? null,
    status: r.status,
    createdAt: iso(r.created_at),
    resolvedAt: iso(r.resolved_at),
    resolvedBy: r.resolved_by || null,
  };
}

/** Play purchases for the user detail card. Never the purchase token. */
export async function playPurchasesFor(userId) {
  const r = await query(
    `SELECT product_id, kind, state, expiry_time, auto_renewing, test, revoked_at, revoke_reason, order_id, created_at
     FROM play_purchases WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [userId],
  );
  return r.rows.map((p) => ({
    productId: p.product_id,
    kind: p.kind,
    state: p.state,
    expiryTime: iso(p.expiry_time),
    autoRenewing: !!p.auto_renewing,
    test: !!p.test,
    revokedAt: iso(p.revoked_at),
    revokeReason: p.revoke_reason || null,
    orderId: p.order_id || null,
    createdAt: iso(p.created_at),
  }));
}
