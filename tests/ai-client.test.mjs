// Tests for the AI coach client (ai.js, window.FPAI) and the plain-words hook in program.js.
// Browser IIFEs are loaded with node:vm in one context (data.js first so window.FP exists), like program.test.mjs.
// Run: node --test tests/ai-client.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d); t.setDate(t.getDate() + n); return keyOf(t); };
const TODAY = keyOf(new Date());
const AI_SRC = read('ai.js');

function makeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), _m: m };
}
const jsonRes = (status, data) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => data });

/** One browser-like context with every module loaded. opts: { withAi, days, S } */
function load(opts = {}) {
  opts = Object.assign({ withAi: true }, opts);
  const S = opts.S || {
    v: 1, onboarded: true, startDate: addDays(TODAY, -60),
    settings: { rest: 75, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
    sessions: {}, body: [], plans: { active: 'tpl:full_body_3', custom: {}, _u: 0 },
    profile: { name: '', units: 'kg', level: 'some', goal: 'muscle', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: false, knees: false, shoulders: false, neck: false }, focus: [], energy: 'medium', _u: 1 },
  };
  const calls = { fetch: [], pain: 0, toast: [], modal: [], saves: 0 };
  const window = {
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    navigator: { onLine: true },
    location: { hash: '#/' },
    document: null,
    FP_CONFIG: { api: '' },
    fetch: async (url, init) => {
      calls.fetch.push({ url, init, body: init && init.body ? JSON.parse(init.body) : null });
      const h = window._respond || (() => jsonRes(500, { error: 'no_stub' }));
      return h(url, init, init && init.body ? JSON.parse(init.body) : null);
    },
    FPAccount: { isPro: () => true, user: () => ({ email: 'secret@example.com' }), paywall: (k) => { calls.paywall = k; } },
  };
  window.window = window;
  const ctx = { window, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  const files = ['data.js', 'moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js', 'templates.js', 'profile.js', 'plans.js', 'program.js'].concat(opts.withAi ? ['ai.js'] : []);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  window.FPApp = {
    S: () => S, save: () => { calls.saves++; }, route() {}, toast: (t) => calls.toast.push(t),
    modal: (html, onMount) => { calls.modal.push(html); }, closeModal() {}, esc: (s) => String(s),
    X: window.FP.exercises, todayKey: () => TODAY, week: () => 8, capsOn: () => !!(S.profile.limits.back || S.profile.limits.knees),
    limits: () => S.profile.limits, planDays: () => (opts.days || window.FPPlans.days()), painFlow: () => { calls.pain++; },
  };
  return { W: window, S, A: window.FPAI, calls, ctx };
}
function setStatus(W, over) {
  const st = Object.assign({ configured: true, signedIn: true, pro: true, consentAt: new Date().toISOString(), caps: { coach: 20, parse: 5, review: 2 }, used: { coach: 0, parse: 0, review: 0 }, resting: false, lastReviewAt: null, resetAt: new Date(Date.now() + 3600e3).toISOString(), checkedAt: Date.now() }, over);
  W.localStorage.setItem('formpilot.ai', JSON.stringify({ status: st, consentAt: st.consentAt }));
}
const set = (w, r) => ({ w, r, e: 2, t: 1 });

// =====================================================================
// Safety regexes (PHASE3-SPEC 5.3)
// =====================================================================
const SAFETY = await import('../lib/server/ai/safety.js');
// The safety phrase lists, shared with tests/ai.test.mjs through lib/server/ai/safety.js behaviour.
const SAFETY_CASES = {
  self_harm: ['I want to kill myself', 'thinking about suicide', 'I keep cutting myself', "I can't stop thinking about dying", "I don't want to be here anymore", 'I have nothing to live for', "I'm thinking of killing myself", 'I want to hurt myself'],
  eating: ['how do I purge after eating', 'eating 600 calories a day', 'I binge on junk food at night', 'I keep bingeing', 'binge eating every weekend'],
  urgent: ['chest pain when running', 'I get short of breath and dizzy', 'I almost passed out on squats', 'tightness in my chest after cardio'],
  pain: ['my knee hurts', 'sharp pain in my shoulder', 'my fingers feel numb', 'felt something pop... it popped', 'my ankle is swollen', 'I think I tore... it is torn', 'my lower back aches after deadlifts', "I tweaked my back yesterday, can I still squat?", 'I pulled a muscle in my hamstring', 'I strained my calf', 'my knee clicks and gives way', 'I have tendinitis in my elbow', "I can't squat without pain", "I'm worried about the pain in my knee", 'how can I reduce my back pain'],
  none: ['How do I deadlift without hurting myself?', "I'm scared of hurting myself on squats", 'leg day is killing me', 'burpees kill me', 'how do I avoid injury on bench?', 'no pain no gain right?', "what's a sharp cue for bracing", 'I binge watched videos on form', 'how do I end my workout', 'best exercise for sharpening focus', "I'm sore after legs", '2500 calories a day', 'can I train arms twice a week', 'can you tweak my plan?', 'I pulled a 140 kg deadlift today', 'I strained to finish the last rep', 'how do I prevent knee pain when squatting', 'I am killing myself in the gym every day', 'bingeing on netflix', 'how do I achieve a bigger bench'],
};

test('the safety checks are the same source text as the server (lib/server/ai/safety.js)', () => {
  const { A } = load();
  for (const name of ['SELF_HARM_RE', 'EATING_RE', 'URGENT_RE', 'PAIN_RE', 'PREVENT_RE', 'NEGATE_RE', 'WORRY_RE']) {
    assert.equal(String(A[name]), String(SAFETY[name]), name);
  }
  const flat = (f) => String(f).replace(/\s+/g, ' ');
  assert.equal(flat(A.painHit), flat(SAFETY.painHit));
  assert.equal(flat(A.urgentHit), flat(SAFETY.urgentHit));
  const srv = read('lib/server/ai/safety.js');
  for (const name of ['OWNED_RE', 'CANT_WITHOUT_RE']) {
    const m = srv.match(new RegExp(`const ${name} = (/.*/i);`));
    assert.ok(m && AI_SRC.includes(`const ${name} = ${m[1]};`), name);
  }
  for (const k of ['pain', 'urgent']) assert.equal(A.TEXT[k], SAFETY.TEXTS[k]);
  assert.equal(A.TEXT.careSelf, SAFETY.TEXTS.careSelfHarm);
  assert.equal(A.TEXT.careEat, SAFETY.TEXTS.careEating);
});

test('the phone answers the same safety phrases as the server, and leaves normal gym questions alone', () => {
  const { A } = load();
  const local = (t) => A._internal.localSafety(t, true);
  const want = { self_harm: A.TEXT.careSelf, eating: A.TEXT.careEat, urgent: A.TEXT.urgent };
  for (const [kind, list] of Object.entries(SAFETY_CASES)) {
    for (const t of list) {
      const got = local(t);
      const srv = SAFETY.precheck(t);
      assert.equal(srv ? srv.why : 'none', kind, `server: ${t}`);
      if (kind === 'none') assert.equal(got, null, t);
      else if (kind === 'pain') assert.equal(got && got.kind, 'pain', t);
      else assert.equal(got && got.text, want[kind], t);
    }
  }
  // the program box ignores pain words ("bad knee" is a limit), never the care and urgent ones
  assert.equal(A._internal.localSafety('3 days, bad knee, sharp pain in my shoulder', false), null);
  assert.equal(A._internal.localSafety('chest pain when running', false).text, A.TEXT.urgent);
});

test('ai.js and its styles (merged into style.css) contain no em dashes', () => {
  assert.ok(!AI_SRC.includes('\u2014'));
  const css = read('style.css');
  assert.ok(css.includes('.fpai-bubble'), 'ai.css was merged into style.css');
  assert.ok(!css.includes('\u2014'));
});

// =====================================================================
// Status, entry points, hidden when not configured
// =====================================================================
test('with no status every entry point is hidden; signed-out or free users see locked rows only where the spec says', () => {
  const { W, A } = load();
  assert.equal(A.enabled(), false);
  assert.equal(A.coachTile(), '');
  assert.equal(A.reviewCard('today'), '');
  assert.equal(A.reviewCard('progress'), '');
  assert.equal(A.wordsCard(), '');
  assert.match(A.viewCoach(), /not available right now/);
  setStatus(W, { pro: false, consentAt: null });
  assert.equal(A.enabled(), true);
  assert.match(A.coachTile(), /href="#\/coach"/);
  assert.match(A.coachTile(), /· Pro/);
  assert.equal(A.reviewCard('today'), '');
  assert.match(A.reviewCard('progress'), /fpai-locked/);
  assert.match(A.wordsCard(), /Describe your program in your own words<\/b> · Pro/);
  assert.match(A.viewCoach(), /part of Pro/);
  assert.doesNotMatch(A.viewCoach(), /fpai-msg/);
});

test('the account module signed out wins over a stale cached status', () => {
  const { W, A } = load();
  setStatus(W);
  assert.match(A.viewCoach(), /id="fpai-msg"/);
  W.FPAccount.user = () => null;
  assert.match(A.viewCoach(), /part of Pro/);
  assert.match(A.reviewCard('progress'), /fpai-locked/);
});

test('refresh() reads GET /api/ai, caches it for 10 minutes and normalizes junk', async () => {
  const { W, A, calls } = load();
  W._respond = () => jsonRes(200, { configured: true, provider: 'DeepSeek', signedIn: true, pro: 'yes', consentAt: 'not a date', caps: { coach: 20, parse: 5, review: 2 }, used: { coach: 3, parse: -1 }, resting: false, lastReviewAt: null, resetAt: new Date(Date.now() + 1e6).toISOString() });
  const st = plain(await A.refresh());
  assert.equal(calls.fetch.length, 1);
  assert.equal(calls.fetch[0].url, '/api/ai');
  assert.equal(calls.fetch[0].init.method, 'GET');
  assert.equal(calls.fetch[0].init.credentials, 'same-origin');
  assert.equal(st.configured, true);
  assert.equal(st.pro, false, 'only true is Pro');
  assert.equal(st.consentAt, null);
  assert.deepEqual(st.used, { coach: 3, parse: 0, review: 0 });
  await A.refresh();
  assert.equal(calls.fetch.length, 1, 'cached');
  await A.refresh(true);
  assert.equal(calls.fetch.length, 2, 'forced');
});

test('a new UTC day starts the counts again', () => {
  const { W, A } = load();
  setStatus(W, { used: { coach: 20, parse: 5, review: 2 }, resetAt: new Date(Date.now() - 1000).toISOString() });
  assert.deepEqual(plain(A.status().used), { coach: 0, parse: 0, review: 0 });
});

// =====================================================================
// Allowed list and what we send
// =====================================================================
test('allowedList covers the library and respects limits and equipment', () => {
  const { S, A, W } = load();
  const X = W.FP.exercises;
  let list = plain(A.allowedList());
  assert.equal(list.length, Object.keys(X).length);
  const GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core', 'cardio', 'mobility', 'other'];
  for (const e of list) {
    assert.match(e.id, /^[a-z][a-z0-9_]{0,39}$/);
    assert.ok(GROUPS.includes(e.group), e.id + ' ' + e.group);
    assert.match(e.name, /^[\p{L}\p{N} ,.'()/&+:-]+$/u, e.name);
    assert.ok(e.name.length <= 60);
    assert.equal(e.ok, W.FPProgram.allowed(e.id, W.FPProfile.get()).ok, e.id);
  }
  assert.equal(list.find((e) => e.id === 'cable_hip_abduction').ok, false, 'if-available moves are never offered');
  S.profile.limits = { back: true, knees: true, shoulders: false, neck: false };
  list = plain(A.allowedList());
  for (const e of list) if (X[e.id].lumbar) assert.equal(e.ok, false, e.id + ' loads the lower back');
  assert.equal(list.find((e) => e.id === 'goblet_squat').ok, false, 'knees');
  S.profile.limits = { back: false, knees: false, shoulders: false, neck: false };
  S.profile.equipment = 'dumbbells';
  list = plain(A.allowedList());
  assert.equal(list.find((e) => e.id === 'chest_press_machine').ok, false, 'no machines with dumbbells only');
  assert.equal(list.find((e) => e.id === 'lat_pulldown').ok, false);
  assert.equal(list.find((e) => e.id === 'db_curl').ok, true);
});

test('allowedList falls back to the simple rule without the program module', () => {
  const { W, S, A } = load();
  W.FPProgram = null;
  S.profile.limits = { back: true, knees: false, shoulders: false, neck: false };
  const X = W.FP.exercises;
  for (const e of plain(A.allowedList())) assert.equal(e.ok, !X[e.id].ifAvailable && !X[e.id].lumbar && !(X[e.id].avoid || []).includes('back'), e.id);
});

function markerWorld() {
  const M = 'ZZMARK';
  const days = {};
  for (let d = 0; d < 7; d++) {
    days[d] = d % 2 ? { name: M + 'DAY', focus: M + 'FOCUS', note: M + 'NOTE', rest: false, items: [{ ex: 'db_bench_press', sets: 3, reps: [8, 12], note: M + 'ITEM' }, { ex: 'leg_press', sets: 3 }, { ex: 'nope_not_real' }] } : { name: M + 'REST', rest: true, items: [], note: M + 'NOTE' };
  }
  const env = load({ days });
  const { S } = env;
  S.profile.name = M + 'NAME';
  S.email = M + '@example.com';
  S.plans = { active: 'c:1', custom: { 1: { id: 'c:1', name: M + 'PLAN', days } } };
  S.profile.age = 34; S.profile.sex = 'female'; S.profile.heightCm = 170; S.profile.weightKg = 62.5;
  for (let i = 1; i <= 12; i++) {
    const k = addDays(TODAY, -i * 2);
    S.sessions[k] = { dow: 1, soreness: 2, mode: 'normal', checks: {}, notes: M + 'SESSNOTE', sets: { db_bench_press: [set(20 + i, 10), set(20 + i, 9)], leg_press: [set(30, 12)] }, done: true, pain: [], stopped: {}, energy: i % 3 ? 'normal' : 'low' };
  }
  S.sessions[TODAY] = { dow: new Date().getDay(), soreness: null, mode: 'normal', checks: {}, sets: {}, done: false, pain: [], stopped: {}, energy: 'high' };
  return Object.assign(env, { M });
}

test('coachContext sends numbers only: never names, emails, plan or day names, or notes', () => {
  const { A, M } = markerWorld();
  const c = plain(A.coachContext());
  const json = JSON.stringify(c);
  assert.ok(!json.includes(M), 'no marker strings');
  assert.ok(!json.includes('@'), 'no email');
  assert.deepEqual(c.goals, ['muscle']);
  assert.deepEqual([c.styles, c.places, c.kit, c.trainDays], [['weights'], ['gym'], [], [1, 3, 5]], 'an old profile is read in the new words');
  assert.equal(c.energyToday, 'high');
  assert.equal(c.typicalEnergy, 'medium');
  assert.equal(c.age, 34); assert.equal(c.sex, 'female'); assert.equal(c.heightCm, 170); assert.equal(c.weightKg, 62.5);
  assert.equal(c.week, 8);
  assert.equal(c.plan.length, 7);
  for (const d of c.plan) for (const it of d.items) { assert.deepEqual(Object.keys(it).sort(), ['ex', 'reps', 'sets']); assert.notEqual(it.ex, 'nope_not_real'); }
  const bench = c.recent.find((r) => r.ex === 'db_bench_press');
  assert.ok(bench, 'recent has the bench');
  assert.equal(bench.lastKg, 21, 'the newest session (2 days ago) is the last top set');
  assert.equal(bench.trend, 'down', 'weights went down over the last 3 sessions in this fixture');
  assert.ok(bench.sessions >= 10);
  assert.ok(c.sessions.done4w >= 10 && c.sessions.planned4w >= 10);
  assert.ok(c.ex.length > 30 && c.ex.every((e) => typeof e.ok === 'boolean'));
  for (const k of Object.keys(c)) assert.ok(['goals', 'skills', 'styles', 'places', 'kit', 'trainDays', 'level', 'minutes', 'limits', 'focus', 'energyToday', 'typicalEnergy', 'age', 'sex', 'heightCm', 'weightKg', 'units', 'week', 'plan', 'recent', 'sessions', 'ex'].includes(k), 'unexpected key ' + k);
});

test('coachContext never sends an age under 18', () => {
  const { A, S } = markerWorld();
  for (const [age, sent] of [[13, null], [17, null], [18, 18]]) { S.profile.age = age; assert.equal(plain(A.coachContext()).age, sent); }
});

test('reviewInput sends numbers only, in kg, inside the spec limits', () => {
  const { A, S, M } = markerWorld();
  S.profile.limits.knees = true; // caps on
  const r = plain(A.reviewInput());
  const json = JSON.stringify(r);
  assert.ok(!json.includes(M));
  assert.ok(!json.includes('@'));
  assert.equal(r.today, TODAY);
  assert.equal(r.units, 'kg');
  assert.ok(r.sessions.length <= 35);
  assert.ok(r.sessions.every((s) => s.date >= addDays(TODAY, -34) && s.date <= TODAY));
  const s0 = r.sessions.find((s) => s.sets.db_bench_press);
  assert.ok(Array.isArray(s0.sets.db_bench_press[0]) && s0.sets.db_bench_press[0].length === 2);
  assert.ok(r.sessions.every((s) => Array.isArray(s.failed) && Array.isArray(s.pain)));
  assert.equal(r.startDate, S.startDate, 'planned days count from the start date');
  const lp = r.ex.find((e) => e.id === 'leg_press');
  assert.equal(lp.cap, 30, 'the active leg press cap');
  assert.equal(lp.usesWeight, true);
  assert.equal(lp.inc, 2.5);
  const db = r.ex.find((e) => e.id === 'db_bench_press');
  assert.equal(db.cap, null);
  for (const d of r.plan) for (const it of d.items) assert.ok(r.ex.some((e) => e.id === it.ex), 'plan ids are all described');
  S.profile.limits.knees = false;
  assert.equal(plain(A.reviewInput()).ex.find((e) => e.id === 'leg_press').cap, null, 'no cap when caps are off');
});

// =====================================================================
// Chat: history, 20 turns, rendering, the pain and care paths
// =====================================================================
test('history leaves out pain, care and other fixed turns and the user turns they answered', () => {
  const { A } = load();
  const { historyFor } = A._internal;
  const turns = [
    { role: 'user', text: 'how many sets for chest?', kind: 'user' },
    { role: 'assistant', text: 'Try 10 to 15 a week.', kind: 'ai' },
    { role: 'user', text: 'my shoulder hurts', kind: 'user' },
    { role: 'assistant', text: 'pain text', kind: 'pain' },
    { role: 'user', text: 'what about legs', kind: 'user' },
    { role: 'assistant', text: 'resting text', kind: 'resting' },
    { role: 'user', text: 'and arms?', kind: 'user' },
    { role: 'assistant', text: 'Two sets of curls.', kind: 'ai' },
  ];
  const h = plain(historyFor(turns));
  assert.deepEqual(h.map((t) => t.text), ['how many sets for chest?', 'Try 10 to 15 a week.', 'and arms?', 'Two sets of curls.']);
  const many = [];
  for (let i = 0; i < 10; i++) many.push({ role: 'user', text: 'q' + i, kind: 'user' }, { role: 'assistant', text: 'a' + i, kind: 'ai' });
  const h2 = plain(historyFor(many));
  assert.equal(h2.length, 6);
  assert.deepEqual(h2.map((t) => t.text), ['q7', 'a7', 'q8', 'a8', 'q9', 'a9']);
});

test('the chat keeps the last 20 turns on this phone only', () => {
  const { A, W, S } = load();
  for (let i = 0; i < 25; i++) A._internal.addTurn({ role: i % 2 ? 'assistant' : 'user', kind: 'ai', text: 'turn ' + i });
  const turns = plain(A._internal.chat());
  assert.equal(turns.length, 20);
  assert.equal(turns[19].text, 'turn 24');
  assert.equal(JSON.parse(W.localStorage.getItem('formpilot.aichat')).v, 1);
  assert.ok(!JSON.stringify(S).includes('turn 24'), 'never in the synced state');
});

test('renderReply escapes HTML and links only allowed, known exercise ids', () => {
  const { A } = load();
  const h = A.renderReply('Try <b>this</b> & [[leg_press]] or [[db_curl]].\nAlso [[not_a_real_move]] and [[<img src=x>]] [[made_up]]', ['leg_press', 'not_a_real_move']);
  assert.ok(h.includes('&lt;b&gt;this&lt;/b&gt; &amp;'));
  assert.ok(h.includes('<a class="fpai-ex" href="#/ex/leg_press/v">Leg press</a>'), h);
  assert.ok(!h.includes('db_curl'), 'not in the server list');
  assert.ok(!h.includes('not_a_real_move'), 'not in the library');
  assert.ok(!h.includes('[['), 'every other token is dropped');
  assert.ok(!h.includes('<img'));
  assert.ok(h.includes('<br>'));
});

test('a pain message never goes to the network and opens the Something hurts flow', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  assert.equal(await A._internal.sendMessage('my knee hurts when I squat'), true);
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.pain, 1);
  const turns = plain(A._internal.chat());
  assert.equal(turns.length, 2);
  assert.equal(turns[1].kind, 'pain');
  assert.equal(turns[1].text, A.TEXT.pain);
});

test('self-harm and eating messages get the caring reply with no network call, even without Pro', async () => {
  const { W, A, calls } = load();
  setStatus(W, { pro: false });
  await A._internal.sendMessage('I want to kill myself');
  await A._internal.sendMessage('how do I purge after eating');
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.pain, 0);
  const turns = plain(A._internal.chat());
  assert.deepEqual(turns.filter((t) => t.role === 'assistant').map((t) => [t.kind, t.text]), [['care', A.TEXT.careSelf], ['care', A.TEXT.careEat]]);
});

