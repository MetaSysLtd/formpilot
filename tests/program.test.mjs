// Tests for the program generator (program.js) and how its output loads in the plan builder (plans.js).
// The browser IIFEs are loaded with node:vm in one context: data.js first so window.FP exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

function load() {
  const S = { plans: { active: 'tpl:back_friendly_6', custom: {}, _u: 0 }, sessions: {} };
  const window = {
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '#/program' },
    document: { getElementById: () => null },
    FPApp: { S: () => S, save() {}, route() {}, toast() {} },
    FPAccount: { isPro: () => false },
  };
  window.window = window;
  const ctx = { window, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  for (const f of ['data.js', 'moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js', 'templates.js', 'plans.js', 'program.js']) vm.runInContext(read(f), ctx, { filename: f });
  return window;
}
const W = load();
const FP = W.FP, X = FP.exercises, G = W.FPProgram, PL = W.FPPlans;

const GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core'];
const GOALS = ['muscle', 'fat_loss', 'recomp', 'strength', 'general'];
const LEVELS = ['new', 'returning', 'some'];
const DAYS = [3, 4, 5, 6];
const EQUIP = ['gym', 'dumbbells', 'home'];
const MINUTES = [30, 45, 60, 75];
const LIMIT_SETS = [{}, { back: true }, { knees: true }, { shoulders: true }, { neck: true }, { back: true, neck: true }];
const FOCUS_SETS = [['glutes', 'arms'], ['chest'], ['back', 'shoulders', 'core'], ['legs']];
const KNEE_BLOCK = ['goblet_squat', 'split_squat', 'walking_lunge'];
const SHOULDER_BLOCK = ['db_shoulder_press', 'overhead_triceps_ext', 'incline_db_press', 'db_bench_press', 'cable_crossover', 'lat_pulldown', 'side_plank'];
const NECK_BLOCK = ['db_shoulder_press', 'farmers_walk'];
const CAUTION = { back: /lumbar alert/i, knees: /knee pain/i, shoulders: /shoulder pain/i, neck: /neck pain/i };
const EM = /—/;

const groupOf = (id) => G.tagOf(id).g;
const training = (days) => [1, 2, 3, 4, 5, 6, 0].filter((k) => !days[k].rest);
function equipFine(id, equipment) {
  if (equipment === 'gym') return true;
  // newer moves say what they need: at home with old answers that is dumbbells (and a bench) or nothing
  const have = equipment === 'dumbbells' ? ['dumbbells', 'bench'] : ['dumbbells'];
  if (Array.isArray(X[id].needs)) return !X[id].needs.length || X[id].needs.some((alt) => alt.every((k) => have.includes(k)));
  const q = PL.equipOf(id);
  if (equipment === 'dumbbells') return q === 'dumbbells' || q === 'bodyweight';
  return q === 'bodyweight' || (q === 'dumbbells' && !/bench/i.test(X[id].equip || ''));
}
function weeklySets(r, g) {
  let n = 0;
  training(r.days).forEach((k) => r.days[k].items.forEach((it) => { if (groupOf(it.ex) === g) n += it.sets || X[it.ex].sets || 3; }));
  return n;
}
function profiles() {
  const out = [];
  let i = 0;
  for (const goal of GOALS) for (const level of LEVELS) for (const daysPerWeek of DAYS) for (const equipment of EQUIP) for (const limits of LIMIT_SETS) for (const withFocus of [false, true]) {
    out.push({ goal, level, daysPerWeek, equipment, limits, minutes: MINUTES[i % 4], focus: withFocus ? FOCUS_SETS[i % FOCUS_SETS.length] : [], energy: i % 7 === 0 ? 'low' : 'medium' });
    i++;
  }
  return out;
}
const ALL = profiles();
const results = ALL.map((p) => ({ p, r: G.generate(p) }));
const label = (p) => JSON.stringify(p);

test('matrix covers every goal, level, day count, equipment and limit set', () => {
  assert.equal(ALL.length, GOALS.length * LEVELS.length * DAYS.length * EQUIP.length * LIMIT_SETS.length * 2);
});

