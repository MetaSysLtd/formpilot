// Tests for the profile data model (profile.js), accessory flags and saving generated plans (plans.js),
// and that the brother's original plan is untouched. Browser IIFEs loaded with node:vm after data.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const DATA_DAYS_JSON = (() => {
  const w = {}; w.window = w; const c = { window: w }; vm.createContext(c); vm.runInContext(read('data.js'), c);
  return JSON.stringify(w.FP.days);
})();

function load(S, { pro = false } = {}) {
  const saves = [];
  const window = {
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '#/profile' },
    document: { getElementById: () => null },
    FPApp: { S: () => S, save: () => saves.push(Date.now()), route() {}, toast() {} },
    FPAccount: { isPro: () => pro },
  };
  window.window = window;
  const ctx = { window, document: window.document, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  for (const f of ['data.js', 'templates.js', 'profile.js', 'plans.js', 'program.js']) vm.runInContext(read(f), ctx, { filename: f });
  return { window, saves };
}
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

test('sanitize: new fields default, clamp and whitelist', () => {
  const { window } = load({});
  const P = window.FPProfile;
  const d = plain(P.sanitize({}));
  assert.deepEqual(
    { age: d.age, sex: d.sex, heightCm: d.heightCm, weightKg: d.weightKg, weightAt: d.weightAt, goalWeightKg: d.goalWeightKg, focus: d.focus, trainTime: d.trainTime, trainAt: d.trainAt, energy: d.energy, goal: d.goal },
    { age: null, sex: null, heightCm: null, weightKg: null, weightAt: null, goalWeightKg: null, focus: [], trainTime: null, trainAt: null, energy: 'medium', goal: 'general' });
  const s = plain(P.sanitize({
    age: 200, sex: 'other', heightCm: 99, weightKg: 512.345, weightAt: '10/12/2026', goalWeightKg: '70.26',
    focus: ['core', 'chest', 'chest', 'neck', 'legs', 'arms'], trainTime: 'night', trainAt: '7pm', energy: 'very', goal: 'muscle', units: 'stone',
  }));
  assert.equal(s.age, 90);
  assert.equal(s.sex, null);
  assert.equal(s.heightCm, 120);
  assert.equal(s.weightKg, 300);
  assert.equal(s.weightAt, null);
  assert.equal(s.goalWeightKg, 70.3);
  assert.deepEqual(s.focus, ['chest', 'arms', 'legs'], 'unique, known, spec order, at most 3');
  assert.equal(s.trainTime, null);
  assert.equal(s.trainAt, null);
  assert.equal(s.energy, 'medium');
  assert.equal(s.goal, 'muscle');
  assert.equal(s.units, 'kg');
  const ok = plain(P.sanitize({ age: '34', sex: 'female', heightCm: 165.44, weightKg: 61.25, weightAt: '2026-12-01', trainTime: 'early', trainAt: '05:45', energy: 'low', goal: 'recomp', units: 'lb' }));
  assert.deepEqual([ok.age, ok.sex, ok.heightCm, ok.weightKg, ok.weightAt, ok.trainTime, ok.trainAt, ok.energy, ok.goal, ok.units], [34, 'female', 165.4, 61.3, '2026-12-01', 'early', '05:45', 'low', 'recomp', 'lb']);
  for (const g of ['muscle', 'fat_loss', 'recomp', 'strength', 'general']) assert.equal(P.sanitize({ goal: g }).goal, g);
  assert.equal(P.sanitize({ age: 5 }).age, 13);
  assert.equal(P.sanitize({ age: '' }).age, null);
  assert.equal(P.sanitize({ trainAt: '24:00' }).trainAt, null);
});

test('an old profile with none of the new fields keeps its edit time and its values', () => {
  const old = { name: 'Bro', units: 'kg', level: 'returning', goal: 'strength', daysPerWeek: 6, minutes: 60, equipment: 'gym', limits: { back: true, knees: false, shoulders: false, neck: true }, _u: 12345 };
  const S = { onboarded: true, profile: plain(old) };
  const { window, saves } = load(S);
  const p = plain(window.FPProfile.get());
  assert.equal(p._u, 12345);
  for (const k of Object.keys(old)) assert.deepEqual(p[k], k === 'limits' ? { ...old.limits, wrists: false } : old[k], k);
  assert.equal(p.energy, 'medium');
  assert.deepEqual(p.focus, []);
  assert.deepEqual(S.profile, old, 'reading does not change the stored profile');
  assert.equal(saves.length, 0);
});

