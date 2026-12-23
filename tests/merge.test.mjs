// Tests for FPAccount.mergeState and the sync loop (account.js). Run: node --test tests/merge.test.mjs
// account.js is a browser IIFE; it is loaded with node:vm so it works whatever package.json "type" says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../account.js', import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

function loadPure() {
  const ctx = { module: { exports: {} }, console };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx, { filename: 'account.js' });
  return ctx.module.exports;
}
const { mergeState: rawMerge } = loadPure();
const mergeState = (a, b, o) => plain(rawMerge(a, b, o));

// ---------- builders ----------
const set = (w, r, t, e = 2) => ({ w, r, e, t });
const sess = (over) => Object.assign({ dow: 4, soreness: null, mode: 'normal', checks: {}, sets: {}, done: false, pain: [], stopped: {} }, over);
const state = (over) => Object.assign({
  v: 1, created: '2026-11-01', onboarded: true, startDate: '2026-11-02',
  settings: { rest: 75, coach: false, voice: true, theme: 'system', rotWeeks: 5, caps: { leg_press: 30 } },
  sessions: {}, body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {}, updatedAt: 1000,
}, over);
const ts = (list) => list.map((s) => s.t);

// =====================================================================
// Pure merge
// =====================================================================
test('days logged on different phones are all kept', () => {
  const a = state({ sessions: { '2026-12-01': sess({ u: 10, sets: { bench: [set(20, 10, 1)] } }) } });
  const b = state({ sessions: { '2026-12-02': sess({ u: 20, sets: { squat: [set(30, 8, 2)] } }) } });
  const m = mergeState(a, b);
  assert.deepEqual(Object.keys(m.sessions).sort(), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(m.sessions['2026-12-01'].sets.bench, [set(20, 10, 1)]);
  assert.deepEqual(m.sessions['2026-12-02'].sets.squat, [set(30, 8, 2)]);
});

test('same day, two phones, different exercises: newer u wins scalars, every set survives', () => {
  const day = '2026-12-10';
  const a = state({ sessions: { [day]: sess({ u: 100, soreness: 2, checks: { w_0: true }, sets: { bench: [set(20, 10, 11), set(20, 9, 12)] } }) } });
  const b = state({ sessions: { [day]: sess({ u: 200, soreness: 4, checks: { w_1: true }, sets: { squat: [set(40, 8, 21), set(40, 8, 22), set(40, 7, 23)] } }) } });
  for (const m of [mergeState(a, b), mergeState(b, a)]) {
    const s = m.sessions[day];
    assert.deepEqual(ts(s.sets.bench), [11, 12]);
    assert.deepEqual(ts(s.sets.squat), [21, 22, 23]);
    assert.equal(s.soreness, 4, 'newer phone soreness');
    assert.deepEqual(s.checks, { w_1: true }, 'checks follow the newer edit');
    assert.equal(s.u, 200);
  }
});

test('same day, same exercise, both phones logged offline: union ordered by time, no duplicates', () => {
  const day = '2026-12-10';
  const shared = set(20, 10, 100);
  const a = state({ sessions: { [day]: sess({ u: 300, sets: { bench: [shared, set(22.5, 8, 300)] } }) } });
  const b = state({ sessions: { [day]: sess({ u: 250, sets: { bench: [shared, set(20, 9, 250)] } }) } });
  const m = mergeState(a, b);
  assert.deepEqual(ts(m.sessions[day].sets.bench), [100, 250, 300]);
  assert.deepEqual(ts(mergeState(b, a).sessions[day].sets.bench), [100, 250, 300]);
});

test('missing or equal u: union of sets, longest list kept in full', () => {
  const day = '2026-12-09';
  const a = state({ sessions: { [day]: sess({ sets: { row: [set(30, 10, 1), set(30, 10, 2), set(30, 9, 3)] } }) } });
  const b = state({ sessions: { [day]: sess({ sets: { row: [set(30, 10, 1)], curl: [set(8, 12, 5)] } }) } });
  const m = mergeState(a, b);
  assert.deepEqual(ts(m.sessions[day].sets.row), [1, 2, 3]);
  assert.deepEqual(ts(m.sessions[day].sets.curl), [5]);
  assert.equal(m.sessions[day].u, undefined);
});

test('sets without a timestamp are deduped by content and never dropped', () => {
  const day = '2026-12-08';
  const a = state({ sessions: { [day]: sess({ sets: { press: [{ w: 10, r: 10 }, { w: 12, r: 8 }] } }) } });
  const b = state({ sessions: { [day]: sess({ sets: { press: [{ w: 10, r: 10 }] } }) } });
  assert.deepEqual(mergeState(a, b).sessions[day].sets.press, [{ w: 10, r: 10 }, { w: 12, r: 8 }]);
});

test('pain reports are always unioned; a stopped session stays stopped on a tie', () => {
  const day = '2026-12-10';
  const p1 = { t: 5, where: 'back', what: 'sharp', ex: 'rdl' };
  const p2 = { t: 9, where: 'joint', what: 'dull', ex: 'bench' };
  const a = state({ sessions: { [day]: sess({ mode: 'stopped', pain: [p1], stopped: { rdl: 'Stopped' } }) } });
  const b = state({ sessions: { [day]: sess({ mode: 'normal', pain: [p2], stopped: { bench: 'Stopped' } }) } });
  const s = mergeState(a, b).sessions[day];
  assert.deepEqual(s.pain, [p1, p2]);
  assert.equal(s.mode, 'stopped');
  assert.deepEqual(Object.keys(s.stopped).sort(), ['bench', 'rdl']);
  // a "resume" tapped after the stop is respected
  const c = state({ sessions: { [day]: sess({ u: 50, mode: 'stopped', stopAt: 50, pain: [p1] }) } });
  const d = state({ sessions: { [day]: sess({ u: 80, mode: 'normal', resumeAt: 80, pain: [p1] }) } });
  assert.equal(mergeState(c, d).sessions[day].mode, 'normal');
  assert.equal(mergeState(c, d).sessions[day].done, false);
  // but a later unrelated edit on the other phone (a logged set) never un-stops it
  const e = state({ sessions: { [day]: sess({ u: 50, mode: 'stopped', stopAt: 50, pain: [p1], stopped: { rdl: 'Stopped' }, stopExAt: { rdl: 50 } }) } });
  const f = state({ sessions: { [day]: sess({ u: 90, mode: 'normal', pain: [] }) } });
  const ef = mergeState(e, f).sessions[day];
  assert.equal(ef.mode, 'stopped');
  assert.deepEqual(Object.keys(ef.stopped), ['rdl']);
  // resuming one exercise after its stop clears only that one
  const g = state({ sessions: { [day]: sess({ u: 95, mode: 'normal', resumeAt: 95, resumeExAt: { rdl: 95 } }) } });
  const eg = mergeState(e, g).sessions[day];
  assert.equal(eg.mode, 'normal');
  assert.deepEqual(eg.stopped, {});
});

test('done is kept if either phone finished the workout', () => {
  const day = '2026-12-10';
  const a = state({ sessions: { [day]: sess({ u: 10, done: true }) } });
  const b = state({ sessions: { [day]: sess({ u: 20, done: false, soreness: 3 }) } });
  assert.equal(mergeState(a, b).sessions[day].done, true);
});

test('three-way: an edited set replaces the old one instead of duplicating', () => {
  const day = '2026-12-10';
  const base = { [day]: { bench: [100] } }, baseTime = 1000;
  // this phone edited set 1 after the last sync (new t), the server copy is unchanged
  const local = state({ sessions: { [day]: sess({ u: 2000, sets: { bench: [set(25, 8, 1500)] } }) } });
  const remote = state({ sessions: { [day]: sess({ u: 900, sets: { bench: [set(20, 10, 100)] } }) } });
  assert.deepEqual(ts(mergeState(local, remote, { base, baseTime }).sessions[day].sets.bench), [1500]);
  // the other phone made the edit: follow it
  const local2 = state({ sessions: { [day]: sess({ u: 900, sets: { bench: [set(20, 10, 100)] } }) } });
  const remote2 = state({ sessions: { [day]: sess({ u: 2500, sets: { bench: [set(25, 8, 2400)] } }) } });
  assert.deepEqual(ts(mergeState(local2, remote2, { base, baseTime }).sessions[day].sets.bench), [2400]);
  // without a base the safe answer is a union (nothing lost)
  assert.deepEqual(ts(mergeState(local2, remote2).sessions[day].sets.bench), [100, 2400]);
});

test('three-way: conflicting edits to the same day from two phones keep every new set', () => {
  const day = '2026-12-10';
  const base = { [day]: { bench: [100, 110] } }, baseTime = 1000;
  // phone A: edited bench set 2 and added a third set
  const a = state({ sessions: { [day]: sess({ u: 1200, sets: { bench: [set(20, 10, 100), set(22.5, 8, 1100), set(22.5, 8, 1190)] } }) } });
  // phone B (server): added squats on the same day, did not touch bench
  const b = state({ sessions: { [day]: sess({ u: 1300, sets: { bench: [set(20, 10, 100), set(20, 10, 110)], squat: [set(40, 8, 1250)] } }) } });
  const s = mergeState(a, b, { base, baseTime }).sessions[day];
  assert.deepEqual(ts(s.sets.bench), [100, 1100, 1190], 'A replaced set 110; its edit and new set both kept');
  assert.deepEqual(ts(s.sets.squat), [1250]);
  assert.equal(s.u, 1300);
});

test('three-way never deletes from a side that did not edit that day (restored backup)', () => {
  const day = '2026-12-10';
  const base = { [day]: { bench: [100, 110] } }, baseTime = 1000;
  // local restored an old backup: the day exists but without the sets, and its u is old
  const local = state({ sessions: { [day]: sess({ u: 500, sets: {} }) } });
  const remote = state({ sessions: { [day]: sess({ u: 900, sets: { bench: [set(20, 10, 100), set(20, 10, 110)] } }) } });
  assert.deepEqual(ts(mergeState(local, remote, { base, baseTime }).sessions[day].sets.bench), [100, 110]);
  // and a whole missing day is never treated as a deletion
  const local2 = state({ sessions: {} });
  assert.deepEqual(ts(mergeState(local2, remote, { base, baseTime }).sessions[day].sets.bench), [100, 110]);
});

test('body log: union by date, same date merges fields with the newer state winning', () => {
  const a = state({ updatedAt: 100, body: [{ date: '2026-12-01', weight: 80 }, { date: '2026-12-08', weight: 79, waist: 90 }] });
  const b = state({ updatedAt: 200, body: [{ date: '2026-12-08', weight: 78.5, waist: null, chest: 100 }, { date: '2026-12-09', arm: 33 }] });
  assert.deepEqual(mergeState(a, b).body, [
    { date: '2026-12-01', weight: 80 },
    { date: '2026-12-08', weight: 78.5, waist: 90, chest: 100 },
    { date: '2026-12-09', arm: 33 },
  ]);
});

test('event log: union, deduped, repeats kept as often as one side has them', () => {
  const e1 = { date: '2026-12-01', type: 'rotation_keep', slot: 'a' };
  const e2 = { date: '2026-12-02', type: 'light_day', soreness: 5 };
  const e3 = { date: '2026-12-03', type: 'stop_session', where: 'back' };
  const m = mergeState(state({ log: [e1, e1, e2] }), state({ log: [e1, e2, e3] }));
  assert.deepEqual(m.log, [e1, e1, e2, e3]);
});

test('profile, plans and settings take the side with the newer clock; ties go to the server', () => {
  const a = state({ profile: { name: 'A', _u: 500 }, plans: { active: 'tpl:full_body_3', _u: 100 }, settings: { theme: 'dark' }, _clk: { settings: 900 } });
  const b = state({ profile: { name: 'B', _u: 400 }, plans: { active: 'tpl:upper_lower_4', _u: 300 }, settings: { theme: 'light' }, _clk: { settings: 800 } });
  const m = mergeState(a, b);
  assert.equal(m.profile.name, 'A');
  assert.equal(m.plans.active, 'tpl:upper_lower_4');
  assert.equal(m.settings.theme, 'dark');
  assert.deepEqual(m._clk, { settings: 900 });
  // nobody has a clock: the server (remote) copy wins, so a fresh phone's defaults never overwrite real settings
  const fresh = state({ updatedAt: 9999, settings: { theme: 'system', rest: 75 } });
  const real = state({ updatedAt: 10, settings: { theme: 'dark', rest: 90 } });
  assert.equal(mergeState(fresh, real).settings.rest, 90);
});

test('daily ticks merge per date; created takes the earliest; onboarded is sticky', () => {
  const a = state({ created: '2026-10-01', onboarded: false, daily: { '2026-12-01': { walk: true } } });
  const b = state({ created: '2026-11-15', onboarded: true, daily: { '2026-12-02': { water: true } } });
  const m = mergeState(a, b);
  assert.deepEqual(Object.keys(m.daily).sort(), ['2026-12-01', '2026-12-02']);
  assert.equal(m.created, '2026-10-01');
  assert.equal(m.onboarded, true);
});

test('merge is pure, tolerant of junk, and idempotent', () => {
  const day = '2026-12-10';
  const a = state({ sessions: { [day]: sess({ u: 1, sets: { bench: [set(20, 10, 1)] } }) } });
  const b = state({ sessions: { [day]: sess({ u: 2, sets: { bench: [set(20, 10, 2)] } }) } });
  const ac = JSON.stringify(a), bc = JSON.stringify(b);
  const m = mergeState(a, b);
  assert.equal(JSON.stringify(a), ac); assert.equal(JSON.stringify(b), bc);
  assert.deepEqual(mergeState(m, m), m);
  assert.deepEqual(mergeState(m, b), m);
  assert.deepEqual(mergeState(a, m), m);
  assert.deepEqual(mergeState(a, null).sessions[day].sets.bench, [set(20, 10, 1)]);
  assert.deepEqual(mergeState(null, b).sessions[day].sets.bench, [set(20, 10, 2)]);
  const junk = mergeState(state({ sessions: { [day]: sess({ sets: { bench: [null, set(1, 1, 7)] } }) } }), { sessions: 'nope', body: 5, log: null });
  assert.ok(junk.sessions[day].sets.bench.some((x) => x && x.t === 7));
  assert.ok(Array.isArray(junk.body) && Array.isArray(junk.log));
});

// =====================================================================
// Sync loop with two phones and a fake server
// =====================================================================
function makeClock() {
  const clock = { t: Date.UTC(2026, 11, 10, 12), tick(ms = 1000) { this.t += ms; return this.t; } };
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(clock.t); }
    static now() { return clock.t; }
  }
  clock.Date = FakeDate;
  return clock;
}