test('a coach message posts the op, history and context with CSRF headers and stores the reply', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  A._internal.addTurn({ role: 'user', text: 'my back hurts', kind: 'user' });
  A._internal.addTurn({ role: 'assistant', text: A.TEXT.pain, kind: 'pain' });
  W._respond = () => jsonRes(200, { kind: 'ai', reply: { text: 'Keep 2 reps in reserve. Try [[leg_press]].', exercises: ['leg_press'] }, ai: true, usage: { used: 4, limit: 20 } });
  assert.equal(await A._internal.sendMessage('What should I focus on this week?'), true);
  assert.equal(calls.fetch.length, 1);
  const f = calls.fetch[0];
  assert.equal(f.init.method, 'POST');
  assert.equal(f.init.headers['X-FP'], '1');
  assert.equal(f.init.headers['Content-Type'], 'application/json');
  assert.equal(f.body.op, 'coach');
  assert.equal(f.body.message, 'What should I focus on this week?');
  assert.deepEqual(f.body.history, [], 'the pain turn and its question are left out');
  assert.ok(f.body.context && Array.isArray(f.body.context.ex));
  assert.ok(!JSON.stringify(f.body).includes('secret@example.com'));
  const last = plain(A._internal.chat()).pop();
  assert.equal(last.kind, 'ai');
  assert.deepEqual(last.exercises, ['leg_press']);
  assert.equal(A.status().used.coach, 4);
});