test('shape: training day count, valid ids, rest day shape, no duplicates, 3 to 12 items', () => {
  for (const { p, r } of results) {
    const t = training(r.days);
    assert.equal(t.length, p.daysPerWeek, label(p));
    assert.equal(r.meta.daysPerWeek, p.daysPerWeek);
    for (let d = 0; d < 7; d++) {
      const D = r.days[d];
      if (D.rest) {
        assert.deepEqual(Object.keys(D).sort(), ['cool', 'focus', 'items', 'name', 'note', 'rest']);
        assert.equal(D.name, 'Rest'); assert.equal(D.items.length, 0);
        assert.equal(D.cool, d === 0 ? 'sunday' : 'light');
        continue;
      }
      assert.ok(FP.warmups[D.warm], `warm ${D.warm}`);
      assert.ok(FP.cooldowns[D.cool], `cool ${D.cool}`);
      assert.ok(D.items.length >= 3 && D.items.length <= 12, `${label(p)} day ${d} has ${D.items.length} items`);
      const ids = D.items.map((it) => it.ex);
      assert.equal(new Set(ids).size, ids.length, `duplicate in ${label(p)} day ${d}`);
      ids.forEach((id) => assert.ok(X[id], `unknown ${id}`));
      if (D.cardio) { assert.ok(X[D.cardio.ex] && X[D.cardio.ex].type === 'cardio'); assert.ok(D.cardio.minutes >= 5); }
      D.items.forEach((it) => assert.notEqual(X[it.ex].type, 'cardio', 'cardio lives in day.cardio'));
    }
  }
});

test('safety: every limit, equipment, ifAvailable, cautions and at most 2 lower-back moves a day', () => {
  for (const { p, r } of results) {
    for (const k of training(r.days)) {
      const D = r.days[k];
      const all = D.items.map((it) => it.ex).concat(D.cardio ? [D.cardio.ex] : []);
      for (const id of all) {
        const ex = X[id];
        assert.ok(G.allowed(id, p).ok, `${id} not allowed for ${label(p)}`);
        assert.ok(!ex.ifAvailable, id);
        if (p.limits.back) assert.ok(!ex.lumbar, `lumbar ${id} with back limit`);
        if (p.limits.knees) assert.ok(!KNEE_BLOCK.includes(id), `${id} with knee limit`);
        if (p.limits.shoulders) assert.ok(!SHOULDER_BLOCK.includes(id), `${id} with shoulder limit`);
        if (p.limits.neck) assert.ok(!NECK_BLOCK.includes(id), `${id} with neck limit`);
        for (const lim of Object.keys(CAUTION)) {
          if (p.limits[lim]) assert.ok(!(ex.cautions || []).some((c) => CAUTION[lim].test(c.t)), `${id} caution conflicts with ${lim}`);
        }
        for (const lim of Object.keys(p.limits)) assert.ok(!(ex.avoid || []).includes(lim), `${id} is marked avoid ${lim}`);
        assert.ok(equipFine(id, p.equipment), `${id} with ${p.equipment}`);
      }
      assert.ok(all.filter((id) => X[id].lumbar).length <= 2, `lumbar count ${label(p)} day ${k}`);
      if (p.limits.shoulders && D.items.some((it) => it.ex === 'push_up')) {
        const other = Object.keys(X).some((id) => id !== 'push_up' && G.tagOf(id).g === 'chest' && G.allowed(id, p).ok);
        assert.ok(!other, 'push-ups with a shoulder limit only when no other chest move is left');
        assert.ok(r.warnings.some((w) => /push-ups/i.test(w)), 'push-up warning');
      }
    }
  }
});