function makeServer() {
  const srv = { rev: 0, state: null, calls: [], pro: true, beforePut: null };
  const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => plain(body) });
  srv.fetchFor = (name) => async (url, init) => {
    const method = init.method || 'GET';
    srv.calls.push(`${name} ${method} ${url}`);
    if (method !== 'GET') {
      assert.equal(init.headers['X-FP'], '1');
      assert.equal(init.headers['Content-Type'], 'application/json');
    }
    if (url === '/api/me') return reply(200, { user: { id: 'u1', email: 'me@example.com', name: '' }, entitlement: { pro: srv.pro, plan: 'yearly', status: 'active', until: null }, foundersLeft: 150 });
    if (url === '/api/sync' && method === 'GET') return srv.pro ? reply(200, { rev: srv.rev, state: srv.state }) : reply(402, { error: 'pro_required' });
    if (url === '/api/sync' && method === 'PUT') {
      if (srv.beforePut) { const f = srv.beforePut; srv.beforePut = null; await f(); }
      const b = JSON.parse(init.body);
      if (b.baseRev !== srv.rev) return reply(409, { rev: srv.rev, state: srv.state });
      srv.state = plain(b.state); srv.rev += 1;
      return reply(200, { rev: srv.rev });
    }
    return reply(404, { error: 'not_found' });
  };
  return srv;
}

