// The AI layer behind /api/ai (docs/PHASE3-SPEC.md sections 5 to 7).
// GET: status for the app. POST { op }: consent, coach, review, parse, report.
// AI is server-side Pro only (paid or admin-waived). Message text is never stored on the server
// and never logged; only counts, token numbers and short error codes go into ai_usage.
import { one, query } from '../db.js';
import { getEntitlement } from '../entitlements.js';
import { aiCaps, aiConfig, aiDailyBudgetUsd, aiDisabledCountries, aiPrices, AI_PROVIDER_NAME, ConfigError } from '../env.js';
import { clientIp, HttpError, ipBucket, readJson, sendJson } from '../http.js';
import { enforce } from '../ratelimit.js';
import { getSessionUser, requireUser } from '../session.js';
import { complete, costUsd } from './deepseek.js';
import { coachMessages, parseMessages, reviewData, reviewMessages, summaryNumbersOk } from './prompts.js';
import { computeReview, templatedSummary } from './review.js';
import { cleanText, filterExerciseTokens, flagged, postProcess, precheck, redact, TEXTS, unsafeReply } from './safety.js';
import { finish, lastOkReview, localRow, reserve, resetAt, spentToday, usedFor, usedToday } from './usage.js';
import { allowedIds, coachContext, history, programFields, reviewInput, userText, withOldFields } from './validate.js';

// Room for the longest review (35 sessions) plus EX_MAX exercises (validate.js).
export const AI_BODY_LIMIT = 192 * 1024;
export const AI_PER_IP_HOUR = 120;
// Per account, across features and fixed answers. The daily caps are the real limit; this one stops
// a burst and does not depend on the IP address.
export const AI_PER_USER_HOUR = 60;
export const REPORTS_PER_DAY = 20;
export const REPORTS_PER_IP_DAY = 30;
const WEEK_MS = 7 * 86400000;
export const REPORT_FEATURES = Object.freeze(['coach', 'review', 'parse']);
export const REPORT_REASONS = Object.freeze(['harmful', 'wrong', 'medical', 'offensive', 'other']);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const iso = (d) => (d ? new Date(d).toISOString() : null);

let warnedConfig = false;
/** AI settings, or null when AI is off for this request (no key, a bad setting, or a disabled country). */
export function aiFor(req) {
  let cfg;
  try {
    cfg = aiConfig();
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    if (!warnedConfig) {
      warnedConfig = true;
      console.error(`[formpilot] ${err.message}. AI is switched off until it is fixed.`);
    }
    return null;
  }
  if (!cfg.configured) return null;
  const country = String(req.headers?.['x-vercel-ip-country'] || '').trim().toUpperCase();
  if (country && aiDisabledCountries().has(country)) return null;
  return cfg;
}

async function consentAt(userId) {
  const r = await one('SELECT ai_consent_at FROM users WHERE id = $1', [userId]);
  return r && r.ai_consent_at ? new Date(r.ai_consent_at) : null;
}

/** The common gate for coach, review and parse, in the spec's order. */
async function gate(req) {
  if (!aiFor(req)) throw new HttpError(503, 'ai_not_configured');
  const user = await getSessionUser(req);
  if (!user) throw new HttpError(401, 'signed_out');
  const ent = await getEntitlement(user);
  if (!ent.pro) throw new HttpError(402, 'pro_required');
  if (!(await consentAt(user.id))) throw new HttpError(403, 'consent_required');
  await enforce(`ai:ip:${ipBucket(clientIp(req))}`, AI_PER_IP_HOUR);
  await enforce(`ai:user:${user.id}`, AI_PER_USER_HOUR);
  return user;
}

const overBudget = async () => (await spentToday()) >= aiDailyBudgetUsd();

async function usageOut(user, feature) {
  return { used: await usedFor(user.id, feature, user.email), limit: aiCaps()[feature] };
}

async function capError(user, feature) {
  return new HttpError(429, 'ai_cap', { feature, limit: aiCaps()[feature], used: await usedFor(user.id, feature, user.email), resetAt: resetAt() });
}

/** Store how a model call ended (tokens, cost, attempts). */
function finishCall(id, status, r) {
  return finish(id, {
    status,
    model: r.model,
    usage: r.usage,
    cost: costUsd(r.usage, aiPrices()),
    attempts: r.attempts,
    latencyMs: r.latencyMs,
    error: r.error,
  });
}

