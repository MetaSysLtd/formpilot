// app.js prefill and planSets with the weekly review adjustments (S.aiAdj, read through FPAI.adjFor).
// app.js is loaded for real in node:vm with a permissive stub DOM, so these tests run the same code the
// phone runs: the 10% easier week is never applied twice, a chosen weight is for the next workout only,
// a Something hurts stop cancels a chosen weight, one set less never goes below 1 set, and the safety
// cap always wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d); t.setDate(t.getDate() + n); return keyOf(t); };
const TODAY = keyOf(new Date());

/** A stand-in for any DOM object: every property and call gives another stand-in. */
function stub() {
  const props = {};
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (!(k in props)) props[k] = stub();
      return props[k];
    },
    set(t, k, v) { props[k] = v; return true; },
    apply() { return stub(); },
  });
}

function loadApp(S) {
  const store = new Map([['formpilot.v1', JSON.stringify(S)]]);
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: {}, location: { hash: '#/', protocol: 'file:', search: '', pathname: '/' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {}, scrollTo() {},
    document: stub(),
  };
  window.window = window;
  const ctx = Object.assign(window, { setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, console });
  vm.createContext(ctx);
  for (const f of ['data.js', 'templates.js', 'profile.js', 'plans.js', 'ai.js', 'app.js']) vm.runInContext(read(f), ctx, { filename: f });
  return window.FPApp;
}

const sets = (w, n = 3, r = 10) => Array.from({ length: n }, (_, i) => ({ w, r, e: 2, t: i + 1 }));
function baseS(extra = {}) {
  return Object.assign({
    v: 1, onboarded: true, startDate: addDays(TODAY, -60),
    settings: { rest: 75, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
    sessions: {}, body: [],
    profile: { name: '', units: 'kg', level: 'some', goal: 'muscle', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: true, knees: false, shoulders: false, neck: false }, focus: [], energy: 'medium', _u: 1 },
  }, extra);
}
const day = (n) => addDays(TODAY, n);
const sess = (exId, w, extra = {}) => Object.assign({ dow: 0, soreness: null, mode: 'normal', checks: {}, sets: { [exId]: sets(w) }, done: true, pain: [], stopped: {} }, extra);

test('an easier week takes 10% off once: a second session in the same week keeps the lighter weight', () => {
  const S = baseS({
    sessions: { [day(-10)]: sess('chest_press_machine', 50) },
    aiAdj: { w: {}, s: {}, deload: { from: day(-3), until: day(3), id: 'c1' } },
  });
  let app = loadApp(S);
  // first session of the easier week: 10% off 50, rounded down to the 2.5 step
  assert.equal(app.prefill('chest_press_machine', 0).w, 45);
  // logged at 45 inside the easier week: the next session starts from 45, not 40 (0.81x)
  S.sessions[day(-1)] = sess('chest_press_machine', 45);
  app = loadApp(S);
  assert.equal(app.prefill('chest_press_machine', 0).w, 45);
  // one set less during the easier week
  assert.equal(app.planSets('chest_press_machine', { ex: 'chest_press_machine', sets: 3 }), 2);
  // after the easier week ends: normal history
  S.aiAdj.deload = { from: day(-10), until: day(-4), id: 'c1' };
  app = loadApp(S);
  assert.equal(app.prefill('chest_press_machine', 0).w, 45);
  assert.equal(app.planSets('chest_press_machine', { ex: 'chest_press_machine', sets: 3 }), 3);
});

test('a chosen weight is used for the next workout only, and never after a Something hurts stop', () => {
  const S = baseS({
    sessions: { [day(-5)]: sess('chest_press_machine', 50) },
    aiAdj: { w: { chest_press_machine: { kg: 52.5, from: day(-2), until: day(11), id: 'c2' } }, s: {}, deload: null },
  });
  assert.equal(loadApp(S).prefill('chest_press_machine', 0).w, 52.5);
  // a session since the suggestion: normal history takes over
  S.sessions[day(-1)] = sess('chest_press_machine', 51);
  assert.equal(loadApp(S).prefill('chest_press_machine', 0).w, 51);
  delete S.sessions[day(-1)];
  // stopped with Something hurts since the suggestion (no sets logged that day): no heavier weight
  S.sessions[day(-1)] = { dow: 0, soreness: null, mode: 'normal', checks: {}, sets: {}, done: false, pain: [{ t: 1, where: 'joint', what: 'sharp', ex: 'chest_press_machine' }], stopped: { chest_press_machine: 'Stopped' } };
  assert.equal(loadApp(S).prefill('chest_press_machine', 0).w, 50);
});

test('one set less never goes below 1 set, and the safety cap beats a chosen weight', () => {
  const S = baseS({
    sessions: { [day(-5)]: sess('leg_press', 25) },
    aiAdj: { w: { leg_press: { kg: 40, from: day(-2), until: day(11), id: 'c3' } }, s: { leg_press: { delta: -1, from: day(-2), until: day(4), id: 'c4' } }, deload: null },
  });
  const app = loadApp(S);
  assert.equal(app.planSets('leg_press', { ex: 'leg_press', sets: 1 }), 1);
  assert.equal(app.planSets('leg_press', { ex: 'leg_press', sets: 3 }), 2);
  // lower-back limit on: the leg press cap is 30
  assert.equal(app.prefill('leg_press', 0).w, 30);
});