test('existing users without a profile still get the protective legacy profile', () => {
  const S = { onboarded: true, startDate: '2026-06-01', sessions: {}, body: [], log: [], settings: {} };
  const { window } = load(S);
  window.FPProfile.ensureProfileForExisting();
  assert.equal(S.profile.limits.back, true);
  assert.equal(S.profile.daysPerWeek, 6);
  assert.equal(S.plans.active, 'tpl:back_friendly_6');
  assert.equal(S.profile.energy, 'medium');
  assert.equal(S.profile.weightKg, null);
  assert.equal(S.grandfathered, true);
});

test('set({ weightKg }) stamps weightAt; other edits leave it alone', () => {
  const S = { onboarded: true, profile: { _u: 1 } };
  const { window } = load(S);
  const P = window.FPProfile;
  const a = P.set({ weightKg: 80 });
  assert.equal(a.weightKg, 80);
  assert.equal(a.weightAt, today());
  assert.ok(a._u > 1);
  S.profile.weightAt = '2026-01-01';
  const b = P.set({ age: 33 });
  assert.equal(b.weightAt, '2026-01-01', 'unchanged when weight is not edited');
  const c = P.set({ weightKg: 80 });
  assert.equal(c.weightAt, '2026-01-01', 'same weight, same date');
  const d = P.set({ weightKg: 79.5 });
  assert.equal(d.weightAt, today());
  const e = P.set({ weightKg: null });
  assert.equal(e.weightKg, null); assert.equal(e.weightAt, null);
  assert.deepEqual(plain(P.set({ focus: ['legs', 'glutes'] }).focus), ['glutes', 'legs']);
});

test('height helpers: cm and ft/in in, cm or ft/in out', () => {
  const kg = load({ onboarded: true, profile: { units: 'kg' } }).window.FPProfile;
  const lb = load({ onboarded: true, profile: { units: 'lb' } }).window.FPProfile;
  assert.equal(kg.toCm('178'), 178);
  assert.equal(kg.toCm(165.55), 165.6);
  assert.equal(kg.toCm({ ft: 5, in: 10 }), 177.8);
  assert.equal(kg.toCm({ ft: '6', in: '' }), 182.9);
  assert.equal(kg.toCm(300), null);
  assert.equal(kg.toCm({ ft: 2, in: 0 }), null);
  assert.equal(kg.toCm(''), null);
  assert.equal(kg.fmtHeight(178), '178 cm');
  assert.equal(lb.fmtHeight(177.8), '5 ft 10 in');
  assert.equal(lb.fmtHeight(182.9), '6 ft 0 in');
  assert.equal(lb.fmtHeight(null), '');
});

test('exports: goals, focus areas and time slots', () => {
  const P = load({}).window.FPProfile;
  assert.deepEqual(plain(P.GOALS).map((g) => [g.key, g.label]), [['muscle', 'Build muscle'], ['strength', 'Get stronger'], ['fat_loss', 'Lose fat'], ['stamina', 'More stamina'], ['skill', 'Learn a skill'], ['mobility', 'Move freely'], ['posture', 'Better posture'], ['energy', 'More energy'], ['stress', 'Less stress'], ['habit', 'Build a habit'], ['general', 'General fitness']]);
  assert.deepEqual(plain(P.FOCUS).map((f) => f.key).sort(), ['arms', 'back', 'chest', 'core', 'glutes', 'legs', 'shoulders']);
  assert.equal(P.FOCUS.find((f) => f.key === 'core').label, 'Belly and core');
  for (const g of P.GOALS) assert.ok(g.short && g.info, g.key);
  assert.deepEqual(plain(P.STYLES).map((x) => x.key), ['weights', 'calisthenics', 'cardio', 'mobility']);
  assert.deepEqual(plain(P.PLACES).map((x) => x.key), ['home', 'gym', 'outdoors']);
  assert.deepEqual(plain(P.KIT).map((x) => x.key), ['dumbbells', 'bench', 'bands', 'pullup_bar', 'dip_bars', 'bike', 'treadmill', 'rower', 'rope']);
  assert.deepEqual(plain(P.SKILLS).map((x) => x.key), ['push_up', 'pull_up', 'dip', 'one_leg_squat']);
  assert.deepEqual(plain(P.LIMITS).map((x) => x.key), ['back', 'knees', 'shoulders', 'neck', 'wrists']);
  assert.deepEqual(plain(P.TIMES).map((t) => [t.key, t.time]), [['early', '06:00'], ['morning', '08:00'], ['midday', '12:00'], ['afternoon', '15:00'], ['evening', '18:00'], ['late', '20:30']]);
  assert.ok(!/—/.test(read('profile.js')), 'no em dashes in profile.js');
});

