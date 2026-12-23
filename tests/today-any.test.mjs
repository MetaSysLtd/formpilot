// Train anywhere, any way, on Today (docs/ANYWHERE-SPEC.md section 5): "Train something else today", interval
// timers, days without weights, harder and easier moves, the goal line, and people from before all this who must
// see the same Today as they did. The real front-end files in node:vm on a clock the test controls.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, new vm.Script(read(f), { filename: f })]));
const plain = (x) => JSON.parse(JSON.stringify(x));
const at = (day, time) => new Date(`${day}T${time}:00`).getTime();
const MON = '2026-12-14', WED = '2026-12-16', FRI = '2026-12-18', SUN = '2026-12-20';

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
const button = (data) => ({ dataset: data, on: false, disabled: false, classList: { toggle() {} }, setAttribute() {} });

function boot(state, now, saved) {
  const store = new Map([['formpilot.v1', JSON.stringify(state)], ...Object.entries(saved || {})]), clock = { now }, ticks = [], els = new Map(), modalPicks = {}, inApp = {}, said = [], page = {}, heard = {};
  const el = (sel) => {
    if (sel === '#stage') return null;
    if (!els.has(sel)) { els.set(sel, stub(sel === '#modal' ? modalPicks : sel === '#app' ? inApp : null)); if (sel === '#modal' || sel === '#sheet') { els.get(sel).hidden = true; els.get(sel).dataset = {}; } }
    return els.get(sel);
  };
  const location = { hostname: 'metasysltd.github.io', protocol: 'https:', search: '', pathname: '/', hash: '#/', href: 'https://metasysltd.github.io/', reload() {}, assign() {}, replace(h) { location.hash = h; } };
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location, history: { length: 1, replaceState() {}, back() {} },
    document: { querySelector: el, querySelectorAll: (sel) => page[sel] || [], getElementById: (id) => el('#' + id), createElement: () => stub(), addEventListener() {}, removeEventListener() {}, documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible' },
    navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: true, vibrate: (p) => { said.push({ buzz: p }); return true; } },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener(t, f) { (heard[t] = heard[t] || []).push(f); }, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, scrollY: 0, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => clock.now },
    fetch: async () => ({ ok: false, status: 404, headers: { get: () => '' }, json: async () => ({}) }),
    speechSynthesis: { cancel() {}, speak: (u) => said.push({ say: u.t }) }, SpeechSynthesisUtterance: function (t) { this.t = t; },
  };
  window.window = window;
  Object.assign(window, { setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; }, clearTimeout, setInterval: (fn, ms) => ticks.push({ fn, ms }), clearInterval: (id) => { if (ticks[id - 1]) ticks[id - 1] = null; }, console: { log() {}, warn() {}, error: console.error }, URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  window.__now = () => clock.now;
  vm.runInContext('(() => { const R = Date; class D extends R { constructor(...a) { if (a.length) super(...a); else super(__now()); } static now() { return __now(); } } globalThis.Date = D; })()', window);
  for (const f of SCRIPTS) SRC[f].runInContext(window);
  const app = window.FPApp;
  const render = (hash) => { if (hash) location.hash = hash; app.route(); return String(el('#app').innerHTML); };
  return {
    window, app, T: app.today, X: window.FP.exercises, clock, render, el, modalPicks, inApp, page, said, location,
    saved: () => JSON.parse(store.get('formpilot.v1')),
    sheet: () => String(el('#sheet').innerHTML), modal: () => (el('#modal').hidden ? '' : String(el('#modal').innerHTML)),
    timerOn: () => el('#sheet').hidden === false, hash: () => (heard.hashchange || []).forEach((f) => f()),
    run: (secs) => { clock.now += secs * 1000; ticks.filter((t) => t && t.ms === 250).forEach((t) => t.fn()); },
  };
}
const day = (dow, sets, more) => Object.assign({ dow, done: false, soreness: 2, energy: 'normal', mode: 'normal', checks: { w0: true }, pain: [], stopped: {}, sets: sets || {} }, more);
const base = (more) => Object.assign({
  v: 1, created: '2026-06-01', onboarded: true, startDate: '2026-06-01',
  settings: { rest: 75, coach: false, voice: true, theme: 'system', rotWeeks: 500, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
  sessions: {}, body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {},
}, more);
const profile = (more) => Object.assign({ name: '', units: 'kg', level: 'returning', goal: 'general', goals: ['general'], daysPerWeek: 3, trainDays: [1, 3, 5], gymDays: [], minutes: 30, equipment: 'home', places: ['home'], kit: [], styles: ['calisthenics'], limits: { back: false, knees: false, shoulders: false, neck: false, wrists: false }, focus: [], energy: 'medium', _u: 1 }, more);
/** Somebody whose own plan is `items` on Monday, Wednesday and Friday. */
const withPlan = (items, prof, more) => {
  const D = Object.assign({ name: 'My day', focus: '', warm: 'upper', cool: 'upper', items }, (more && more.day) || {});
  const days = {}; for (let d = 0; d < 7; d++) days[d] = [1, 3, 5].includes(d) ? D : { rest: true };
  return base(Object.assign({ profile: profile(prof), plans: { active: 'custom:mine', custom: { mine: { id: 'mine', name: 'Mine', days, createdAt: 1, _u: 1 } }, _u: 1 } }, more && more.state));
};
const set = (w, r, e = 2, t = 1) => ({ w, r, e, t });
const OWN = { name: 'Chest and belly', focus: 'Chest and belly', warm: 'home_upper', cool: 'mobility', place: 'home', items: [{ ex: 'db_floor_press', sets: 3, reps: [8, 12] }, { ex: 'crunch', sets: 3, reps: [10, 15] }] };

describe('people from before this change', () => {
  test('the original plan: the same Today, extras and guided screens, plus one new row', () => {
    const b = boot(base({ sessions: { [MON]: day(1, {}, { checks: {} }) } }), at(MON, '10:00'));
    b.window.FPProgram.session = () => plain(OWN);
    const h = b.render('#/');
    assert.match(h, /Ready when you are/); assert.match(h, />Push</); assert.match(h, /Chest press machine/);
    assert.equal((h.match(/fp-mixrow/g) || []).length, 1);
    assert.ok(!/Your goal|Today only|At home|undoday/.test(h));
    const x = b.render('#/extras');
    assert.match(x, /Easy bike/); assert.match(x, /Ramp-up set/); assert.match(x, /Suggested for today/);
    b.app.S().sessions[MON].mode = 'light';
    const light = b.render('#/');
    assert.match(light, /Easy bike and gentle stretching only\./); assert.match(light, />Easy bike</);
    assert.ok(!light.includes('fp-mixrow'), 'not on a recovery day');
  });
  test('without the program builder the new row is simply not there', () => {
    const b = boot(base(), at(MON, '10:00'));
    delete b.window.FPProgram.session;
    assert.ok(!b.render('#/').includes('fp-mixrow'));
  });
});

describe('"Train something else today"', () => {
  test('replaces the day for that date only, everywhere, and goes away again', () => {
    const b = boot(base({ sessions: { [MON]: day(1, {}, { checks: { w0: true, w1: true } }) } }), at(MON, '10:00'));
    b.T.use(plain(OWN));
    let h = b.render('#/');
    assert.match(h, /Chest and belly/); assert.match(h, /Dumbbell floor press/); assert.match(h, /Monday · Today only/i); assert.match(h, /At home/);
    assert.ok(!/Chest press machine/.test(h)); assert.match(h, /data-act="undoday">Go back to today’s own plan/);
    assert.ok(!/Suggested for today|Optional finisher/.test(b.render('#/extras')), "the original plan's extras stay with that plan");
    assert.match(b.render('#/plan'), /Chest and belly[\s\S]*Today only/);
    assert.match(b.render('#/day/1'), /Today only[\s\S]*Dumbbell floor press/);
    assert.ok(!/Today only/.test(b.render('#/day/2')));
    assert.match(b.render('#/ex/db_floor_press/0'), /1 of 2/);
    b.render('#/go/0'); assert.equal(b.app.guided.state().exId, 'db_floor_press');
    assert.equal(b.saved().sessions[MON].day.items.length, 2, 'stored with the date');
    // the next Monday is the plan's own again
    b.clock.now = at('2026-12-21', '10:00');
    assert.match(b.render('#/'), /Chest press machine/);
    b.clock.now = at(MON, '11:00');
    b.T.back();
    h = b.render('#/');
    assert.match(h, /Chest press machine/); assert.ok(!/Today only/.test(h));
    assert.equal(b.saved().sessions[MON].day, null, 'null, so a sync does not bring it back');
    assert.deepEqual(plain(b.saved().sessions[MON].checks), { w0: true, w1: true }, 'its own ticks are back');
  });
  test('a sync from the other phone cannot bring back a workout that was put away', () => {
    const b = boot(base(), at(MON, '10:00')), merge = b.window.FPAccount.mergeState;
    const other = base({ sessions: { [MON]: day(1, {}, { day: OWN, u: 5 }) } }), here = base({ sessions: { [MON]: day(1, {}, { day: null, own: null, u: 9 }) } });
    assert.equal(merge(here, other).sessions[MON].day, null);
    assert.equal(merge(other, here).sessions[MON].day, null);
  });
  test('logged sets stay when the workout is switched, and are still counted and shown', () => {
    const b = boot(base({ sessions: { [MON]: day(1, { chest_press_machine: [set(20, 10)] }) } }), at(MON, '10:00'));
    b.T.use(plain(OWN));
    b.render('#/go/0'); b.app.guided.done(2);
    const s = b.saved().sessions[MON];
    assert.equal(s.sets.chest_press_machine.length, 1); assert.equal(s.sets.db_floor_press.length, 1);
    assert.match(b.render('#/'), /Also logged today: Chest press machine/);
    b.T.back();
    assert.equal(b.saved().sessions[MON].sets.db_floor_press.length, 1);
    assert.match(b.render('#/'), /Also logged today: Dumbbell floor press/);
  });
  test('works on a rest day, with the pain button and the guided workout, and counts for the streak', () => {
    const b = boot(base(), at(SUN, '10:00'));
    b.window.FPProgram.session = () => plain(OWN);
    const rest = b.render('#/');
    assert.match(rest, /Rest day/); assert.ok(rest.includes('fp-mixrow'));
    assert.equal(b.el('#hurt').hidden, true);
    b.T.use(plain(OWN));
    assert.ok(!/Rest day/.test(b.render('#/'))); assert.equal(b.el('#hurt').hidden, false);
    b.app.S().sessions[SUN].soreness = 2; b.app.S().sessions[SUN].energy = 'normal';
    assert.match(b.render('#/go'), /Warm up first/);
    b.app.guided.warmDone();
    assert.match(b.render('#/go'), /Set 1 of 3/);
    b.app.guided.done(2); b.app.guided.finish();
    assert.match(b.render('#/'), /Workout done/);
    assert.match(b.render('#/progress'), /<b>1<\/b><span>day streak/);
    b.clock.now = at('2026-12-21', '10:00');
    assert.match(b.render('#/'), /Chest press machine/);
  });
  test('a broken stored day is ignored, unknown moves are dropped, text is escaped', () => {
    for (const bad of ['x', {}, { items: [] }, { items: [{ ex: 'nope' }] }]) {
      const b = boot(base({ sessions: { [MON]: day(1, {}, { day: bad }) } }), at(MON, '10:00'));
      assert.match(b.render('#/'), /Chest press machine/); assert.equal(b.T.day(), null);
    }
    const b = boot(base({ sessions: { [MON]: day(1, {}, { day: Object.assign({}, OWN, { name: '<img src=x>', items: [{ ex: 'nope' }, { ex: 'crunch' }] }) }) } }), at(MON, '10:00'));
    const h = b.render('#/');
    assert.ok(!h.includes('<img src=x>')); assert.equal(b.T.day().items.length, 1);
  });
  test('the sheet starts from the profile and asks the program builder for one day', () => {
    const b = boot(withPlan([{ ex: 'push_up' }], { places: ['home', 'gym'], gymDays: [1], kit: ['dumbbells', 'bands'], styles: ['weights', 'cardio'], focus: ['chest', 'core'], minutes: 45, equipment: 'gym' }), at(MON, '10:00'));
    assert.deepEqual(plain(b.T.start()), { focus: ['chest', 'core'], place: 'gym', kit: ['dumbbells', 'bands'], styles: ['weights', 'cardio'], minutes: 45, variant: 0 });
    b.clock.now = at(WED, '10:00');
    assert.equal(b.T.start().place, 'home', 'Wednesday is not a gym day');
    const asked = [];
    b.window.FPProgram.session = (p, o) => { asked.push(plain(o)); return o.styles.includes('weights') ? plain(OWN) : null; };
    const mx = [button({ mx: 'focus', v: 'arms' }), button({ mx: 'focus', v: 'legs' }), button({ mx: 'styles', v: 'weights' }), button({ mx: 'minutes', v: '20' })];
    b.modalPicks['[data-mx]'] = mx;
    b.T.sheet();
    const html = b.modal();
    for (const w of ['Focus \\(up to 3\\)', 'Where', 'What you have', 'Style', 'Minutes', 'Start this workout', 'Pull-up bar', 'Belly and core', 'Dumbbell floor press, Crunch']) assert.match(html, new RegExp(w));
    assert.match(html, /Belly fat comes off the whole body/);
    assert.ok(!/\u2014|onclick/.test(html));
    assert.deepEqual(asked[0], { places: ['home'], kit: ['dumbbells', 'bands'], styles: ['weights', 'cardio'], focus: ['chest', 'core'], minutes: 45, variant: 0, dow: 3 });
    mx[0].onclick(); mx[1].onclick(); mx[3].onclick();
    const last = asked[asked.length - 1];
    assert.deepEqual(last.focus, ['chest', 'core', 'arms'], 'never more than 3'); assert.equal(last.minutes, 20);
    const goBtn = b.el('#modal').querySelector('[data-mx-go]');
    mx[2].onclick(); assert.equal(goBtn.disabled, true, 'nothing fits: no start');
    mx[2].onclick(); assert.equal(goBtn.disabled, false);
    goBtn.onclick();
    assert.equal(b.location.hash, '#/go'); assert.equal(b.saved().sessions[WED].day.name, 'Chest and belly');
    assert.equal((b.saved().sessions[MON] || {}).day, undefined, 'other dates are untouched');
  });
  test('the real program builder: home with dumbbells, chest and belly', (t) => {
    const b = boot(base({ profile: profile({ kit: ['dumbbells'], styles: ['weights', 'calisthenics'], focus: ['chest', 'core'] }) }), at(MON, '10:00'));
    if (typeof b.window.FPProgram.session !== 'function') return t.skip('FPProgram.session is not there yet');
    const d = b.T.make({});
    assert.ok(d && d.items.length, 'a day'); assert.equal(d.place, 'home');
    const X = b.X, groups = d.items.map((it) => b.window.FPPlans.muscleOf(it.ex));
    assert.ok(groups.includes('chest') && groups.includes('core'), groups.join());
    d.items.forEach((it) => (X[it.ex].needs || []).length && assert.ok(X[it.ex].needs.some((alt) => alt.every((k) => k === 'dumbbells')), it.ex));
  });
});

describe('interval timer', () => {
  const cardioDay = (ex, minutes) => withPlan([{ ex, minutes }], { styles: ['cardio'], places: ['outdoors', 'home'] }, { day: { warm: 'home_cardio', cool: 'mobility' } });
  const total = (ph) => ph.reduce((a, p) => a + p.secs, 0);
  test('the phases always add up to the whole length, in whole rounds, also when it is short', () => {
    const b = boot(base(), at(MON, '10:00'));
    const ids = Object.keys(b.X).filter((id) => b.X[id].iv);
    assert.equal(ids.length, 8);
    for (const id of ids) for (const mins of [1, 3, 5, 8, 10, 14, 25, 40]) {
      const ph = b.T.phases(id, mins);
      assert.equal(total(ph), mins * 60, `${id} ${mins} min`);
      assert.ok(ph.every((p) => p.secs > 0) && ph.some((p) => p.kind === 'work'), id);
      if (mins >= 10) assert.ok(ph.filter((p) => p.kind === 'work').every((p) => p.secs === b.X[id].iv.work), `${id} full work phases`);
    }
    assert.equal(b.T.phases('bike', 10), null, 'steady cardio has one plain countdown');
  });
  test('shows phase, round and total left, with a cue at each change, then logs the plan minutes', () => {
    const b = boot(cardioDay('walk_run', 25), at(MON, '10:00'));
    b.app.S().sessions[MON] = day(1);
    assert.match(b.render('#/go/0'), /6 rounds: run slowly 1 min, walk 1 min 30 s/);
    b.app.guided.timer();
    assert.match(b.sheet(), /Warm-up/); assert.match(b.sheet(), /Next: Run slowly/); assert.match(b.sheet(), /25:00 left in total/);
    b.said.length = 0; b.run(300);
    assert.match(b.sheet(), /Round 1 of 6/); assert.match(b.sheet(), /fp-ph-work/); assert.match(b.sheet(), />Run slowly</); assert.match(b.sheet(), /20:00 left in total/);
    assert.ok(b.said.some((x) => x.say === 'Run slowly') && b.said.some((x) => x.buzz), 'spoken and buzzed');
    b.said.length = 0; b.run(61);
    assert.match(b.sheet(), /Next: Run slowly/); assert.match(b.sheet(), /fp-ph-rest/); assert.ok(b.said.some((x) => x.say === 'Walk'));
    b.run(3600);
    assert.equal(b.timerOn(), false);
    assert.equal(b.saved().sessions[MON].sets.walk_run[0].r, 25);
  });
  test('a phone that slept lands in the right phase, with one cue', () => {
    const b = boot(cardioDay('walk_run', 25), at(MON, '10:00'));
    b.render('#/go/0'); b.app.guided.timer(); b.said.length = 0;
    b.run(300 + 150 + 150 + 10); // 10 seconds into round 3
    assert.match(b.sheet(), /Round 3 of 6/); assert.match(b.sheet(), /14:50 left in total/);
    assert.equal(b.said.filter((x) => x.say).length, 1);
  });
  test('-15 and +15, the pain form and Done keep their rules', () => {
    const b = boot(cardioDay('walk_run', 25), at(MON, '10:00'));
    b.app.S().sessions[MON] = day(1);
    const less = { dataset: { t: '-15' } }, more = { dataset: { t: '15' } }, skip = { dataset: { t: 'skip' } };
    b.page['#sheet [data-t]'] = [less, more, skip];
    b.render('#/go/0'); b.app.guided.timer();
    more.onclick(); assert.match(b.sheet(), /5:15/); less.onclick(); assert.match(b.sheet(), /5:00/);
    b.run(290); less.onclick(); b.run(0);
    assert.match(b.sheet(), /Round 1 of 6/, 'taking off the rest of a phase moves on');
    b.app.painFlow(); b.run(900);
    b.el('#modal').querySelector('[data-x=cancel]').onclick(); b.run(1);
    assert.match(b.sheet(), /Round 1 of 6/, 'the clock stood still');
    b.run(9); skip.onclick();
    assert.equal(b.saved().sessions[MON].sets.walk_run[0].r, 5, 'the minutes really done');
  });
  test('rounds with a list of moves name the move, and the next one while it is easy', () => {
    const b = boot(cardioDay('hiit_circuit', 15), at(MON, '10:00'));
    const m = b.X.hiit_circuit.moves;
    b.render('#/go/0'); b.app.guided.timer(); b.run(b.T.phases('hiit_circuit', 15)[0].secs);
    assert.ok(b.sheet().includes(`: ${m[0]}`), b.sheet());
    b.said.length = 0; b.run(30);
    assert.ok(b.sheet().includes(`: ${m[1]}`)); assert.ok(b.said.some((x) => String(x.say).endsWith(`Next, ${m[1]}`)));
  });
  test('the cardio finish and the exercise screen use the same timer', () => {
    const st = withPlan([{ ex: 'push_up' }], {}, { day: { cardio: { ex: 'shadow_boxing', minutes: 10 } } });
    const b = boot(st, at(MON, '10:00')), btn = { dataset: { cardio: '10' } };
    b.inApp['[data-cardio]'] = [btn];
    assert.match(b.render('#/extras'), /3 rounds: box 1 min, easy march 1 min/);
    btn.onclick();
    assert.match(b.sheet(), /Shadow boxing rounds/); assert.match(b.sheet(), /10:00 left in total/);
    b.run(601);
    assert.equal(b.saved().sessions[MON].checks.cardio, true);
  });
});

describe('days without weights', () => {
  const body = [{ ex: 'push_up', sets: 3, reps: [8, 12] }, { ex: 'bodyweight_squat', sets: 3, reps: [10, 15] }, { ex: 'crunch', sets: 3, reps: [10, 15] }];
  test('recovery day: a walk outside, marching at home, the bike when there is one', () => {
    const line = (prof) => { const b = boot(withPlan(body, prof, { state: { sessions: { [MON]: day(1, {}, { mode: 'light', soreness: 5 }) } } }), at(MON, '10:00')); return b.render('#/'); };
    assert.match(line({ places: ['home', 'outdoors'] }), /Easy walk and gentle/); assert.match(line({ places: ['home'] }), /Easy marching and gentle[\s\S]*Indoor march/);
    assert.match(line({ kit: ['bike'] }), /Easy bike and gentle/); assert.match(line({ places: ['gym'], equipment: 'gym' }), /Easy bike and gentle/);
  });
  test('the warm-up has no bike and no half-weight set; the sore note says nothing about kilos', () => {
    const b = boot(withPlan(body, {}, { state: { sessions: { [MON]: day(1, {}, { soreness: 4 }) } } }), at(MON, '10:00'));
    const x = b.render('#/extras');
    assert.match(x, /March on the spot/); assert.match(x, /Easy first set/); assert.ok(!/Easy bike|Ramp-up|lighter/.test(x), x.match(/Easy bike|Ramp-up|.{20}lighter/));
    assert.ok(!/lighter/.test(b.render('#/')));
    assert.ok(!/barbell|Add weight/.test(b.render('#/plan')));
    // with weights in the day the ramp-up set stays
    const w = boot(withPlan([{ ex: 'db_floor_press' }], { kit: ['dumbbells'] }), at(MON, '10:00')).render('#/extras');
    assert.match(w, /Ramp-up set/); assert.ok(!/Easy bike/.test(w));
  });
  test('bodyweight and band moves have no weight stepper; the finish counts sets, not 0 kg', () => {
    const b = boot(withPlan(body, {}, { state: { sessions: { [MON]: day(1) } } }), at(MON, '10:00'));
    assert.ok(!b.render('#/go/0').includes('data-gstep="w"')); assert.equal(b.app.usesWeight('band_row'), false);
    b.app.guided.done(0);
    assert.ok(!/weight/.test(b.modal()), 'a failed set without weight'); assert.match(b.modal(), /Knee push-up/);
    const end = b.render('#/go/done');
    assert.match(end, /<b>1<\/b><span>set logged/); assert.ok(!/kg moved/.test(end));
    b.app.guided.finish();
    assert.match(b.render('#/'), /1 set</); assert.ok(!/0 kg/.test(b.render('#/')));
    const pr = b.render('#/progress');
    assert.match(pr, /Sets a week/); assert.ok(!/Weekly volume/.test(pr));
  });
  test('cardio only: guided flow, ring, finish screen and streak work without sets or kilos', () => {
    const b = boot(withPlan([{ ex: 'indoor_march', minutes: 20 }], { styles: ['cardio'] }, { state: { sessions: { [FRI]: day(5, { indoor_march: [set(0, 20)] }, { done: true }), '2026-12-21': day(1) } }, day: { warm: 'home_cardio', cool: 'mobility' } }), at('2026-12-21', '10:00'));
    b.render('#/go/0'); b.app.guided.done();
    const end = b.render('#/go/done');
    assert.match(end, /1 of 1 exercise done/); assert.match(end, /<b>20<\/b><span>min of cardio/); assert.ok(!/sets logged|moved/.test(end)); assert.match(end, /<b>2<\/b><span>day streak/);
    b.app.guided.finish();
    assert.match(b.render('#/'), /20 min[\s\S]*Cardio done/);
  });
  test('mobility only: holds on both sides, no effort question', () => {
    const b = boot(withPlan([{ ex: 'hip_flexor_stretch', sets: 2, reps: [20, 30] }, { ex: 'cat_cow' }], { styles: ['mobility'] }, { state: { sessions: { [MON]: day(1) } }, day: { warm: 'mobility', cool: 'mobility' } }), at(MON, '10:00'));
    assert.match(b.render('#/'), /2 × 20–30 s each side/);
    assert.match(b.render('#/ex/hip_flexor_stretch/0'), /Seconds each side|each side/);
    assert.match(b.render('#/go/0'), /Seconds each side/);
    b.app.guided.timer(); assert.match(b.sheet(), /Side 1 of 2/);
    b.run(21); assert.match(b.sheet(), /Side 2 of 2/); b.run(21);
    assert.ok(!/How hard/.test(b.modal()));
    assert.equal(b.saved().sessions[MON].sets.hip_flexor_stretch[0].r, 20, 'seconds of one side');
  });
  test('the check-in copy fits: shorter cardio, no sets', () => {
    const b = boot(withPlan([{ ex: 'indoor_march', minutes: 20 }], { styles: ['cardio'] }, { state: { sessions: { [MON]: day(1, {}, { energy: 'low', sleep: 5 }) } } }), at(MON, '10:00'));
    assert.match(b.render('#/'), /Low energy: a shorter session today/); assert.match(b.render('#/'), /10 min/);
    const x = b.render('#/extras'); assert.match(x, /made the session shorter/); assert.ok(!/last set|weights steady/.test(x));
  });
});

describe('harder and easier moves', () => {
  const items = [{ ex: 'knee_push_up', sets: 3, reps: [8, 12] }];
  const three = (r, e) => [set(0, r, e, 1), set(0, r, e, 2), set(0, r, e, 3)];
  const go = (hist, prof) => boot(withPlan(items, prof, { state: { sessions: Object.assign({ [FRI]: day(5) }, hist) } }), at(FRI, '10:00'));
  test('all sets at the top, easy or just right: the harder one by name; nothing changes without a tap', () => {
    const b = go({ [WED]: day(3, { knee_push_up: three(12, 2) }) });
    assert.match(b.render('#/go/0'), /Ready for a harder version: Push-ups/);
    assert.match(b.render('#/ex/knee_push_up/0'), /data-act="level"[^>]*data-to="push_up"/);
    assert.equal(b.saved().sessions[FRI].day, undefined); assert.equal(b.T.day(), null);
    assert.equal(go({ [WED]: day(3, { knee_push_up: three(12, 1) }) }).T.level('knee_push_up', items[0]), null, 'hard is not ready');
    assert.equal(go({ [WED]: day(3, { knee_push_up: three(11, 2) }) }).T.level('knee_push_up', items[0]), null);
    assert.equal(go({ [WED]: day(3, { knee_push_up: [set(0, 12, 4)] }) }).T.level('knee_push_up', items[0]), null, 'one set is not all sets');
  });
  test('two failed sessions: the easier one; body limits are respected', () => {
    const bad = { [MON]: day(1, { knee_push_up: three(6, 0) }), [WED]: day(3, { knee_push_up: three(7, 0) }) };
    assert.deepEqual(plain(go(bad).T.level('knee_push_up', items[0])), { dir: 'easier', from: 'knee_push_up', to: 'incline_push_up' });
    assert.equal(go({ [WED]: bad[WED] }).T.level('knee_push_up', items[0]), null, 'one bad day is just a bad day');
    assert.equal(go(bad, { limits: { back: false, knees: false, shoulders: false, neck: false, wrists: true } }).T.level('knee_push_up', items[0]), null);
  });
  test('use it today, in the plan, or not now', () => {
    const hist = { [WED]: day(3, { knee_push_up: three(12, 4) }) };
    let b = go(hist); b.T.useLevel('today', 'knee_push_up', 'push_up');
    assert.match(b.render('#/'), /Push-ups/); assert.equal(b.saved().plans.custom.mine.days[5].items[0].ex, 'knee_push_up');
    assert.deepEqual(plain(b.saved().sessions[FRI].checks), { w0: true }, 'the warm-up ticks stay');
    b = go(hist); b.T.useLevel('plan', 'knee_push_up', 'push_up');
    assert.deepEqual([1, 3, 5].map((d) => b.saved().plans.custom.mine.days[d].items[0].ex), ['push_up', 'push_up', 'push_up']);
    assert.match(b.render('#/'), /Push-ups/);
    b = go(hist); b.T.useLevel('no', 'knee_push_up', 'push_up');
    assert.equal(b.T.level('knee_push_up', items[0]), null);
  });
});

describe('small things', () => {
  test('your own goal in one line with the days left', () => {
    const h = (p) => boot(withPlan([{ ex: 'push_up' }], p), at(MON, '10:00')).render('#/');
    assert.match(h({ goalNote: 'Run 5 km <b>', goalDate: '2026-12-24' }), /Your goal: Run 5 km &lt;b&gt; · 10 days left/);
    assert.match(h({ goalNote: 'Run 5 km' }), /Your goal: Run 5 km</);
    assert.ok(!/Your goal/.test(h({})));
  });
  test('"10% lighter than Monday" only when there was a Monday', () => {
    const it = (sessions) => boot(base({ sessions }), at(FRI, '10:00')).render('#/ex/chest_press_machine/0');
    const bt = boot(base(), at(FRI, '10:00')), i = bt.window.FP.days[5].items.findIndex((x) => x.lighter);
    assert.ok(i >= 0);
    const ex = bt.window.FP.days[5].items[i].ex;
    assert.ok(!/lighter than/.test(it({})));
    const h = boot(base({ sessions: { [MON]: day(1, { [ex]: [set(40, 10)] }), [FRI]: day(5) } }), at(FRI, '10:00')).render(`#/ex/${ex}/${i}`);
    assert.match(h, /About 10% lighter than Monday/);
    const never = boot(base({ sessions: { '2026-12-11': day(5, { [ex]: [set(35, 10)] }), [FRI]: day(5) } }), at(FRI, '10:00')).render(`#/ex/${ex}/${i}`);
    assert.ok(!/lighter than/.test(never), 'only Fridays so far');
  });
});

describe('fixes from the last round', () => {
  const lims = (...k) => ({ back: false, knees: false, shoulders: false, neck: false, wrists: false, ...Object.fromEntries(k.map((x) => [x, true])) });
  const walk = (minutes = 20) => [{ ex: 'indoor_march', minutes }];
  test('back from another workout: the day picked for a missed workout is kept', () => {
    const b = boot(base({ sessions: { [WED]: day(1) } }), at(WED, '10:00')); // Monday's workout, done on Wednesday
    const mine = /Go back to ([^<]+)</;
    b.T.use(plain(OWN));
    assert.match(b.render('#/'), mine); assert.ok(!/today’s own plan/.test(b.render('#/')));
    b.T.back();
    assert.equal(b.saved().sessions[WED].dow, 1);
    assert.match(b.render('#/'), /Chest press machine/);
  });
  test('the sheet: cardio in words, no room, short enough, the belly line only with core work', () => {
    const open = (made, prof) => {
      const b = boot(withPlan([{ ex: 'push_up' }], Object.assign({ styles: ['calisthenics', 'cardio'], minutes: 30 }, prof)), at(MON, '10:00'));
      b.window.FPProgram.session = () => plain(made); b.T.sheet(); return b.modal();
    };
    assert.match(open(Object.assign({}, OWN, { cardio: { ex: 'indoor_march', minutes: 10 } })), /Crunch, then [^<]*, 10 min/);
    assert.match(open(OWN), /No room for cardio in 30 minutes\./);
    const only = open({ name: 'Cardio', items: walk(20), mins: 25, warm: 'home_cardio', cool: 'mobility' }, { styles: ['cardio'], minutes: 60, level: 'new', focus: ['core'] });
    assert.match(only, /25 minutes is enough while you are new to cardio\./); assert.ok(!/Belly fat/.test(only)); assert.ok(!/No room/.test(only));
    assert.match(open(OWN, { focus: ['core'] }), /Belly fat comes off the whole body/);
  });
  test('"Show other moves" is there only when there are other moves', () => {
    const other = (fn) => { const b = boot(withPlan([{ ex: 'push_up' }]), at(MON, '10:00')); b.window.FPProgram.session = fn; b.T.sheet(); return /data-mx-other hidden/.test(b.modal()); };
    assert.equal(other(() => plain(OWN)), true);
    assert.equal(other((p, o) => (o.variant ? Object.assign(plain(OWN), { items: [{ ex: 'push_up', sets: 3 }] }) : plain(OWN))), false);
  });
  test('a sheet closes when the page under it changes; the pain box stays', () => {
    const b = boot(withPlan([{ ex: 'push_up' }]), at(MON, '10:00'));
    b.window.FPProgram.session = () => plain(OWN);
    b.T.sheet(); assert.ok(b.modal());
    b.location.hash = '#/plan'; b.hash();
    assert.equal(b.modal(), '');
    b.app.painFlow(); b.location.hash = '#/'; b.hash();
    assert.match(b.modal(), /Something hurts/);
  });
  test('cardio: one big start button; a pain stop keeps the minutes and the day says stopped', () => {
    const b = boot(withPlan(walk(20), { styles: ['cardio'] }, { state: { sessions: { [MON]: day(1) } }, day: { warm: 'home_cardio', cool: 'mobility' } }), at(MON, '10:00'));
    const h = b.render('#/go/0');
    assert.match(h, /data-act="gotimer"[^>]*>[\s\S]*?Start 20 min/); assert.match(h, /data-act="godone"[^>]*>I already did it/);
    b.app.guided.timer(); b.run(300);
    const where = button({ w: 'joint' }), what = button({ k: 'sharp' });
    b.modalPicks['[data-w]'] = [where]; b.modalPicks['[data-k]'] = [what];
    b.app.painFlow(); where.onclick(); what.onclick(); b.el('#modal').querySelector('[data-x=go]').onclick();
    assert.equal(b.saved().sessions[MON].sets.indoor_march[0].r, 5, 'five minutes were done');
    assert.equal(b.timerOn(), false);
    assert.match(b.render('#/'), /Stopped for today/); assert.ok(!/Workout done|Cardio done/.test(b.render('#/')));
    assert.match(b.render('#/go/done'), /Stopped for today/);
  });
  test('Progress counts minutes when the plan is only cardio', () => {
    const b = boot(withPlan(walk(20), { styles: ['cardio'] }, { state: { sessions: { [MON]: day(1, { indoor_march: [set(0, 20)] }, { done: true }) } } }), at(MON, '18:00'));
    const h = b.render('#/progress');
    assert.match(h, /Cardio minutes a week/); assert.ok(!/Weekly volume|Sets a week|0 kg/.test(h));
  });
  test('easier moves after a failed set respect the limits; holds have their own effort words', () => {
    const fail = (ex, limits) => { const b = boot(withPlan([{ ex, sets: 3 }], { kit: ['bar'], places: ['outdoors', 'home'], limits }, { state: { sessions: { [MON]: day(1) } } }), at(MON, '10:00')); b.render('#/go/0'); b.app.guided.done(0); return b.modal(); };
    assert.match(fail('push_up', lims()), /Knee push-up/i); assert.ok(!/Knee push-up/i.test(fail('push_up', lims('knees'))));
    assert.ok(!/Incline push-up|Bench dip/i.test(fail('bar_dip', lims('wrists'))));
    const b = boot(withPlan([{ ex: 'plank', sets: 2 }], {}, { state: { sessions: { [MON]: day(1) } } }), at(MON, '10:00'));
    assert.match(b.render('#/go/0'), /Start \d+ s/);
    b.app.guided.done(); assert.match(b.modal(), /A few seconds left/); assert.ok(!/reps? left/.test(b.modal()));
  });
  test('warm-ups and cool-downs leave out what the limits rule out, with the same number of lines', () => {
    const rows = (limits, warm, cool) => { const b = boot(withPlan([{ ex: 'crunch', sets: 2 }], { limits }, { day: { warm, cool } }), at(MON, '10:00')); return b.render('#/extras'); };
    for (const w of ['home_upper', 'home_lower', 'home_full', 'mobility', 'upper', 'lower']) {
      const free = rows(lims(), w, w), safe = rows(lims('knees', 'shoulders', 'wrists'), w, w);
      assert.ok(!/>\s*(Cat-cow|Half squats|Bodyweight squats|Arm swings|Shoulder circles|Doorway chest opener|Kneeling hip flexor)/i.test(safe), w);
      const n = (h) => (h.match(/data-check=/g) || []).length;
      assert.equal(n(safe), n(free), w);
    }
  });
  test('a ready-made gym plan is a gym plan', () => {
    const b = boot(base({ profile: profile({ places: ['gym'], equipment: 'gym', styles: ['weights'] }), plans: { active: 'tpl:full_body_3', custom: {}, _u: 1 } }), at(MON, '10:00'));
    assert.match(b.render('#/extras'), /bike/i);
  });
});

describe('what counts as a workout', () => {
  const ITEMS = [{ ex: 'push_up' }, { ex: 'bodyweight_squat' }, { ex: 'glute_bridge' }];
  const boot3 = (sessions, now = at(WED, '10:00')) => boot(withPlan(ITEMS, {}, { state: { sessions } }), now);
  const tile = (b, label) => { const m = b.render('#/progress').match(new RegExp(`<b>([^<]*)</b><span>${label}</span>`)); return m && m[1]; };
  const s1 = (sets, more) => Object.assign({ dow: 3, soreness: 2, mode: 'normal', checks: {}, sets, done: false, pain: [], stopped: {} }, more);
  test('one set, or a few warm-up ticks, is not a workout yet; one full exercise is', () => {
    const b = boot3({ [WED]: s1({ push_up: [set(0, 10)] }) });
    assert.equal(tile(b, 'workouts'), '0'); assert.equal(tile(b, 'this week'), '0/3'); assert.equal(tile(b, 'day streak'), '0');
    const S = b.app.S().sessions[WED];
    S.checks = { w0: true, w1: true, w2: true, w3: true }; S.sets = {};
    assert.equal(tile(b, 'workouts'), '0', 'warm-up ticks alone');
    S.sets = { push_up: [set(0, 10), set(0, 10), set(0, 10)] };
    assert.equal(tile(b, 'workout'), '1', 'one exercise done, and never "1 workouts"');
    assert.equal(tile(b, 'this week'), '1/3'); assert.equal(tile(b, 'day streak'), '1');
  });
  test('half of the sets, a finished day and ticked cardio count too, also in the past', () => {
    const half = { push_up: [set(0, 9), set(0, 9)], bodyweight_squat: [set(0, 9), set(0, 9)], glute_bridge: [set(0, 9)] };
    const b = boot3({ [MON]: s1(half, { dow: 1 }) });
    assert.equal(tile(b, 'workout'), '1');
    b.app.S().sessions[MON] = s1({}, { dow: 1, done: true }); assert.equal(tile(b, 'workout'), '1');
    b.app.S().sessions[MON] = s1({}, { dow: 1, checks: { c_bike: true } }); assert.equal(tile(b, 'workout'), '1');
  });
  test('a past day with one set adds nothing to the streak and does not break it', () => {
    const full = () => ({ push_up: [set(0, 10), set(0, 10), set(0, 10)] });
    const b = boot3({ [MON]: s1(full(), { dow: 1 }), [WED]: s1({ push_up: [set(0, 10)] }), [FRI]: s1(full(), { dow: 5 }) }, at(FRI, '18:00'));
    assert.equal(tile(b, 'day streak'), '2');
    delete b.app.S().sessions[WED];
    assert.equal(tile(b, 'day streak'), '1', 'a missed training day does');
  });
  test('"Check-in needed" goes away after Skip and after the first set', () => {
    const b = boot3({});
    assert.match(b.render('#/'), /Check-in needed/);
    b.app.S().sessions[WED].sets = { push_up: [set(0, 10)] };
    assert.ok(!/Check-in needed/.test(b.render('#/')), 'after a set');
    const d = boot(withPlan(ITEMS), at(WED, '10:00'), { 'formpilot.steps': JSON.stringify({ k: WED, skip: true, warm: false }) });
    assert.ok(!/Check-in needed/.test(d.render('#/')), 'after Skip');
  });
});