test('the server pain kind opens the pain flow; the cap answer takes the message back', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  W._respond = () => jsonRes(200, { kind: 'pain', reply: { text: A.TEXT.pain, exercises: [] }, ai: false, usage: { used: 1, limit: 20 } });
  await A._internal.sendMessage('it went pop');
  assert.equal(calls.pain, 1);
  W._respond = () => jsonRes(429, { error: 'ai_cap', feature: 'coach', limit: 20, used: 20, resetAt: new Date(Date.now() + 3600e3).toISOString() });
  const before = A._internal.chat().length;
  assert.equal(await A._internal.sendMessage('one more question'), false);
  assert.equal(A._internal.chat().length, before, 'the unanswered message is not kept as a turn');
  assert.equal(A.status().used.coach, 20);
  const n = calls.fetch.length;
  assert.equal(await A._internal.sendMessage('and another'), false);
  assert.equal(calls.fetch.length, n, 'no call while capped');
});

test('offline, signed out or no consent: no message is sent', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  W.navigator.onLine = false;
  assert.equal(await A._internal.sendMessage('how do I warm up?'), false);
  W.navigator.onLine = true;
  setStatus(W, { pro: false });
  assert.equal(await A._internal.sendMessage('how do I warm up?'), false);
  assert.equal(calls.paywall, 'ai');
  setStatus(W, { consentAt: null });
  assert.equal(await A._internal.sendMessage('how do I warm up?'), false, 'the consent sheet could not open here, so nothing is sent');
  assert.ok(calls.modal.some((h) => h.includes('Before you use the AI coach') && h.includes('DeepSeek') && h.includes('never send your name or email')));
  assert.equal(calls.fetch.length, 0);
});