test('plans.js cleanItem keeps acc only when strictly true; templates flag accessories on 3 plans only', () => {
  const { window } = load({});
  const PL = window.FPPlans;
  assert.deepEqual(plain(PL.cleanItem({ ex: 'db_curl', sets: 2, acc: true })), { ex: 'db_curl', sets: 2, acc: true });
  assert.deepEqual(plain(PL.cleanItem({ ex: 'db_curl', acc: 'true' })), { ex: 'db_curl' });
  assert.deepEqual(plain(PL.cleanItem({ ex: 'db_curl', acc: 1 })), { ex: 'db_curl' });
  assert.deepEqual(plain(PL.cleanItem({ ex: 'db_curl', acc: false })), { ex: 'db_curl' });
  const day = plain(PL.cleanDay({ name: 'X', items: [{ ex: 'leg_press', sets: 3 }, { ex: 'calf_raise', acc: true }] }, 1));
  assert.deepEqual(day.items, [{ ex: 'leg_press', sets: 3 }, { ex: 'calf_raise', acc: true }]);
  const T = window.FP_TEMPLATES;
  const flagged = T.filter((t) => PL.hasAccFlags(t.days)).map((t) => t.id).sort();
  assert.deepEqual(plain(flagged), ['db_home_3', 'full_body_3', 'upper_lower_4']);
  const ACC_OK = ['db_curl', 'hammer_curl', 'incline_curl', 'triceps_pushdown', 'overhead_triceps_ext', 'db_lateral_raise', 'cable_lateral_raise', 'cable_crossover', 'rear_delt_fly', 'calf_raise', 'cable_hip_abduction'];
  T.forEach((t) => Object.values(t.days).forEach((D) => (D.items || []).forEach((it) => { if (it.acc) assert.ok(ACC_OK.includes(it.ex), `${t.id}: ${it.ex}`); })));
});

test('the back-friendly 6-day plan is FP.days by reference and unchanged', () => {
  const { window } = load({});
  const t = window.FP_TEMPLATES.find((x) => x.id === 'back_friendly_6');
  assert.equal(t.days, window.FP.days);
  assert.equal(JSON.stringify(window.FP.days), DATA_DAYS_JSON);
  assert.equal(window.FPPlans.hasAccFlags(window.FP.days), false);
});

const gen = (window, profile, opts) => window.FPProgram.generate(profile, opts);
test('saveGenerated: free limits (more than 4 days, a second plan) and Pro without limits', () => {
  const S = { onboarded: true, plans: { active: 'tpl:back_friendly_6', firstChoice: 'tpl:back_friendly_6', custom: {}, _u: 0 } };
  const { window, saves } = load(S);
  const PL = window.FPPlans;
  const five = gen(window, { goal: 'muscle', level: 'some', daysPerWeek: 5, minutes: 60, equipment: 'gym' });
  assert.deepEqual(plain(PL.saveGenerated(five)), { ok: false, reason: 'free_days' });
  const four = gen(window, { goal: 'muscle', level: 'some', daysPerWeek: 5, minutes: 60, equipment: 'gym' }, { daysPerWeek: 4 });
  const r = plain(PL.saveGenerated(four));
  assert.equal(r.ok, true);
  assert.match(r.id, /^custom:/);
  assert.equal(r.id, 'custom:' + r.key);
  const stored = S.plans.custom[r.key];
  assert.equal(stored.name, 'Build muscle, 4 days');
  assert.equal(stored.id, r.key);
  assert.deepEqual(plain(stored.gen).v, 1);
  assert.equal(typeof stored.createdAt, 'number');
  assert.ok(S.plans._u > 0, 'plans stamped');
  assert.ok(saves.length >= 1);
  assert.equal(S.plans.active, 'tpl:back_friendly_6', 'never activates');
  // every stored day survives cleanDay and keeps accessory flags
  for (let d = 0; d < 7; d++) assert.deepEqual(plain(PL.cleanDay(stored.days[d], d)), plain(stored.days[d]));
  assert.ok(PL.hasAccFlags(stored.days));
  // free: a second plan is refused
  const three = gen(window, { goal: 'general', daysPerWeek: 3 });
  assert.deepEqual(plain(PL.saveGenerated(three)), { ok: false, reason: 'free_limit' });
  // Pro: no limits
  const pro = load(S, { pro: true }).window.FPPlans;
  assert.equal(pro.saveGenerated(five).ok, true);
  assert.equal(pro.saveGenerated(three).ok, true);
  assert.equal(Object.keys(S.plans.custom).length, 3);
});

