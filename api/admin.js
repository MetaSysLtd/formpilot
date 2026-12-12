// POST /api/admin { op, ...args } -> the admin page's single endpoint.
// Every call is a POST with a JSON body (emails never appear in URLs or logs) and passes the
// standard CSRF check. The signed-in user's email must be in ADMIN_EMAILS (403 not_admin);
// this is checked on every request. Ops and shapes: docs/PHASE2-SPEC.md section 3.3, plus the AI
// ops and Play purchase details in docs/PHASE3-SPEC.md section 5.7.
import {
  aiReportOut,
  aiStats,
  audit,
  auditEntries,
  compCoversRenewal,
  hasComp,
  playPurchasesFor,
  requireAdmin,
  rowDoubleBilling,
  searchUsers,
  stats,
  userByEmail,
} from '../lib/server/admin.js';
import { compOut, grantComp, listComps, revokeComp } from '../lib/server/comps.js';
import { one, query } from '../lib/server/db.js';
import { isComp, PRO_STATUSES, subscriptionPeriodEnd } from '../lib/server/entitlements.js';
import { compEmails } from '../lib/server/env.js';
import { api, clientIp, HttpError, ipBucket, readJson, sendJson, sha256 } from '../lib/server/http.js';
import { enforce } from '../lib/server/ratelimit.js';
import { getStripe, idOf, stripeFailure } from '../lib/server/stripe.js';
import { normalizeEmail, ticketOut } from '../lib/server/support.js';

export const ADMIN_PER_IP_HOUR = 120;
export const ADMIN_PER_USER_HOUR = 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Subscription statuses that can still bill the customer.
const LIVE = new Set(['trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused']);

// ---------------------------------------------------------------------------
// Validation

function emailArg(v) {
  const email = normalizeEmail(v);
  if (!email) throw new HttpError(400, 'invalid_email');
  return email;
}

/** 'YYYY-MM-DD' (through the end of that day UTC) or null for forever. Today .. 10 years ahead. */
export function untilArg(v, now = new Date()) {
  if (v === null || v === undefined || v === '') return null;
  const m = typeof v === 'string' ? DATE_RE.exec(v) : null;
  if (!m) throw new HttpError(400, 'invalid_until');
  const end = new Date(`${v}T23:59:59Z`);
  if (Number.isNaN(end.getTime()) || end.toISOString().slice(0, 10) !== v) throw new HttpError(400, 'invalid_until');
  const today = now.toISOString().slice(0, 10);
  const max = new Date(now);
  max.setUTCFullYear(max.getUTCFullYear() + 10);
  if (v < today || end > new Date(`${max.toISOString().slice(0, 10)}T23:59:59Z`)) throw new HttpError(400, 'invalid_until');
  return end;
}

function noteArg(v) {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string') throw new HttpError(400, 'invalid_note');
  const note = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (note.length > 200) throw new HttpError(400, 'invalid_note');
  return note;
}

function intArg(v, { min, max, dflt, name }) {
  if (v === null || v === undefined) return dflt;
  if (!Number.isInteger(v) || v < min || v > max) throw new HttpError(400, `invalid_${name}`);
  return v;
}

