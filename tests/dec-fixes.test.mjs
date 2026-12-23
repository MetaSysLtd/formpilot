// Bugs found in the December 2026 read-through, each with the real front-end files in node:vm on a clock the
// test controls: the pain form stops timers, Friday's lighter weight, workouts past midnight, custom rowing
// minutes, "Done" on a timer, "Erase everything", and what one account may see or change after another.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, new vm.Script(read(f), { filename: f })]));
const copy = (x) => JSON.parse(JSON.stringify(x));
const at = (day, time) => new Date(`${day}T${time}:00`).getTime();
const MON = '2026-12-14', FRI = '2026-12-18', NEXT_MON = '2026-12-21';

function stub(picks) {
  const props = {}, kids = {};
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (k === 'querySelectorAll') return (sel) => (picks && picks[sel]) || [];
      if (k === 'querySelector') return (sel) => (kids[sel] = kids[sel] || stub());
      if (!(k in props)) props[k] = stub();
      return props[k];
    },
    set(t, k, v) { props[k] = v; return true; },
    deleteProperty(t, k) { delete props[k]; return true; },
    apply() { return stub(); },
  });
}

/** A phone: `store` is its localStorage, so booting twice with the same store is reopening the app. */
function boot({ state, store = new Map(), now = Date.now(), server = null }) {
  if (state) store.set('formpilot.v1', JSON.stringify(state));
  const clock = { now }, ticks = [], els = new Map(), inApp = {};
  const pick = (attr, vals) => vals.map((v) => ({ dataset: { [attr]: v }, classList: { toggle() {} } }));
  const picks = { '[data-w]': pick('w', ['back', 'joint', 'neck', 'muscle']), '[data-k]': pick('k', ['sharp', 'numb', 'dull', 'burn']) };
  const el = (sel) => {
    if (sel === '#stage') return null;
    if (!els.has(sel)) { els.set(sel, stub(sel === '#modal' ? picks : sel === '#app' ? inApp : null)); if (sel === '#modal' || sel === '#sheet') { els.get(sel).hidden = true; els.get(sel).dataset = {}; } }
    return els.get(sel);
  };
  const document = {
    querySelector: el, querySelectorAll: () => [], getElementById: (id) => el('#' + id), createElement: () => stub(), addEventListener() {}, removeEventListener() {},
    documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible',
  };
  const host = server ? 'formpilot.metasysltd.com' : 'metasysltd.github.io';
  const session = new Map(), reloads = [];
  const ls = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  const location = { hostname: host, protocol: 'https:', search: '', pathname: '/', hash: '#/', href: `https://${host}/`, reload() { reloads.push(1); }, assign() {}, replace(h) { location.hash = h; } };
  const window = {
    localStorage: ls(store), sessionStorage: ls(session), location, document, history: { length: 1, replaceState() {}, back() {} },
    navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: true },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, scrollY: 0,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => clock.now },
    fetch: async (url, init) => (server && String(url).includes('/api/') ? server.handle(String(url).replace(/^https?:\/\/[^/]+/, ''), init || {}) : { ok: false, status: 404, headers: { get: () => '' }, json: async () => ({}) }),
  };
  window.window = window;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; };
  Object.assign(window, { setTimeout: later, clearTimeout, setInterval: (fn, ms) => ticks.push({ fn, ms }), clearInterval: (id) => { if (ticks[id - 1]) ticks[id - 1] = null; }, console: { log() {}, warn() {}, error: console.error }, URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  window.__now = () => (server ? (clock.now += 1) : clock.now); // with a server every look at the clock moves it on
  vm.runInContext('(() => { const R = Date; class D extends R { constructor(...a) { if (a.length) super(...a); else super(__now()); } static now() { return __now(); } } globalThis.Date = D; })()', window);
  for (const f of SCRIPTS) SRC[f].runInContext(window);
  const render = (hash) => { location.hash = hash; window.FPApp.route(); return String(el('#app').innerHTML); };
  return {
    window, app: window.FPApp, A: window.FPAccount, store, clock, reloads, render, el, picks, inApp,
    saved: () => JSON.parse(store.get('formpilot.v1')),
    modal: () => (el('#modal').hidden ? '' : String(el('#modal').innerHTML)),
    timerOn: () => el('#sheet').hidden === false,
    run: (secs) => { clock.now += secs * 1000; ticks.filter((t) => t && t.ms === 250).forEach((t) => t.fn()); },
    tapHurt(where, what) {
      window.FPApp.painFlow();
      picks['[data-w]'].find((b) => b.dataset.w === where).onclick(); picks['[data-k]'].find((b) => b.dataset.k === what).onclick();
      el('#modal').querySelector('[data-x=go]').onclick();
    },
  };
}
const day = (dow, sets, more) => Object.assign({ dow, done: false, soreness: 2, energy: 'normal', mode: 'normal', checks: { w0: true }, pain: [], stopped: {}, sets }, more);
const brother = (sessions, more) => Object.assign({
  v: 1, created: '2026-06-01', onboarded: true, startDate: '2026-06-01',
  settings: { rest: 75, coach: false, voice: false, theme: 'system', rotWeeks: 500, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
  sessions, body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {},
}, more);
const set = (w, r, t = 1) => ({ w, r, e: 2, t });

describe('"Something hurts" and the timers', () => {
  const plank = () => {
    // today's plan made of one hold, so the guided workout opens on it
    const b = boot({ state: brother({ [MON]: day(1, {}) }), now: at(MON, '10:00') });
    const X = b.window.FP.exercises, id = Object.keys(X).find((k) => X[k].type === 'time');
    b.window.FP.days[1].items = [{ ex: id }];
    b.render('#/go/0');
    return { b, id };
  };
  test('a hold cannot end, or cover the form, while the form is open; Cancel carries on where it was', () => {
    const { b } = plank();
    b.app.guided.timer(); b.run(10);
    assert.ok(b.timerOn());
    b.app.painFlow(); b.run(600);
    assert.match(b.modal(), /Something hurts/, 'the pain form is still on screen');
    b.el('#modal').querySelector('[data-x=cancel]').onclick(); b.run(1);
    assert.ok(b.timerOn(), 'the time spent on the form does not count');
    b.run(600);
    assert.match(b.modal(), /How hard was that set/);
  });
  test('reporting pain stops the timer, and nothing is logged later', () => {
    const { b, id } = plank();
    b.app.guided.timer(); b.run(10);
    b.tapHurt('back', 'sharp');
    assert.equal(b.timerOn(), false);
    b.run(3000);
    assert.match(b.modal(), /Stop the whole session/);
    assert.equal((b.saved().sessions[MON].sets[id] || []).length, 0);
    assert.equal(b.saved().sessions[MON].mode, 'stopped');
  });
});

describe('weights and minutes', () => {
  const chest = (sessions, now, friday) => { const b = boot({ state: brother(sessions), now }); return b.app.prefill('chest_press_machine', 0, friday ? { ex: 'chest_press_machine', lighter: 0.9 } : { ex: 'chest_press_machine' }).w; };
  test("Friday's chest press starts lighter than Monday, and the next Monday goes back to Monday's weight", () => {
    const mon = { [MON]: day(1, { chest_press_machine: [set(40, 10)] }) };
    assert.equal(chest(mon, at(FRI, '10:00'), true), 35);
    const both = Object.assign({ [FRI]: day(5, { chest_press_machine: [set(35, 10)] }) }, mon);
    assert.equal(chest(both, at(NEXT_MON, '10:00'), false), 40);
    assert.equal(chest(both, at('2026-12-25', '10:00'), true), 35, 'no creeping down week after week');
    assert.equal(chest({ [FRI]: day(5, { chest_press_machine: [set(35, 10)] }) }, at(NEXT_MON, '10:00'), false), 35, 'only a Friday so far: use it');
  });
  test('hip thrust: bodyweight in week 1, then the real starting weight', () => {
    const w = (hist, now) => boot({ state: brother(hist, { startDate: '2026-12-07' }), now }).app.prefill('db_hip_thrust', 0, { ex: 'db_hip_thrust' }).w;
    assert.equal(w({ '2026-12-09': day(3, { db_hip_thrust: [set(0, 12)] }) }, at('2026-12-16', '10:00')), 10);
    assert.equal(w({ '2026-12-09': day(3, { db_hip_thrust: [set(0, 12)] }), '2026-12-16': day(3, { db_hip_thrust: [set(0, 12)] }) }, at('2026-12-23', '10:00')), 0, 'staying at bodyweight in week 2 is respected');
  });
  test('rowing in your own plan keeps your minutes; the original plan still builds up to 8', () => {
    const b = boot({ state: brother({}), now: at(MON, '10:00') });
    b.window.FP.days[1].items = [{ ex: 'rowing_machine', minutes: 20 }];
    assert.match(b.render('#/go/0'), /value="20"/);
    const c = boot({ state: brother({}), now: at(MON, '10:00') });
    c.window.FP.days[1].items = [{ ex: 'rowing_machine' }];
    assert.match(c.render('#/go/0'), /value="8"/);
  });
  test('calf raises at bodyweight are never told to add 1 kg or that the cap is 0 kg', () => {
    const two = { [MON]: day(1, { calf_raise: [set(0, 15), set(0, 15, 2)] }), '2026-12-16': day(3, { calf_raise: [set(0, 15), set(0, 15, 2)] }) };
    const h = boot({ state: brother(two), now: at(FRI, '10:00') }).render('#/ex/calf_raise/0');
    assert.ok(!/Ready to|safety cap of/i.test(h));
  });
  test("notes written for one person are gone from everyone's exercises", () => {
    assert.ok(!/wrecked your calves|after your last session|keep Friday/.test(read('data.js')));
  });
});

describe('"Done" on a running timer', () => {
  test('cardio logs the minutes really done; a wrong tap logs nothing', () => {
    const b = boot({ state: brother({}), now: at(MON, '10:00') });
    b.window.FP.days[1].items = [{ ex: 'bike' }, { ex: 'goblet_squat' }];
    const done = () => { const btn = { dataset: { t: 'skip' } }; b.window.document.querySelectorAll = (sel) => (sel === '#sheet [data-t]' ? [btn] : []); return btn; };
    let btn = done(); b.render('#/go/0'); b.app.guided.timer(); b.run(2); btn.onclick();
    assert.equal((b.saved().sessions[MON] || { sets: {} }).sets.bike, undefined);
    btn = done(); b.app.guided.timer(); b.run(7 * 60); btn.onclick();
    assert.equal(b.saved().sessions[MON].sets.bike[0].r, 7);
  });
});

describe('a workout that runs past midnight', () => {
  const late = () => brother({ [MON]: day(1, { chest_press_machine: [set(40, 10, at(MON, '23:50'))] }) });
  test('stays on the day it started, then the new day begins', () => {
    const b = boot({ state: late(), now: at('2026-12-15', '00:05') });
    assert.equal(b.app.todayKey(), MON);
    assert.match(b.render('#/'), /MONDAY|Monday/);
    b.clock.now = at('2026-12-15', '01:30');
    assert.equal(b.app.todayKey(), '2026-12-15');
  });
  test('a normal morning, or a new workout already started, is today', () => {
    assert.equal(boot({ state: late(), now: at('2026-12-15', '07:00') }).app.todayKey(), '2026-12-15');
    const s = late(); s.sessions['2026-12-15'] = day(2, { lat_pulldown: [set(30, 10, at('2026-12-15', '00:04'))] });
    assert.equal(boot({ state: s, now: at('2026-12-15', '00:05') }).app.todayKey(), '2026-12-15');
  });
});

// ---------- accounts: a small stand-in for the server ----------
function makeServer() {
  const sv = { user: null, users: {} };
  sv.add = (id) => (sv.users[id] = { id, rev: 0, state: null });
  sv.handle = async (path, init) => {
    const u = sv.user && sv.users[sv.user], body = init.body ? JSON.parse(init.body) : {};
    const j = (status, d) => ({ ok: status < 300, status, headers: { get: () => 'application/json' }, json: async () => copy(d) });
    if (path === '/api/me') return j(200, { user: u ? { id: u.id, email: `${u.id}@example.com`, name: '' } : null, entitlement: u ? { pro: true, plan: 'yearly', status: 'active', until: null, cancelAtPeriodEnd: false } : { pro: false }, foundersLeft: 10, hasBilling: false, paid: null, admin: false });
    if (path === '/api/auth/logout') { sv.user = null; return j(200, { ok: true }); }
    if (path === '/api/account') { if (!u) return j(401, { error: 'signed_out' }); delete sv.users[u.id]; sv.user = null; return j(200, { ok: true }); }
    if (path === '/api/sync') {
      if (!u) return j(401, { error: 'signed_out' });
      if (init.method === 'GET') return j(200, { rev: u.rev, state: u.state });
      if (body.baseRev !== u.rev) return j(409, { error: 'conflict', rev: u.rev, state: u.state });
      u.state = body.state; u.rev++; return j(200, { rev: u.rev });
    }
    return j(404, {});
  };
  return sv;
}
async function phoneOfA() {
  const server = makeServer(), store = new Map(); server.add('A'); server.user = 'A';
  const b = boot({ store, server }); await b.A.refresh(); b.app.save(); await b.A.syncNow();
  const S = b.app.S();
  S.onboarded = true; S.settings.rest = 90; S.settings.caps.leg_press = 55; S.sessions['2026-12-01'] = day(2, { leg_press: [set(20, 10, 1000)] }, { u: 1000 }); b.app.save();
  await b.A.syncNow();
  assert.equal(server.users.A.state.settings.rest, 90);
  return { b, server, store };
}
const eraseTap = (b) => {
  const btn = { dataset: { act: 'reset' } };
  b.inApp['[data-act]'] = [btn];
  b.render('#/settings'); btn.onclick(btn); b.el('#modal').querySelector('#ry').onclick();
};

describe('erase, sign-out and switching accounts', () => {
  test('erasing the phone, using it, then signing back in leaves the cloud backup as it was', async () => {
    const { b, server, store } = await phoneOfA();
    await b.A.signOut(); eraseTap(b);
    assert.equal(b.reloads.length, 1);
    const c = boot({ store, server, now: b.clock.now + 60000 }); c.app.save(); // any setting saved on the emptied phone
    await c.A.refresh(); // the opening check, still signed out
    server.user = 'A'; await c.A.refresh();
    assert.equal((await c.A.syncNow()).ok, true, 'the sync really ran');
    assert.equal(server.users.A.state.settings.rest, 90);
    assert.equal(server.users.A.state.settings.caps.leg_press, 55);
    assert.ok(c.app.S().sessions['2026-12-01'], 'the workouts come back');
  });
  test('"Erase everything" also removes the spare copy from an import and the AI chat', async () => {
    const { b, store } = await phoneOfA();
    store.set('formpilot.v1.bak', '{"sessions":{}}'); store.set('formpilot.aichat', '{"v":1,"turns":[]}'); store.set('formpilot.ai', '{}');
    eraseTap(b); b.app.save();
    for (const k of ['formpilot.v1', 'formpilot.v1.bak', 'formpilot.edits', 'formpilot.sync', 'formpilot.aichat', 'formpilot.ai']) assert.ok(!store.has(k), `${k} is still on the phone`);
  });
  test('after another account was combined with this phone, the first account is asked again', async () => {
    const { b, server, store } = await phoneOfA();
    store.set('formpilot.linked', '["A"]'); await b.A.signOut();
    server.add('B').state = Object.assign(copy(b.app.S()), { sessions: { '2026-11-11': day(3, { leg_press: [set(10, 10, 5)] }, { u: 5 }) } }); server.users.B.rev = 1; server.user = 'B';
    await b.A.refresh(); assert.equal(b.A.syncStatus().enabled, false, 'B is asked first');
    store.set('formpilot.linked', '["A","B"]'); await b.A.syncNow(); await b.A.signOut();
    server.user = 'A'; await b.A.refresh(); await b.A.syncNow();
    assert.equal(b.A.syncStatus().enabled, false);
    assert.ok(server.users.A.state.sessions['2026-12-01']);
    assert.ok(!server.users.A.state.sessions['2026-11-11'], "B's workouts are not in A's backup");
  });
  test('the AI chat goes away on sign-out and when somebody else signs in', async () => {
    const chat = JSON.stringify({ v: 1, turns: [{ id: 'x', role: 'user', text: 'private', at: 1 }] });
    const { b, server, store } = await phoneOfA();
    store.set('formpilot.aichat', chat); await b.A.refresh();
    assert.ok(store.has('formpilot.aichat'), 'the same person keeps the chat');
    server.user = null; await b.A.refresh(); server.add('B'); server.user = 'B'; await b.A.refresh(); // signed out elsewhere, then B
    assert.ok(!store.has('formpilot.aichat'));
    store.set('formpilot.aichat', chat); await b.A.signOut();
    assert.ok(!store.has('formpilot.aichat'));
  });
  test('deleting after being signed out elsewhere says so, and never claims the account is gone', async () => {
    const { b, server } = await phoneOfA(); server.user = null;
    const said = []; b.app.toast = (t) => said.push(t);
    const p = b.A.deleteAccount(), m = b.el('#modal');
    m.querySelector('[data-fpa-d=next]').onclick(); m.querySelector('#fpa-del').value = 'DELETE'; m.querySelector('#fpa-del').oninput();
    await m.querySelector('[data-fpa-d=yes]').onclick();
    assert.equal(await p, false);
    assert.ok(server.users.A);
    assert.match(said.join(' '), /nothing was deleted/);
  });
});

describe('review fixes: urgent signs, import, odd numbers, rest timer', () => {
  const tap = (b, sel) => b.el('#modal').querySelector(sel).onclick();
  const LIFT = 'chest_press_machine';
  test('chest pain, dizziness or breathlessness: its own choice, stops the whole session, says to get help', () => {
    const b = boot({ state: brother({ [MON]: day(1, { [LIFT]: [set(20, 10)] }) }), now: at(MON, '10:00') });
    b.render('#/go/0');
    b.app.guided.done(2);
    assert.ok(b.timerOn());
    b.app.painFlow();
    assert.match(b.modal(), /data-x="urgent"><b>Chest pain, dizzy or short of breath/);
    tap(b, '[data-x=urgent]');
    const words = b.window.FPAI && b.modal().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.match(words, /call your local emergency number now\. Even if it settles, see a doctor before you train again\./);
    assert.ok(read('ai.js').includes(words.match(/Please stop[\s\S]*train again\./)[0]), 'the same words as the AI coach');
    assert.equal(b.timerOn(), false);
    const s = b.saved().sessions[MON];
    assert.equal(s.mode, 'stopped'); assert.equal(s.pain[0].where, 'chest'); assert.equal(s.sets[LIFT].length, 2, 'the logged sets stay');
    for (const h of ['#/', '#/extras', '#/go/0']) {
      const html = b.render(h);
      assert.match(html, /emergency number/); assert.ok(!/href="#\/go"|data-stretch|data-cardio|data-act="godone"/.test(html), `${h}: nothing to train with`);
    }
  });
  test('"normal training" still names the urgent signs', () => {
    const b = boot({ state: brother({ [MON]: day(1, {}) }), now: at(MON, '10:00') });
    b.tapHurt('muscle', 'dull');
    assert.match(b.modal(), /normal training/); assert.match(b.modal(), /data-x="urgent"/);
  });
  test('after a back stop: no warm-up that day, and the next training day asks first', () => {
    const b = boot({ state: brother({ [MON]: day(1, {}) }), now: at(MON, '10:00') });
    b.render('#/'); b.tapHurt('back', 'dull');
    assert.ok(!/#\/extras|data-check|data-stretch/.test(b.render('#/') + b.render('#/extras')));
    const next = boot({ store: b.store, now: at('2026-12-16', '10:00') });
    assert.match(next.render('#/'), /Your back hurt last time[\s\S]*data-act="resttoday"/);
    // a training day in between clears it
    const later = boot({ state: brother({ [MON]: day(1, {}, { mode: 'stopped', stopAt: 5, pain: [{ t: 5, where: 'back', what: 'dull' }] }), '2026-12-15': day(2, { [LIFT]: [set(20, 10)] }) }), now: at('2026-12-16', '10:00') });
    assert.ok(!/hurt last time/.test(later.render('#/')));
  });
  test('import compares and asks first; Cancel changes nothing; Replace keeps a copy that Undo puts back', () => {
    const b = boot({ state: brother({ [MON]: day(1, { [LIFT]: [set(20, 10)] }) }), now: at(MON, '10:00') });
    const file = JSON.stringify(brother({}));
    b.app.importBackup(file);
    assert.match(b.modal(), /This phone<\/small><b>1 workout<[\s\S]*The file<\/small><b>0 workouts<[\s\S]*no workouts, and this phone has 1/);
    assert.equal(Object.keys(b.saved().sessions).length, 1, 'nothing replaced yet');
    tap(b, '[data-x=no]');
    assert.equal(b.modal(), ''); assert.ok(b.saved().sessions[MON].sets[LIFT]);
    b.app.importBackup(file); tap(b, '[data-x=yes]');
    assert.ok(!(b.saved().sessions[MON] || { sets: {} }).sets[LIFT]);
    assert.match(b.modal(), /Backup restored[\s\S]*data-x="undo"/);
    tap(b, '[data-x=undo]');
    assert.ok(b.saved().sessions[MON].sets[LIFT], 'back again'); assert.equal(b.reloads.length, 1);
  });
  test('import: no room for the spare copy means asking again, and a bad file changes nothing', () => {
    const b = boot({ state: brother({ [MON]: day(1, { [LIFT]: [set(20, 10)] }) }), now: at(MON, '10:00') });
    const put = b.window.localStorage.setItem;
    b.window.localStorage.setItem = (k, v) => { if (k === 'formpilot.v1.bak') throw new Error('full'); put(k, v); };
    b.app.importBackup(JSON.stringify(brother({}))); tap(b, '[data-x=yes]');
    assert.match(b.modal(), /cannot be undone/); assert.ok(b.saved().sessions[MON].sets[LIFT]);
    tap(b, '[data-x=no]'); b.app.importBackup('{"hello":1}');
    assert.equal(b.modal(), ''); assert.ok(b.saved().sessions[MON].sets[LIFT]);
  });
  test('9999 kg or 999 reps is asked about before the effort sheet; normal numbers are not', () => {
    const b = boot({ state: brother({ '2026-12-07': day(1, { [LIFT]: [set(20, 10)] }), [MON]: day(1, {}) }), now: at(MON, '10:00') });
    const i = b.window.FP.days[1].items.findIndex((x) => x.ex === LIFT);
    b.render('#/go/' + i);
    for (const [f, v] of [['w', 9999], ['w', 200], ['r', 999]]) {
      b.app.guided.set('w', 20); b.app.guided.set('r', 10); b.app.guided.set(f, v); b.app.guided.done();
      assert.match(b.modal(), /Log [\d,.]+ kg × [\d,.]+\?/, `${f} ${v}`); tap(b, '[data-x=no]');
      assert.equal((b.saved().sessions[MON].sets[LIFT] || []).length, 0);
    }
    b.app.guided.set('r', 10); b.app.guided.set('w', 25); b.app.guided.done();
    assert.match(b.modal(), /How hard was that set/);
  });
  test('the set screen shows the target, last time, the sets logged today, and only logged sets as filled', () => {
    const b = boot({ state: brother({ '2026-12-07': day(1, { [LIFT]: [set(20, 10), set(20, 9)] }), [MON]: day(1, { [LIFT]: [set(22.5, 11)] }) }), now: at(MON, '10:00') });
    const i = b.window.FP.days[1].items.findIndex((x) => x.ex === LIFT), h = b.render('#/go/' + i);
    assert.match(h, /Target 10–12<[\s\S]*Last time 20 kg × 10, 9</);
    assert.match(h, /data-goedit="0"[\s\S]*22\.5 kg × 11/);
    assert.equal((h.match(/<i class="on">/g) || []).length, 1); assert.equal((h.match(/<i class="now">/g) || []).length, 1);
  });
  test('a rest timer carries on after the app is reopened, and is dropped once it is over', () => {
    const b = boot({ state: brother({ [MON]: day(1, {}) }), now: at(MON, '10:00') });
    b.render('#/go/0'); b.app.guided.done(2);
    assert.ok(b.timerOn());
    const again = boot({ store: b.store, now: b.clock.now + 20000 });
    assert.ok(again.timerOn()); assert.match(String(again.el('#sheet').innerHTML), /Next: Set 2/);
    const late = boot({ store: again.store, now: b.clock.now + 3600000 });
    assert.equal(late.timerOn(), false); assert.equal(late.store.has('formpilot.rest'), false);
  });
});

describe('cardio that outlives the app being closed, and the slim timer', () => {
  const cardio = (now, more) => {
    const b = boot(Object.assign({ state: brother({ [MON]: day(1, {}) }), now }, more));
    b.window.FP.days[1].items = [{ ex: 'low_impact_circuit', minutes: 15 }];
    return b;
  };
  const sheet = (b) => String(b.el('#sheet').innerHTML);
  const reopen = (b, secs) => {
    const again = boot({ store: b.store, now: b.clock.now + secs * 1000 });
    again.window.FP.days[1].items = [{ ex: 'low_impact_circuit', minutes: 15 }];
    return again;
  };
  const started = () => { const b = cardio(at(MON, '10:00')); b.render('#/go/0'); b.app.guided.timer(); return b; };
  test('reopened in the middle: the right phase, the right time left, and it logs the whole session at the end', () => {
    const b = started(); b.run(130);
    const again = reopen(b, 95);
    assert.ok(again.timerOn());
    assert.match(sheet(again), /Low-impact cardio rounds/); assert.match(sheet(again), /11:15/);
    assert.match(again.render('#/'), /Continue workout/); assert.doesNotMatch(again.render('#/'), /Start workout/);
    again.render('#/go/0');
    assert.match(sheet(again), /Round 2 of 11[\s\S]*11:15 left in total/);
    again.run(676);
    assert.equal(again.timerOn(), false);
    assert.equal(again.saved().sessions[MON].sets.low_impact_circuit[0].r, 15);
  });
  test('over while the app was closed: it asks, and logs only on yes', () => {
    const b = started(); b.run(60);
    const again = reopen(b, 3600);
    assert.equal(again.timerOn(), false); assert.match(again.modal(), /Log 15 min/);
    assert.ok(!(again.saved().sessions[MON].sets.low_impact_circuit || []).length);
    again.el('#modal').querySelector('[data-x=yes]').onclick();
    assert.equal(again.saved().sessions[MON].sets.low_impact_circuit[0].r, 15);
    assert.equal(again.store.has('formpilot.rest'), false);
  });
  test('the next day, or after a pain stop, nothing comes back', () => {
    const b = started(); b.run(60);
    const next = reopen(b, 86400);
    assert.equal(next.timerOn(), false); assert.equal(next.modal(), '');
    const c = started(); c.run(120); c.tapHurt('back', 'sharp');
    const after = reopen(c, 5);
    assert.equal(after.timerOn(), false); assert.equal(after.modal(), '');
    assert.equal(after.saved().sessions[MON].sets.low_impact_circuit[0].r, 2, 'the minutes done before the pain are kept');
  });
  test('on Today the timer is a slim bar with one button, on the set screen it is the big one again', () => {
    const b = started(); b.run(20);
    b.render('#/'); assert.match(sheet(b), /fp-slimbtn/); assert.doesNotMatch(sheet(b), /data-t="skip"/);
    b.render('#/plan'); assert.match(sheet(b), /fp-slimbtn/);
    b.render('#/go/0'); assert.match(sheet(b), /data-t="skip"/); assert.ok(b.timerOn());
  });
  test('finishing the workout from another screen logs the cardio still running', () => {
    const b = started(); b.run(300); b.render('#/');
    b.app.guided.finish();
    assert.equal(b.timerOn(), false); assert.equal(b.saved().sessions[MON].sets.low_impact_circuit[0].r, 5);
  });
  test('a skipped warm-up is not asked again the same day, and is the next day', () => {
    const b = cardio(at(MON, '10:00')); b.app.guided.warmDone();
    assert.equal(JSON.parse(b.store.get('formpilot.steps')).warm, true);
    const same = reopen(b, 60); assert.match(same.render('#/go'), /fp-go-set/);
    const later = boot({ store: b.store, now: at(NEXT_MON, '10:00') });
    assert.doesNotMatch(later.render('#/go'), /fp-go-set/);
  });
});

describe('pounds, recommendations and the attendance grid', () => {
  const lb = (sessions, more) => boot({ state: brother(sessions, Object.assign({ profile: { units: 'lb', level: 'new', goal: 'general', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: true } } }, more)), now: at(MON, '10:00') });
  const pounds = (b, kg) => b.window.FPProfile.fromKg(kg);
  test('suggested weights exist in lb and never pass the safety cap', () => {
    const b = lb({}), X = b.window.FP.exercises;
    for (const id of Object.keys(X)) {
      if (!b.app.usesWeight(id)) continue;
      const w = b.app.prefill(id, 0, null).w; if (!w) continue;
      assert.equal((pounds(b, w) * 10) % 25, 0, `${id}: ${pounds(b, w)} lb`);
      const cap = X[id].cap && b.app.S().settings.caps[X[id].cap];
      if (typeof cap === 'number') assert.ok(w <= cap + 1e-6, `${id}: ${w} kg over the ${cap} kg cap`);
    }
  });
  test('+ and - land on the next real weight; a weight typed in lb comes back as typed', () => {
    const b = lb({ '2026-12-07': day(1, { db_curl: [set(9.979, 10)] }) });
    assert.equal(pounds(b, b.app.prefill('db_curl', 0, null).w), 22);
    b.window.FP.days[1].items = [{ ex: 'db_curl' }]; b.render('#/go/0');
    const step = (from, d) => { b.app.guided.set('w', from); b.app.guided.step('w', d); return b.app.guided.state().w; };
    const s = step(0, 1);
    assert.ok(s === 2.5 || s === 5); assert.equal(step(13, 1), 15); assert.equal(step(13, -1), s === 5 ? 10 : 12.5); assert.equal(step(15, 1), 15 + s);
  });
  test('kilos stay exactly as they were', () => {
    const b = boot({ state: brother({ '2026-12-07': day(1, { db_curl: [set(7, 10)] }) }), now: at(MON, '10:00') });
    assert.equal(b.app.prefill('db_curl', 0, null).w, 7);
  });
  test('"Recommended" never means more days than the person trains, or a place they do not have', () => {
    const P = boot({ state: brother({}), now: at(MON, '10:00') }).window.FPProfile;
    const p = (o) => Object.assign({ level: 'new', goals: ['general'], styles: ['weights'], places: ['gym'], kit: [], trainDays: [1, 3, 5], minutes: 60, limits: {} }, o);
    assert.equal(P.recommendTag(p({ limits: { back: true } })), '', 'six gym days for somebody with three');
    assert.equal(P.recommendTag(p({ limits: { back: true }, trainDays: [1, 2, 3, 4, 5, 6] })), 'back_friendly_6');
    assert.equal(P.recommendTag(p({})), 'full_body_3');
  });
  test('days before the first day are blank, days to come are outlined', () => {
    const b = boot({ state: brother({}, { created: '2026-12-16', startDate: '2026-12-14' }), now: at('2026-12-16', '10:00') });
    const cells = [...b.render('#/progress').matchAll(/<i class="([a-z0-9]*)" title="([\d-]+)">/g)].reduce((o, m) => { o[m[2]] = m[1]; return o; }, {});
    assert.equal(cells['2026-12-07'], 'off'); assert.equal(cells['2026-12-15'], 'off');
    assert.equal(cells['2026-12-16'], 'todo'); assert.equal(cells['2026-12-20'], 'rest');
    const old = boot({ state: brother({}), now: at('2026-12-16', '10:00') });
    assert.match(old.render('#/progress'), /<i class="" title="2026-12-15">/, 'a training day nobody logged still shows');
  });
});

test('"Hurts to walk": rest and stretching first, a doctor line, and movement only folded away', () => {
  const b = boot({ state: brother({ [MON]: day(1, {}, { mode: 'light', soreness: 5, checks: {} }) }), now: at(MON, '10:00') });
  for (const hash of ['#/', '#/extras']) {
    const h = b.render(hash);
    assert.match(h, /see a doctor/); assert.doesNotMatch(h, /steps<\/button>/);
    assert.ok(h.indexOf('data-cardio') > h.indexOf('Walking feels comfortable again?'), hash);
  }
  assert.match(b.render('#/'), /class="fp-start" href="#\/extras"/);
});

test('plan builder: the reason a plan was not saved is in the bar with the button, and takes the focus', () => {
  const heard = {}, focused = [], root = { innerHTML: '', dataset: {}, contains: () => true, addEventListener: (t, f) => { (heard[t] = heard[t] || []).push(f); }, querySelector: (s) => ({ focus: () => focused.push(s), scrollIntoView() { focused.push('scroll ' + s); } }) };
  const S = { onboarded: true, sessions: {}, settings: {}, profile: { units: 'kg' } };
  const w = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { hash: '#/plans/new' }, addEventListener() {},
    document: { getElementById: (id) => (id === 'fpp-b' ? root : null), querySelector: () => null, addEventListener() {} },
    FPApp: { S: () => S, save() {}, route() {}, toast() {} }, FPAccount: { isPro: () => true }, console, setTimeout, clearTimeout,
  };
  w.window = w; vm.createContext(w);
  for (const f of ['data.js', 'templates.js', 'profile.js', 'plans.js']) SRC[f].runInContext(w);
  root.innerHTML = w.FPPlans.viewBuilder('new'); w.FPPlans.mountBuilder('new');
  const tap = (d) => { const b = { dataset: d, disabled: false, closest: () => b }; heard.click.forEach((f) => f({ target: b })); };
  const bar = () => root.innerHTML.slice(root.innerHTML.lastIndexOf('fpp-savebar'));
  tap({ a: 'save' });
  assert.match(bar(), /role="alert"[^>]*>Pick at least one training day\./); assert.ok(focused.includes('#fpp-err'));
  tap({ a: 'toggle', d: '1' }); assert.doesNotMatch(bar(), /role="alert"/);
  tap({ a: 'save' });
  assert.match(bar(), /role="alert"[^>]*>Add at least one exercise to Monday, or make it a rest day\./); assert.ok(focused.includes('scroll .fpp-tabs'));
});
