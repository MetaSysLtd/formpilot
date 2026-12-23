// The December 2026 phone review: the pain form's answers, double taps, body measurements that look like a typing
// slip, the workout summary, first-time weight hints, and pictures without signal. Real front-end files in node:vm.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';


const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, new vm.Script(read(f), { filename: f })]));
const pure = { module: { exports: {} }, console };
vm.runInNewContext(read('account.js'), pure);
const { mergeState } = pure.module.exports;
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d); };
const TODAY = keyOf(new Date());

function stub(lists) {
  const props = {}, kids = {};
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (k === 'querySelectorAll') return (sel) => (lists && lists[sel]) || [];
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
  const pick = (attr, vals) => vals.map((v) => ({ dataset: { [attr]: v }, classList: { toggle() {} } }));
  const picks = { '[data-w]': pick('w', ['back', 'joint', 'neck', 'muscle']), '[data-k]': pick('k', ['sharp', 'numb', 'dull', 'burn']), '[data-e]': pick('e', ['4', '2', '1', '0']) };
  const listeners = {}, els = new Map();
  const el = (sel) => {
    if (sel === '#stage') return null;
    if (!els.has(sel)) {
      const x = stub(sel === '#modal' ? picks : null); els.set(sel, x);
      if (sel === '#modal' || sel === '#sheet') { x.hidden = true; x.dataset = {}; x.addEventListener = (type, fn) => { listeners[sel] = fn; }; }
    }
    return els.get(sel);
  };
  const document = { querySelector: el, querySelectorAll: () => [], getElementById: (id) => el('#' + id), createElement: () => stub(), addEventListener() {}, removeEventListener() {},
    documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible' };
  const location = { hostname: 'metasysltd.github.io', protocol: 'https:', search: '', pathname: '/formpilot/', hash: '#/', href: 'https://metasysltd.github.io/formpilot/', reload() {}, assign() {}, replace() {} };
  const perf = { t: 10000 };
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone)', standalone: true },
    location, document, history: { length: 1, replaceState() {}, back() {} }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, scrollY: 0, innerHeight: 640, innerWidth: 360,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => perf.t },
    fetch: async () => ({ ok: false, status: 404, headers: { get: () => '' }, json: async () => ({}) }),
  };
  window.window = window;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };
  Object.assign(window, { setTimeout: later, clearTimeout, setInterval: () => 0, clearInterval() {}, console: { log() {}, warn() {}, error: console.error }, URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  for (const f of SCRIPTS) SRC[f].runInContext(window);
  const render = (hash) => { location.hash = hash; window.FPApp.route(); return String(el('#app').innerHTML); };
  /** A tap `ms` after the dialog or sheet opened: true when it gets through to the button. */
  const tap = (sel, ms, target) => { let stopped = false; listeners[sel]({ timeStamp: perf.t + ms, target: target || {}, preventDefault() {}, stopPropagation() { stopped = true; } }); return !stopped; };
  return { app: window.FPApp, X: window.FP.exercises, window, el, picks, render, tap, saved: () => JSON.parse(store.get('formpilot.v1')), modal: () => (el('#modal').hidden ? '' : String(el('#modal').innerHTML)) };
}

describe('"Something hurts": only a burn or an ache in the muscle being trained is normal', () => {
  for (const where of ['back', 'joint', 'neck', 'muscle']) for (const what of ['sharp', 'numb', 'dull', 'burn']) {
    const want = where === 'back' ? 'session' : where === 'muscle' && (what === 'dull' || what === 'burn') ? 'normal' : 'exercise';
    test(`${where} + ${what}: ${want === 'normal' ? 'carry on carefully' : `stop the ${want}`}`, () => {
      const b = boot();
      const id = b.window.FP.days[1].items[0].ex;
      b.render(`#/ex/${id}/0`);
      b.app.painFlow();
      b.picks['[data-w]'].find((x) => x.dataset.w === where).onclick(); b.picks['[data-k]'].find((x) => x.dataset.k === what).onclick();
      b.el('#modal').querySelector('[data-x=go]').onclick();
      const s = b.saved().sessions[TODAY], html = b.modal();
      assert.equal(/normal training<\/h2>/.test(html), want === 'normal');
      assert.equal(/Stop the whole session/.test(html), want === 'session');
      assert.equal(/Stop this exercise/.test(html), want === 'exercise');
      assert.equal(s.mode, want === 'session' ? 'stopped' : 'normal');
      assert.equal(!!s.stopped[id], want === 'exercise');
      if (want !== 'normal') assert.match(html, /see a doctor or physiotherapist/);
      if (want === 'exercise' && what === 'burn') assert.match(html, /is not normal training/);
    });
  }
});

describe('double taps', () => {
  test('the second tap of a double tap on Done never answers or closes the effort sheet', () => {
    const b = boot();
    b.render('#/go/0');
    b.app.guided.done();
    assert.match(b.modal(), /How hard was that set/);
    for (const ms of [20, 100, 300, 450]) assert.equal(b.tap('#modal', ms), false, `${ms} ms`);
    assert.equal(b.tap('#modal', 600, b.el('#modal')), false, 'the backdrop waits longer: a tap there closes the sheet');
    assert.equal(b.tap('#modal', 600), true); assert.equal(b.tap('#modal', 900, b.el('#modal')), true);
    assert.deepEqual(b.saved().sessions[TODAY].sets, {});
  });
  test('the rest timer that follows does not take the second tap as "Skip rest"', () => {
    const b = boot();
    b.render('#/go/0');
    b.app.guided.done(2);
    assert.equal(b.el('#sheet').hidden, false);
    assert.equal(b.tap('#sheet', 200), false); assert.equal(b.tap('#sheet', 700), true);
  });
});

describe('body measurements', () => {
  const pro = { grandfathered: true };
  const row = (n, weight, more) => Object.assign({ date: daysAgo(n), weight, waist: null, chest: null, arm: null, u: 1 }, more);
  const enter = (b, v) => { b.render('#/progress'); ['bw', 'bwaist', 'bchest', 'barm'].forEach((id) => { b.el('#' + id).value = v[id] || ''; }); b.app.bodyLog.save(); };
  test('78 kg saves at once; 7800 kg asks first and saves nothing until the answer', () => {
    const b = boot(Object.assign({ body: [row(7, 78)] }, pro));
    enter(b, { bw: '77.5' });
    assert.equal(b.modal(), ''); assert.equal(b.saved().body.length, 2);
    enter(b, { bw: '7800' });
    assert.match(b.modal(), /typing slip/);
    assert.equal(b.saved().body.find((x) => x.date === TODAY).weight, 77.5, 'nothing saved yet');
    b.el('#modal').querySelector('[data-x=yes]').onclick();
    assert.equal(b.saved().body.find((x) => x.date === TODAY).weight, 7800, 'the person has the last word');
  });
  test('far from the nearest other day asks too, in any field; the first entry only has to be plausible', () => {
    const b = boot(Object.assign({ body: [row(7, 78, { waist: 88 })] }, pro));
    enter(b, { bw: '58' }); assert.match(b.modal(), /typing slip/);
    const c = boot(Object.assign({ body: [row(7, 78, { waist: 88 })] }, pro));
    enter(c, { bwaist: '8.8' }); assert.match(c.modal(), /Waist: 8\.8 cm/);
    const d = boot(pro);
    enter(d, { bw: '58' }); assert.equal(d.modal(), ''); assert.equal(d.saved().body.length, 1);
  });
  test('a deleted day is gone from the table and charts, and cloud sync does not bring it back', () => {
    const b = boot(Object.assign({ body: [row(7, 78), row(3, 7800)] }, pro));
    assert.match(b.render('#/progress'), new RegExp(`data-bodyrow="${daysAgo(3)}"`));
    b.app.bodyLog.edit(daysAgo(3));
    b.el('#modal').querySelector('[data-x=del]').onclick();
    const h = b.render('#/progress');
    assert.ok(!h.includes(`data-bodyrow="${daysAgo(3)}"`) && h.includes(`data-bodyrow="${daysAgo(7)}"`));
    const merged = mergeState(b.saved(), Object.assign(b.saved(), { body: [row(7, 78), row(3, 7800)] }));
    assert.ok(!(merged.body.find((x) => x.date === daysAgo(3)).weight > 0));
  });
});

describe('guided workout: words and numbers', () => {
  test('first-time weights read as one plain sentence', () => {
    const b = boot();
    const all = Object.values(b.X).filter((x) => x.startNote).map((x) => b.app.startText(x));
    assert.ok(all.length > 20);
    assert.ok(all.includes('Start light, with a weight you could lift 14 times.'));
    assert.ok(all.includes('Start with 2 to 3 kg in each hand.'));
    assert.ok(all.includes('Start with one dumbbell of 8 to 10 kg.'));
    for (const t of all) assert.match(t, /^Start [^:–]*\.$/, t);
    const id = Object.keys(b.X).find((k) => /find a weight/.test(b.X[k].startNote || ''));
    b.window.FP.days[1].items = [{ ex: id }];
    assert.match(b.render('#/go/0'), /First time\? (This weight is only a guess\. )?Start light, with a weight you could lift 14 times\./);
  });
  test('the summary shows the time from the first to the last set, never a percentage beside "all done"', () => {
    const t0 = Date.now() - 50 * 60000, id = boot().window.FP.days[1].items.map((x) => x.ex);
    const sets = (last) => ({ [id[0]]: [{ w: 10, r: 10, e: 2, t: t0 }], [id[1]]: [{ w: 10, r: 10, e: 2, t: last }] });
    const at = (s) => { const b = boot(); Object.assign(b.app.S().sessions[TODAY], { sets: s }); return b.render('#/go/done'); };
    const h = at(sets(t0 + 42 * 60000));
    assert.match(h, /<b>42 min<\/b><span>first to last set/); assert.ok(!/of today's plan/.test(h));
    assert.ok(!/first to last set/.test(at(sets(t0 - 9 * 3600000))), 'a gap of hours says nothing about the workout');
  });
  test('the part of a name in brackets moves to a small line, so the header is never cut', () => {
    const b = boot();
    b.window.FP.days[1].items = [{ ex: 'split_squat' }];
    const h = b.render('#/go/0');
    assert.match(h, /class="fp-go-title">Static split squat<\/span>/); assert.match(h, /<small>Beside a wall<\/small>/);
  });
});

test('every exercise picture is saved for offline use, and one that fails does not stop the install', async () => {
  const SW = read('sw.js'), on = {}, added = [];
  const cache = { addAll: async () => {}, add: async (u) => { added.push(u); if (/bike/.test(u)) throw new Error('no signal'); } };
  let skipped = false;
  vm.runInNewContext(SW, { self: { addEventListener: (k, f) => { on[k] = f; }, skipWaiting: () => { skipped = true; } }, caches: { open: async () => cache }, Promise, URL, Response, location: new URL('https://x.test/formpilot/sw.js') });
  let p; on.install({ waitUntil: (x) => { p = x; } }); await p;
  assert.ok(skipped);
  const jpgs = readdirSync(new URL('../demos/', import.meta.url)).filter((f) => f.endsWith('.jpg'));
  for (const f of jpgs) assert.ok(added.includes(`./demos/${f}`) || SW.includes(`'./demos/${f}'`), f);
});

test('the built program says it is not saved yet, with Save in the bar that takes the place of the tabs', () => {
  const b = boot();
  assert.ok(!b.render('#/program').includes('fpp-savebar'));
  const root = b.el('#fpg'); let click;
  root.dataset = {}; root.contains = () => true; root.addEventListener = (k, f) => { click = f; };
  b.window.FPProgram.mountBuild();
  click({ target: { closest: () => ({ dataset: { g: 'build' } }) } });
  const h = String(root.outerHTML);
  assert.match(h, /Not saved yet/);
  assert.match(h, /<div class="fpp-savebar">.*data-g="again".*data-g="save">Save this plan<\/button><\/div>/);
  assert.ok(h.indexOf('Why this plan') < h.indexOf('<details'), 'the reasons come before the days');
  assert.equal((h.match(/<details class="fpg-day" open>/g) || []).length, 1, 'only the first day is open');
  assert.ok(!/>extra<|⚠/.test(h));
});