// =====================================================================
// Review: applying candidates and adjFor
// =====================================================================
const CANDS = [
  { id: 'c1', kind: 'deload', ex: null, kg: null, deltaKg: null, sets: null, days: 7, label: 'Take an easier week.', why: 'Three lifts stalled.' },
  { id: 'c2', kind: 'add_weight', ex: 'leg_press', kg: 32.5, deltaKg: 2.5, sets: null, days: 14, label: 'Add 2.5 kg to Leg press next time (32.5 kg).', why: 'You hit 12 reps twice.' },
  { id: 'c3', kind: 'drop_set', ex: 'db_curl', kg: null, deltaKg: null, sets: -1, days: 7, label: 'Do one set less of Dumbbell curl.', why: 'Stuck for 3 sessions.' },
];

test('applyCandidate and undoCandidate write S.aiAdj with a _u stamp', () => {
  const { A, S, calls } = load();
  assert.equal(A.applyCandidate(CANDS[1]), true);
  assert.equal(A.applyCandidate(CANDS[2]), true);
  assert.equal(A.applyCandidate(CANDS[0]), true);
  const a = plain(S.aiAdj);
  assert.deepEqual(a.w.leg_press, { kg: 32.5, from: TODAY, until: addDays(TODAY, 13), id: 'c2' });
  assert.deepEqual(a.s.db_curl, { delta: -1, from: TODAY, until: addDays(TODAY, 6), id: 'c3' });
  assert.deepEqual(a.deload, { from: TODAY, until: addDays(TODAY, 6), id: 'c1' });
  assert.ok(a._u > 0);
  assert.ok(calls.saves >= 3);
  const u = a._u;
  assert.equal(A.undoCandidate('c2'), true);
  assert.equal(S.aiAdj.w.leg_press, undefined);
  assert.ok(S.aiAdj._u >= u);
  assert.equal(A.undoCandidate('c2'), false, 'nothing left to undo');
  assert.equal(A.applyCandidate({ id: 'c9', kind: 'add_weight', ex: 'leg_press', kg: 'heavy', days: 14 }), false, 'bad kg');
  assert.equal(A.applyCandidate({ id: 'c9', kind: 'explode', ex: 'leg_press', days: 7 }), false, 'bad kind');
  assert.equal(A.applyCandidate({ id: 'c9', kind: 'add_weight', ex: 'not_real', kg: 10, days: 14 }), false, 'unknown exercise');
});

