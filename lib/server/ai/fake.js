// Deterministic fake AI provider for local dev and tests (AI_FAKE=1; env.js refuses it in production).
// No network. It returns the same { status, json } shape as one real HTTP attempt, so every retry,
// refusal and validation path in deepseek.js runs exactly as it would against DeepSeek.
// Test triggers in the user's message or text:
//   __fake_refuse   finish_reason content_filter (a refusal)
//   __fake_down     HTTP 503 every time (unavailable after the retries)
//   __fake_broke    HTTP 402 (balance empty: "coach is resting")
//   __fake_bad_id   adds [[not_a_real_move]] to a coach reply
//   __fake_bad_json invalid JSON on every attempt (review and parse)

export const FAKE_USAGE = Object.freeze({ prompt_tokens: 1000, completion_tokens: 100 });

const ok = (content, finish = 'stop') => ({
  status: 200,
  json: { choices: [{ index: 0, finish_reason: finish, message: { role: 'assistant', content } }], usage: { ...FAKE_USAGE } },
});

/** Simple keyword rules standing in for the model's plain-words parse. */
export function fakeParse(text) {
  const s = String(text || '').toLowerCase();
  const out = {};
  const days = /(\d) ?days?/.exec(s);
  if (days) out.daysPerWeek = Number(days[1]);
  const min = /(\d{2,3}) ?min/.exec(s);
  if (min) out.minutes = Number(min[1]);
  const limits = {};
  if (/knee/.test(s)) limits.knees = true;
  if (/back/.test(s)) limits.back = true;
  if (/shoulder/.test(s)) limits.shoulders = true;
  if (/neck/.test(s)) limits.neck = true;
  if (Object.keys(limits).length) out.limits = limits;
  const focus = [];
  if (/arms|biceps|triceps/.test(s)) focus.push('arms');
  if (/glute/.test(s)) focus.push('glutes');
  if (focus.length) out.focus = focus;
  if (/home/.test(s)) out.equipment = 'home';
  else if (/dumbbell/.test(s)) out.equipment = 'dumbbells';
  if (/muscle|bigger/.test(s)) out.goal = 'muscle';
  else if (/lose|fat/.test(s)) out.goal = 'fat_loss';
  else if (/strong/.test(s)) out.goal = 'strength';
  if (/beginner|\bnew\b/.test(s)) out.level = 'new';
  return out;
}

/**
 * One fake attempt.
 * @param {'coach'|'review'|'parse'} feature
 * @param {object} _body the request body that would have been sent
 * @param {{ text?: string, allowed?: string[], stats?: object, candidates?: object[] }} ctx
 */
export function fakeAttempt(feature, _body, ctx) {
  const text = String(ctx.text || '');
  if (text.includes('__fake_down')) return { status: 503, json: null };
  if (text.includes('__fake_broke')) return { status: 402, json: null };
  if (text.includes('__fake_refuse')) return ok('', 'content_filter');
  if (feature === 'coach') {
    let reply = 'Keep 2 reps in reserve on every set this week.';
    const first = (ctx.allowed || [])[0];
    if (first) reply += ` You could try [[${first}]].`;
    if (text.includes('__fake_bad_id')) reply += ' Or try [[not_a_real_move]].';
    return ok(reply);
  }
  if (text.includes('__fake_bad_json')) return ok('{"summary": "unfinished');
  if (feature === 'review') {
    const s = ctx.stats?.thisWeek || { done: 0, planned: 0 };
    const picks = ctx.candidates && ctx.candidates.length ? [ctx.candidates[0].id] : [];
    return ok(JSON.stringify({ summary: `You trained ${s.done} of ${s.planned} planned days this week.`, picks }));
  }
  return ok(JSON.stringify(fakeParse(text)));
}