function makePhone(name, server, clock, initial, opts) {
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const ls = mem();
  let S = plain(initial);
  const ctx = {
    console, URLSearchParams, Promise, AbortController,
    setTimeout: () => 0, clearTimeout: () => { }, setInterval: () => 0, clearInterval: () => { },
    Date: clock.Date,
    localStorage: ls, sessionStorage: mem(),
    navigator: { onLine: true },
    location: { hash: '#/', hostname: 'localhost', pathname: '/', search: '' },
    history: { replaceState() { } },
    document: { addEventListener() { }, getElementById: () => null, activeElement: null, visibilityState: 'visible', querySelector: () => null },
    addEventListener() { }, dispatchEvent() { return true },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    fetch: server.fetchFor(name),
  };
  ctx.window = ctx;
  ctx.FPApp = {
    S: () => S,
    save() { S.updatedAt = clock.t; ls.setItem('formpilot.v1', JSON.stringify(S)); ctx.FPAccount.scheduleSync(); },
    route() { }, toast() { },
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx, { filename: 'account.js' });
  ls.setItem('formpilot.acct', JSON.stringify({ user: { id: 'u1', email: 'me@example.com' }, entitlement: { pro: true, plan: 'yearly', status: 'active' }, checkedAt: clock.t }));
  if (!(opts && opts.unlinked)) ls.setItem('formpilot.linked', JSON.stringify(['u1'])); // the owner agreed to back up this phone
  const phone = {
    ctx, A: ctx.FPAccount, get S() { return S; }, set S(v) { S = v; },
    // simulate the app logging a set the way app.js does (mutating the live session, stamping u, saving)
    log(day, ex, w, r) {
      clock.tick();
      S.sessions[day] = S.sessions[day] || sess({});
      const s = S.sessions[day];
      s.sets[ex] = s.sets[ex] || [];
      s.sets[ex].push(set(w, r, clock.t));
      s.u = clock.t;
      ctx.FPApp.save();
      return clock.t;
    },
    async sync() { clock.tick(); return plain(await ctx.FPAccount.syncNow()); },
  };
  return phone;
}
const setsOf = (phone, day, ex) => plain(ts((phone.S.sessions[day] && phone.S.sessions[day].sets[ex]) || []));