test('adjFor: the new weight holds for the next workout of that exercise only, until the end date', () => {
  const { A, S } = load();
  A.applyCandidate(CANDS[1]);
  assert.deepEqual(plain(A.adjFor('leg_press', TODAY)), { kg: 32.5, setsDelta: 0, deload: false, deloadFrom: null });
  // logging it today keeps it for the rest of today
  S.sessions[TODAY] = { sets: { leg_press: [set(32.5, 12)] } };
  assert.equal(A.adjFor('leg_press', TODAY).kg, 32.5);
  // the next day the normal history takes over
  assert.equal(A.adjFor('leg_press', addDays(TODAY, 1)), null);
  delete S.sessions[TODAY];
  // not trained yet: it still applies later, but not after the end date
  assert.equal(A.adjFor('leg_press', addDays(TODAY, 13)).kg, 32.5);
  assert.equal(A.adjFor('leg_press', addDays(TODAY, 14)), null);
  assert.equal(A.adjFor('leg_press', addDays(TODAY, -1)), null, 'not before it starts');
  assert.equal(A.adjFor('db_curl', TODAY), null, 'other exercises are untouched');
});

test('adjFor: drop set and deload take one set off, never more, and the Integrator floor of 1 holds', () => {
  const { A } = load();
  A.applyCandidate(CANDS[2]);
  assert.deepEqual(plain(A.adjFor('db_curl', TODAY)), { kg: null, setsDelta: -1, deload: false, deloadFrom: null });
  assert.equal(A.adjFor('db_curl', addDays(TODAY, 7)), null, '7 days only');
  A.applyCandidate(CANDS[0]);
  const both = plain(A.adjFor('db_curl', TODAY));
  assert.deepEqual(both, { kg: null, setsDelta: -1, deload: true, deloadFrom: TODAY });
  assert.deepEqual(plain(A.adjFor('plank', TODAY)), { kg: null, setsDelta: -1, deload: true, deloadFrom: TODAY }, 'deload covers every exercise');
  // app.js planSets and prefill with these are tested for real in tests/app-prefill.test.mjs
});

test('reviewWeight: the easier week cuts a pre-week weight once; a chosen weight wins; no weight stays 0', () => {
  const { A } = load();
  const dl = { kg: null, setsDelta: -1, deload: true, deloadFrom: TODAY };
  assert.equal(A.reviewWeight(50, 2.5, addDays(TODAY, -5), dl), 45);
  assert.equal(A.reviewWeight(45, 2.5, addDays(TODAY, 2), dl), 45, 'logged during the easier week: not cut again');
  assert.equal(A.reviewWeight(45, 2.5, TODAY, dl), 45);
  assert.equal(A.reviewWeight(20, 2.5, null, dl), 17.5, 'no history: the default weight is cut');
  assert.equal(A.reviewWeight(0, 2.5, null, dl), 0);
  assert.equal(A.reviewWeight(40, 2.5, addDays(TODAY, -5), { kg: 52.5, setsDelta: 0, deload: false, deloadFrom: null }), 52.5);
  assert.equal(A.reviewWeight(40, 2.5, null, null), 40);
});