test('allowed() explains why a move is removed', () => {
  assert.deepEqual(plain(G.allowed('leg_press', { limits: { back: true } })), { ok: false, reason: 'limit_back' });
  assert.deepEqual(plain(G.allowed('goblet_squat', { limits: { knees: true } })), { ok: false, reason: 'limit_knees' });
  assert.equal(G.allowed('db_shoulder_press', { limits: { neck: true } }).reason, 'limit_neck');
  assert.equal(G.allowed('cable_hip_abduction', {}).reason, 'if_available');
  assert.equal(G.allowed('bike', { equipment: 'home' }).reason, 'no_cardio_machine');
  assert.equal(G.allowed('chest_press_machine', { equipment: 'dumbbells' }).reason, 'equipment');
  assert.equal(G.allowed('db_bench_press', { equipment: 'home' }).ok, false, 'needs a bench');
  assert.equal(G.allowed('db_bench_press', { equipment: 'dumbbells' }).ok, true, 'bench allowed with dumbbells');
  assert.equal(G.allowed('push_up', { limits: { shoulders: true } }).reason, 'last_resort');
  assert.equal(G.allowed('nope', {}).ok, false);
});

const reservedCardio = (p) => (p.goal === 'fat_loss' ? (p.minutes <= 30 ? 10 : 15) : p.goal === 'recomp' || p.goal === 'general' ? 10 : 0);

test('every training day fits the session minutes, or a warning says how long it takes', () => {
  for (const { p, r } of results) {
    const longest = Math.max(...training(r.days).map((k) => r.days[k].mins));
    for (const k of training(r.days)) {
      const D = r.days[k];
      const est = PL.estimateMinutes(D);
      assert.equal(G.estimateMinutes(D), est, 'same formula as the plan builder');
      assert.equal(D.mins, est);
      // cardio keeps its reserved minutes (5 may be traded for a focus move, never below 10); sessions of up to
      // 30 minutes may drop to 5, because a session now has to fit the minutes the person has
      if (D.cardio) assert.ok(D.cardio.minutes >= (p.minutes <= 30 ? 5 : Math.min(10, reservedCardio(p))), `${label(p)} day ${k}: cardio cut to ${D.cardio.minutes}`);
      if (est > p.minutes) {
        // at most 5 over (a 3-move minimum), and never silently
        assert.ok(est <= p.minutes + 5, `${label(p)} day ${k}: ${est} min`);
        assert.ok(r.warnings.some((w) => w.includes(`about ${longest} minutes`)), `no time warning for ${label(p)}`);
      }
    }
  }
  // every session length, for a few profiles
  for (const minutes of MINUTES) for (const goal of GOALS) for (const daysPerWeek of DAYS) {
    const p = { goal, level: 'some', daysPerWeek, minutes, equipment: 'gym', limits: {}, focus: ['glutes', 'arms', 'chest'] };
    const r = G.generate(p);
    training(r.days).forEach((k) => assert.ok(PL.estimateMinutes(r.days[k]) <= minutes, label(p)));
  }
});

test('every training day has a main move, pull days pull, and full-body days train upper and lower body', () => {
  for (const { p, r } of results) {
    const backPool = Object.keys(X).some((id) => G.tagOf(id).g === 'back' && G.allowed(id, p).ok);
    for (const k of training(r.days)) {
      const D = r.days[k];
      assert.ok(D.items.some((it) => !it.acc), `${label(p)} day ${k}: every move is "extra"`);
      if (/^Pull/.test(D.name)) assert.ok(D.items.some((it) => groupOf(it.ex) === 'back'), `${label(p)}: pull day without back work`);
      if (!backPool) assert.ok(!/^(Push|Pull)/.test(D.name), `${label(p)}: push/pull split without back moves`);
      if (/^Full body/.test(D.name)) {
        const gs = D.items.map((it) => groupOf(it.ex));
        assert.ok(gs.some((g) => ['legs', 'glutes'].includes(g)), `${label(p)} day ${k}: full body without lower body`);
        const upperPool = Object.keys(X).some((id) => ['chest', 'back', 'shoulders'].includes(G.tagOf(id).g) && G.allowed(id, p).ok);
        if (upperPool) assert.ok(gs.some((g) => ['chest', 'back', 'shoulders'].includes(g)), `${label(p)} day ${k}: full body without upper body`);
      }
    }
    // two days with the same name are the same workout
    const byName = {};
    training(r.days).forEach((k) => {
      const ids = r.days[k].items.map((it) => it.ex).join(',');
      if (byName[r.days[k].name] !== undefined) assert.equal(ids, byName[r.days[k].name], `${label(p)}: two different "${r.days[k].name}" days`);
      byName[r.days[k].name] = ids;
    });
  }
});

