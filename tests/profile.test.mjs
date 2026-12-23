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
  for (const k of Object.keys(old)) assert.deepEqual(p[k], old[k], k);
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
  assert.deepEqual(plain(P.GOALS).map((g) => [g.key, g.label]), [['muscle', 'Build muscle'], ['fat_loss', 'Lose fat'], ['recomp', 'Lose fat and build muscle'], ['strength', 'Get stronger'], ['general', 'General fitness']]);
  assert.deepEqual(plain(P.FOCUS).map((f) => f.key).sort(), ['arms', 'back', 'chest', 'core', 'glutes', 'legs', 'shoulders']);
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