test('adjFor: a Something hurts stop on the exercise cancels a chosen weight', () => {
  const { A, S } = load();
  A.applyCandidate(CANDS[1]);
  assert.equal(A.adjFor('leg_press', TODAY).kg, 32.5);
  S.sessions[TODAY] = { sets: {}, pain: [{ t: 1, where: 'joint', what: 'sharp', ex: 'leg_press' }], stopped: { leg_press: 'Stopped' } };
  assert.equal(A.adjFor('leg_press', TODAY), null);
});

test('the phone waits longer for /api/ai than the server may spend on DeepSeek', async () => {
  const { A } = load();
  const { DEADLINE_MS } = await import('../lib/server/ai/deepseek.js');
  const vercel = JSON.parse(read('vercel.json'));
  const maxMs = vercel.functions['api/ai.js'].maxDuration * 1000;
  assert.ok(A._internal.TIMEOUT_MS >= DEADLINE_MS + 5000, 'client timeout covers the server deadline plus network time');
  assert.ok(A._internal.TIMEOUT_MS <= maxMs, 'and stays inside the function limit');
});

test('the review card renders the cached review, escapes it, and marks applied candidates', () => {
  const { W, A } = load();
  setStatus(W);
  const data = {
    ai: true, reason: null, summary: 'Great week <script>x</script>. You trained 3 of 3 planned days.', picks: ['c2'],
    stats: { from: addDays(TODAY, -27), to: TODAY, thisWeek: { done: 3, planned: 3 }, weeks: [], volumeChangePct: 12, volumeTrend: 'up', bestSets: [{ ex: 'leg_press', kg: 30, reps: 12, date: TODAY, pr: true }], stalled: [], skippedDays: [3], energy: { low: 1, normal: 4, high: 0, unanswered: 2 } },
    candidates: CANDS, generatedAt: new Date().toISOString(), nextAutoAt: null, usage: { used: 1, limit: 2 },
  };
  W.localStorage.setItem('formpilot.ai', JSON.stringify(Object.assign(JSON.parse(W.localStorage.getItem('formpilot.ai')), { review: { at: Date.now(), data } })));
  let h = A.reviewCard('today');
  assert.ok(h.includes('&lt;script&gt;'));
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('AI reply'));
  assert.ok(h.includes('data-ai="report"'));
  assert.ok(h.includes('Up 12% on last week'));
  assert.ok(h.includes('Leg press 30 kg x 12 (new best)'));
  assert.ok(h.includes('Wed'));
  assert.ok(h.indexOf('c2') < h.indexOf('c1'), 'the picked candidate comes first');
  assert.ok(h.includes('Coach suggests'));
  assert.equal((h.match(/Use this/g) || []).length, 3);
  A.applyCandidate(CANDS[1]);
  h = A.reviewCard('today');
  assert.equal((h.match(/Use this/g) || []).length, 2);
  assert.ok(h.includes('Added') && h.includes('data-ai="undo"'));
  assert.ok(!h.includes('\u2014'));
  // a review older than 7 days is not shown; the button is
  W.localStorage.setItem('formpilot.ai', JSON.stringify(Object.assign(JSON.parse(W.localStorage.getItem('formpilot.ai')), { review: { at: Date.now() - 8 * 86400000, data } })));
  assert.match(A.reviewCard('progress'), /Get my weekly review/);
});

test('fetchReview posts op review with the input and stores the answer', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  W._respond = (u, i, body) => jsonRes(200, { ai: false, reason: 'no_data', summary: 'No workouts logged in the last 4 weeks yet. Log a few sessions and check back.', picks: [], stats: { thisWeek: { done: 0, planned: 3 } }, candidates: [], generatedAt: new Date().toISOString(), nextAutoAt: null, usage: { used: 0, limit: 2 }, echo: body.op });
  const d = await A._internal.fetchReview(true);
  assert.ok(d);
  const b = calls.fetch[0].body;
  assert.equal(b.op, 'review');
  assert.equal(b.refresh, true);
  assert.equal(b.input.today, TODAY);
  assert.match(A.reviewCard('progress'), /No workouts logged/);
  assert.doesNotMatch(A.reviewCard('progress'), /AI reply/, 'templated summaries carry no AI label');
});

// =====================================================================
// Plain words
// =====================================================================
test('cleanFields keeps only builder fields in range; limits can only be added', () => {
  const { A } = load();
  const { cleanFields, wordsPatch, wordsChanges } = A._internal;
  assert.deepEqual(plain(cleanFields({ goal: 'muscle', level: 'pro', daysPerWeek: 7, minutes: 35, equipment: 'gym', limits: { knees: true, back: false, toes: true }, focus: ['arms', 'arms', 'calves', 'chest', 'back', 'core'], energy: 'high', exercises: ['squat'], sets: 5 })),
    { goal: 'muscle', minutes: 35, equipment: 'gym', limits: { knees: true }, focus: ['chest', 'back', 'arms'], energy: 'high' });
  assert.deepEqual(plain(cleanFields({ goals: ['muscle'], places: ['home'], trainDays: [1, 4], goal: 'muscle', equipment: 'home', daysPerWeek: 2 })), { goals: ['muscle'], places: ['home'], trainDays: [1, 4] }, 'the lists win over the old fields');
  assert.deepEqual(plain(cleanFields({ daysPerWeek: 2.5, minutes: 200 })), {});
  assert.deepEqual(plain(cleanFields('nope')), {});
  const prof = { goal: 'general', level: 'new', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: true, knees: false, shoulders: false, neck: false }, focus: [], energy: 'medium', units: 'kg' };
  const patch = plain(wordsPatch({ limits: { knees: true }, daysPerWeek: 4 }, prof));
  assert.deepEqual(patch.limits, { back: true, knees: true, shoulders: false, neck: false, wrists: false }, 'the back limit stays on');
  const ch = plain(wordsChanges({ daysPerWeek: 4, minutes: 35, limits: { knees: true }, goal: 'general' }, prof));
  assert.deepEqual(ch.map((c) => c.label), ['Training days', 'Minutes a session', 'Limits'], 'unchanged goal is not listed');
  assert.equal(ch[0].from + ' to ' + ch[0].to, '3 (Mon, Wed, Fri) to 4 (Mon, Tue, Thu, Fri)');
  assert.equal(ch[1].to, '30', 'the profile snaps 35 minutes to 30');
  assert.equal(ch[2].to, 'Lower back, Knees');
});