test('a main move added for weekly coverage is not marked extra', () => {
  const r = G.generate({ goal: 'fat_loss', level: 'new', daysPerWeek: 3, minutes: 30, equipment: 'gym', limits: {} });
  for (const k of training(r.days)) {
    for (const it of r.days[k].items) if (it.ex === 'db_shoulder_press') assert.ok(!it.acc, 'shoulder press is a main move');
  }
});

test('free minutes are used: with a full gym and no limits every day reaches most of the session', () => {
  for (const { p, r } of results) {
    if (p.equipment !== 'gym' || Object.keys(p.limits).length) continue;
    for (const k of training(r.days)) assert.ok(r.days[k].mins >= p.minutes * 0.75, `${label(p)} day ${k}: ${r.days[k].mins} of ${p.minutes} min`);
  }
  // dumbbells: never "half the asked-for time" when no limit shrinks the pool
  const p = { goal: 'muscle', level: 'some', daysPerWeek: 5, minutes: 60, equipment: 'dumbbells', limits: {} };
  const r = G.generate(p);
  for (const k of training(r.days)) assert.ok(r.days[k].mins >= 45, `${k}: ${r.days[k].mins}`);
});

test('the easing-in line only shows while the app is in weeks 1 and 2', () => {
  const p = { goal: 'muscle', level: 'new', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: {} };
  assert.ok(G.generate(p).why.some((w) => /first 2 weeks/.test(w)));
  assert.ok(G.generate(p, { week: 2 }).why.some((w) => /first 2 weeks/.test(w)));
  assert.ok(!G.generate(p, { week: 6 }).why.some((w) => /2 sets/.test(w)));
});

test('new and returning lifters: never more than 3 sets, never fewer than 8 reps', () => {
  for (const { p, r } of results) {
    if (p.level === 'some') continue;
    for (const k of training(r.days)) for (const it of r.days[k].items) {
      assert.ok((it.sets || X[it.ex].sets) <= 3, `${it.ex} ${it.sets} sets for ${label(p)}`);
      // bodyweight moves keep the range written for them (a leg curl walkout is 5 to 8); weights stay at 8 or more
      if (it.reps && (X[it.ex].style || 'weights') === 'weights') assert.ok(it.reps[0] >= 8, `${it.ex} reps ${it.reps} for ${label(p)}`);
    }
  }
});

test('fixed, timed, per-side, amrap and capped moves keep their own rules; accessories are flagged', () => {
  const seen = {};
  for (const { r } of results) for (const k of training(r.days)) for (const it of r.days[k].items) {
    const ex = X[it.ex];
    seen[it.ex] = 1;
    if (ex.fixedSets) { assert.equal(it.sets, ex.sets); assert.deepEqual(plain(it.reps), plain(ex.reps)); }
    else if (ex.amrap) assert.equal(it.reps, undefined);
    // one-side moves with a weight follow the goal's reps like every other weight; body-weight ones keep their own range
    else if (ex.type === 'time' || (ex.type === 'perSide' && ex.style === 'calisthenics')) assert.deepEqual(plain(it.reps), plain(ex.reps), it.ex);
    if (ex.cap && !ex.fixedSets) assert.ok(it.reps[0] >= 10, `${it.ex} capped move under 10 reps`);
    if ('acc' in it) assert.equal(it.acc, true);
  }
  assert.ok(seen.calf_raise && seen.push_up && seen.plank && seen.leg_press, 'the matrix uses the special moves');
});