test('saveGenerated replaceKey replaces in place and keeps createdAt; the plan opens in the builder', () => {
  const S = { onboarded: true, plans: { active: 'tpl:full_body_3', firstChoice: 'tpl:full_body_3', custom: {
    mine: { id: 'mine', name: 'My plan', createdAt: 1000, _u: 1000, days: { 1: { name: 'A', items: [{ ex: 'leg_press' }] } } },
  }, _u: 5 } };
  const { window } = load(S);
  const PL = window.FPPlans;
  const r = gen(window, { goal: 'strength', level: 'new', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: true } });
  const res = plain(PL.saveGenerated(r, { replaceKey: 'mine' }));
  assert.deepEqual(res, { ok: true, id: 'custom:mine', key: 'mine' });
  assert.equal(Object.keys(S.plans.custom).length, 1);
  assert.equal(S.plans.custom.mine.createdAt, 1000);
  assert.ok(S.plans.custom.mine._u > 1000);
  assert.equal(S.plans.custom.mine.name, 'Get stronger, 3 days');
  // free user can activate it (it is their one plan, 3 days)
  assert.equal(PL.activate('custom:mine'), true);
  assert.equal(S.plans.active, 'custom:mine');
  const days = PL.days();
  assert.equal(PL.trainingDays(days).length, 3);
  assert.ok(days[1].items.every((it) => !window.FP.exercises[it.ex].lumbar), 'back limit respected');
  // a replaceKey that does not exist counts as a new plan (and the free limit applies)
  assert.deepEqual(plain(PL.saveGenerated(r, { replaceKey: 'gone' })), { ok: false, reason: 'free_limit' });
  assert.deepEqual(plain(PL.saveGenerated({ name: 'x', days: {} })), { ok: false, reason: 'invalid' });
});

test('profile: the age field takes adults only; a younger age from an older version stays with its caution', () => {
  const S = { onboarded: true, plans: { active: 'tpl:full_body_3', custom: {}, _u: 0 }, sessions: {}, body: [], profile: { age: 16, heightCm: 180, weightKg: 70, goalWeightKg: 65 } };
  const { window } = load(S), said = [], field = { value: '' };
  window.FPApp.toast = (t) => said.push(t); window.scrollTo = () => {};
  window.document.getElementById = () => ({ innerHTML: '', querySelector: (s) => (s === '#pf-age' ? field : null), querySelectorAll: () => [] });
  const html = window.FPProfile.viewProfile();
  assert.match(html, /id="pf-age"[^>]*min="18" max="90"[^>]*value="16"/);
  assert.match(html, /FormPilot is for adults aged 18 and over\./); assert.match(html, /Under 18, aim to get fitter/);
  window.FPProfile.mountProfile();
  const type = (v) => { field.value = v; field.onchange(); return [S.profile.age, said.pop()]; };
  assert.deepEqual(type('17'), [16, 'FormPilot is for adults aged 18 and over']);
  assert.deepEqual(type('91'), [16, 'Enter an age from 18 to 90']);
  assert.deepEqual(type('18'), [18, 'Saved']);
  assert.ok(!window.FPProfile.viewProfile().includes('for adults aged 18'));
});

test('profile: an underweight goal shows a caution, not a countdown; the program card does not promise body data', () => {
  const S = { onboarded: true, plans: { active: 'tpl:full_body_3', custom: {}, _u: 0 }, sessions: {}, body: [],
    profile: { name: '', units: 'kg', level: 'new', goal: 'fat_loss', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: {}, age: 17, heightCm: 180, weightKg: 60, goalWeightKg: 48, _u: 1 } };
  const { window } = load(S);
  const html = window.FPProfile.viewProfile();
  assert.match(html, /below a healthy weight for your height/);
  assert.ok(!/to your goal weight/.test(html));
  assert.ok(!/from your goal, body,/.test(html));
  assert.match(html, /typical energy/);
});

// ---- the many-choice answers (docs/ANYWHERE-SPEC.md, section 1) ----
const NEW = ['goals', 'skills', 'goalNote', 'goalDate', 'styles', 'places', 'kit', 'trainDays', 'gymDays'];
const part = (o, keys) => Object.fromEntries(keys.map((k) => [k, plain(o[k])]));