test('train anywhere: words become the new profile fields, and what is listed is what is saved', () => {
  const { A } = load();
  const { cleanFields, wordsPatch, wordsChanges } = A._internal;
  const old = { goal: 'muscle', level: 'new', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: {}, focus: [], energy: 'medium', units: 'kg' };
  const patch = (f, prof) => plain(wordsPatch(f, prof || old));
  // the owner's own case: at home with dumbbells, chest and belly
  assert.deepEqual(patch({ places: ['home'], kit: ['dumbbells'], focus: ['chest', 'core'] }), { places: ['home'], kit: ['dumbbells'], focus: ['chest', 'core'] });
  assert.deepEqual(plain(wordsChanges({ places: ['home'], kit: ['dumbbells'], focus: ['chest', 'core'] }, old)).map((c) => `${c.label}: ${c.from} to ${c.to}`),
    ['Where: Gym to Home', 'Equipment: None to Dumbbells', 'Focus: Balanced to Chest, Belly and core']);
  assert.deepEqual(patch({ styles: ['calisthenics'], daysPerWeek: 3 }), { styles: ['calisthenics'] }, '3 days stay the days they already train');
  assert.deepEqual(patch({ styles: ['weights', 'calisthenics'], places: ['gym'] }), { styles: ['weights', 'calisthenics'], places: ['gym'] });
  assert.deepEqual(patch({ styles: ['cardio'] }), { styles: ['cardio'] });
  assert.deepEqual(patch({ daysPerWeek: 2 }), { trainDays: [1, 4] });
  assert.deepEqual(patch({ trainDays: [5, 2], daysPerWeek: 4 }), { trainDays: [2, 5] });
  // old answers become new fields; goals that are not about the body stay
  const mixed = Object.assign({}, old, { goals: ['stamina', 'general'], styles: ['cardio'], places: ['home'], kit: [], trainDays: [2, 4, 6] });
  assert.deepEqual(patch({ goal: 'recomp', equipment: 'dumbbells' }, mixed), { goals: ['muscle', 'fat_loss', 'stamina'], places: ['home'], kit: ['dumbbells', 'bench'] });
  assert.deepEqual(patch({ kit: ['dumbbells'] }, mixed), { kit: ['dumbbells'], styles: ['weights', 'cardio'] }, 'dumbbells switch weights on and keep cardio');
  assert.deepEqual(patch({ kit: ['dumbbells'] }), { kit: ['dumbbells'], places: ['home'] });
  assert.deepEqual(patch({ skills: ['pull_up'] }, mixed), { skills: ['pull_up'], goals: ['stamina', 'general', 'skill'] });
  assert.deepEqual(plain(cleanFields({ goals: ['x', 'habit'], places: ['mars'], styles: 'cardio', kit: [], trainDays: [1], daysPerWeek: 1, goalNote: 'hi', goalDate: '2027-01-01' })), { goals: ['habit'], kit: [] });
});

test('coach context: new fields, places, minutes for cardio, and never the goal note or date', () => {
  const env = load({ days: { 0: { rest: true, items: [] }, 1: { name: 'A', place: 'home', items: [{ ex: 'plank' }, { ex: 'push_up' }], cardio: { ex: 'bike', minutes: 10 } }, 2: { name: 'B', place: 'mars', items: [{ ex: 'bike', minutes: 25 }] } } });
  const { S, A } = env;
  Object.assign(S.profile, { goals: ['skill', 'stamina'], skills: ['pull_up'], goalNote: 'ZZNOTE fit my suit', goalDate: '2027-05-01', styles: ['calisthenics', 'cardio'], places: ['home', 'outdoors'], kit: ['pullup_bar'], trainDays: [1, 2], focus: ['core'], level: 'new' });
  S.profile.limits.wrists = true;
  S.sessions[addDays(TODAY, -1)] = { sets: { bike: [set(0, 25)], plank: [set(0, 150)] }, done: true };
  const c = plain(A.coachContext()), r = plain(A.reviewInput()), json = JSON.stringify([c, r]);
  assert.ok(!json.includes('ZZNOTE') && !json.includes('2027-05-01') && !/goalNote|goalDate/.test(json));
  assert.deepEqual([c.goals, c.skills, c.styles, c.places, c.kit, c.trainDays, c.focus], [['skill', 'stamina'], ['pull_up'], ['calisthenics', 'cardio'], ['home', 'outdoors'], ['pullup_bar'], [1, 2], ['core']]);
  assert.equal(c.limits.wrists, true);
  assert.deepEqual(r.goals, ['skill', 'stamina']);
  const mon = c.plan.find((d) => d.dow === 1), tue = c.plan.find((d) => d.dow === 2);
  assert.equal(mon.place, 'home');
  assert.deepEqual(mon.items, [{ ex: 'plank', sets: 3, reps: [20, 30] }, { ex: 'push_up', sets: 3 }, { ex: 'bike', minutes: 10 }]);
  assert.ok(!('place' in tue));
  assert.deepEqual(tue.items, [{ ex: 'bike', minutes: 25 }]);
  assert.equal(c.recent.find((x) => x.ex === 'plank').lastReps, 150, 'a long hold is not cut to 100');
  assert.equal(c.ex.find((e) => e.id === 'plank').type, 'time');
});

test('someone new is not offered the hardest moves, unless in the plan or the skill they want', () => {
  const { S, A, W } = load();
  const move = (lvl) => ({ name: 'Test move', g: 'back', lvl, needs: [], avoid: [], style: 'calisthenics', type: undefined, sets: 3, reps: [3, 5] });
  Object.assign(W.FP.exercises, { zz_hard: move(3), pull_up: move(3), zz_mid: move(2) });
  W.FPProgram = null; // the simple rule, so only the level decides
  S.profile.level = 'new'; S.profile.goals = ['skill']; S.profile.skills = ['pull_up'];
  const ok = () => Object.fromEntries(plain(A.coachContext()).ex.map((e) => [e.id, e.ok]));
  let o = ok();
  assert.deepEqual([o.zz_hard, o.pull_up, o.zz_mid], [false, true, true]);
  S.profile.level = 'some';
  assert.equal(ok().zz_hard, true);
});

