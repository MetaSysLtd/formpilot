// Admin page helpers: the admin guard, the audit log, and user summaries for search and stats.
// Every admin request is checked here on the server; the admin page itself is never trusted.
import { compActive, compOut } from './comps.js';
import { one, query } from './db.js';
import { computeEntitlement, entitlementSource, foundersLeft, isComp, modeOk, PRO_STATUSES, rowIsPro } from './entitlements.js';
import { adminEmails, compEmails, foundersLimit } from './env.js';
import { HttpError } from './http.js';
import { requireUser } from './session.js';

export const AUDIT_ACTIONS = Object.freeze([
  'comp.grant',
  'comp.extend',
  'comp.revoke',
  'sub.cancel_at_period_end',
  'ticket.resolve',
  'ticket.reopen',
  'user.view',
]);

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
  SELECT u.id, u.email, u.name, u.created_at, u.stripe_customer_id,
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
  return { user, row, comp, sync: { rev: r.s_rev ?? null, updatedAt: r.s_updated_at || null } };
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

function summarize({ user, row, comp, sync }, now = new Date()) {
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
    entitlement: computeEntitlement(user, row, now, comp),
    source: entitlementSource(user, row, comp, now),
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
  const parts = splitRow(r);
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
  return r.rows.map((x) => {
    const s = summarize(splitRow(x));
    return { id: s.id, email: s.email, name: s.name, pro: s.entitlement.pro, source: s.source };
  });
}

/** Numbers for the stats card. Each Pro user counts once, by entitlementSource (comps first). */
export async function stats() {
  const now = new Date();
  const env = [...compEmails()].join(',');
  const [users, candidates, pending, tickets, left] = await Promise.all([
    one('SELECT count(*)::int AS n FROM users'),
    query(`${SUMMARY_SQL} WHERE e.user_id IS NOT NULL OR c.id IS NOT NULL OR u.email = ANY(string_to_array($1::text, ','))`, [env]),
    one(
      `SELECT count(*)::int AS n FROM comps c
       WHERE c.revoked_at IS NULL AND (c.ends_at IS NULL OR c.ends_at > now())
         AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = c.email)`,
    ),
    one(`SELECT count(*)::int AS n FROM support_tickets WHERE status = 'open'`),
    foundersLeft(),
  ]);
  const pro = { monthly: 0, yearly: 0, lifetime: 0, comp: 0, trial: 0, total: 0 };
  let compPaying = 0;
  for (const r of candidates.rows) {
    const { user, row, comp } = splitRow(r);
    const source = entitlementSource(user, row, comp, now);
    if (!source) continue;
    const kind = source === 'comp_env' ? 'comp' : source;
    pro[kind] += 1;
    pro.total += 1;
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
  };
}