test('weekly coverage: every muscle group with an allowed move is trained, or a warning names it', () => {
  let timeWarnings = 0;
  for (const { p, r } of results) {
    for (const g of GROUPS) {
      const inPool = Object.keys(X).some((id) => G.tagOf(id).g === g && G.allowed(id, p).ok);
      const covered = training(r.days).some((k) => r.days[k].items.some((it) => groupOf(it.ex) === g));
      const warned = r.warnings.some((w) => w.toLowerCase().includes(g));
      if (!inPool) assert.ok(!covered && warned, `${g} has no allowed move but no warning: ${label(p)}`);
      else {
        assert.ok(covered || warned, `${g} missing without a warning: ${label(p)}`);
        if (!covered) timeWarnings++;
      }
    }
  }
  // leaving a group out for lack of time should be rare (only very short sessions)
  assert.ok(timeWarnings <= results.length * 0.02, `${timeWarnings} groups left out for time`);
  // with 45 minutes or more nothing in the pool is ever left out
  for (const { p, r } of results) {
    if (p.minutes < 45) continue;
    for (const g of GROUPS) {
      const inPool = Object.keys(X).some((id) => G.tagOf(id).g === g && G.allowed(id, p).ok);
      if (inPool) assert.ok(training(r.days).some((k) => r.days[k].items.some((it) => groupOf(it.ex) === g)), `${g}: ${label(p)}`);
    }
  }
});

test('focus areas get more weekly sets than the same profile without focus', () => {
  let checked = 0, raised = 0;
  const flat = [];
  let i = 0;
  for (const goal of GOALS) for (const level of LEVELS) for (const daysPerWeek of DAYS) for (const equipment of EQUIP) for (const limits of LIMIT_SETS) {
    // every combination, with the session length and half of the groups rotating (keeps the test quick)
    const minutes = [45, 60, 75][i % 3];
    i++;
    for (const g of GROUPS.filter((x, gi) => (gi + i) % 2 === 0 || (equipment === 'gym' && !Object.keys(limits).length))) {
      const base = { goal, level, daysPerWeek, equipment, limits, minutes, focus: [] };
      let pool = Object.keys(X).filter((id) => G.tagOf(id).g === g && G.allowed(id, base).ok);
      // push-ups count only when they are the last chest move left for a shoulder limit
      if (base.limits.shoulders && pool.length > 1) pool = pool.filter((id) => id !== 'push_up');
      if (!pool.length) continue;
      const without = weeklySets(G.generate(base), g);
      const withF = weeklySets(G.generate(Object.assign({}, base, { focus: [g] })), g);
      // a single allowed move already at the beginner cap of 3 sets cannot get more volume safely
      if (pool.length === 1 && level !== 'some') { assert.ok(withF >= without, `${g}: ${withF} vs ${without} for ${label(base)}`); continue; }
      assert.ok(withF >= without, `${g}: ${withF} vs ${without} for ${label(base)}`);
      checked++;
      if (withF > without) raised++;
      else flat.push(`${g} ${label(base)}`);
    }
  }
  assert.ok(checked > 500, `checked ${checked}`);
  // a focus area can stay flat only when the lower-back budget (2 a day) or the beginner set cap leaves no safe room
  assert.ok(raised / checked >= 0.97, `only ${raised} of ${checked} raised: ${flat.slice(0, 5).join(' | ')}`);
  for (const f of flat) assert.ok(!/"equipment":"gym","limits":\{\}/.test(f), `gym without limits must always raise: ${f}`);
});

test('cardio: fat loss in a gym has cardio every training day, muscle and strength have none', () => {
  for (const { p, r } of results) {
    for (const k of training(r.days)) {
      const D = r.days[k];
      if (p.goal === 'fat_loss' && p.equipment === 'gym') assert.ok(D.cardio && D.cardio.minutes >= 5, label(p));
      if (p.goal === 'muscle' || p.goal === 'strength') assert.ok(!D.cardio, label(p));
      if (p.goal === 'fat_loss' && p.equipment !== 'gym') assert.ok((D.cardio && D.cardio.minutes >= 5) || /walk/.test(D.note || ''), 'cardio that needs no machine, or a walk note, away from the gym');
      if (D.cardio && p.equipment !== 'gym') assert.ok(Array.isArray(X[D.cardio.ex].needs) && !X[D.cardio.ex].needs.length, `${D.cardio.ex} away from the gym`);
      if (D.cardio && D.cardio.ex === 'rowing_machine') assert.ok(p.level === 'some' && !p.limits.back);
    }
    if (p.goal === 'fat_loss') assert.ok([0, 1, 2, 3, 4, 5, 6].filter((d) => r.days[d].rest).every((d) => /walk/.test(r.days[d].note)), 'fat-loss rest days get the walk note');
  }
});