test('sync: first phone seeds the server; a fresh second phone gets everything and keeps the real settings', async () => {
  const clock = makeClock(), srv = makeServer();
  const brother = state({ settings: { rest: 90, theme: 'dark', voice: true, coach: false, rotWeeks: 5, caps: { leg_press: 30 } }, sessions: { '2026-12-01': sess({ u: 5, sets: { bench: [set(20, 10, 5)] } }) }, updatedAt: 5 });
  const A = makePhone('A', srv, clock, brother);
  const ra = await A.sync();
  assert.equal(ra.ok, true); assert.equal(srv.rev, 1);
  const B = makePhone('B', srv, clock, state({ onboarded: true, updatedAt: clock.t + 50, settings: { rest: 75, theme: 'system', voice: true, coach: false, rotWeeks: 5, caps: { leg_press: 30 } } }));
  const rb = await B.sync();
  assert.equal(rb.ok, true);
  assert.deepEqual(setsOf(B, '2026-12-01', 'bench'), [5]);
  assert.equal(B.S.settings.rest, 90, 'real settings beat fresh defaults');
  assert.equal(srv.rev, 1, 'nothing new to push from the fresh phone');
});

test('sync: two phones log on the same day offline, then both sync: no set lost, both converge', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  await A.sync();
  const B = makePhone('B', srv, clock, state({ updatedAt: 1 }));
  await B.sync();
  // offline at the gym: A logs bench, B logs squat and bench on the same day
  const a1 = A.log(day, 'bench', 20, 10), a2 = A.log(day, 'bench', 20, 9);
  const b1 = B.log(day, 'squat', 40, 8), b2 = B.log(day, 'bench', 22.5, 6);
  await B.sync();
  await A.sync();
  await B.sync();
  for (const P of [A, B]) {
    assert.deepEqual(setsOf(P, day, 'bench'), [a1, a2, b2]);
    assert.deepEqual(setsOf(P, day, 'squat'), [b1]);
  }
  assert.deepEqual(plain(srv.state.sessions[day].sets), plain(A.S.sessions[day].sets));
  // converged: another round pushes nothing
  const rev = srv.rev;
  await A.sync(); await B.sync();
  assert.equal(srv.rev, rev);
});

