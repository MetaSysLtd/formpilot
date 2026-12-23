// Round 2 of the December 2026 phone review: what counts as weight moved, a cleared weight box, messages that must
// not follow to another screen, and a first run that starts the plan the person asked for. Real files in node:vm.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, new vm.Script(read(f), { filename: f })]));
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d); };
const TODAY = keyOf(new Date());

function stub() {
  const props = {}, kids = {};
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'querySelector') return (sel) => (kids[sel] = kids[sel] || stub());
      if (!(k in props)) props[k] = stub();
      return props[k];
    },
    set(t, k, v) { props[k] = v; return true; },
    deleteProperty(t, k) { delete props[k]; return true; },
    apply() { return stub(); },
  });
}
function boot(more) {
  const state = Object.assign({ v: 1, created: daysAgo(60), onboarded: true, startDate: daysAgo(60), settings: { rest: 75, coach: false, voice: false, theme: 'system', caps: { leg_press: 30 } },
    sessions: { [TODAY]: { dow: 1, done: false, soreness: 2, energy: 'normal', mode: 'normal', checks: { w0: true }, pain: [], stopped: {}, sets: {} } }, body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {} }, more);
  const store = new Map([['formpilot.v1', JSON.stringify(state)]]);
  const els = new Map(), lists = {}, on = {};
  const el = (sel) => {
    if (sel === '#stage') return null;
    if (!els.has(sel)) { const x = stub(); els.set(sel, x); if (sel === '#modal' || sel === '#sheet' || sel === '#toast') x.hidden = true; if (sel === '#modal') x.dataset = {}; }
    return els.get(sel);
  };
  const document = { querySelector: el, querySelectorAll: (sel) => lists[sel] || [], getElementById: (id) => el('#' + id), createElement: () => stub(), addEventListener(k, f) { (on['d:' + k] = on['d:' + k] || []).push(f); }, removeEventListener() {},
    documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible' };
  const location = { hostname: 'metasysltd.github.io', protocol: 'https:', search: '', pathname: '/formpilot/', hash: '#/', href: 'https://metasysltd.github.io/formpilot/', reload() {}, assign() {}, replace(h) { location.hash = h; } };
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone)', standalone: true },
    location, document, history: { length: 1, replaceState() {}, pushState() {}, back() {} }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener(k, f) { (on[k] = on[k] || []).push(f); }, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, scrollY: 0, innerHeight: 640, innerWidth: 360,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => Date.now() },
    fetch: async () => ({ ok: false, status: 404, headers: { get: () => '' }, json: async () => ({}) }),
  };
  window.window = window;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };
  Object.assign(window, { setTimeout: later, clearTimeout, setInterval: () => 0, clearInterval() {}, console: { log() {}, warn() {}, error: console.error }, URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  for (const f of SCRIPTS) SRC[f].runInContext(window);
  const render = (hash) => { location.hash = hash; window.FPApp.route(); return String(el('#app').innerHTML); };
  const saved = () => JSON.parse(store.get('formpilot.v1'));
  return { app: window.FPApp, window, X: window.FP.exercises, el, lists, on, location, render, saved, modal: () => (el('#modal').hidden ? '' : String(el('#modal').innerHTML)) };
}
const put = (b, sets) => { b.app.S().sessions[TODAY].sets = sets; };

describe('weight moved', () => {
  test('seconds are never multiplied by weight; both dumbbells of a press still count', () => {
    const b = boot();
    put(b, { farmers_walk: [{ w: 10, r: 30, e: 2, t: 1 }] });
    let h = b.render('#/go/done');
    assert.match(h, /<b>1<\/b><span>set logged</, 'one set, not "1 sets"');
    assert.ok(!/ moved</.test(h), 'nothing to say about weight moved');
    put(b, { farmers_walk: [{ w: 10, r: 30, e: 2, t: 1 }], db_bench_press: [{ w: 10, r: 8, e: 2, t: 2 }] });
    h = b.render('#/go/done');
    assert.match(h, /<b>2<\/b><span>sets logged</);
    assert.match(h, /<b>160<\/b><span>kg moved</);
  });
  test('Progress: the weekly bars leave timed moves out, and their table has no volume column', () => {
    const b = boot();
    put(b, { farmers_walk: [{ w: 10, r: 30, e: 2, t: 1 }] });
    let h = b.render('#/progress?ex=farmers_walk');
    assert.match(h, /Sets a week/);
    assert.match(h, /Sets \(seconds\)/); assert.ok(!h.includes('<th>Volume'));
    put(b, { db_bench_press: [{ w: 10, r: 8, e: 2, t: 2 }] });
    h = b.render('#/progress');
    assert.match(h, /<th>Volume \(kg\)<\/th>/); assert.match(h, /<td>160<\/td>/);
  });
});

describe('the set screen', () => {
  /** The set screen for one exercise, with its two number boxes. */
  const start = (b, ex) => {
    const q = b.window.document.querySelector, box = (gf) => ({ dataset: { gf }, value: '', previousElementSibling: { textContent: '' }, focused: 0, focus() { this.focused++; } });
    const w = box('w'), r = box('r');
    b.window.document.querySelector = (sel) => (sel === '[data-gf=w]' ? w : sel === '[data-gf=r]' ? r : q(sel));
    b.lists['[data-gf]'] = [w, r];
    b.window.FP.days[1].items = [{ ex }]; b.render('#/go/0');
    return { w, r };
  };
  test('a cleared weight box asks for the weight; a typed 0 is allowed', () => {
    const b = boot(), ex = 'db_bench_press', box = start(b, ex).w;
    box.value = ''; b.app.guided.set('w', ''); b.app.guided.done();
    assert.equal(String(b.el('#toast').textContent), 'Enter the weight, or 0 for none');
    assert.equal(b.modal(), '', 'no effort sheet'); assert.equal(box.focused, 1);
    assert.ok(!(b.saved().sessions[TODAY].sets[ex] || []).length);
    b.app.guided.set('w', '0'); b.app.guided.done();
    assert.match(b.modal(), /How hard was that set/);
  });
  test('numbers the app changes itself (cap, a hold stopped early) show on the screen', () => {
    const b = boot({ profile: { level: 'new', goal: 'general', daysPerWeek: 3, minutes: 45, equipment: 'gym', units: 'kg', limits: { back: true } } });
    const { w } = start(b, 'leg_press');
    b.app.guided.set('w', '80'); b.app.guided.done();
    assert.match(String(b.el('#toast').textContent), /Capped at 30/);
    assert.equal(Number(w.value), 30); assert.equal(w.previousElementSibling.textContent, '30');
  });
});

test('a message stays on the screen it belongs to', async () => {
  const b = boot(), toast = b.el('#toast');
  const move = () => (b.on.hashchange || []).forEach((f) => f());
  b.render('#/profile');
  b.app.toast('Weights now show in lb'); await null;
  b.location.hash = '#/'; move();
  assert.equal(toast.hidden, true, 'raised on the last screen: gone');
  b.app.toast('Workout saved ✓'); b.location.hash = '#/progress'; await null; move();
  assert.equal(toast.hidden, false, 'raised by the tap that changed the screen: stays');
  b.location.hash = '#/settings'; move();
  assert.equal(toast.hidden, true, 'but not for a second change');
});

describe('first run: the plan that matches the answers', () => {
  const run = ({ days = [1, 3, 5], minutes = 45, limits = ['none'], places = ['gym'], kit = [] }) => {
    const b = boot({ onboarded: false, sessions: {}, created: TODAY, startDate: TODAY });
    const box = {}; box.classList = { add() {} }; box.setAttribute = () => {}; box.querySelector = () => null; box.scrollTo = () => {};
    b.app.modal = (html, mount) => mount({ dataset: {}, querySelector: () => box });
    b.window.FPProfile.onboardingQuiz(() => {});
    const tap = (q, d) => box.onclick({ target: { closest: () => ({ dataset: Object.assign({ q }, d) }) } });
    const pick = (k, list) => list.forEach((v) => tap('pick', { k, v: String(v) }));
    tap('next'); pick('goals', ['general']); tap('next'); pick('styles', ['weights']); tap('next');
    pick('places', places); pick('kit', kit); tap('next'); tap('next'); tap('next');
    pick('trainDays', days.filter((d) => ![1, 3, 5].includes(d))); pick('trainDays', [1, 3, 5].filter((d) => !days.includes(d)));
    pick('minutes', [minutes]); tap('next');
    limits.forEach((v) => tap('limit', { v })); tap('next');
    return { b, tap, html: () => String(box.innerHTML) };
  };
  const trainDays = (S) => { const c = S.plans.custom[S.plans.active.slice(7)]; return Object.values(c.days).filter((d) => !d.rest); };
  test('3 days, 45 minutes and a lower back limit start a 3-day plan, not the 6-day one', () => {
    const r = run({ limits: ['back'] });
    assert.match(r.html(), /class="fpo-pname">General fitness, 3 days</);
    assert.match(r.html(), /3 days a week · about \d+ min/); assert.match(r.html(), /Careful with your lower back/);
    assert.match(r.html(), /because of your lower-back limit/, 'under "Why this plan"');
    r.tap('next');
    const S = r.b.saved();
    assert.equal(S.plans.active, 'custom:setup');
    const days = trainDays(S);
    assert.equal(days.length, 3);
    for (const d of days) for (const it of d.items) assert.equal(r.b.window.FPProgram.allowed(it.ex, S.profile).ok, true, it.ex);
    // first-run answers never win over an account's own plan at the next sync
    assert.equal(S.plans._u, 0); assert.equal(S.plans.custom.setup._u, 0);
    assert.ok(!S._clk || !S._clk['plans.active']);
  });
  test('a ready-made plan is two taps away, and so is the way back', () => {
    const r = run({ limits: ['back'] });
    r.tap('sheet', { v: 'plans' });
    assert.match(r.html(), /data-q="plan" data-v="back_friendly_6"/);
    r.tap('plan', { v: 'back_friendly_6' }); r.tap('close');
    assert.match(r.html(), /class="fpo-pname">Back-friendly beginner, 6 days</);
    assert.match(r.html(), /Train the 3 days you can/);
    r.tap('plan', { v: 'made' });
    assert.match(r.html(), /class="fpo-pname">General fitness, 3 days</);
    r.tap('plan', { v: 'back_friendly_6' }); r.tap('next');
    assert.equal(r.b.saved().plans.active, 'tpl:back_friendly_6');
    assert.deepEqual(Object.keys(r.b.saved().plans.custom), []);
  });
  test('5 days start a 5-day plan, also for free', () => {
    const r = run({ days: [1, 2, 3, 4, 5], minutes: 60 });
    r.tap('next');
    assert.equal(r.b.saved().plans.active, 'custom:setup');
    assert.equal(trainDays(r.b.saved()).length, 5);
  });
});