function beforeArg(v) {
  if (v === null || v === undefined || v === '') return null;
  const d = typeof v === 'string' && v.length <= 40 ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new HttpError(400, 'invalid_before');
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Stripe helpers

const periodEndIso = (sub) => {
  const end = subscriptionPeriodEnd(sub);
  return end ? new Date(end * 1000).toISOString() : null;
};

/** The user's subscription as Stripe sees it now (best effort). */
async function liveSubscription(stripe, user, row) {
  let sub = null;
  const stored = row?.plan !== 'lifetime' ? row?.stripe_subscription_id : null;
  if (stored) {
    try {
      sub = await stripe.subscriptions.retrieve(stored);
    } catch (err) {
      if (err?.code !== 'resource_missing') throw err;
    }
  }
  if ((!sub || !LIVE.has(sub.status)) && user.stripe_customer_id) {
    try {
      const list = await stripe.subscriptions.list({ customer: user.stripe_customer_id, status: 'all', limit: 20 });
      const live = (list?.data || []).filter((s) => LIVE.has(s.status)).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
      if (live) sub = live;
    } catch (err) {
      if (err?.code !== 'resource_missing') throw err;
    }
  }
  // A set cancel date (cancel_at) also means it will not renew, like applySubscription stores it.
  return sub ? { status: sub.status, cancelAtPeriodEnd: isCancelling(sub), currentPeriodEnd: periodEndIso(sub) } : null;
}

const isCancelling = (sub) => !!(sub?.cancel_at_period_end || sub?.cancel_at);

// Double billing: a subscription that will renew while free Pro still covers that renewal.
const doubleBillingOf = (stripeLive, user, comp) =>
  !!stripeLive && PRO_STATUSES.has(stripeLive.status) && !stripeLive.cancelAtPeriodEnd && compCoversRenewal(user, comp, stripeLive.currentPeriodEnd);

// ---------------------------------------------------------------------------
// Ops

const ops = {
  async whoami({ admin }) {
    return { email: admin.email };
  },

  async stats() {
    return stats();
  },

  async searchUsers({ body }) {
    const q = typeof body.q === 'string' ? body.q.trim() : '';
    if (q.length < 3 || q.length > 254) throw new HttpError(400, 'invalid_q');
    return { users: await searchUsers(q) };
  },

  async userDetail({ admin, body }) {
    const email = emailArg(body.email);
    const found = await userByEmail(email);
    if (!found) throw new HttpError(404, 'no_user');
    const out = {
      user: found.summary,
      stripeLive: null,
      doubleBilling: false,
      play: await playPurchasesFor(found.user.id),
      aiConsentAt: found.aiConsentAt ? new Date(found.aiConsentAt).toISOString() : null,
    };
    const stripe = getStripe();
    if (stripe && (found.row?.stripe_subscription_id || found.user.stripe_customer_id)) {
      try {
        out.stripeLive = await liveSubscription(stripe, found.user, found.row);
      } catch (err) {
        console.error('[formpilot] admin could not read the subscription from Stripe:', err?.message || err);
        out.stripeError = 'payments_error';
      }
    }
    if (hasComp(found.user, found.comp)) {
      // Stripe's live view when we have it; otherwise fall back to our own subscription record.
      out.doubleBilling = out.stripeLive
        ? doubleBillingOf(out.stripeLive, found.user, found.comp)
        : !stripe || out.stripeError
          ? rowDoubleBilling(found.user, found.row, found.comp)
          : false;
    }
    await audit(admin.email, 'user.view', email, null);
    return out;
  },

  async grantComp({ admin, body }) {
    const email = emailArg(body.email);
    const until = untilArg(body.until);
    const note = noteArg(body.note);
    const shape = (c) => (c ? { until: c.until ? new Date(c.until).toISOString() : null, note: c.note || '' } : null);
    const after = { until: until ? until.toISOString() : null, note };
    // The audit row is written in the same statement as the grant: both happen or neither does.
    const { comp } = await grantComp({
      email,
      until,
      note,
      by: admin.email,
      auditFor: (before, created) => ({
        admin: admin.email,
        action: created ? 'comp.grant' : 'comp.extend',
        detail: created ? { after } : { before: shape(before), after },
      }),
    });
    const found = await userByEmail(email);
    return {
      comp: compOut(comp),
      user: found ? found.summary : null,
      doubleBilling: !!found && rowDoubleBilling(found.user, found.row, found.comp),
    };
  },

  async revokeComp({ admin, body }) {
    const email = emailArg(body.email);
    const envComp = isComp(email);
    const comp = await revokeComp({
      email,
      by: admin.email,
      auditFor: (c) => ({ admin: admin.email, action: 'comp.revoke', detail: { before: { until: c.until ? c.until.toISOString() : null, note: c.note || '' }, envComp } }),
    });
    if (!comp) throw new HttpError(404, 'no_comp', { envComp });
    return { comp: compOut(comp), envComp };
  },

  async listComps({ body }) {
    const comps = await listComps({ includeRevoked: body.includeRevoked === true });
    return { comps: comps.map((c) => compOut(c)), env: [...compEmails()] };
  },

  async cancelSubAtPeriodEnd({ admin, body }) {
    const email = emailArg(body.email);
    const found = await userByEmail(email);
    if (!found) throw new HttpError(404, 'no_user');
    if (!hasComp(found.user, found.comp)) throw new HttpError(409, 'not_comped');
    const stored = found.row && found.row.plan !== 'lifetime' ? found.row.stripe_subscription_id : null;
    const customer = found.user.stripe_customer_id;
    if (!stored && !customer) throw new HttpError(409, 'no_subscription');
    const stripe = getStripe();
    if (!stripe) throw new HttpError(503, 'payments_not_configured');

    const subs = new Map();
    const changed = [];
    let audited = false;
    try {
      if (customer) {
        try {
          const list = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
          for (const s of list?.data || []) subs.set(s.id, s);
        } catch (err) {
          if (err?.code !== 'resource_missing') throw err;
        }
      }
      if (stored && !subs.has(idOf(stored))) {
        try {
          const s = await stripe.subscriptions.retrieve(idOf(stored));
          if (s) subs.set(s.id, s);
        } catch (err) {
          if (err?.code !== 'resource_missing') throw err;
        }
      }
      const live = [...subs.values()].filter((s) => LIVE.has(s.status));
      if (!live.length) throw new HttpError(409, 'no_subscription');
      const result = [];
      for (const s of live) {
        // Already ending (at period end or on a set cancel date): leave it, so a scheduled
        // cancel date is never pushed out to the period boundary.
        if (!isCancelling(s)) {
          await stripe.subscriptions.update(s.id, { cancel_at_period_end: true });
          changed.push(s.id);
        }
        result.push({ id: s.id, currentPeriodEnd: periodEndIso(s) });
      }
      await query('UPDATE entitlements SET cancel_at_period_end = true, updated_at = now() WHERE user_id = $1', [found.user.id]);
      await audit(admin.email, 'sub.cancel_at_period_end', email, { subscriptions: result.map((x) => x.id), changed });
      audited = true;
      return { ok: true, subscriptions: result };
    } catch (err) {
      // A Stripe change that already went through is always recorded, even when a later step failed.
      if (!audited && changed.length) {
        await audit(admin.email, 'sub.cancel_at_period_end', email, { subscriptions: changed, changed, failed: true }).catch((e) => {
          console.error('[formpilot] could not write the admin audit row after a partial cancel:', e?.message || e);
        });
      }
      if (err instanceof HttpError) throw err;
      throw stripeFailure(err, 'admin cancel at period end');
    }
  },

  async listTickets({ body }) {
    const status = body.status ?? 'open';
    if (!['open', 'resolved', 'all'].includes(status)) throw new HttpError(400, 'invalid_status');
    const limit = intArg(body.limit, { min: 1, max: 100, dflt: 50, name: 'limit' });
    const before = beforeArg(body.before);
    const r = await query(
      `SELECT * FROM support_tickets
       WHERE ($1::text = 'all' OR status = $1::text) AND ($3::timestamptz IS NULL OR created_at < $3::timestamptz)
       ORDER BY created_at DESC LIMIT $2`,
      [status, limit, before],
    );
    return { tickets: r.rows.map(ticketOut) };
  },

  async setTicket({ admin, body }) {
    if (typeof body.id !== 'string' || !UUID_RE.test(body.id)) throw new HttpError(400, 'invalid_id');
    if (!['open', 'resolved'].includes(body.status)) throw new HttpError(400, 'invalid_status');
    const resolve = body.status === 'resolved';
    // The change and its audit row are one statement, so either both happen or neither does.
    const row = await one(
      `WITH changed AS (
         UPDATE support_tickets
         SET status = $3::text, resolved_at = CASE WHEN $4::boolean THEN now() END, resolved_by = CASE WHEN $4::boolean THEN $2::text END
         WHERE id = $1 RETURNING *),
       audited AS (
         INSERT INTO admin_audit (admin_email, action, target, detail)
         SELECT $2::text, $5::text, changed.id::text, jsonb_build_object('email', changed.email, 'topic', changed.topic) FROM changed)
       SELECT * FROM changed`,
      [body.id, String(admin.email).toLowerCase(), body.status, resolve, resolve ? 'ticket.resolve' : 'ticket.reopen'],
    );
    if (!row) throw new HttpError(404, 'no_ticket');
    return { ticket: ticketOut(row) };
  },

  async aiStats() {
    return aiStats();
  },

  async listAiReports({ body }) {
    const status = body.status ?? 'open';
    if (!['open', 'resolved', 'all'].includes(status)) throw new HttpError(400, 'invalid_status');
    const limit = intArg(body.limit, { min: 1, max: 100, dflt: 50, name: 'limit' });
    const before = beforeArg(body.before);
    const r = await query(
      `SELECT * FROM ai_reports
       WHERE ($1::text = 'all' OR status = $1::text) AND ($3::timestamptz IS NULL OR created_at < $3::timestamptz)
       ORDER BY created_at DESC LIMIT $2`,
      [status, limit, before],
    );
    return { reports: r.rows.map(aiReportOut) };
  },

  async setAiReport({ admin, body }) {
    if (typeof body.id !== 'string' || !UUID_RE.test(body.id)) throw new HttpError(400, 'invalid_id');
    if (!['open', 'resolved'].includes(body.status)) throw new HttpError(400, 'invalid_status');
    const resolve = body.status === 'resolved';
    // The change and its audit row are one statement, so either both happen or neither does.
    const row = await one(
      `WITH changed AS (
         UPDATE ai_reports
         SET status = $3::text, resolved_at = CASE WHEN $4::boolean THEN now() END, resolved_by = CASE WHEN $4::boolean THEN $2::text END
         WHERE id = $1 RETURNING *),
       audited AS (
         INSERT INTO admin_audit (admin_email, action, target, detail)
         SELECT $2::text, $5::text, changed.id::text, jsonb_build_object('email', changed.email, 'feature', changed.feature, 'reason', changed.reason) FROM changed)
       SELECT * FROM changed`,
      [body.id, String(admin.email).toLowerCase(), body.status, resolve, resolve ? 'ai_report.resolve' : 'ai_report.reopen'],
    );
    if (!row) throw new HttpError(404, 'no_report');
    return { report: aiReportOut(row) };
  },

  async audit({ body }) {
    const limit = intArg(body.limit, { min: 1, max: 200, dflt: 100, name: 'limit' });
    const before = beforeArg(body.before);
    return { entries: await auditEntries({ limit, before }) };
  },
};

export default api({
  async POST(req, res) {
    // The per-IP limit is for probing: only requests that fail the admin check count towards it.
    // A real admin is limited per account instead, so a busy session (each action makes a few
    // calls) or a prober on the same Wi-Fi never locks them out.
    const ipKey = `admin:ip:${ipBucket(clientIp(req))}`;
    let admin;
    try {
      admin = await requireAdmin(req);
    } catch (err) {
      await enforce(ipKey, ADMIN_PER_IP_HOUR);
      throw err;
    }
    await enforce(`admin:user:${sha256(admin.email)}`, ADMIN_PER_USER_HOUR);
    const body = await readJson(req, 16 * 1024);
    const op = typeof body.op === 'string' && Object.hasOwn(ops, body.op) ? ops[body.op] : null;
    if (!op) throw new HttpError(400, 'bad_op');
    return sendJson(res, 200, await op({ admin, body, req }));
  },
});