test('sync: a push that loses the race (409) merges and retries once without losing sets', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  const B = makePhone('B', srv, clock, state({ updatedAt: 1 }));
  await A.sync(); await B.sync();
  const a1 = A.log(day, 'row', 30, 10);
  const b1 = B.log(day, 'row', 32.5, 8);
  // B pushes between A's pull and A's push
  srv.beforePut = async () => { await B.sync(); };
  const mark = srv.calls.length;
  const r = await A.sync();
  assert.equal(r.ok, true);
  assert.equal(srv.calls.slice(mark).filter((c) => c.startsWith("A PUT")).length, 2, "A retried after 409: " + srv.calls.join(", "));
  assert.deepEqual(ts(srv.state.sessions[day].sets.row), [a1, b1]);
  await B.sync();
  assert.deepEqual(setsOf(B, day, 'row'), [a1, b1]);
});

test('sync: an edit on one phone replaces the old set on the other (no stale duplicate)', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  const B = makePhone('B', srv, clock, state({ updatedAt: 1 }));
  const t1 = A.log(day, 'bench', 20, 10);
  await A.sync(); await B.sync();
  assert.deepEqual(setsOf(B, day, 'bench'), [t1]);
  // A re-logs set 1 with a new weight (app.js replaces index 0 with a new t)
  clock.tick();
  A.S.sessions[day].sets.bench[0] = set(25, 8, clock.t); A.S.sessions[day].u = clock.t; A.ctx.FPApp.save();
  const t2 = clock.t;
  await A.sync();
  // B logs squats on the same day before pulling A's edit
  const t3 = B.log(day, 'squat', 40, 8);
  await B.sync();
  assert.deepEqual(setsOf(B, day, 'bench'), [t2]);
  assert.deepEqual(setsOf(B, day, 'squat'), [t3]);
  await A.sync();
  assert.deepEqual(setsOf(A, day, 'bench'), [t2]);
  assert.deepEqual(setsOf(A, day, 'squat'), [t3]);
});