test('normalize: a profile from before the many-choice answers is read from its old single ones', () => {
  const P = load({}).window.FPProfile;
  const base = { skills: [], goalNote: '', goalDate: null, styles: ['weights'], gymDays: [] };
  assert.deepEqual(part(P.normalize({ goal: 'recomp', equipment: 'gym', daysPerWeek: 4 }), NEW), { ...base, goals: ['muscle', 'fat_loss'], places: ['gym'], kit: [], trainDays: [1, 2, 4, 5] });
  assert.deepEqual(part(P.normalize({ goal: 'strength', equipment: 'dumbbells', daysPerWeek: 5 }), NEW), { ...base, goals: ['strength'], places: ['home'], kit: ['dumbbells', 'bench'], trainDays: [1, 2, 3, 5, 6] });
  assert.deepEqual(part(P.normalize({ goal: 'general', equipment: 'home', daysPerWeek: 3 }), NEW), { ...base, goals: ['general'], places: ['home'], kit: ['dumbbells'], trainDays: [1, 3, 5] });
  assert.deepEqual(plain(P.normalize({ daysPerWeek: 2 }).trainDays), [1, 4]);
  assert.deepEqual(plain(P.normalize({ daysPerWeek: 6 }).trainDays), [1, 2, 3, 4, 5, 6]);
  // reading every old combination gives the same old answers back
  for (const goal of ['muscle', 'fat_loss', 'recomp', 'strength', 'general']) for (const equipment of ['gym', 'dumbbells', 'home']) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
    const n = P.sanitize({ goal, equipment, daysPerWeek });
    assert.deepEqual([n.goal, n.equipment, n.daysPerWeek], [goal, equipment, daysPerWeek]);
    assert.deepEqual(plain(P.sanitize(n)), plain(n), 'reading twice changes nothing');
  }
  assert.equal(P.normalize(null).goal, 'general');
  assert.equal(P.normalize({ name: 'x' }).name, 'x', 'other fields pass through');
});

test('normalize: only known values, right sizes, right order, old answers worked out from the new', () => {
  const P = load({}).window.FPProfile;
  const n = plain(P.sanitize({
    goals: ['stamina', 'fat_loss', 'x', 'fat_loss', 'muscle', 'habit'], skills: ['dip', 'fly', 'pull_up', 'push_up'], goalNote: '  Climb \n a hill ' + 'a'.repeat(200), goalDate: '2027-02-30',
    styles: ['mobility', 'weights', 'yoga'], places: ['outdoors', 'gym', 'home'], kit: ['rope', 'sofa', 'dumbbells'], trainDays: [0, 3, 1, 3, 9], gymDays: [3, 5], minutes: 22,
    goal: 'strength', equipment: 'home', daysPerWeek: 6,
  }));
  assert.deepEqual(n.goals, ['stamina', 'fat_loss', 'muscle'], 'in the order picked, 3 at most');
  assert.deepEqual(n.skills, ['dip', 'pull_up']);
  assert.ok(n.goalNote.startsWith('Climb a hill')); assert.equal(n.goalNote.length, 80);
  assert.equal(n.goalDate, null, 'not a real date');
  assert.equal(P.sanitize({ goalDate: '2027-06-01' }).goalDate, '2027-06-01');
  assert.deepEqual([n.styles, n.places, n.kit, n.trainDays, n.gymDays, n.minutes], [['weights', 'mobility'], ['home', 'gym', 'outdoors'], ['dumbbells', 'rope'], [1, 3, 0], [3], 20]);
  assert.deepEqual([n.goal, n.equipment, n.daysPerWeek], ['recomp', 'gym', 3], 'new answers win over old ones');
  const eq = (places, kit) => P.sanitize({ places, kit }).equipment;
  assert.equal(eq(['home'], ['dumbbells', 'bench']), 'dumbbells');
  assert.equal(eq(['home'], ['dumbbells']), 'home');
  assert.equal(eq(['outdoors'], []), 'home');
  assert.equal(P.sanitize({ goals: ['stamina', 'habit'] }).goal, 'general');
  assert.equal(P.sanitize({ goals: ['stamina', 'fat_loss', 'strength'] }).goal, 'strength');
  // impossible lists fall back to something that works
  const bad = plain(P.sanitize({ goals: [], styles: [], places: [], trainDays: [2], kit: 'all' }));
  assert.deepEqual([bad.goals, bad.styles, bad.places, bad.trainDays, bad.kit], [['general'], ['weights'], ['gym'], [1, 3, 5], []]);
  assert.equal(P.sanitize({ trainDays: [0, 1, 2, 3, 4, 5, 6] }).trainDays.length, 6);
});

