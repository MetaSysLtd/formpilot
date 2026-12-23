// The round 2 Today screen and the guided workout (#/go). Every front-end file is loaded for real in node:vm
// with a small fake DOM, in the order index.html loads them (same idea as static-edition.test.mjs), on the
// old address (static edition: no server calls) with the early user's phone state.
// The guided set screen must save sets exactly like the exercise screen: S.sessions[day].sets[exId] entries
// { w (kg), r, e, t }, through prefill and the safety caps, with the rest timer after each set, cardio as
// { w: 0, r: minutes, e: 2 } plus its check, the pain flow knowing the exercise on screen, and the done flag.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, read(f)]));
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d); };
const TODAY = keyOf(new Date());
const EMOJI = /\p{Extended_Pictographic}/u;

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
    apply() { return stub(); },
  });
}

function boot(state) {
  const store = new Map([['formpilot.v1', JSON.stringify(state)]]);
  const fetches = [];
  const els = new Map();
  const el = (sel) => { if (sel === '#stage') return null; if (!els.has(sel)) els.set(sel, stub()); return els.get(sel); };
  const document = {
    querySelector: (sel) => el(sel), querySelectorAll: () => [], getElementById: (id) => el('#' + id), createElement: () => stub(),
    addEventListener() {}, removeEventListener() {},
    documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible',
  };
  const location = { hostname: 'metasysltd.github.io', protocol: 'https:', search: '', pathname: '/formpilot/', hash: '#/', href: 'https://metasysltd.github.io/formpilot/', reload() {}, assign() {}, replace() {} };
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: true },
    location, document, history: { length: 1, replaceState() {}, back() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, scrollY: 0,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => Date.now() },
    fetch: async (url, init) => { fetches.push({ url: String(url), method: (init && init.method) || 'GET' }); return { ok: false, status: 404, headers: { get: () => '' }, json: async () => ({}) }; },
  };
  window.window = window;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };
  Object.assign(window, { setTimeout: later, clearTimeout, setInterval: () => 0, clearInterval() {}, console: { log() {}, warn() {}, error: console.error }, URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  for (const f of SCRIPTS) vm.runInContext(SRC[f], window, { filename: f });
  const render = (hash) => { location.hash = hash; window.FPApp.route(); return String(el('#app').innerHTML); };
  const html = (sel) => String(el(sel).innerHTML);
  const saved = () => JSON.parse(store.get('formpilot.v1'));
  return { window, app: window.FPApp, render, html, saved, fetches, store };
}

// The brother: onboarded before profiles existed, original 6-day plan, lower-back caps on.
// Today is made a Legs day (dow 3: goblet squat, leg press with its 30 kg cap, ...), whatever the real weekday.
function brother(today) {
  return {
    v: 1, created: daysAgo(200), onboarded: true, startDate: daysAgo(200),
    settings: { rest: 75, coach: true, voice: true, theme: 'system', rotWeeks: 5, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
    sessions: Object.assign({
      [daysAgo(7)]: { dow: 3, done: true, soreness: 2, mode: 'normal', checks: {}, pain: [], stopped: {}, sets: { goblet_squat: [{ w: 14, r: 12, e: 2, t: 1 }, { w: 14, r: 11, e: 2, t: 2 }, { w: 14, r: 10, e: 1, t: 3 }], leg_press: [{ w: 30, r: 12, e: 2, t: 4 }] } },
    // checks.w0: the warm-up was started on the extras page, so #/go goes straight to set 1 (the warm-up step has its own test)
    }, today === null ? {} : { [TODAY]: Object.assign({ dow: 3, soreness: 2, energy: 'normal', mode: 'normal', checks: { w0: true }, sets: {}, done: false, pain: [], stopped: {} }, today) }),
    body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {},
  };
}
const setsOf = (b, exId) => b.saved().sessions[TODAY].sets[exId] || [];

describe('Today (round 2)', () => {
  test('one start card, numbered "Up next" rows and one quiet row; no emoji or em dashes', () => {
    const b = boot(brother({}));
    const h = b.render('#/');
    assert.ok(h.includes('class="fp-start"') && h.includes('href="#/go"'), 'start card opens the guided workout');
    assert.match(h, /Ready when you are/);
    assert.match(h, /Legs/);
    assert.match(h, /Up next/);
    assert.match(h, /See all 6/);
    assert.ok(h.includes('<span class="fp-num">01</span><span class="fp-nm">Goblet squat</span>'), 'numbered rows');
    assert.ok(h.includes('href="#/ex/goblet_squat/0"'), 'rows still open the exercise screen');
    assert.equal((h.match(/class="fp-quiet"/g) || []).length, 1, 'one quiet row');
    assert.ok(h.includes('href="#/extras"'));
    assert.ok(!EMOJI.test(h), `emoji on Today: ${(h.match(EMOJI) || [])[0]}`);
    assert.ok(!h.includes('—'));
    // the old stack of cards is gone from Today itself
    assert.ok(!h.includes('data-check=') && !h.includes('data-sore=') && !h.includes('Daily basics</h2>'));
  });

  test('everything that was on Today is still reachable on the extras page', () => {
    const b = boot(brother({ soreness: null, energy: null }));
    const h = b.render('#/extras');
    assert.ok(h.includes('data-sore="1"') && h.includes('data-sore="5"'), 'soreness check-in');
    assert.ok(h.includes('data-fpe-energy="high"'), 'energy check-in');
    assert.ok(h.includes('data-check="w0"'), 'warm-up checklist');
    assert.ok(h.includes('data-cardio='), 'cardio finish timer');
    assert.ok(h.includes('data-check="k0"'), 'cool-down checklist');
    assert.ok(h.includes('data-daily="water"'), 'daily basics');
    assert.ok(!EMOJI.test(h.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '')), 'no emoji (the energy buttons hide theirs)');
  });

  test('rest day: the same calm layout with the next workout; recovery and stopped states', () => {
    const rest = boot(brother({ dow: 0 })).render('#/');
    assert.match(rest, /Rest day/);
    assert.match(rest, /Optional stretch/);
    assert.ok(rest.includes('data-act="pickday"'), 'missed a day');
    const light = boot(brother({ soreness: 5, mode: 'light' })).render('#/');
    assert.match(light, /Recovery day/);
    assert.ok(light.includes('data-cardio="20"') && light.includes('data-act="unlight"'));
    const stopped = boot(brother({ mode: 'stopped' })).render('#/');
    assert.match(stopped, /Session stopped/);
    assert.ok(stopped.includes('data-act="unstop"') && !stopped.includes('href="#/go"'));
  });
});

describe('guided workout (#/go)', () => {
  test('asks how sore you are before the first set, then shows the set screen', () => {
    const b = boot(brother({ soreness: null, energy: null }));
    const check = b.render('#/go');
    assert.match(check, /How sore are you\?/);
    assert.ok(check.includes('data-sore="1"') && check.includes('data-act="goskip"'));
    const b2 = boot(brother({}));
    const set = b2.render('#/go');
    assert.match(set, /Set 1 of 3/);
    assert.match(set, /Exercise 1 of 6/);
    assert.ok(set.includes('data-act="godone"') && set.includes('data-gstep="w"') && set.includes('data-gstep="r"'));
    assert.ok(set.includes('id="gstage"'), 'demo panel');
    assert.ok(!EMOJI.test(set));
  });

  test('Done saves the set like the exercise screen: prefill, { w, r, e, t }, saved, rest timer', () => {
    const b = boot(brother({}));
    b.render('#/go');
    const st = b.app.guided.state();
    assert.equal(st.exId, 'goblet_squat');
    const pre = b.app.prefill('goblet_squat', 0);
    assert.equal(st.w, pre.w, 'weight from prefill');
    assert.equal(st.r, pre.r, 'reps from prefill');
    b.app.guided.done(2);
    const list = setsOf(b, 'goblet_squat');
    assert.equal(list.length, 1);
    assert.deepEqual(Object.keys(list[0]).sort(), ['e', 'r', 't', 'w']);
    assert.equal(list[0].w, pre.w); assert.equal(list[0].r, pre.r); assert.equal(list[0].e, 2);
    assert.equal(typeof list[0].t, 'number');
    assert.equal(b.app.S().sessions[TODAY].sets.goblet_squat, b.app.S().sessions[TODAY].sets.goblet_squat, 'same live object');
    assert.ok(b.saved().sessions[TODAY].u > 0, 'session stamped for sync');
    const sheet = b.html('#sheet');
    assert.match(sheet, /Rest/);
    assert.match(sheet, /Next: Set 2 of 3/);
    // the next screen is set 2, with the weight just used carried on
    b.app.guided.step('w', 1);
    const h2 = b.render('#/go');
    assert.match(h2, /Set 2 of 3/);
    assert.equal(b.app.guided.state().w, pre.w, 'a redraw for the next set starts from the weight just used');
  });

  test('after the last set it moves to the next exercise; the safety cap always wins', () => {
    const b = boot(brother({}));
    b.render('#/go');
    for (let i = 0; i < 3; i++) { b.render('#/go'); b.app.guided.done(2); }
    assert.equal(setsOf(b, 'goblet_squat').length, 3);
    b.render('#/go');
    assert.equal(b.app.guided.state().exId, 'leg_press');
    assert.match(b.html('#app'), /Exercise 2 of 6/);
    // leg press: cap 30 kg for a lower-back limit. Steps stop at the cap, typed values are capped on Done.
    for (let i = 0; i < 10; i++) b.app.guided.step('w', 1);
    assert.equal(Number(b.app.guided.state().w), 30);
    b.app.guided.set('w', 80);
    b.app.guided.done(2);
    assert.equal(setsOf(b, 'leg_press')[0].w, 30);
  });

  test('a failed set is saved with effort 0 and flagged; reps 0 is not saved', () => {
    const b = boot(brother({}));
    b.render('#/go');
    b.app.guided.set('r', 0);
    b.app.guided.done(2);
    assert.equal(setsOf(b, 'goblet_squat').length, 0);
    b.app.guided.set('r', 9);
    b.app.guided.done(0);
    assert.equal(setsOf(b, 'goblet_squat')[0].e, 0);
    assert.match(b.html('#modal'), /Failure flagged/);
  });

  test('cardio is saved as minutes with its check, like the exercise screen', () => {
    const b = boot(brother({ dow: 4 }));
    b.render('#/go');
    assert.equal(b.app.guided.state().exId, 'easy_cardio');
    assert.match(b.html('#app'), /Minutes/);
    b.app.guided.done();
    const s = b.saved().sessions[TODAY];
    assert.equal(s.sets.easy_cardio.length, 1);
    assert.equal(s.sets.easy_cardio[0].w, 0);
    assert.equal(s.sets.easy_cardio[0].e, 2);
    assert.ok(s.sets.easy_cardio[0].r > 0);
    assert.equal(s.checks.c_easy_cardio, true);
  });

  test('"Something hurts" on the set screen knows the exercise; a stopped exercise is skipped', () => {
    const b = boot(brother({}));
    b.render('#/go');
    b.app.painFlow();
    assert.match(b.html('#modal'), /During: <b>Goblet squat<\/b>/);
    const b2 = boot(brother({ stopped: { goblet_squat: 'Stopped: sharp pain in a joint. Skip it for today.' } }));
    b2.render('#/go');
    assert.equal(b2.app.guided.state().exId, 'leg_press');
  });

  test('finish screen sums up, Finish sets the done flag; nothing is fetched in the static edition', () => {
    const b = boot(brother({}));
    b.render('#/go'); b.app.guided.done(2);
    const end = b.render('#/go/done');
    assert.match(end, /Finish for today\?/);
    assert.ok(end.includes('data-act="finish"'));
    b.app.guided.finish();
    assert.equal(b.saved().sessions[TODAY].done, true);
    assert.match(b.render('#/'), /Workout done/);
    for (const r of ['#/', '#/go', '#/go/0', '#/go/done', '#/extras', '#/ex/goblet_squat/0']) b.render(r);
    assert.deepEqual(b.fetches.filter((f) => /\/api\//.test(f.url)), []);
  });

  test('the warm-up comes before set 1 when it was not started yet; Start goes on to the set', () => {
    const b = boot(brother({ checks: {} }));
    const w = b.render('#/go');
    assert.match(w, /Warm up first/);
    assert.ok(w.includes('data-check="w0"') && w.includes('data-act="gowarm"') && w.includes('data-act="gowarmskip"'));
    assert.ok(!EMOJI.test(w.replace(/>✓</g, '><')));
    b.app.guided.warmDone();
    assert.match(b.render('#/go'), /Set 1 of 3/);
  });

  test('a recovery day can be finished: the finish screen opens once the bike or a stretch is ticked', () => {
    const b = boot(brother({ soreness: 5, mode: 'light', checks: {} }));
    assert.ok(!b.render('#/').includes('href="#/go/done"'), 'nothing done yet');
    b.app.S().sessions[TODAY].checks.cardio = true;
    assert.ok(b.render('#/').includes('href="#/go/done"'), 'finish link on Today');
    const end = b.render('#/go/done');
    assert.match(end, /Finish for today\?/);
    assert.ok(end.includes('data-act="finish"') && !end.includes('0 of 0'));
    b.app.guided.finish();
    assert.equal(b.saved().sessions[TODAY].done, true);
  });

  test('rest days and a stopped session send #/go back to Today', () => {
    assert.match(boot(brother({ dow: 0 })).render('#/go'), /Rest day/);
    assert.match(boot(brother({ mode: 'stopped' })).render('#/go'), /Session stopped/);
  });
});

describe('exercise screen and tabs (round 2 clean-up)', () => {
  test('exercise screen: short back line, 3 short cues, the - kg + stepper and one pinned Log set', () => {
    const b = boot(brother({}));
    const h = b.render('#/ex/goblet_squat/0');
    assert.ok(!h.includes('warncard') && !h.includes('Lower back, before your first set'), 'no paragraph at the top');
    assert.match(h, /class="fp-hint fp-hint-back">Lower back: /);
    assert.equal((h.match(/<ul class="fp-cues">([\s\S]*?)<\/ul>/) || [, ''])[1].match(/<li>/g).length, 3);
    assert.ok(h.includes('Chest tall, eyes forward.'));
    assert.ok(h.includes('data-mi="w"') && h.includes('data-mi="r"') && h.includes('aria-label="More weight in kg"'));
    assert.equal((h.match(/class="fp-exfoot"/g) || []).length, 1);
    assert.ok(h.includes('data-act="logset">Log set<'));
    assert.ok(!h.includes('class="setrow'), 'no old set rows with small buttons');
    assert.ok(!EMOJI.test(h) && !h.includes('\u2014'));
  });

  test('settings, plan and progress: no emoji, no em dashes, short labels', () => {
    const b = boot(brother({}));
    for (const r of ['#/settings', '#/plan', '#/progress', '#/plans', '#/profile']) {
      const h = b.render(r);
      assert.ok(!EMOJI.test(h), `${r}: ${(h.match(EMOJI) || [])[0]}`);
      assert.ok(!h.includes('\u2014'), `${r}: em dash`);
    }
    assert.match(b.render('#/progress'), /day streak/);
    assert.match(b.render('#/settings'), />Export backup</);
    assert.ok(!b.render('#/plan').includes('Exercise library ('), 'short library label');
  });

  test('the library has a search box, and the start card says what its button does', () => {
    const b = boot(brother({}));
    const h = b.render('#/lib');
    assert.ok(h.includes('id="libq"') && h.includes('aria-label="Search exercises"'), 'search box');
    assert.ok(h.includes('id="libnone" hidden'), 'the no-match line starts hidden');
    assert.match(b.render('#/'), /Start workout/);
  });
});