test('sync: restoring an old backup on one phone does not wipe sets from the cloud', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  const old = plain(A.S);
  const t1 = A.log(day, 'bench', 20, 10), t2 = A.log(day, 'bench', 20, 10);
  await A.sync();
  // user imports an old backup file (app.js replaces S wholesale)
  A.S = Object.assign(old, { updatedAt: clock.tick() });
  await A.sync();
  assert.deepEqual(setsOf(A, day, 'bench'), [t1, t2]);
  assert.deepEqual(ts(srv.state.sessions[day].sets.bench), [t1, t2]);
});

test('sync: settings edited later on either phone win, earlier ones do not clobber them', async () => {
  const clock = makeClock(), srv = makeServer();
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  const B = makePhone('B', srv, clock, state({ updatedAt: 1 }));
  await A.sync(); await B.sync();
  clock.tick(); A.S.settings.rest = 60; A.ctx.FPApp.save();
  clock.tick(); B.S.settings.theme = 'light'; B.ctx.FPApp.save(); // later edit, same object
  await A.sync(); await B.sync(); await A.sync();
  assert.equal(A.S.settings.theme, 'light'); assert.equal(B.S.settings.theme, 'light');
  // whole-object rule: B's later settings object wins; rest goes back to B's value
  assert.equal(A.S.settings.rest, B.S.settings.rest);
  // a later change on A then wins everywhere
  clock.tick(); A.S.settings.rest = 90; A.ctx.FPApp.save();
  await A.sync(); await B.sync();
  assert.equal(B.S.settings.rest, 90);
});

test('sync: live session objects are updated in place (a pending set log is never orphaned)', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  const B = makePhone('B', srv, clock, state({ updatedAt: 1 }));
  A.log(day, 'bench', 20, 10);
  await A.sync();
  B.log(day, 'squat', 40, 8);
  const held = B.S.sessions[day]; // app.js holds `s = session()` while the effort sheet is open
  const heldSets = held.sets;
  await B.sync();
  assert.equal(B.S.sessions[day], held);
  assert.equal(B.S.sessions[day].sets, heldSets);
  assert.ok(held.sets.bench && held.sets.squat);
});

test('sync: offline, signed out and free users are handled without network calls or throws', async () => {
  const clock = makeClock(), srv = makeServer();
  const A = makePhone('A', srv, clock, state({ updatedAt: 1 }));
  A.ctx.navigator.onLine = false;
  assert.equal((await A.sync()).ok, false);
  assert.equal(srv.calls.length, 0);
  A.ctx.navigator.onLine = true;
  A.ctx.localStorage.setItem('formpilot.acct', JSON.stringify({ user: { id: 'u1', email: 'me@example.com' }, entitlement: { pro: false }, checkedAt: clock.t }));
  assert.deepEqual(await A.sync(), { ok: false, reason: 'not_pro' });
  A.ctx.localStorage.setItem('formpilot.acct', JSON.stringify({ user: null, entitlement: { pro: true }, checkedAt: clock.t }));
  assert.deepEqual(await A.sync(), { ok: false, reason: 'signed_out' });
  assert.equal(srv.calls.length, 0);
});