test('gym days: only with a gym and another place; both always get a day', () => {
  const P = load({}).window.FPProfile;
  const g = (o) => plain(P.sanitize(o).gymDays);
  assert.deepEqual(g({ places: ['gym'], trainDays: [1, 3], gymDays: [1] }), []);
  assert.deepEqual(g({ places: ['home', 'outdoors'], trainDays: [1, 3], gymDays: [1] }), []);
  assert.deepEqual(g({ places: ['gym', 'home'], trainDays: [1, 3, 5] }), [1, 5], 'every other day to start with');
  assert.deepEqual(g({ places: ['gym', 'outdoors'], trainDays: [2, 4], gymDays: [4] }), [4]);
  assert.deepEqual(g({ places: ['gym', 'home'], trainDays: [1, 3, 5], gymDays: [1, 3, 5] }), [1, 3]);
  assert.deepEqual(g({ places: ['gym', 'home'], trainDays: [1, 3, 5], gymDays: [6] }), [1, 5]);
});

test('set(): a patch with only an old field resets the matching new ones; new fields and equal values do not', () => {
  const S = { onboarded: true, profile: { goals: ['stamina', 'muscle', 'habit'], places: ['home', 'gym'], kit: ['bands'], trainDays: [2, 4, 6], gymDays: [4], styles: ['cardio'], _u: 1 } };
  const P = load(S).window.FPProfile;
  assert.deepEqual(plain(P.set({ goal: 'recomp' }).goals), ['muscle', 'fat_loss', 'stamina'], 'goals that are not about the body stay');
  assert.deepEqual(plain(P.set({ goal: 'strength' }).goals), ['strength', 'stamina']);
  assert.deepEqual(plain(P.set({ goal: 'general' }).goals), ['general', 'stamina']);
  let p = plain(P.set({ equipment: 'gym', daysPerWeek: 3 }));
  assert.deepEqual([p.places, p.kit, p.trainDays, p.gymDays], [['home', 'gym'], ['bands'], [2, 4, 6], [4]], 'already true: nothing is lost');
  p = plain(P.set({ equipment: 'dumbbells' }));
  assert.deepEqual([p.places, p.kit, p.gymDays, p.equipment], [['home'], ['dumbbells', 'bench'], [], 'dumbbells']);
  assert.deepEqual(plain(P.set({ equipment: 'home' }).kit), ['dumbbells']);
  p = plain(P.set({ daysPerWeek: 4 }));
  assert.deepEqual([p.trainDays, p.daysPerWeek], [[1, 2, 4, 5], 4]);
  p = plain(P.set({ places: ['outdoors'], kit: [], trainDays: [6, 0], goals: ['stress'] }));
  assert.deepEqual([p.places, p.kit, p.trainDays, p.goals, p.goal, p.equipment, p.daysPerWeek], [['outdoors'], [], [6, 0], ['stress'], 'general', 'home', 2]);
  p = plain(P.set({ limits: { wrists: true } }));
  assert.equal(p.limits.wrists, true);
  assert.deepEqual(p.styles, ['cardio']);
  assert.deepEqual(plain(P.set({ goal: 'nonsense', equipment: 'boat' }).goals), ['stress'], 'unknown old values change nothing');
});

test('recommend: the best fitting ready-made plan for a mix, and always one that exists', () => {
  const { window } = load({});
  const P = window.FPProfile;
  const four = window.FP_TEMPLATES.filter((t) => ['back_friendly_6', 'full_body_3', 'upper_lower_4', 'db_home_3'].includes(t.id));
  const extra = ['calisthenics_3', 'gym_calisthenics_4', 'home_chest_core_4', 'cardio_3', 'cardio_home_3', 'mobility_3'].map((id) => ({ id, name: id, daysPerWeek: Number(id.slice(-1)) }));
  const CASES = [
    [{ places: ['home'], kit: ['dumbbells'], focus: ['chest', 'core'] }, 'home_chest_core_4', 'db_home_3'],
    [{ places: ['home'], kit: ['dumbbells'] }, 'db_home_3', 'db_home_3'],
    [{ styles: ['calisthenics'], places: ['home'], kit: ['pullup_bar'] }, 'calisthenics_3', 'db_home_3'],
    [{ styles: ['weights', 'calisthenics'], places: ['gym'] }, 'gym_calisthenics_4', 'full_body_3'],
    [{ styles: ['cardio'], places: ['outdoors'], kit: [] }, 'cardio_3', 'db_home_3'],
    [{ styles: ['cardio'], places: ['home'], kit: ['treadmill'] }, 'cardio_3', 'db_home_3'],
    [{ styles: ['cardio'], places: ['home'], kit: [] }, 'cardio_home_3', 'db_home_3'],
    [{ styles: ['mobility'], places: ['home'], kit: [] }, 'mobility_3', 'db_home_3'],
    [{ equipment: 'gym', daysPerWeek: 4 }, 'upper_lower_4', 'upper_lower_4'],
    [{ equipment: 'gym', daysPerWeek: 3 }, 'full_body_3', 'full_body_3'],
    [{ equipment: 'gym', limits: { back: true } }, 'back_friendly_6', 'back_friendly_6'],
    [{ equipment: 'home' }, 'db_home_3', 'db_home_3'],
  ];
  for (const [prof, best, before] of CASES) {
    window.FP_TEMPLATES = four.concat(extra);
    assert.equal(P.recommend(prof), best, JSON.stringify(prof));
    assert.ok(P.recommendWhy(prof).length > 20);
    window.FP_TEMPLATES = four;
    assert.equal(P.recommend(prof), before, 'without the newer plans: ' + JSON.stringify(prof));
  }
});

