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

const DAY_WORDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NUM_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6 };
/** [value, pattern] pairs whose pattern is in the text, in the order listed. */
const hits = (s, rules) => rules.filter(([, re]) => re.test(s)).map(([v]) => v);

/** Simple keyword rules standing in for the model's plain-words parse (the keys of PARSE_SYSTEM). */
export function fakeParse(text) {
  const s = String(text || '').toLowerCase();
  const out = {};
  const goals = hits(s, [
    ['muscle', /muscle|bigger/], ['strength', /\bstrong/], ['fat_loss', /\blose\b|\bfat\b/], ['stamina', /stamina|endurance/], ['skill', /\b(?:first|learn)\b.*(?:push|pull|dip|squat)/],
    ['mobility', /flexib|stiff/], ['posture', /posture/], ['energy', /more energy/], ['stress', /stress/], ['habit', /habit/],
  ]);
  if (goals.length) out.goals = goals.slice(0, 3);
  if (goals.includes('skill')) out.skills = hits(s, [['push_up', /push[- ]?up/], ['pull_up', /pull[- ]?up/], ['dip', /\bdips?\b/], ['one_leg_squat', /(?:one|single)[- ]leg squat|pistol/]]).slice(0, 2);
  if (/beginner|\bnew\b/.test(s)) out.level = 'new';
  const named = DAY_WORDS.map((d, i) => [i, new RegExp(`\\b${d}(?:s|nes|rs|ur|urs)?(?:day)?s?\\b`)]);
  const trainDays = hits(s, named);
  const days = /(\d|two|three|four|five|six) ?days?/.exec(s);
  if (trainDays.length >= 2) out.trainDays = trainDays;
  else if (days) out.daysPerWeek = NUM_WORDS[days[1]] || Number(days[1]);
  const min = /(\d{2,3}) ?min/.exec(s);
  if (min) out.minutes = Number(min[1]);
  // "gym and calisthenics": the gym named as a way to train means weights
  const styles = hits(s, [
    ['weights', /\bweights\b|lifting/], ['calisthenics', /calisthenic|bodyweight|street workout/], ['cardio', /cardio|\brun|\bwalk|cycling/], ['mobility', /mobility|stretch|yoga/],
  ]);
  if (styles.length && !styles.includes('weights') && /\bgym\b/.test(s)) styles.unshift('weights');
  if (styles.length) out.styles = styles;
  const places = hits(s, [['home', /\bhome\b/], ['gym', /\bgym\b/], ['outdoors', /outdoor|outside|\bpark\b/]]);
  if (places.length) out.places = places;
  const kit = hits(s, [
    ['dumbbells', /dumb+ell/], ['bench', /\bbench\b/], ['bands', /\bbands?\b/], ['pullup_bar', /pull[- ]?up bar/], ['dip_bars', /dip bars?/], ['bike', /\bbike\b/], ['treadmill', /treadmill/],
    ['rower', /\brower\b|rowing machine/], ['rope', /\brope\b/],
  ]);
  if (kit.length) out.kit = kit;
  else if (/no (?:equipment|kit)/.test(s)) out.kit = [];
  // back and shoulders can be a limit ("bad back") or an area to work ("chest and back")
  const sore = (part) => new RegExp(`(?:bad|sore|weak|stiff|lower|injured) ${part}|${part}s? (?:hurts?|pain|problem|injury)`).test(s);
  const limits = {};
  if (sore('back')) limits.back = true;
  if (/knee/.test(s)) limits.knees = true;
  if (sore('shoulder')) limits.shoulders = true;
  if (/neck/.test(s)) limits.neck = true;
  if (/wrist/.test(s)) limits.wrists = true;
  if (Object.keys(limits).length) out.limits = limits;
  const focus = hits(s, [
    ['chest', /chest|\bpecs?\b/], ['back', limits.back ? /upper back/ : /\bback\b/], ['shoulders', limits.shoulders ? /$^/ : /shoulder/], ['arms', /\barms?\b|biceps|triceps/],
    ['glutes', /glute/], ['legs', /\blegs\b/], ['core', /belly|stomach|\babs?\b|waist|\bcore\b/],
  ]);
  if (focus.length) out.focus = focus.slice(0, 3);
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
    return ok(JSON.stringify({ summary: `You trained ${s.done} of ${s.planned} planned days in the last 7 days.`, picks }));
  }
  return ok(JSON.stringify(fakeParse(text)));
}