test('deterministic, variants differ, days load in the plan builder unchanged, why and copy rules', () => {
  for (const { p, r } of results) {
    assert.deepEqual(plain(G.generate(p)), plain(r), 'same input, same output');
    for (let d = 0; d < 7; d++) {
      const cleaned = plain(PL.cleanDay(r.days[d], d));
      const orig = plain(r.days[d]);
      delete cleaned.mins; delete orig.mins;
      assert.deepEqual(cleaned, orig, `${label(p)} day ${d} changes in cleanDay`);
    }
    assert.ok(r.why.length >= 3 && r.why.length <= 8, `why has ${r.why.length} lines`);
    const text = [r.name, ...r.why, ...r.warnings, ...Object.values(r.days).flatMap((D) => [D.name, D.focus, D.note || '', (D.cardio && D.cardio.note) || ''])];
    text.forEach((t) => assert.ok(!EM.test(t), `em dash in "${t}"`));
    assert.ok(Object.values(r.days).every((D) => D.name.length <= 30 && D.focus.length <= 40));
    assert.ok(r.name.length <= 40, r.name);
    if (p.focus.length) assert.match(r.name, /^(Chest|Glutes|Arms|Back|Shoulders|Legs|Belly)[a-z, ]*, [3-6] days$/); // named after the focus
    else assert.match(r.name, /^(Build muscle|Lose fat|Lose fat and build muscle|Get stronger|General fitness)( at home)?, [3-6] days$/);
    if (p.equipment === 'gym') {
      const v1 = G.generate(p, { variant: 1 });
      const ids = (x) => JSON.stringify(training(x.days).map((k) => x.days[k].items.map((it) => it.ex)));
      assert.notEqual(ids(v1), ids(r), `variant 1 changes nothing for ${label(p)}`);
      assert.equal(v1.meta.variant, 1);
    }
  }
});

test('the daysPerWeek override makes the free 4-day version', () => {
  const p = { goal: 'muscle', level: 'some', daysPerWeek: 6, minutes: 60, equipment: 'gym', limits: {} };
  const r = G.generate(p, { daysPerWeek: 4 });
  assert.equal(training(r.days).length, 4);
  assert.deepEqual(training(r.days), [1, 2, 4, 5]);
  assert.equal(r.name, 'Build muscle, 4 days');
  assert.equal(r.meta.daysPerWeek, 4);
});

test('splits use the agreed weekdays and day names', () => {
  const base = { goal: 'muscle', level: 'new', minutes: 60, equipment: 'gym', limits: {} };
  const names = (n) => { const r = G.generate(Object.assign({ daysPerWeek: n }, base)); return training(r.days).map((k) => `${k}:${r.days[k].name}`); };
  assert.deepEqual(names(3).map((x) => x.replace(/ [AC]$/, '')), ['1:Full body', '3:Full body B', '5:Full body']);
  assert.equal(names(3)[0], '1:Full body A');
  assert.deepEqual(names(4), ['1:Upper body A', '2:Legs and glutes A', '4:Upper body B', '5:Legs and glutes B']);
  assert.deepEqual(names(5), ['1:Push', '2:Pull', '3:Legs', '5:Upper body', '6:Legs and glutes']);
  assert.deepEqual(names(6), ['1:Push A', '2:Pull A', '3:Legs A', '4:Push B', '5:Pull B', '6:Legs B']);
  const w = G.generate(Object.assign({ daysPerWeek: 5 }, base)).warnings;
  assert.ok(w.some((x) => /lot of training when you are new/.test(x)));
});

test('the brother\'s back-friendly 6-day plan is untouched', () => {
  const t = W.FP_TEMPLATES.find((x) => x.id === 'back_friendly_6');
  assert.equal(t.days, FP.days, 'still FP.days by reference');
  assert.ok(!PL.hasAccFlags(FP.days), 'no accessory flags on the original plan');
});