// ---------------------------------------------------------------------------
// GET /api/ai

export async function status(req) {
  const cfg = aiFor(req);
  const user = await getSessionUser(req);
  const caps = aiCaps();
  const out = {
    configured: !!cfg,
    provider: AI_PROVIDER_NAME,
    signedIn: !!user,
    pro: false,
    consentAt: null,
    caps,
    used: { coach: 0, parse: 0, review: 0 },
    resting: false,
    lastReviewAt: null,
    resetAt: resetAt(),
  };
  if (user) {
    const [ent, consent] = await Promise.all([getEntitlement(user), consentAt(user.id)]);
    out.pro = !!ent.pro;
    out.consentAt = iso(consent);
  }
  if (cfg) {
    out.resting = await overBudget();
    if (user) {
      out.used = await usedToday(user.id, user.email);
      out.lastReviewAt = iso(await lastOkReview(user.id));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// POST ops

const fixedCoach = (kind, text, usage) => ({ kind, reply: { text, exercises: [] }, ai: false, usage });

async function coach({ req, body }) {
  const user = await gate(req);
  const message = userText(body.message, { min: 1, max: 1000, code: 'invalid_message' });
  const hist = history(body.history);
  const ctx = coachContext(body.context);

  const pre = precheck(message);
  if (pre) {
    await localRow(user.id, 'coach', pre.why);
    return fixedCoach(pre.kind, pre.text, await usageOut(user, 'coach'));
  }
  const id = await reserve(user.id, 'coach', aiCaps().coach, user.email);
  if (!id) throw await capError(user, 'coach');
  if (await overBudget()) {
    await finish(id, { status: 'resting', error: 'budget' });
    return fixedCoach('resting', TEXTS.resting, await usageOut(user, 'coach'));
  }

  const allowed = allowedIds(ctx);
  // Turns that mention pain, self-harm or eating problems never reach the model.
  const turns = hist.filter((h) => !flagged(h.text)).map((h) => ({ role: h.role, text: redact(h.text) }));
  const r = await complete({
    feature: 'coach',
    messages: coachMessages(ctx, turns, redact(message)),
    userId: user.id,
    fake: { text: message, allowed: [...allowed] },
  });

  if (r.outcome === 'ok') {
    let { text } = filterExerciseTokens(r.text, allowed);
    text = postProcess(text, 1200).replace(/\s?\[\[[^\]]*$/, '');
    const kept = filterExerciseTokens(text, allowed);
    if (!kept.text) {
      // DeepSeek answered (and billed it), so it counts toward the cap like any other answer.
      await finishCall(id, 'invalid', { ...r, error: 'blank' });
      return fixedCoach('unavailable', TEXTS.unavailable, await usageOut(user, 'coach'));
    }
    if (unsafeReply(kept.text)) {
      await finishCall(id, 'refused', { ...r, error: 'post_check' });
      return fixedCoach('refusal', TEXTS.refusal, await usageOut(user, 'coach'));
    }
    await finishCall(id, 'ok', r);
    return { kind: 'ai', reply: { text: kept.text, exercises: kept.exercises }, ai: true, usage: await usageOut(user, 'coach') };
  }
  if (r.outcome === 'refused') {
    await finishCall(id, 'refused', r);
    return fixedCoach('refusal', TEXTS.refusal, await usageOut(user, 'coach'));
  }
  if (r.outcome === 'resting') {
    await finishCall(id, 'resting', r);
    return fixedCoach('resting', TEXTS.resting, await usageOut(user, 'coach'));
  }
  await finishCall(id, r.outcome === 'invalid' ? 'invalid' : 'error', r);
  return fixedCoach('unavailable', TEXTS.unavailable, await usageOut(user, 'coach'));
}

/** Strict check of the model's review JSON: { summary: non-empty string, picks: string[] }. */
export function reviewValidator(candidates) {
  const ids = new Set(candidates.map((c) => c.id));
  return (o) => {
    if (!isObj(o) || typeof o.summary !== 'string' || !o.summary.trim() || !Array.isArray(o.picks)) return null;
    if (!o.picks.every((p) => typeof p === 'string')) return null;
    const picks = [];
    for (const p of o.picks) if (ids.has(p) && !picks.includes(p)) picks.push(p);
    return { summary: o.summary, picks: picks.slice(0, 2) };
  };
}

async function review({ req, body }) {
  const user = await gate(req);
  const now = new Date();
  const input = reviewInput(body.input, now);
  const { stats, candidates, hasData } = computeReview(input);
  const last = await lastOkReview(user.id);
  const out = (fields, lastAt = last) => ({
    ...fields,
    stats,
    candidates,
    generatedAt: now.toISOString(),
    nextAutoAt: lastAt ? new Date(lastAt.getTime() + WEEK_MS).toISOString() : null,
  });
  const templated = async (reason) =>
    out({
      ai: false,
      reason,
      summary: templatedSummary(input, stats, candidates, hasData),
      picks: candidates.slice(0, 2).map((c) => c.id),
      usage: await usageOut(user, 'review'),
    });

  if (!hasData) {
    await localRow(user.id, 'review', 'no_data');
    return templated('no_data');
  }
  if (body.refresh !== true && last && now.getTime() - last.getTime() < WEEK_MS) {
    await localRow(user.id, 'review', 'too_soon');
    return templated('too_soon');
  }
  const id = await reserve(user.id, 'review', aiCaps().review, user.email);
  if (!id) {
    await localRow(user.id, 'review', 'cap');
    return templated('cap');
  }
  if (await overBudget()) {
    await finish(id, { status: 'resting', error: 'budget' });
    return templated('budget');
  }

  const r = await complete({
    feature: 'review',
    messages: reviewMessages(input, stats, candidates),
    userId: user.id,
    validate: reviewValidator(candidates),
    fake: { text: '', stats, candidates },
  });
  if (r.outcome === 'ok') {
    const summary = postProcess(r.data.summary, 600);
    if (!summary) {
      await finishCall(id, 'invalid', { ...r, error: 'blank' });
      return templated('invalid');
    }
    if (unsafeReply(summary)) {
      await finishCall(id, 'refused', { ...r, error: 'post_check' });
      return templated('refused');
    }
    // The summary must only use the computed numbers: any other number (a wrong lb conversion, a
    // made-up total) falls back to the templated summary.
    if (!summaryNumbersOk(summary, reviewData(input, stats, candidates))) {
      await finishCall(id, 'invalid', { ...r, error: 'numbers' });
      return templated('invalid');
    }
    await finishCall(id, 'ok', r);
    return out({ ai: true, reason: null, summary, picks: r.data.picks, usage: await usageOut(user, 'review') }, now);
  }
  if (r.outcome === 'refused') {
    await finishCall(id, 'refused', r);
    return templated('refused');
  }
  if (r.outcome === 'invalid') {
    await finishCall(id, 'invalid', r);
    return templated('invalid');
  }
  if (r.outcome === 'resting') {
    await finishCall(id, 'resting', r);
    return templated('budget');
  }
  await finishCall(id, 'error', r);
  return templated('unavailable');
}

const fixedParse = (kind, text, usage) => ({ kind, fields: null, text, usage });

async function parse({ req, body }) {
  const user = await gate(req);
  const text = userText(body.text, { min: 3, max: 500, code: 'invalid_text' });
  const pre = precheck(text, { withPain: false });
  if (pre) {
    await localRow(user.id, 'parse', pre.why);
    return fixedParse(pre.kind, pre.text, await usageOut(user, 'parse'));
  }
  const id = await reserve(user.id, 'parse', aiCaps().parse, user.email);
  if (!id) throw await capError(user, 'parse');
  if (await overBudget()) {
    await finish(id, { status: 'resting', error: 'budget' });
    return fixedParse('resting', TEXTS.resting, await usageOut(user, 'parse'));
  }
  const r = await complete({
    feature: 'parse',
    messages: parseMessages(redact(text)),
    userId: user.id,
    validate: (o) => (isObj(o) ? programFields(o) : null),
    fake: { text },
  });
  if (r.outcome === 'ok') {
    await finishCall(id, 'ok', r);
    return { kind: 'ai', fields: withOldFields(r.data), understood: Object.keys(r.data), usage: await usageOut(user, 'parse') };
  }
  if (r.outcome === 'refused') {
    await finishCall(id, 'refused', r);
    return fixedParse('refusal', TEXTS.refusal, await usageOut(user, 'parse'));
  }
  if (r.outcome === 'resting') {
    await finishCall(id, 'resting', r);
    return fixedParse('resting', TEXTS.resting, await usageOut(user, 'parse'));
  }
  await finishCall(id, r.outcome === 'invalid' ? 'invalid' : 'error', r);
  return fixedParse('unavailable', TEXTS.unavailable, await usageOut(user, 'parse'));
}

async function consent({ req, body }) {
  const user = await requireUser(req);
  if (typeof body.agree !== 'boolean') throw new HttpError(400, 'invalid_input');
  const r = await one(
    `UPDATE users SET ai_consent_at = CASE WHEN $2::boolean THEN COALESCE(ai_consent_at, now()) ELSE NULL END WHERE id = $1 RETURNING ai_consent_at`,
    [user.id, body.agree],
  );
  return { ok: true, consentAt: iso(r?.ai_consent_at) };
}

/** Optional short report text: control chars stripped, cut to `max`. Wrong type: 400 `code`. */
function optText(v, max, code) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') throw new HttpError(400, code);
  const s = cleanText(v);
  return s ? s.slice(0, max) : null;
}

/** Report meta: at most 10 keys of short strings, numbers or booleans. Anything else is dropped. */
function reportMeta(v) {
  if (!isObj(v)) return null;
  const out = {};
  for (const [k, val] of Object.entries(v).slice(0, 10)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(k)) continue;
    if (typeof val === 'string') out[k] = cleanText(val).slice(0, 200);
    else if ((typeof val === 'number' && Number.isFinite(val)) || typeof val === 'boolean') out[k] = val;
  }
  return Object.keys(out).length ? out : null;
}

/** Accepts the reason ids and the chip labels ("Medical advice" -> medical). */
function reasonArg(v) {
  if (typeof v !== 'string') throw new HttpError(400, 'invalid_reason');
  const k = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const r = k === 'medical_advice' ? 'medical' : k;
  if (!REPORT_REASONS.includes(r)) throw new HttpError(400, 'invalid_reason');
  return r;
}

async function report({ req, body }) {
  const user = await requireUser(req);
  if (!REPORT_FEATURES.includes(body.feature)) throw new HttpError(400, 'invalid_feature');
  const reason = reasonArg(body.reason);
  if (typeof body.reply !== 'string') throw new HttpError(400, 'invalid_reply');
  const reply = cleanText(body.reply);
  if (!reply || reply.length > 4000) throw new HttpError(400, 'invalid_reply');
  const note = optText(body.note, 500, 'invalid_note');
  const prompt = optText(body.prompt, 2000, 'invalid_prompt');
  const meta = reportMeta(body.meta);
  // Only someone who has used the AI can have a reply to report. Limits per account and per address.
  const used = await one('SELECT 1 AS x FROM ai_usage WHERE user_id = $1 LIMIT 1', [user.id]);
  if (!used) throw new HttpError(403, 'no_ai_use');
  await enforce(`ai:report:ip:${ipBucket(clientIp(req))}`, REPORTS_PER_IP_DAY, 86400);
  await enforce(`ai:report:${user.id}`, REPORTS_PER_DAY, 86400);
  const row = await one(
    `INSERT INTO ai_reports (user_id, email, feature, reason, note, reply, prompt, meta)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id`,
    [user.id, String(user.email).toLowerCase(), body.feature, reason, note, reply, prompt, meta ? JSON.stringify(meta) : null],
  );
  return { ok: true, id: row.id };
}

const OPS = { consent, coach, review, parse, report };

export async function handlePost(req, res) {
  const body = await readJson(req, AI_BODY_LIMIT);
  const op = typeof body.op === 'string' && Object.hasOwn(OPS, body.op) ? OPS[body.op] : null;
  if (!op) throw new HttpError(400, 'bad_op');
  return sendJson(res, 200, await op({ req, body }));
}

export async function handleGet(req, res) {
  return sendJson(res, 200, await status(req));
}

// Used by account deletion and the admin page.
export async function deleteReportsFor(userId) {
  await query('DELETE FROM ai_reports WHERE user_id = $1', [userId]);
}