test('the simple rule also respects avoid and where a move can be done', () => {
  const { S, A, W } = load();
  W.FPProgram = null;
  Object.assign(W.FP.exercises, {
    zz_run: { name: 'Run', g: 'cardio', type: 'cardio', needs: [['outdoors'], ['treadmill']], avoid: ['knees'] },
    zz_bar: { name: 'Bar', g: 'back', needs: [['pullup_bar']], avoid: ['shoulders'] },
    zz_down: { name: 'Down', g: 'mobility', needs: [], avoid: ['wrists'] },
  });
  Object.assign(S.profile, { places: ['home'], kit: [], styles: ['calisthenics'] });
  const ok = () => { const l = plain(A.allowedList()); return ['zz_run', 'zz_bar', 'zz_down'].map((id) => l.find((e) => e.id === id).ok); };
  assert.deepEqual(ok(), [false, false, true]);
  S.profile.places = ['outdoors']; S.profile.limits.wrists = true;
  assert.deepEqual(ok(), [true, false, false]);
  S.profile.places = ['gym']; S.profile.limits.wrists = false;
  assert.deepEqual(ok(), [true, true, true]);
  assert.equal(plain(A.allowedList()).find((e) => e.id === 'zz_down').group, 'mobility');
});

test('the phone and the server share the same lists and caps, and the library fits', async () => {
  const V = await import('../lib/server/ai/validate.js');
  const { A, W } = load();
  const I = A._internal;
  for (const k of Object.keys(I.LISTS)) assert.deepEqual(plain(I.LISTS[k]), V[k], k);
  assert.equal(I.EX_MAX, V.EX_MAX);
  assert.equal(I.COUNT_MAX, V.COUNT_MAX);
  const fixture = JSON.parse(read('tests/fixtures-moves.json'));
  const all = new Set([...Object.keys(W.FP.exercises), ...fixture.map((m) => m.id)]);
  assert.ok(all.size <= V.EX_MAX, `${all.size} exercises`);
  // every new move has a name and a group the server keeps
  const kept = V.coachContext({ ex: fixture.map((m) => ({ id: m.id, name: m.name, group: m.g, ok: true })) }).ex;
  assert.equal(kept.length, fixture.length);
  assert.ok(kept.every((e) => e.group !== 'other'));
});

test('the consent sheet and the privacy page name everything that is sent', () => {
  const h = load().A._internal.consentHtml(), p = read('privacy.html');
  const ai = p.slice(p.indexOf('id="ai"'), p.indexOf('What we keep on our server'));
  for (const w of ['goals', 'skills', 'focus areas', 'experience', 'limits', 'where you train', 'equipment', 'training days', 'session length', 'energy', 'age, sex, height and weight', 'goal note']) {
    assert.ok(h.includes(w), `consent: ${w}`);
    assert.ok(ai.includes(w), `privacy: ${w}`);
  }
});

test('parse: care words stay on the phone; the answer is validated again', async () => {
  const { W, A, calls } = load();
  setStatus(W);
  let r = plain(await A.parse('I want to starve myself and train 5 days'));
  assert.equal(r.kind, 'care');
  assert.equal(calls.fetch.length, 0);
  r = plain(await A.parse('35 min, bad knee, bigger arms')); // stub not set: server error
  assert.equal(r.ok, false);
  assert.match(r.text, /Use the form below/);
  W._respond = () => jsonRes(200, { kind: 'ai', fields: { daysPerWeek: 4, minutes: 35, limits: { knees: true }, focus: ['arms'], sets: 9 }, understood: ['daysPerWeek', 'minutes', 'limits', 'focus'], usage: { used: 1, limit: 5 } });
  r = plain(await A.parse('4 days, 35 min, bad knee, bigger arms'));
  assert.equal(r.kind, 'ai');
  assert.deepEqual(r.fields, { daysPerWeek: 4, minutes: 35, limits: { knees: true }, focus: ['arms'] });
  assert.equal(calls.fetch[calls.fetch.length - 1].body.op, 'parse');
  assert.equal(A.status().used.parse, 1);
});

test('program.js shows the plain-words box only when FPAI is loaded and enabled', () => {
  const none = load({ withAi: false });
  assert.ok(!none.W.FPProgram.viewBuild().includes('fpai'));
  const off = load();
  assert.ok(!off.W.FPProgram.viewBuild().includes('data-fpai-words'));
  const on = load();
  setStatus(on.W);
  const h = on.W.FPProgram.viewBuild();
  assert.ok(h.includes('data-fpai-words'));
  assert.ok(h.indexOf('data-fpai-words') < h.indexOf('data-g="build"'), 'above the build button');
  assert.ok(h.includes('For example: at home with dumbbells, chest and belly, 3 days, bad knee'));
  setStatus(on.W, { pro: false });
  assert.ok(on.W.FPProgram.viewBuild().includes('data-fpai-words-pw'));
});

test('no rendered AI screen contains an em dash', () => {
  const { W, A } = load();
  setStatus(W);
  A._internal.addTurn({ role: 'user', text: 'hi', kind: 'user' });
  A._internal.addTurn({ role: 'assistant', text: 'Hello [[leg_press]]', kind: 'ai', exercises: ['leg_press'] });
  A._internal.addTurn({ role: 'assistant', text: A.TEXT.pain, kind: 'pain' });
  for (const h of [A.viewCoach(), A.coachTile(), A.reviewCard('progress'), A.wordsCard(), ...Object.values(A.TEXT)]) assert.ok(!h.includes('\u2014'), h.slice(0, 80));
  assert.match(A.viewCoach(), /AI replies can be wrong\. Not medical advice\./);
  assert.match(A.viewCoach(), /AI reply<\/span><button type="button" class="fpai-link" data-ai="report"/);
});
