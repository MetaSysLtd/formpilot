// Free Pro ("comps") granted from the admin page, stored in the comps table.
// One open (not revoked) row per email; ends_at NULL means forever. A comp can be granted
// before the person signs up: entitlement looks it up by email at read time, so it applies
// the moment that email signs in. COMP_EMAILS (env) still works as a fallback, see entitlements.js.
import { one, query } from './db.js';

const lower = (email) => String(email || '').trim().toLowerCase();
const iso = (d) => (d ? new Date(d).toISOString() : null);

/** Database row -> the comp object used by entitlements (until as a Date or null). */
function toComp(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    until: row.ends_at ? new Date(row.ends_at) : null,
    note: row.note || '',
    grantedBy: row.granted_by,
    createdAt: row.created_at ? new Date(row.created_at) : null,
    updatedAt: row.updated_at ? new Date(row.updated_at) : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
    revokedBy: row.revoked_by || null,
    signedUp: row.signed_up === undefined ? undefined : !!row.signed_up,
    source: 'db',
  };
}

/** True when the comp counts at `now`: not revoked, and forever or not yet ended. */
export function compActive(comp, now = new Date()) {
  if (!comp || comp.revokedAt) return false;
  return !comp.until || new Date(comp.until) > now;
}

/** JSON shape for the admin page (CompOut in docs/PHASE2-SPEC.md). */
export function compOut(comp, now = new Date()) {
  if (!comp) return null;
  return {
    id: comp.id,
    email: comp.email,
    until: iso(comp.until),
    note: comp.note || '',
    grantedBy: comp.grantedBy,
    createdAt: iso(comp.createdAt),
    updatedAt: iso(comp.updatedAt),
    revokedAt: iso(comp.revokedAt),
    revokedBy: comp.revokedBy || null,
    active: compActive(comp, now),
    signedUp: !!comp.signedUp,
  };
}

const SELECT = `SELECT c.*, EXISTS (SELECT 1 FROM users u WHERE u.email = c.email) AS signed_up FROM comps c`;

/** The active comp for an email, or null. */
export async function activeComp(email) {
  const e = lower(email);
  if (!e) return null;
  const row = await one(
    `SELECT * FROM comps WHERE email = $1 AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at > now()) LIMIT 1`,
    [e],
  );
  return toComp(row);
}

/** The open (not revoked) comp for an email, even if it has ended. Null when there is none. */
export async function openComp(email) {
  const e = lower(email);
  if (!e) return null;
  return toComp(await one(`${SELECT} WHERE c.email = $1 AND c.revoked_at IS NULL LIMIT 1`, [e]));
}

// Writes one admin_audit row in the same SQL statement as the change (a data-modifying CTE),
// so either both happen or neither does. $A1 admin email, $A2 action, $A3 detail (json text).
const auditCte = (a, t) =>
  `, audited AS (INSERT INTO admin_audit (admin_email, action, target, detail)
     SELECT $${a}::text, $${a + 1}::text, $${t}::text, $${a + 2}::jsonb FROM changed WHERE $${a}::text IS NOT NULL)`;
const auditParams = (audit) =>
  audit ? [String(audit.admin).toLowerCase(), audit.action, audit.detail == null ? null : JSON.stringify(audit.detail)] : [null, null, null];

/**
 * Grant or extend free Pro. `until` is a Date or null (forever).
 * `auditFor(before, created)` may return { admin, action, detail }: that audit row is written
 * atomically with the grant.
 * Returns { comp, created, before } where before is the previous open row (or null).
 */
export async function grantComp({ email, until = null, note = '', by, auditFor = null }) {
  const e = lower(email);
  const before = await openComp(e);
  const audit = auditFor ? auditFor(before, !before) : null;
  const row = await one(
    `WITH changed AS (
       INSERT INTO comps (email, ends_at, note, granted_by) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) WHERE revoked_at IS NULL
       DO UPDATE SET ends_at = EXCLUDED.ends_at, note = EXCLUDED.note, updated_at = now()
       RETURNING *)${auditCte(5, 1)}
     SELECT changed.*, EXISTS (SELECT 1 FROM users u WHERE u.email = $1) AS signed_up FROM changed`,
    [e, until, note || null, lower(by), ...auditParams(audit)],
  );
  return { comp: toComp(row), created: !before, before };
}

/**
 * Revoke the open comp for an email. Returns the revoked comp, or null when there was none.
 * `auditFor(comp)` may return { admin, action, detail }, written atomically with the revoke.
 */
export async function revokeComp({ email, by, auditFor = null }) {
  const e = lower(email);
  const current = auditFor ? await openComp(e) : null;
  const audit = auditFor && current ? auditFor(current) : null;
  const row = await one(
    `WITH changed AS (
       UPDATE comps SET revoked_at = now(), revoked_by = $2, updated_at = now()
       WHERE email = $1 AND revoked_at IS NULL
       RETURNING *)${auditCte(3, 1)}
     SELECT changed.*, EXISTS (SELECT 1 FROM users u WHERE u.email = $1) AS signed_up FROM changed`,
    [e, lower(by), ...auditParams(audit)],
  );
  return toComp(row);
}

/** Newest first, at most 500. Revoked rows only when asked. */
export async function listComps({ includeRevoked = false } = {}) {
  const r = await query(`${SELECT} ${includeRevoked ? '' : 'WHERE c.revoked_at IS NULL '}ORDER BY c.created_at DESC LIMIT 500`);
  return r.rows.map(toComp);
}