test('isPro honours the 30-day offline grace', () => {
  const clock = makeClock(), srv = makeServer();
  const A = makePhone('A', srv, clock, state({}));
  assert.equal(A.A.isPro(), true);
  clock.tick(29 * 86400000); assert.equal(A.A.isPro(), true);
  clock.tick(2 * 86400000); assert.equal(A.A.isPro(), false);
});

test('per-field merge: a cap lowered on one phone and the theme changed on the other both survive', async () => {
  const clock = makeClock(), srv = makeServer();
  const base = () => state({ updatedAt: 1, settings: { rest: 90, theme: 'dark', voice: true, coach: false, rotWeeks: 5, caps: { leg_press: 30, rdl: 20 } } });
  const A = makePhone('A', srv, clock, base());
  const B = makePhone('B', srv, clock, base());
  A.ctx.FPApp.save(); B.ctx.FPApp.save(); // first save on each phone only records the starting point
  await A.sync(); await B.sync();
  clock.tick(); A.S.settings.caps.leg_press = 25; A.ctx.FPApp.save();
  clock.tick(); B.S.settings.theme = 'light'; B.ctx.FPApp.save();
  await A.sync(); await B.sync(); await A.sync();
  for (const P of [A, B]) {
    assert.equal(P.S.settings.caps.leg_press, 25, 'lowered cap kept');
    assert.equal(P.S.settings.caps.rdl, 20);
    assert.equal(P.S.settings.theme, 'light', 'theme kept');
  }
});

test('edit-time clocks: an older offline edit does not beat a newer edit that synced first', async () => {
  const clock = makeClock(), srv = makeServer();
  const base = () => state({ updatedAt: 1, settings: { rest: 90, theme: 'dark', voice: true, coach: false, rotWeeks: 5, caps: {} } });
  const A = makePhone('A', srv, clock, base());
  const B = makePhone('B', srv, clock, base());
  A.ctx.FPApp.save(); B.ctx.FPApp.save();
  await A.sync(); await B.sync();
  clock.tick(); A.S.settings.rest = 60; A.ctx.FPApp.save();   // older edit, phone A offline
  clock.tick(); B.S.settings.rest = 120; B.ctx.FPApp.save();  // newer edit
  await B.sync();
  await A.sync(); // A gets signal later
  await B.sync();
  assert.equal(A.S.settings.rest, 120);
  assert.equal(B.S.settings.rest, 120);
});

test('consent: a phone with workouts does not upload them to an account it never agreed to', async () => {
  const clock = makeClock(), srv = makeServer();
  const day = '2026-12-10';
  const P = makePhone('P', srv, clock, state({ updatedAt: 1, sessions: { [day]: sess({ u: 1, sets: { bench: [set(20, 10, 1)] } }) } }), { unlinked: true });
  const r = await P.sync();
  assert.equal(r.ok, false);
  assert.equal(srv.rev, 0, 'nothing uploaded');
  P.ctx.localStorage.setItem('formpilot.linked', JSON.stringify(['u1']));
  assert.equal((await P.sync()).ok, true);
  assert.equal(srv.rev, 1);
  // an empty phone has nothing to combine, so it syncs straight away
  const E = makePhone('E', srv, clock, state({ updatedAt: 1 }), { unlinked: true });
  assert.equal((await E.sync()).ok, true);
});

test('imports are cleaned: no early-user flag, bad start date dropped, non-numbers removed from sets', () => {
  const out = plain(loadPure().sanitizeState({ grandfathered: true, startDate: '<img src=x onerror=alert(1)>', sessions: { '2026-12-01': { sets: { bench: [{ w: 20, r: '<b>x</b><script>', t: 1 }, { w: Infinity, r: 5, t: 2 }] }, stopped: { bench: 5 } }, 'bad': {} } }));
  assert.equal(out.grandfathered, undefined);
  assert.equal(out.startDate, undefined);
  assert.deepEqual(Object.keys(out.sessions), ['2026-12-01']);
  assert.equal(out.sessions['2026-12-01'].sets.bench[1].w, undefined);
  assert.equal(typeof out.sessions['2026-12-01'].stopped.bench, 'string');
});

