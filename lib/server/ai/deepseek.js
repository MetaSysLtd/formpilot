// DeepSeek chat completions client (docs/PHASE3-SPEC.md section 5.5). OpenAI format, never streamed.
// One call = up to a few HTTP attempts: transient errors (429, 5xx, network, timeout) are retried at
// most twice with jittered backoff; a blank or invalid JSON answer gets one more try. Every outcome is
// a plain value, never a throw, so callers can always answer the user with friendly text.
// The fake provider (AI_FAKE=1, never in production) goes through the same handling with no network.
import { createHmac } from 'node:crypto';
import { aiConfig, sessionSecret } from '../env.js';
import { fakeAttempt } from './fake.js';
import { cutAtSentence } from './safety.js';

export const MAX_TOKENS = Object.freeze({ coach: 400, review: 500, parse: 300 });
const TEMPERATURE = { coach: 0.6, review: 0.2, parse: 0.2 };
// Whole request; the function's maxDuration is 60 s and the phone waits CLIENT_TIMEOUT_MS in ai.js
// (55 s, tests/ai-client.test.mjs checks it stays above this plus network time).
export const DEADLINE_MS = 45000;
const MIN_LEFT_MS = 5000; // no new attempt with less than this left
const BACKOFF_MS = [1000, 3000];
const TRANSIENT = new Set([408, 429, 500, 502, 503, 504]);

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEFAULT_DEPS = { fetch: null, sleep: realSleep, now: () => Date.now(), random: () => Math.random(), timeoutMs: null };
let deps = { ...DEFAULT_DEPS };

/** Tests: replace the clock, sleep, randomness, fetch or per-attempt timeout. No argument resets. */
export function setAiDeps(d) {
  deps = { ...DEFAULT_DEPS, ...(d || {}) };
}

/** A stable, random-looking per-user id for DeepSeek (safety review and cache isolation). Never the email. */
export function aiUserId(userId) {
  return `fp_${createHmac('sha256', sessionSecret()).update(`ai-user.${userId}`).digest('hex').slice(0, 32)}`;
}

/** The request body sent to DeepSeek. */
export function requestBody(cfg, { feature, messages, userId }) {
  const body = {
    model: cfg.model,
    messages,
    max_tokens: MAX_TOKENS[feature],
    stream: false,
    thinking: { type: 'disabled' },
    temperature: TEMPERATURE[feature],
    user_id: aiUserId(userId),
  };
  if (feature !== 'coach') body.response_format = { type: 'json_object' };
  if (cfg.safetyCheck === 'high') body.safety_check = { level: 'high' };
  return body;
}

// A DeepSeek 400 error is a safety refusal of the input only when its type, code or message says so.
const SAFETY_400_RE = /safety|content|sensitive|risk|moderat|polic|inappropriate|harm|violat|unsafe/i;
// ... and clearly a bad request of ours (wrong model name, bad parameter) when it says that.
const CONFIG_400_RE = /model|param|argument|invalid|json|format|field|schema|unknown|unsupported|max_tokens|request/i;
const shortCode = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) : '');

/**
 * Sort a DeepSeek HTTP 400 body: 'safety' (input refused by safety_check), 'config' (our request is
 * wrong) or 'unclear'. Also returns a short code (the error type or code only, never the message,
 * which may echo the user's text) for the log.
 */
export function classify400(text) {
  let err = null;
  try {
    const j = JSON.parse(text);
    err = j && typeof j === 'object' ? (j.error && typeof j.error === 'object' ? j.error : j) : null;
  } catch {
    err = null;
  }
  if (!err) return { kind: 'unclear', code: '' };
  const code = shortCode(err.code) || shortCode(err.type);
  const words = [err.type, err.code, err.message].filter((v) => typeof v === 'string').join(' ');
  if (SAFETY_400_RE.test(words)) return { kind: 'safety', code };
  if (CONFIG_400_RE.test(words)) return { kind: 'config', code };
  return { kind: 'unclear', code };
}

