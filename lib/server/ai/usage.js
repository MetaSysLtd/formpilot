// AI usage rows, per-user daily caps and the global daily spend cap (docs/PHASE3-SPEC.md section 5.4).
// One ai_usage row per AI request, never any message text. Days are UTC days.
// Caps count by account. When an account is deleted, its counts for the day are kept in rate_limits
// under a one-way code made from the email (carryOver), so deleting the account and signing up again
// with the same email does not reset the day's caps. rate_limits rows are gone within 2 days.
import { createHmac } from 'node:crypto';
import { one, query } from '../db.js';
import { sessionSecret } from '../env.js';
import { hit, peek } from '../ratelimit.js';

export const TODAY_SQL = `created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`;
// Rows that count toward a user's cap: every answered request (ok, refused, invalid), every request
// DeepSeek billed tokens for whatever its status (an empty reply is still paid for), and a pending row
// while it is fresh (a crashed request never blocks anyone for long). local rows, and resting or error
// rows with no tokens (DeepSeek was down or out of balance), never count.
const COUNTED_SQL = `(status IN ('ok', 'refused', 'invalid') OR (status = 'pending' AND created_at > now() - interval '2 minutes') OR (status <> 'local' AND tokens_in + tokens_out > 0))`;
const DAY_SEC = 86400; // rate_limits windows of a day start at UTC midnight, like TODAY_SQL

/** The one-way code for an email, used only for the carried-over counts of a deleted account. */
const emailKey = (email) => createHmac('sha256', sessionSecret()).update(`ai-cap.${String(email || '').trim().toLowerCase()}`).digest('hex');
const carryKey = (email, feature) => `ai:carry:${feature}:${emailKey(email)}`;

/** Today's counts carried over from deleted accounts with the same email. */
async function carried(email, feature) {
  if (!email) return 0;
  return peek(carryKey(email, feature), DAY_SEC);
}
export const FEATURES = Object.freeze(['coach', 'review', 'parse']);

/** The next UTC midnight, as ISO. */
export function resetAt(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}

/** Today's counted requests per feature for one user (plus counts carried over for the email). */
export async function usedToday(userId, email = null) {
  const r = await query(
    `SELECT feature, count(*)::int AS n FROM ai_usage WHERE user_id = $1 AND ${TODAY_SQL} AND ${COUNTED_SQL} GROUP BY feature`,
    [userId],
  );
  const out = { coach: 0, parse: 0, review: 0 };
  for (const row of r.rows) if (Object.hasOwn(out, row.feature)) out[row.feature] = row.n;
  if (email) for (const f of FEATURES) out[f] += await carried(email, f);
  return out;
}

export async function usedFor(userId, feature, email = null) {
  const r = await one(`SELECT count(*)::int AS n FROM ai_usage WHERE user_id = $1 AND feature = $2 AND ${TODAY_SQL} AND ${COUNTED_SQL}`, [userId, feature]);
  return (r ? r.n : 0) + (await carried(email, feature));
}

/**
 * Account deletion: keep today's counted requests under the email's one-way code, so a new account
 * with the same email starts the day where the old one stopped. Never throws.
 */
export async function carryOver(userId, email) {
  if (!userId || !email) return;
  try {
    const used = await usedToday(userId);
    for (const f of FEATURES) {
      for (let i = 0; i < used[f]; i++) await hit(carryKey(email, f), DAY_SEC);
    }
  } catch (err) {
    console.error('[formpilot] could not keep AI usage counts before account deletion:', err?.message || err);
  }
}

/**
 * Reserve one request under the user's daily cap: returns the new pending row id, or null when the
 * cap is reached. The row is inserted first and then counted together with every counted row
 * inserted before it, so parallel requests can never take the user past the cap.
 */
export async function reserve(userId, feature, cap, email = null) {
  if (cap <= 0) return null;
  const before = await carried(email, feature);
  if ((await usedFor(userId, feature)) + before >= cap) return null;
  const row = await one(`INSERT INTO ai_usage (user_id, feature, status) VALUES ($1, $2, 'pending') RETURNING id`, [userId, feature]);
  const n = await one(
    `SELECT count(*)::int AS n FROM ai_usage WHERE user_id = $1 AND feature = $2 AND ${TODAY_SQL} AND ${COUNTED_SQL} AND id <= $3`,
    [userId, feature, row.id],
  );
  if (n.n + before > cap) {
    await query('DELETE FROM ai_usage WHERE id = $1', [row.id]);
    return null;
  }
  return row.id;
}

/** Estimated spend today across all users, in USD. */
export async function spentToday() {
  const r = await one(`SELECT COALESCE(sum(cost_usd), 0)::float8 AS usd FROM ai_usage WHERE ${TODAY_SQL}`);
  return r ? Number(r.usd) || 0 : 0;
}

/** Record how a reserved request ended. `error` is a short code, never message text. */
export async function finish(id, { status, model = null, usage = null, cost = 0, attempts = 0, latencyMs = null, error = null }) {
  await query(
    `UPDATE ai_usage SET status = $2, model = $3, tokens_in = $4, tokens_out = $5, tokens_cached = $6, tokens_safety = $7,
       cost_usd = $8, attempts = $9, latency_ms = $10, error = $11, updated_at = now() WHERE id = $1`,
    [id, status, model, usage?.in || 0, usage?.out || 0, usage?.cached || 0, usage?.safety || 0, Math.round((cost || 0) * 1e6) / 1e6, attempts, latencyMs, error],
  );
}

/** A row for an answer given without a model call (pain, care, templated review). Never counted, cost 0. */
export async function localRow(userId, feature, error = null) {
  await query(`INSERT INTO ai_usage (user_id, feature, status, error) VALUES ($1, $2, 'local', $3)`, [userId, feature, error]);
}

/** When the user's newest AI-written review was made (status ok), or null. */
export async function lastOkReview(userId) {
  const r = await one(`SELECT max(created_at) AS at FROM ai_usage WHERE user_id = $1 AND feature = 'review' AND status = 'ok'`, [userId]);
  return r && r.at ? new Date(r.at) : null;
}