test('a cleared energy check-in (null / false) wins over the older answer from another phone', () => {
  const remote = state({ sessions: { '2026-12-03': sess({ u: 1000, energy: 'high', extra: true, sleep: 5 }) } });
  const local = state({ sessions: { '2026-12-03': sess({ u: 2000, energy: null, sleep: null, extra: false }) } });
  for (const m of [mergeState(local, remote), mergeState(remote, local)]) {
    const s = m.sessions['2026-12-03'];
    assert.equal(s.energy, null);
    assert.equal(s.sleep, null);
    assert.equal(s.extra, false);
  }
});

test('sanitizeState keeps cleared check-in answers and drops bad ones', () => {
  const { sanitizeState } = loadPure();
  const out = plain(sanitizeState(state({ sessions: {
    '2026-12-04': sess({ u: 1, energy: null, sleep: null, extra: false }),
    '2026-12-05': sess({ u: 1, energy: 'weird', sleep: 99, extra: 'yes' }),
  } })));
  const a = out.sessions['2026-12-04'], b = out.sessions['2026-12-05'];
  assert.equal(a.energy, null);
  assert.equal(a.sleep, null);
  assert.equal(a.extra, false);
  assert.ok(!('energy' in b) && !('sleep' in b) && !('extra' in b));
});

test('sync: an age under 18 never leaves the phone, stays on it, and does not cause endless pushes', async () => {
  const clock = makeClock(), srv = makeServer();
  const A = makePhone('A', srv, clock, state({ profile: { age: 16, goal: 'general', _u: 5 }, updatedAt: 1 }));
  assert.equal((await A.sync()).ok, true);
  assert.equal(srv.state.profile.age, null); assert.equal(srv.state.profile.goal, 'general');
  assert.equal(A.S.profile.age, 16, 'the safety notes on this phone still know it');
  await A.sync(); await A.sync();
  assert.equal(srv.rev, 1); assert.equal(A.S.profile.age, 16);
  // a copy pushed by an older version is cleaned at the next sync
  srv.state.profile.age = 16; await A.sync();
  assert.equal(srv.state.profile.age, null); assert.equal(A.S.profile.age, 16);
  // an adult age set on another phone arrives as usual
  srv.state.profile = { age: 30, goal: 'general', _u: clock.t + 1000 }; srv.rev += 1; await A.sync();
  assert.equal(A.S.profile.age, 30); assert.equal(srv.state.profile.age, 30);
});

test('a phone on the old version cannot wipe the many-choice answers', () => {
  const full = { goal: 'recomp', goals: ['muscle', 'fat_loss'], skills: [], goalNote: 'Run', goalDate: null, equipment: 'home', places: ['home', 'outdoors'], kit: ['dumbbells'], styles: ['weights', 'cardio'], daysPerWeek: 2, trainDays: [2, 4], gymDays: [], minutes: 20, level: 'new', name: 'A', _u: 100 };
  // the old version saves only the fields it knows, with 3 days and 30 minutes as its lowest
  const old = { goal: 'recomp', equipment: 'home', daysPerWeek: 3, minutes: 30, level: 'new', name: 'Ali', _u: 200 };
  for (const flip of [false, true]) {
    const a = state({ profile: full }), b = state({ profile: old });
    const p = plain(flip ? mergeState(b, a) : mergeState(a, b)).profile;
    assert.equal(p.name, 'Ali', 'the newer edit wins');
    assert.deepEqual([p.goals, p.goalNote, p.places, p.kit, p.styles, p.trainDays, p.daysPerWeek, p.minutes], [full.goals, 'Run', full.places, full.kit, full.styles, [2, 4], 2, 20]);
  }
  const moved = plain(mergeState(state({ profile: full }), state({ profile: Object.assign({}, old, { equipment: 'gym', daysPerWeek: 5 }) }))).profile;
  assert.equal(moved.places, undefined, 'changed to the gym on the old phone: read from that');
  assert.equal(moved.trainDays, undefined); assert.equal(moved.daysPerWeek, 5);
  assert.deepEqual(moved.goals, full.goals);
  const both = plain(mergeState(state({ profile: full }), state({ profile: Object.assign({}, full, { goals: ['strength'], _u: 300 }) }))).profile;
  assert.deepEqual(both.goals, ['strength'], 'two new phones: the newer one as a whole');
});