/** One HTTP attempt. Returns { status, json, text400 } or { error: 'timeout' | 'network' }. */
async function httpAttempt(cfg, body, timeoutMs) {
  const doFetch = deps.fetch || globalThis.fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await doFetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    let json = null;
    let text400 = null;
    if (res.status === 200) {
      try {
        json = JSON.parse(await res.text());
      } catch {
        json = null;
      }
    } else if (res.status === 400) {
      // Read only to tell a safety refusal from a bad request; never logged (it may echo input).
      text400 = (await res.text().catch(() => '')).slice(0, 4000);
    } else {
      // Drain the body so the connection is freed; its content is never logged (it may echo input).
      await res.text().catch(() => '');
    }
    return { status: res.status, json, text400 };
  } catch (err) {
    return { error: ctrl.signal.aborted || err?.name === 'AbortError' || err?.name === 'TimeoutError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function addUsage(total, usage) {
  if (!usage || typeof usage !== 'object') return;
  const n = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  total.in += n(usage.prompt_tokens);
  total.out += n(usage.completion_tokens);
  total.cached += n(usage.prompt_cache_hit_tokens);
  total.safety += n(usage.completion_tokens_details?.safety_tokens);
}

/** Cost in USD for token totals (safety tokens billed as output, on top: worst case). */
export function costUsd(usage, prices) {
  return (usage.in * prices.inPerM + (usage.out + usage.safety) * prices.outPerM) / 1e6;
}

/**
 * Ask DeepSeek (or the fake provider). JSON features (review, parse) pass `validate(obj)` that returns
 * the cleaned value or null when the JSON does not fit.
 * @returns {Promise<{ outcome: 'ok'|'refused'|'resting'|'unavailable'|'invalid', text?: string, data?: any,
 *   usage: { in, out, cached, safety }, attempts: number, error: string|null, model: string, latencyMs: number }>}
 */
export async function complete({ feature, messages, userId, validate = null, fake = null }) {
  const cfg = aiConfig();
  const json = feature !== 'coach';
  const body = requestBody(cfg, { feature, messages, userId });
  const usage = { in: 0, out: 0, cached: 0, safety: 0 };
  const started = deps.now();
  let attempts = 0;
  let transientRetries = 0;
  let contentRetries = 0;
  const done = (outcome, extra = {}) => ({ outcome, usage, attempts, model: cfg.model, latencyMs: Math.max(0, Math.round(deps.now() - started)), error: null, ...extra });

  for (;;) {
    const left = DEADLINE_MS - (deps.now() - started);
    if (attempts > 0 && left < MIN_LEFT_MS) return done('unavailable', { error: 'deadline' });
    attempts += 1;
    const r = cfg.fake
      ? fakeAttempt(feature, body, fake || {}, attempts)
      : await httpAttempt(cfg, body, Math.min(deps.timeoutMs || cfg.timeoutMs, Math.max(1, left)));

    // Transient: retry with backoff, at most 2 more times.
    if (r.error || TRANSIENT.has(r.status) || (r.status === 200 && !r.json)) {
      const code = r.error || (r.status === 200 ? 'bad_response' : `http_${r.status}`);
      if (transientRetries < 2) {
        const wait = cfg.fake ? 0 : Math.round(BACKOFF_MS[transientRetries] * (0.7 + 0.6 * deps.random()));
        transientRetries += 1;
        if (DEADLINE_MS - (deps.now() - started) - wait >= MIN_LEFT_MS) {
          if (wait) await deps.sleep(wait);
          continue;
        }
      }
      console.error(`[formpilot] AI: DeepSeek unavailable after ${attempts} attempts (${code})`);
      return done('unavailable', { error: code });
    }
    if (r.status === 402) {
      console.error('[formpilot] AI: DeepSeek balance is empty (HTTP 402). Top up at platform.deepseek.com.');
      return done('resting', { error: 'balance' });
    }
    if (r.status === 400 && cfg.safetyCheck === 'high') {
      // With safety_check on, DeepSeek refuses unsafe input with a 400. A wrong model name or a bad
      // parameter is also a 400: that one must show up in the logs and on the admin page.
      const c = classify400(r.text400 || '');
      if (c.kind === 'safety') return done('refused', { error: 'input_refused' });
      if (c.kind === 'unclear') {
        console.error(`[formpilot] AI: DeepSeek HTTP 400${c.code ? ` (${c.code})` : ''} with no clear reason; shown as a refusal. Check DEEPSEEK_MODEL if this keeps happening.`);
        return done('refused', { error: 'input_refused_unclear' });
      }
      console.error(`[formpilot] AI: DeepSeek HTTP 400${c.code ? ` (${c.code})` : ''}: the request was rejected. Check DEEPSEEK_MODEL and the request settings.`);
      return done('unavailable', { error: 'http_400' });
    }
    if (r.status !== 200) {
      console.error(`[formpilot] AI: DeepSeek HTTP ${r.status}`);
      return done('unavailable', { error: `http_${r.status}` });
    }

    addUsage(usage, r.json.usage);
    const choice = Array.isArray(r.json.choices) ? r.json.choices[0] : null;
    const finish = choice?.finish_reason || null;
    const content = typeof choice?.message?.content === 'string' ? choice.message.content : '';
    if (finish === 'content_filter') return done('refused', { error: 'content_filter' });

    // Any other early stop (for example 'insufficient_system_resource' when DeepSeek is overloaded)
    // means the reply was cut off: try once more, then give up.
    const cutOff = finish !== null && finish !== 'stop' && finish !== 'length';
    if (!json) {
      if (content.trim() && !cutOff) return done('ok', { text: finish === 'length' ? cutAtSentence(content) : content });
      if (contentRetries < 1) {
        contentRetries += 1;
        continue;
      }
      return done('unavailable', { error: cutOff ? `finish_${shortCode(finish)}` : 'blank' });
    }

    let data = null;
    if (!cutOff && finish !== 'length' && content.trim()) {
      try {
        const parsed = JSON.parse(content);
        data = validate ? validate(parsed) : parsed;
      } catch {
        data = null;
      }
    }
    if (data !== null && data !== undefined) return done('ok', { data });
    if (contentRetries < 1) {
      contentRetries += 1;
      continue;
    }
    return done('invalid', { error: finish === 'length' ? 'length' : content.trim() ? 'bad_json' : 'blank' });
  }
}