// a tiny stand-in for the answers block: taps go through the one click handler, like in the browser
function answersBox(P, onChange, opts) {
  const html0 = P.answersHtml(undefined, opts);
  const el = { innerHTML: html0, dataset: { fpnBox: /data-fpn-box="([^"]*)"/.exec(html0)[1] }, matches: (s) => s === '[data-fpn-box]', querySelector: () => null };
  assert.equal(P.mountAnswers(el, onChange), true);
  return {
    html: () => el.innerHTML,
    tap: (k, v) => el.onclick({ target: { closest: () => ({ dataset: { fpn: k, v: String(v) } }) } }),
    type: (k, v) => el.onchange({ target: { dataset: { fpnText: k }, value: v } }),
    on: (k, v) => new RegExp(`aria-(?:pressed|checked)="true"[^>]*data-fpn="${k}" data-v="${v}"`).test(el.innerHTML),
  };
}

test('answersHtml and mountAnswers: every many-choice answer saves on a tap and never leaves an impossible state', () => {
  const S = { onboarded: true, profile: { goal: 'muscle', equipment: 'home', daysPerWeek: 3, minutes: 45, level: 'new', limits: {}, _u: 1 }, plans: { active: 'tpl:db_home_3', custom: {}, _u: 1 } };
  const { window } = load(S);
  const toasts = [];
  window.FPApp.toast = (t) => toasts.push(t);
  const P = window.FPProfile, seen = [];
  const b = answersBox(P, (p, field) => seen.push(field));
  assert.ok(b.on('goals', 'muscle') && b.on('places', 'home') && b.on('kit', 'dumbbells') && b.on('trainDays', 5) && b.on('focus', 'all'), 'old answers are shown');
  b.tap('goals', 'muscle'); assert.equal(toasts.pop(), 'Keep at least one goal');
  b.tap('places', 'home'); assert.equal(toasts.pop(), 'Keep at least one place');
  b.tap('styles', 'weights'); assert.equal(toasts.pop(), 'Keep at least one way to train');
  assert.equal(seen.length, 0, 'nothing was saved');
  b.tap('goals', 'stamina'); b.tap('goals', 'skill');
  assert.match(b.html(), /Which skill\?/);
  b.tap('skills', 'pull_up'); b.tap('goals', 'habit'); assert.equal(toasts.pop(), 'Pick up to 3');
  b.tap('styles', 'calisthenics'); b.tap('kit', 'pullup_bar');
  assert.ok(!/Gym days/.test(b.html()));
  b.tap('places', 'gym');
  assert.match(b.html(), /Gym days/);
  assert.ok(b.on('gymDays', 1) && !b.on('gymDays', 3));
  b.tap('gymDays', 3); assert.equal(toasts.pop(), 'Keep one day away from the gym');
  b.tap('trainDays', 5); b.tap('trainDays', 3); assert.equal(toasts.pop(), 'Keep at least 2 days');
  b.tap('focus', 'core'); b.tap('focus', 'chest'); b.tap('minutes', 20); b.tap('level', 'some');
  b.type('goalNote', ' Swim with my son '); b.type('goalDate', '2027-07-01');
  const p = plain(S.profile);
  assert.deepEqual([p.goals, p.skills, p.styles, p.places, p.kit, p.trainDays, p.gymDays, p.focus, p.minutes, p.level, p.goalNote, p.goalDate],
    [['muscle', 'stamina', 'skill'], ['pull_up'], ['weights', 'calisthenics'], ['home', 'gym'], ['dumbbells', 'pullup_bar'], [1, 3], [1], ['chest', 'core'], 20, 'some', 'Swim with my son', '2027-07-01']);
  assert.ok(p._u > 1);
  assert.deepEqual([p.goal, p.equipment, p.daysPerWeek], ['muscle', 'gym', 2]);
  assert.equal(S.plans.active, 'tpl:db_home_3', 'the active plan never changes by itself');
  assert.ok(seen.includes('goalNote') && seen.includes('kit') && seen.includes('trainDays'));
  b.tap('kit', 'none'); assert.deepEqual(plain(S.profile.kit), []); assert.ok(b.on('kit', 'none'));
  // only some blocks
  const h = P.answersHtml(null, { only: ['places', 'minutes', 'nope'] });
  assert.match(h, /data-fpn-box="places minutes"/);
  assert.ok(!/data-fpn="goals"|data-fpn="trainDays"/.test(h));
  assert.equal(P.mountAnswers({ querySelector: () => null }), false);
  assert.ok(!/ on(?:click|change)=/.test(b.html()), 'no inline handlers');
});

test('profile screen: focus sits in Training, own words are safe text, "Update my plan" shows only after a change', () => {
  const S = { onboarded: true, sessions: {}, body: [], plans: { active: 'tpl:db_home_3', custom: {}, _u: 0 },
    profile: { goal: 'fat_loss', equipment: 'home', daysPerWeek: 3, goalNote: '<b>Run</b> "5k"', limits: {}, _u: 1 } };
  const P = load(S).window.FPProfile;
  const first = P.viewProfile();
  assert.ok(!/Update my plan/.test(first), 'nothing to update for an existing user who changed nothing');
  assert.match(first, /Build my program/);
  const training = first.slice(first.indexOf('<h3>Training</h3>'), first.indexOf('<h3>Limitations</h3>'));
  for (const k of ['goals', 'styles', 'places', 'kit', 'focus', 'trainDays', 'minutes', 'level']) assert.ok(training.includes(`data-fpn="${k}"`), k);
  assert.ok(training.includes('&lt;b&gt;Run&lt;/b&gt; &quot;5k&quot;') && !first.includes('<b>Run</b>'));
  assert.match(first, /data-pf-limit="wrists"/);
  P.set({ goalNote: 'Run 5k', name: 'Ali', age: 40 });
  assert.ok(!/Update my plan/.test(P.viewProfile()), 'words, name and age do not change the plan');
  P.set({ kit: ['dumbbells', 'bands'] });
  const after = P.viewProfile();
  assert.equal((after.match(/href="#\/program/g) || []).length, 1, 'one clear button');
  assert.match(after, /href="#\/program\/new">Update my plan</, 'straight to a new plan, not the questions again');
  P.set({ kit: ['dumbbells'] });
  assert.ok(!/Update my plan/.test(P.viewProfile()), 'put back: nothing to update');
  P.set({ limits: { knees: true } });
  assert.match(P.viewProfile(), /Update my plan/);
  S.plans.active = 'custom:x'; S.plans.custom.x = { id: 'x', name: 'X', days: {}, _u: 5 };
  assert.ok(!/Update my plan/.test(P.viewProfile()), 'a new plan was picked');
});

test('"Update my plan" is still there after a reload, and goes once the plan is made again', () => {
  const store = new Map(), ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const S = { onboarded: true, sessions: {}, body: [], profile: { goals: ['general'], styles: ['weights'], places: ['home'], kit: ['dumbbells'], limits: {}, _u: 1 },
    plans: { active: 'custom:setup', _u: 0, custom: { setup: { id: 'setup', name: 'Mine', days: {}, gen: { v: 1, at: 5, variant: 0 } } } } };
  const open = () => { const w = load(S).window; w.localStorage = ls; return w.FPProfile; };
  let P = open();
  P.set({ focus: ['chest'] }); // changed before the profile page was ever drawn
  P = open();
  assert.match(P.viewProfile(), /Update my plan/, 'after a reload');
  P.set({ focus: [] });
  assert.ok(!/Update my plan/.test(open().viewProfile()), 'put back');
  P.set({ focus: ['chest'] });
  S.plans.custom.setup.gen.at = 6;
  assert.ok(!/Update my plan/.test(open().viewProfile()), 'made again from the new answers');
});

test('the ready-made suggestion is hidden while the plan was made from the answers', () => {
  const S = { onboarded: true, sessions: {}, body: [], profile: { goals: ['general'], limits: {}, _u: 1 }, plans: { active: 'tpl:full_body_3', custom: {}, _u: 0 } };
  const P = load(S).window.FPProfile;
  assert.match(P.viewProfile(), /Closest ready-made plan/);
  S.plans.custom.setup = { id: 'setup', name: 'Mine', days: {}, gen: { v: 1, at: 5, variant: 0 } }; S.plans.active = 'custom:setup';
  assert.ok(!/Closest ready-made plan/.test(P.viewProfile()));
});
