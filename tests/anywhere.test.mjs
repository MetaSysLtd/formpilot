// "Train anywhere, any way" (docs/ANYWHERE-SPEC.md): the program generator, the plan store and the ready-made plans
// for every mix of place, kit, way of training, goal, day, limit and session length.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const FILES = ['data.js', 'moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js', 'templates.js', 'plans.js', 'program.js'];

function load({ pro = false, files = FILES, profile = null } = {}) {
  const S = { plans: { active: 'tpl:back_friendly_6', custom: {}, _u: 0 }, sessions: {} };
  const window = {
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '#/program' },
    document: { getElementById: () => null },
    FPApp: { S: () => S, save() { window.saves = (window.saves || 0) + 1; }, route() {}, toast() {} },
    FPAccount: { isPro: () => pro },
  };
  if (profile) window.FPProfile = { get: () => profile };
  window.window = window;
  const ctx = { window, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  window.S = S;
  return window;
}
const W = load();
const FP = W.FP, X = FP.exercises, G = W.FPProgram, PL = W.FPPlans;
const FIX = JSON.parse(read('tests/fixtures-moves.json'));

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const BASE = { goals: ['muscle'], styles: ['weights'], places: ['home'], kit: [], trainDays: [1, 3, 5], level: 'new', minutes: 45, limits: {}, focus: [], energy: 'medium' };
const P = (o) => Object.assign({}, BASE, o);
const training = (r) => WEEK.filter((k) => !r.days[k].rest);
const days = (r) => training(r).map((k) => r.days[k]);
const groupOf = (id) => G.tagOf(id).g;
const styleOf = (id) => G._internal.styleOf(id, FP);
const GROUP_WORDS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core'];
const label = (p) => JSON.stringify(p);
const isStrength = (id) => !['cardio', 'mobility'].includes(groupOf(id));
const sets = (r, g) => days(r).reduce((a, D) => a + D.items.filter((it) => groupOf(it.ex) === g).reduce((n, it) => n + (it.sets || 0), 0), 0);
const pressSets = (r) => days(r).reduce((a, D) => a + D.items.filter((it) => groupOf(it.ex) === 'chest' || G.tagOf(it.ex).s === 'press').reduce((n, it) => n + (it.sets || 0), 0), 0);
const cardioMinutes = (r) => days(r).reduce((a, D) => a + D.items.reduce((n, it) => n + (it.minutes || 0), 0) + (D.cardio && !D.cardio.optional ? D.cardio.minutes : 0), 0);
const words = (r) => [r.name, ...r.why, ...r.warnings, ...WEEK.flatMap((k) => [r.days[k].name, r.days[k].focus, r.days[k].note || '', (r.days[k].cardio && r.days[k].cardio.note) || ''])];

// ---- what a place offers, written out again here so the generator is not checked against itself ----
const KIT = ['dumbbells', 'bench', 'bands', 'pullup_bar', 'dip_bars', 'bike', 'treadmill', 'rower', 'rope'];
const OLD_MACHINE = /machine|cable|leg press|pulldown/i;
function canDo(id, place, kit) {
  const ex = X[id];
  const have = place === 'gym' ? KIT.concat('gym') : place === 'outdoors' ? kit.concat('outdoors') : kit;
  if (Array.isArray(ex.needs)) return !ex.needs.length || ex.needs.some((alt) => alt.every((t) => have.includes(t)));
  if (place === 'gym') return true;
  if (id === 'bike') return have.includes('bike');
  if (id === 'rowing_machine') return have.includes('rower');
  if (id === 'easy_cardio') return have.some((t) => ['bike', 'treadmill', 'outdoors'].includes(t));
  const q = PL.equipOf(id);
  if (q === 'bodyweight') return true;
  return q === 'dumbbells' && have.includes('dumbbells') && (!/bench/i.test(ex.equip || '') || have.includes('bench'));
}

// ---------------- the seven cases ----------------
test('case 1: home with dumbbells, chest and belly', () => {
  const p = P({ goals: ['muscle', 'fat_loss'], kit: ['dumbbells'], trainDays: [1, 2, 4, 5], focus: ['chest', 'core'] });
  const r = G.generate(p), flat = G.generate(P({ ...p, focus: [] }));
  assert.equal(r.name, 'Chest and belly at home, 4 days');
  assert.deepEqual(training(r), [1, 2, 4, 5]);
  for (const D of days(r)) {
    assert.equal(D.place, 'home');
    assert.ok(D.items.filter((it) => groupOf(it.ex) === 'core').length >= 2, `${D.name}: core`);
  }
  // hard chest days with a day in between, each with a row; legs on the other days; belly every time
  const on = (g) => training(r).filter((k) => r.days[k].items.some((it) => groupOf(it.ex) === g));
  assert.deepEqual([on('chest'), on('back'), on('legs')], [[1, 4], [1, 4], [2, 5]]);
  for (const k of on('chest')) assert.ok(r.days[k].items.filter((it) => groupOf(it.ex) === 'chest').reduce((a, it) => a + it.sets, 0) >= 6, 'a real chest day');
  assert.ok(sets(r, 'back') * 2 >= pressSets(r));
  for (const g of ['chest', 'core']) assert.ok(sets(r, g) >= sets(flat, g) * 1.4, `${g}: ${sets(r, g)} against ${sets(flat, g)}`);
  assert.ok(sets(r, 'legs') > 0 && sets(r, 'back') > 0, 'legs and back stay in');
  assert.ok(r.why.some((w) => /Core work builds the muscle\. Belly fat comes off the whole body, through food, steps and time\./.test(w)));
  assert.ok(!r.warnings.some((w) => /No back/.test(w)));
});

test('case 1 on 3 days, the choice setup starts with: the focus still clearly leads and the days are named after it', () => {
  for (const level of ['new', 'returning']) {
    const p = P({ level, goals: ['muscle', 'fat_loss'], kit: ['dumbbells'], focus: ['chest', 'core'] });
    const r = G.generate(p), flat = G.generate(P({ ...p, focus: [] }));
    for (const g of ['chest', 'core']) assert.ok(sets(r, g) >= sets(flat, g) * 1.4, `${level} ${g}: ${sets(r, g)} against ${sets(flat, g)}`);
    for (const D of days(r)) {
      assert.match(D.name, /^Chest(,| and) belly/);
      assert.ok(D.items.filter((it) => groupOf(it.ex) === 'chest').length && D.items.filter((it) => groupOf(it.ex) === 'core').length, D.name);
    }
    assert.equal(days(r).filter((D) => D.cardio).length, 1, 'one day keeps the cardio');
    assert.ok(sets(r, 'back') * 2 >= sets(r, 'chest') && sets(r, 'legs') >= 4);
  }
});

test('case 2: calisthenics only, with nothing or with a pull-up bar', () => {
  for (const kit of [[], ['pullup_bar']]) for (const level of ['new', 'returning', 'some']) {
    const r = G.generate(P({ styles: ['calisthenics'], kit, level }));
    assert.equal(r.name, 'Calisthenics, 3 days');
    for (const D of days(r)) {
      D.items.forEach((it) => assert.notEqual(styleOf(it.ex), 'weights', it.ex));
      assert.ok(D.items.some((it) => groupOf(it.ex) === 'back'), 'something to pull on every whole-body day');
    }
    const bar = days(r).some((D) => D.items.some((it) => /pull_up|chin_up|dead_hang/.test(it.ex)));
    assert.equal(bar, kit.length > 0, 'the bar is used when there is one');
    assert.ok(!words(r).some((t) => /lifting|gym/i.test(t)), words(r).find((t) => /lifting|gym/i.test(t)));
  }
});

test('case 3: gym plus calisthenics is a real mix on every day', () => {
  for (const level of ['new', 'returning', 'some']) {
    const r = G.generate(P({ styles: ['weights', 'calisthenics'], places: ['gym'], trainDays: [1, 2, 4, 5], level, minutes: 60 }));
    assert.equal(r.name, 'Gym and calisthenics, 4 days');
    for (const D of days(r)) for (const s of ['weights', 'calisthenics']) {
      assert.ok(D.items.some((it) => styleOf(it.ex) === s && groupOf(it.ex) !== 'core'), `${level} ${D.name}: no ${s}`);
    }
  }
});

test('case 4: cardio only is true cardio, steady, faster and longer days', () => {
  const r = G.generate(P({ goals: ['stamina'], styles: ['cardio'], places: ['outdoors'] }));
  assert.equal(r.name, 'Cardio, 3 days');
  assert.deepEqual(days(r).map((D) => D.name), ['Steady cardio', 'Intervals', 'Longer easy cardio']);
  days(r).forEach((D) => D.items.forEach((it) => { assert.equal(X[it.ex].type, 'cardio'); assert.ok(it.minutes >= 5); }));
  assert.ok(!words(r).some((t) => /lifting/i.test(t)));
  const home = G.generate(P({ goals: ['stamina'], styles: ['cardio'], places: ['home'] }));
  days(home).forEach((D) => D.items.forEach((it) => assert.ok(canDo(it.ex, 'home', []), it.ex)));
  // someone with experience does more than someone new
  assert.ok(cardioMinutes(G.generate(P({ goals: ['stamina'], styles: ['cardio'], places: ['outdoors'], level: 'some', minutes: 60 }))) > cardioMinutes(r));
});

test('case 5: gym on some days, home on others', () => {
  const r = G.generate(P({ places: ['home', 'gym'], kit: ['dumbbells'], trainDays: [1, 2, 4, 6], gymDays: [1, 4] }));
  assert.deepEqual(training(r).map((k) => r.days[k].place), ['gym', 'home', 'gym', 'home']);
  days(r).forEach((D) => D.items.forEach((it) => assert.ok(canDo(it.ex, D.place, ['dumbbells']), `${it.ex} at ${D.place}`)));
  assert.ok(days(r).some((D) => D.place === 'gym' && D.items.some((it) => OLD_MACHINE.test(X[it.ex].equip || ''))), 'the gym days use the gym');
  assert.ok(r.why.some((w) => /At the gym on Monday and Thursday/.test(w)));
});

test('case 6: 2 days, 20 minutes, build a habit', () => {
  for (const kit of [[], ['dumbbells']]) {
    const r = G.generate(P({ goals: ['habit'], kit, trainDays: [1, 4], minutes: 20 }));
    assert.deepEqual(training(r), [1, 4]);
    days(r).forEach((D) => {
      assert.ok(D.mins <= 20, `${D.mins} minutes`);
      assert.ok(D.items.filter((it) => isStrength(it.ex)).length >= 3, 'three real moves');
    });
    const gs = new Set(days(r).flatMap((D) => D.items.map((it) => groupOf(it.ex))));
    ['chest', 'back', 'legs'].forEach((g) => assert.ok(gs.has(g), `${g} trained in the week`));
    assert.ok(r.why.some((w) => /habit/.test(w)));
  }
});

test('case 7: mobility only', () => {
  const r = G.generate(P({ goals: ['mobility'], styles: ['mobility'], minutes: 30 }));
  assert.equal(r.name, 'Mobility, 3 days');
  days(r).forEach((D) => { assert.ok(D.items.length >= 3); D.items.forEach((it) => assert.equal(groupOf(it.ex), 'mobility', it.ex)); });
  assert.ok(!words(r).some((t) => /lifting/i.test(t)));
});

// ---------------- the big matrix ----------------
const PLACES = [['home'], ['gym'], ['outdoors'], ['home', 'gym'], ['home', 'outdoors'], ['home', 'gym', 'outdoors']];
const KITS = [[], ['dumbbells'], ['pullup_bar', 'dip_bars'], ['dumbbells', 'bench', 'bands'], ['bands', 'rope'], ['bike'], KIT];
const STYLES = [['weights'], ['calisthenics'], ['cardio'], ['mobility'], ['weights', 'calisthenics'], ['weights', 'cardio'], ['calisthenics', 'cardio'], ['calisthenics', 'mobility'], ['cardio', 'mobility'], ['weights', 'calisthenics', 'cardio', 'mobility']];
const GOALS = [['muscle'], ['muscle', 'fat_loss'], ['strength'], ['fat_loss', 'stamina'], ['stamina'], ['skill'], ['mobility'], ['posture'], ['energy'], ['stress'], ['habit'], ['general'], ['skill', 'mobility', 'posture']];
const DAYSETS = [[1, 4], [2, 3], [1, 3, 5], [5, 6, 0], [1, 2, 4, 5], [1, 3, 5, 0], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6], [2, 3, 4, 5, 6, 0]];
const LIMITS = [{}, { back: true }, { knees: true }, { shoulders: true }, { wrists: true }, { neck: true }, { back: true, knees: true, shoulders: true, neck: true, wrists: true }];
const FOCUS = [[], ['chest', 'core'], ['core'], ['back'], ['glutes', 'legs'], ['arms', 'shoulders', 'chest'], []];
const SKILLS = [['pull_up'], ['push_up', 'dip'], ['one_leg_squat'], []];
const MINUTES = [20, 30, 45, 60, 75], LEVELS = ['new', 'returning', 'some'];
// every place x kit x style x goal, with days, limits, minutes, focus, level and skills drawn by a fixed-seed generator
function matrix() {
  let seed = 20261223;
  const pick = (list) => { seed = (seed * 1103515245 + 12345) % 2147483648; return list[Math.floor((seed / 2147483648) * list.length)]; };
  const out = [];
  for (const places of PLACES) for (const kit of KITS) for (const styles of STYLES) for (const goals of GOALS) {
    out.push({ places, kit, styles, goals, trainDays: pick(DAYSETS), limits: pick(LIMITS), minutes: pick(MINUTES), focus: pick(FOCUS), level: pick(LEVELS), skills: pick(SKILLS), energy: pick(['medium', 'medium', 'high', 'low']) });
  }
  return out;
}
const ALL = matrix().map((p, i) => ({ p, r: G.generate(p, { variant: i % 3 }) }));

test('matrix: right days, right place, every move possible there and inside the limits', () => {
  assert.equal(ALL.length, PLACES.length * KITS.length * STYLES.length * GOALS.length);
  for (const { p, r } of ALL) {
    assert.deepEqual(training(r), p.trainDays, label(p));
    for (const D of days(r)) {
      assert.ok(p.places.includes(D.place), `${label(p)}: ${D.place}`);
      const ids = D.items.map((it) => it.ex);
      assert.equal(new Set(ids).size, ids.length, `twice the same move: ${label(p)}`);
      for (const id of ids.concat(D.cardio ? [D.cardio.ex] : [])) {
        const ex = X[id];
        assert.ok(ex, id);
        assert.ok(canDo(id, D.place, p.kit), `${id} at ${D.place}: ${label(p)}`);
        assert.ok(G.possibleAt(id, D.place, p), `possibleAt agrees on ${id}`);
        for (const lim of Object.keys(p.limits)) assert.ok(!(ex.avoid || []).includes(lim), `${id} with ${lim}`);
        if (p.limits.back) assert.ok(!ex.lumbar, `${id} loads the lower back`);
        if (p.limits.wrists) assert.ok(!['push_up', 'bird_dog'].includes(id), `${id} loads the wrists`);
        if (!p.styles.includes('weights')) assert.notEqual(styleOf(id), 'weights', `${id}: ${label(p)}`);
      }
      assert.ok(ids.filter((id) => X[id].lumbar).length <= 2, `lower back: ${label(p)}`);
    }
  }
});

test('matrix: fits the minutes, never empty, 3 or more moves on strength days', () => {
  for (const { p, r } of ALL) for (const k of training(r)) {
    const D = r.days[k];
    assert.ok(D.items.length >= 1 && D.items.length <= 12, `${D.items.length} moves: ${label(p)}`);
    assert.equal(D.mins, PL.estimateMinutes(D), 'same minutes as the plan builder');
    assert.equal(D.mins, G.estimateMinutes(D));
    assert.ok(D.mins <= p.minutes, `${D.mins} of ${p.minutes} minutes on day ${k}: ${label(p)}`);
    const strengthDay = (p.styles.includes('weights') || p.styles.includes('calisthenics')) && !D.items.some((it) => it.minutes) && !/^Mobility/.test(D.name);
    if (strengthDay) {
      assert.ok(D.items.length >= 3, `only ${D.items.length} moves on day ${k}: ${label(p)}`);
      assert.ok(D.items.some((it) => !it.acc), 'a main move');
    }
  }
});

test('matrix: copy rules, honest words, and days load in the plan builder unchanged', () => {
  for (const { p, r } of ALL) {
    assert.ok(r.name.length <= 40, r.name);
    assert.ok(r.why.length >= 3 && r.why.length <= 8, `${r.why.length} lines: ${label(p)}`);
    for (const t of words(r)) assert.ok(!/[\u2014\u{1F300}-\u{1FAFF}]|undefined|NaN|null/u.test(t), t);
    if (!p.styles.includes('weights')) assert.ok(!words(r).some((t) => /lifting/i.test(t)), `lifting: ${label(p)}`);
    if (p.styles.every((s) => s === 'cardio' || s === 'mobility')) assert.match(r.name, /^(Cardio|Mobility|Cardio and mobility), \d days$/);
    for (const k of WEEK) {
      const D = r.days[k];
      assert.ok(D.name.length <= 30 && D.focus.length <= 40, `${D.name} / ${D.focus}`);
      const a = plain(PL.cleanDay(D, k)), b = plain(D);
      delete a.mins; delete b.mins;
      assert.deepEqual(a, b, label(p));
    }
  }
});

test('focus: more weekly sets on most strength days, whenever the time and limits leave room', () => {
  let n = 0, up = 0, clear = 0;
  for (const [places, kit] of [[['home'], ['dumbbells']], [['home'], []], [['gym'], []], [['home'], ['pullup_bar']]])
    for (const styles of [['weights'], ['calisthenics'], ['weights', 'calisthenics']])
      for (const goals of [['muscle'], ['muscle', 'fat_loss'], ['general']])
        for (const trainDays of [[1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6]])
          for (const minutes of [30, 45, 60]) for (const focus of [['chest'], ['core'], ['chest', 'core'], ['glutes'], ['back']]) {
            const p = P({ places, kit, styles, goals, trainDays, minutes, focus });
            const a = G.generate(p), b = G.generate(P({ ...p, focus: [] }));
            for (const g of focus) {
              n++;
              const x = sets(a, g), y = sets(b, g);
              // two areas in half an hour share the minutes: one of them may give a single set
              assert.ok(x >= y || (focus.length > 1 && minutes === 30 && x === y - 1), `${g} ${x} against ${y}: ${label(p)}`);
              if (x > y) up++;
              // a quarter more, or already the most a returning person gets in a week
              if (x >= y * 1.25 || (x > y && x >= (g === 'core' ? 20 : 14))) clear++;
            }
            const on = days(a).filter((D) => D.items.some((it) => focus.includes(groupOf(it.ex)))).length;
            assert.ok(on * 2 >= trainDays.length || on >= 2, `focus on ${on} of ${trainDays.length} days: ${label(p)}`);
          }
  assert.ok(up / n >= 0.98, `${up} of ${n} raised`);
  assert.ok(clear / n >= 0.95, `${clear} of ${n} raised by a quarter or more`);
});

// ---------------- what a careful coach would check ----------------
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nextTo = (a, b) => [1, 6].includes(Math.abs(a - b));
const adjacentPair = (list) => list.some((a) => list.some((b) => a !== b && nextTo(a, b)));
const setsOn = (D, pred) => D.items.filter((it) => pred(it.ex)).reduce((n, it) => n + (it.sets || 0), 0);
const isPress = (id) => groupOf(id) === 'chest' || (groupOf(id) === 'shoulders' && G.tagOf(id).s === 'press');
const isPull = (id) => groupOf(id) === 'back';
const HARD_PULL = ['pull_up', 'chin_up', 'negative_pull_up'];
const liftDaysOf = (r) => training(r).filter((k) => r.days[k].items.some((it) => isStrength(it.ex) && groupOf(it.ex) !== 'core') && !r.days[k].items.some((it) => it.minutes) && !/^Mobility/.test(r.days[k].name));
// can this person do any back move at all on that day?
const canPull = (r, p, k) => Object.keys(X).some((id) => isPull(id) && G.allowed(id, p).ok && canDo(id, r.days[k].place, p.kit) && (p.styles.includes('weights') || styleOf(id) !== 'weights'));

function balanceProblems(p, r) {
  const lift = liftDaysOf(r), can = lift.filter((k) => canPull(r, p, k)), out = [];
  const press = lift.reduce((a, k) => a + setsOn(r.days[k], isPress), 0), pull = lift.reduce((a, k) => a + setsOn(r.days[k], isPull), 0);
  if (press && can.length) {
    if (pull * 2 < press) out.push(`pull ${pull} against press ${press}`);
    if (lift.length >= 3 && lift.filter((k) => setsOn(r.days[k], isPull)).length < Math.min(2, can.length)) out.push('rows on one day only');
  }
  if (lift.length >= 3 && lift.filter((k) => setsOn(r.days[k], (id) => groupOf(id) === 'legs')).length < 2) out.push('legs once');
  return out;
}

// every ordinary answer: home or gym, 45 minutes or more, no limits
const COMMON = [];
for (const [places, kit] of [[['home'], []], [['home'], ['dumbbells']], [['home'], ['pullup_bar']], [['home'], ['dumbbells', 'bench', 'bands']], [['gym'], []]])
  for (const styles of [['weights'], ['calisthenics'], ['weights', 'calisthenics']])
    for (const goals of [['muscle'], ['muscle', 'fat_loss'], ['strength'], ['fat_loss'], ['general']])
      for (const trainDays of [[1, 4], [2, 3], [1, 3, 5], [5, 6, 0], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6]])
        for (const focus of [[], ['chest', 'core'], ['back'], ['legs', 'glutes']]) {
          const i = COMMON.length;
          const p = P({ places, kit, styles, goals, trainDays, focus, level: LEVELS[i % 3], minutes: [45, 60, 75][Math.floor(i / 3) % 3] });
          COMMON.push({ p, r: G.generate(p) });
        }

test('coach: rows keep up with presses, back and legs twice a week', () => {
  for (const { p, r } of COMMON) assert.deepEqual(balanceProblems(p, r), [], label(p));
  // with limits, odd kit and gentle goals a handful of weeks may miss it, never more
  const long = ALL.filter(({ p }) => p.minutes >= 45);
  const bad = long.filter(({ p, r }) => balanceProblems(p, r).length);
  assert.ok(bad.length <= long.length * 0.01, `${bad.length} of ${long.length}: ${bad.slice(0, 3).map(({ p, r }) => balanceProblems(p, r) + ' ' + label(p)).join(' | ')}`);
});

test('coach: nothing is worked hard two days in a row when the week leaves a choice', () => {
  for (const { p, r } of COMMON.concat(ALL)) {
    const lift = liftDaysOf(r);
    for (const g of ['chest', 'back', 'legs']) {
      const hard = lift.filter((k) => setsOn(r.days[k], (id) => groupOf(id) === g) >= 6);
      assert.ok(!adjacentPair(hard), `${g} hard on ${hard.map((k) => DAY[k])}: ${label(p)}`);
    }
    // the hardest pulls: at most two days, with a day between, one of them a day, and an easier second day
    const bar = training(r).filter((k) => r.days[k].items.some((it) => HARD_PULL.includes(it.ex)));
    assert.ok(bar.length <= 2 && !adjacentPair(bar), `pull-ups on ${bar.map((k) => DAY[k])}: ${label(p)}`);
    for (const k of bar) assert.equal(r.days[k].items.filter((it) => HARD_PULL.includes(it.ex)).length, 1, label(p));
    if (bar.length === 2) {
      const [a, b] = bar.map((k) => r.days[k].items.find((it) => HARD_PULL.includes(it.ex)));
      assert.ok(b.sets <= 3 && (a.ex !== b.ex || b.reps[1] <= a.reps[1]), `second bar day: ${label(p)}`);
    }
  }
});

test('coach: a focus area leads on its own days, and a belly focus trains it every time', () => {
  for (const { p, r } of COMMON) {
    const lift = liftDaysOf(r);
    for (const g of p.focus) {
      const on = lift.filter((k) => setsOn(r.days[k], (id) => groupOf(id) === g));
      if (g === 'core') assert.equal(on.length, lift.length, `belly every time: ${label(p)}`);
      else if (lift.length >= 3 && String(p.trainDays) !== '5,6,0') assert.ok(on.length >= 2, `${g} on ${on.length} days: ${label(p)}`);
    }
  }
});

test('coach: every line about the week is true for the real weekdays', () => {
  for (const { p, r } of COMMON.concat(ALL)) {
    const on = training(r), text = r.why.join(' ');
    if (/a day off in between/.test(text)) assert.ok(!adjacentPair(on), `days off: ${label(p)}`);
    if (/neither works hard two days in a row/.test(text)) {
      for (const upper of [true, false]) {
        const hit = on.filter((k) => setsOn(r.days[k], (id) => (upper ? ['chest', 'back', 'shoulders'] : ['legs', 'glutes']).includes(groupOf(id))) >= 6);
        assert.ok(!adjacentPair(hit), `${upper ? 'upper body' : 'legs'} on ${hit.map((k) => DAY[k])}: ${label(p)}`);
      }
    }
    if (/Sunday off/.test(text)) assert.ok(r.days[0].rest, label(p));
    const m = /Sessions take (\d+) to (\d+) minutes/.exec(text), all = on.map((k) => r.days[k].mins);
    if (m) assert.deepEqual([Number(m[1]), Number(m[2])], [Math.min(...all), Math.max(...all)], label(p));
    // "for chest on Monday and Thursday": the area is trained on each of the days named
    for (const [, g, list] of text.matchAll(/for (chest|back|legs|glutes|shoulders|arms) on ((?:[A-Z][a-z]+day(?:, | and )?)+)/g)) {
      for (const name of list.split(/, | and /).filter((x) => DAY.includes(x))) assert.ok(setsOn(r.days[DAY.indexOf(name)], (id) => groupOf(id) === g) > 0, `${g} on ${name}: ${label(p)}`);
    }
    for (const w of r.warnings) {
      const no = /^No room for (.+) work in/.exec(w) || /^There is only room for the big moves\. Your (.+) still work/.exec(w);
      if (no) for (const g of GROUP_WORDS.filter((x) => no[1].split(/, | and /).includes(x))) assert.equal(sets(r, g), 0, `says no ${g}, but it is there: ${label(p)}`);
    }
    // a chin-up on a legs day is in the name and the focus line
    for (const k of on) {
      const D = r.days[k];
      if (!/^Legs/.test(D.name) || !D.items.some((it) => HARD_PULL.includes(it.ex))) continue;
      assert.match(D.focus, /back|Whole body/i, `${D.name}: ${label(p)}`);
      if (HARD_PULL.includes(D.items[0].ex)) assert.match(D.name, /pull-up/i, `${D.name}: ${label(p)}`);
    }
  }
});

test('coach: the longer cardio day is longer than every other one', () => {
  let n = 0;
  const minutesOf = (D) => D.items.reduce((a, it) => a + (it.minutes || 0), 0);
  const runs = ALL.map((x) => x.r);
  for (const places of [['home'], ['outdoors'], ['gym']]) for (const level of LEVELS) for (const minutes of MINUTES) for (const trainDays of DAYSETS) runs.push(G.generate(P({ goals: ['stamina'], styles: ['cardio'], places, level, minutes, trainDays })));
  for (const r of runs) {
    const long = days(r).filter((D) => /^Longer/.test(D.name)), rest = days(r).filter((D) => /^(Steady|Intervals|Easy)/.test(D.name));
    if (!long.length || !rest.length) continue;
    n++;
    assert.ok(Math.min(...long.map(minutesOf)) > Math.max(...rest.map(minutesOf)), days(r).map((D) => `${D.name} ${minutesOf(D)}`).join(', '));
  }
  assert.ok(n > 100, `${n} weeks with a longer day`);
});

test('coach: with no kit at all the back moves change through the week', () => {
  for (const level of LEVELS) {
    const r = G.generate(P({ styles: ['calisthenics'], level }));
    const back = days(r).map((D) => D.items.filter((it) => isPull(it.ex)).map((it) => it.ex).join());
    assert.equal(new Set(back).size, 3, back.join(' | '));
    assert.ok(days(r).filter((D) => D.items.some((it) => groupOf(it.ex) === 'core')).length >= 2, 'core on most days');
  }
});

// ---------------- goals ----------------
test('every goal changes the plan and says so', () => {
  const at = (goals, o) => G.generate(P({ goals, kit: ['dumbbells', 'pullup_bar'], level: 'returning', ...o }));
  const muscle = at(['muscle']);
  const mob = (r) => days(r).filter((D) => D.items.some((it) => groupOf(it.ex) === 'mobility')).length;
  const stamina = at(['muscle', 'stamina']);
  assert.ok(cardioMinutes(stamina) > cardioMinutes(muscle));
  assert.ok(stamina.why.some((w) => w.includes(`${cardioMinutes(stamina)} minutes of cardio a week`)), 'the minutes in the text are the real ones');
  const skill = at(['skill'], { skills: ['pull_up'], styles: ['calisthenics'] });
  const first = days(skill).filter((D) => D.items[0].ex === 'negative_pull_up').length;
  assert.ok(first >= 2 && first <= 3, `pull-up step first on ${first} days`);
  assert.ok(skill.why.some((w) => /next step towards pull-ups/.test(w)));
  const noBar = at(['skill'], { skills: ['pull_up'], styles: ['calisthenics'], kit: [] });
  assert.ok(noBar.warnings.some((w) => /pull-up bar/.test(w)), 'says what is missing');
  for (const g of ['mobility', 'posture']) {
    const r = at(['muscle', g]);
    assert.ok(mob(r) >= 2, `${g}: ${mob(r)} days`);
    assert.ok(r.why.some((w) => (g === 'posture' ? /For posture/ : /Mobility moves/).test(w)));
  }
  for (const g of ['energy', 'stress', 'habit']) {
    const r = at([g], { minutes: 60 }), full = at(['muscle'], { minutes: 60 });
    const longest = (x) => Math.max(...days(x).map((D) => D.mins));
    assert.ok(longest(r) < longest(full), `${g}: ${longest(r)} against ${longest(full)} minutes`);
    assert.ok(cardioMinutes(r) > 0, `${g}: easy cardio`);
  }
  const general = at(['general']);
  assert.ok(days(general).some((D) => D.items.some((it) => it.ex === 'single_leg_balance')), 'a balance move');
});

test('strength days that share their time with cardio and mobility keep the big moves', () => {
  for (const level of LEVELS) for (const limits of [{}, { back: true, neck: true }]) {
    const r = G.generate(P({ goals: ['stamina'], styles: ['weights', 'cardio', 'mobility'], kit: ['dumbbells'], trainDays: [1, 2, 4, 5, 6], level, limits }));
    for (const D of days(r).filter((x) => /^Full body/.test(x.name))) {
      const big = D.items.filter((it) => ['chest', 'back', 'legs', 'glutes'].includes(groupOf(it.ex)));
      assert.ok(big.length >= 2, `${level} ${D.name}: ${D.items.map((it) => it.ex)}`);
    }
    for (const g of ['chest', 'back', 'legs']) assert.ok(sets(r, g) > 0, g);
  }
});

test('never a bike at home unless there is one', () => {
  for (const { p, r } of ALL) for (const D of days(r)) {
    if (D.place === 'gym' || p.kit.includes('bike')) continue;
    assert.ok(!D.items.some((it) => /bike/.test(it.ex)) && !(D.cardio && /bike/.test(D.cardio.ex)), label(p));
  }
});

// ---------------- allowed, old profiles ----------------
test('allowed() uses all places and kit together, and wrists is a limit', () => {
  assert.equal(G.allowed('db_row', P({})).ok, false);
  assert.equal(G.allowed('db_row', P({})).reason, 'equipment');
  assert.equal(G.allowed('db_row', P({ kit: ['dumbbells'] })).ok, true);
  assert.equal(G.allowed('leg_press', P({ places: ['home', 'gym'] })).ok, true);
  assert.equal(G.allowed('push_up', P({ limits: { wrists: true } })).reason, 'limit_wrists');
  assert.equal(G.allowed('brisk_walk', P({ places: ['outdoors'] })).ok, true);
});

test('old profiles still give their old plan shape', () => {
  const r = G.generate({ goal: 'recomp', daysPerWeek: 4, equipment: 'home', level: 'new', minutes: 45, limits: {} });
  assert.deepEqual(training(r), [1, 2, 4, 5]);
  assert.ok(sets(r, 'back') > 0, 'rows at home now');
  assert.ok(days(r).every((D) => D.place === 'home'));
  assert.equal(G.generate({ goal: 'muscle', daysPerWeek: 4, equipment: 'gym', level: 'new', minutes: 60, limits: {} }).name, 'Build muscle, 4 days');
  // broken input still gives a plan
  for (const bad of [null, undefined, {}, { places: 'x', kit: 3, trainDays: [9], goals: [], styles: null }]) assert.ok(training(G.generate(bad)).length >= 2);
});

test('works before the new move files are there', () => {
  const O = load({ files: ['data.js', 'templates.js', 'plans.js', 'program.js'] });
  assert.equal(O.FP_TEMPLATES.length, 4, 'ready-made plans with missing moves are left out');
  for (const styles of STYLES) for (const places of PLACES) {
    const r = O.FPProgram.generate(P({ styles, places }));
    WEEK.forEach((k) => { if (!r.days[k].rest) assert.ok(r.days[k].items.length >= 1 && O.FP.warmups[r.days[k].warm] && O.FP.cooldowns[r.days[k].cool]); });
  }
});

// ---------------- session() ----------------
test('session(): one day for right now, from the place, kit, style, focus and minutes asked for', () => {
  const me = P({ places: ['home', 'gym'], kit: ['dumbbells'], gymDays: [1], limits: { knees: true } });
  const D = G.session(me, { places: ['home'], kit: ['dumbbells'], styles: ['weights'], focus: ['chest', 'core'], minutes: 30, dow: 3 });
  assert.equal(D.place, 'home');
  assert.equal(D.name, 'Chest and belly');
  assert.ok(D.mins <= 30 && D.items.length >= 3);
  assert.ok(D.items.filter((it) => ['chest', 'core'].includes(groupOf(it.ex))).length >= 3);
  let n = 0;
  for (const places of [['home'], ['gym'], ['outdoors']]) for (const kit of KITS) for (const styles of STYLES) for (const focus of FOCUS.slice(0, 5)) for (const minutes of MINUTES) {
    const limits = LIMITS[n % LIMITS.length], dow = n % 7;
    const s = G.session(P({ limits, level: LEVELS[n % 3] }), { places, kit, styles, focus, minutes, dow, variant: n % 3 });
    n++;
    const why = `${label({ places, kit, styles, focus, minutes, limits })} ${JSON.stringify(s)}`;
    assert.ok(!s.rest && s.items.length >= 1, why);
    assert.equal(s.place, places[0]);
    assert.ok(s.mins <= minutes, why);
    for (const it of s.items) {
      assert.ok(canDo(it.ex, s.place, kit), `${it.ex} ${why}`);
      assert.ok(!Object.keys(limits).some((l) => (X[it.ex].avoid || []).includes(l)), `${it.ex} ${why}`);
    }
    const c = plain(PL.cleanDay(s, dow)), o = plain(s);
    delete c.mins; delete o.mins;
    assert.deepEqual(c, o);
  }
  // nothing asked: the profile and its gym days decide
  assert.equal(G.session(me, { dow: 1 }).place, 'gym');
  assert.equal(G.session(me, { dow: 3 }).place, 'home');
  assert.notDeepEqual(plain(G.session(me, { dow: 3, variant: 1 })), plain(G.session(me, { dow: 3 })), 'another variant is another workout');
});

// ---------------- plans.js ----------------
test('saveSetup: free at any number of days, active, rebuilt in place, apart from the hand-built plan', () => {
  const w = load(), PLAN = w.FPPlans, store = w.S.plans;
  const six = w.FPProgram.generate(P({ kit: ['dumbbells'], trainDays: [1, 2, 3, 4, 5, 6] }));
  assert.deepEqual(plain(PLAN.saveSetup(six)), { ok: true, id: 'custom:setup', key: 'setup' });
  assert.equal(store.active, 'custom:setup');
  assert.equal(store._u, 0, 'first answers carry no edit time');
  assert.equal(store.custom.setup.setup, true);
  assert.equal(store.custom.setup._u, 0);
  assert.ok(store.custom.setup.createdAt > 0);
  assert.equal(PLAN.days()[1].place, 'home', 'place is kept');
  // a plan of one's own still fits next to it on the free plan, up to 4 days
  assert.equal(PLAN.saveGenerated(six).reason, 'free_days');
  const own = PLAN.saveGenerated(w.FPProgram.generate(P({ kit: ['dumbbells'] })));
  assert.equal(own.ok, true, own.reason);
  assert.equal(PLAN.saveGenerated(w.FPProgram.generate(P({}))).reason, 'free_limit');
  // rebuilt from new answers in place
  const created = store.custom.setup.createdAt;
  const again = PLAN.saveGenerated(w.FPProgram.generate(P({ styles: ['cardio'], places: ['outdoors'], trainDays: [1, 2, 3, 5, 6] })), { replaceKey: 'setup' });
  assert.deepEqual(plain(again), { ok: true, id: 'custom:setup', key: 'setup' });
  assert.equal(store.custom.setup.setup, true);
  assert.equal(store.custom.setup.createdAt, created);
  assert.ok(store.custom.setup._u > 0, 'a rebuild is a real edit');
  assert.equal(store.custom.setup.name, 'Cardio, 5 days');
  assert.ok(store.custom.setup.days[1].items[0].minutes >= 5, 'cardio items keep their minutes');
  for (const bad of [null, {}, { days: {} }, { days: { 1: { items: [{ ex: 'nope' }] } } }]) assert.deepEqual(plain(PLAN.saveSetup(bad)), { ok: false, reason: 'invalid' });
});

test('exercise fields decide the group, kit and home filter of the new moves', () => {
  for (const [id, f] of Object.entries(FIX.exercises || FIX)) {
    if (!X[id]) continue;
    assert.equal(PL.muscleOf(id), f.g, id);
    assert.equal(G.tagOf(id).g, f.g, id);
  }
  assert.equal(PL.equipOf('band_row'), 'bands');
  assert.equal(PL.equipOf('pull_up'), 'pullup_bar');
  assert.equal(PL.equipOf('cat_cow'), 'bodyweight');
  const w = load({ profile: P({ kit: ['pullup_bar'] }) });
  assert.equal(w.FPPlans.homeFriendly('pull_up'), true);
  assert.equal(w.FPPlans.homeFriendly('db_row'), false, 'no dumbbells in this kit');
  assert.equal(w.FPPlans.homeFriendly('push_up'), true);
  assert.equal(w.FPPlans.homeFriendly('leg_press'), false);
});

test('a timed hold on each side counts twice', () => {
  const day = (ex) => ({ warm: 'mobility', cool: 'mobility', items: [{ ex, sets: 10, reps: [60, 60] }] });
  const one = X.childs_pose, two = X.hip_flexor_stretch;
  assert.ok(two.sides === true && !one.sides);
  for (const est of [PL.estimateMinutes, G.estimateMinutes]) {
    assert.equal(est(day('hip_flexor_stretch')), Math.round((6 + (10 * (120 + two.rest)) / 60 + 1) / 5) * 5);
    assert.equal(est(day('childs_pose')), Math.round((6 + (10 * (60 + one.rest)) / 60 + 1) / 5) * 5);
  }
});

// ---------------- templates.js ----------------
test('ready-made plans: six new ones after the old four, possible with the kit they name', () => {
  const T = W.FP_TEMPLATES;
  assert.deepEqual(plain(T.map((t) => t.id)), ['back_friendly_6', 'full_body_3', 'upper_lower_4', 'db_home_3', 'calisthenics_3', 'gym_calisthenics_4', 'home_chest_core_4', 'cardio_3', 'cardio_home_3', 'mobility_3']);
  for (const t of T.slice(4)) {
    assert.ok(t.styles.length && t.places.length && Array.isArray(t.kit), t.id);
    const on = WEEK.filter((k) => !t.days[k].rest);
    assert.equal(on.length, t.daysPerWeek, t.id);
    for (const k of WEEK) {
      const D = t.days[k];
      const c = plain(PL.cleanDay(D, k)), o = plain(D);
      delete c.mins; delete o.mins; delete c.rest; delete o.rest;
      if (!D.rest) assert.deepEqual(c, o, `${t.id} day ${k}`);
      for (const s of [t.name, t.blurb, D.name, D.focus, D.note || '']) assert.ok(!/\u2014/.test(s) && !(t.id !== 'gym_calisthenics_4' && /lifting/i.test(s)), s);
      if (D.rest) continue;
      assert.equal(D.mins, PL.estimateMinutes(D), `${t.id} day ${k}`);
      assert.ok(t.places.includes(D.place));
      for (const it of D.items) assert.ok(canDo(it.ex, D.place, t.kit), `${t.id}: ${it.ex}`);
      assert.ok(D.items.filter((it) => X[it.ex].lumbar).length <= 2);
      if (t.level === 'new') for (const it of D.items) assert.ok((X[it.ex].lvl || 1) === 1, `${t.id}: ${it.ex} is not a beginner move`);
    }
  }
});

test('house rules: no em dash, no emoji, no inline handlers in these files', () => {
  for (const f of ['program.js', 'plans.js', 'templates.js']) {
    const src = read(f);
    assert.ok(!/[\u2014\u{1F000}-\u{1FAFF}]/u.test(src), f);
    assert.ok(!/\son(click|change|input|submit|load|error)=/i.test(src), f);
  }
});

// ---------------- coach review, December 2026 ----------------
const allIds = (r) => days(r).flatMap((D) => D.items.map((it) => it.ex));
const WEEKS = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
const MIXES = [];
for (const level of LEVELS) for (const [places, kit] of [[['home'], []], [['home'], ['dumbbells', 'pullup_bar']], [['home'], ['rope']], [['gym'], []], [['outdoors'], []]])
  for (const styles of [['weights'], ['calisthenics', 'cardio'], ['cardio'], ['weights', 'cardio', 'mobility']])
    for (const limits of [{}, { back: true }, { knees: true }, { wrists: true }])
      for (const n of [3, 4, 6]) for (const minutes of [20, 45, 60]) {
        const focus = [[], ['chest', 'core'], ['arms'], ['glutes', 'legs', 'core']][MIXES.length % 4];
        const goals = [['muscle'], ['muscle', 'strength'], ['fat_loss', 'stamina']][MIXES.length % 3];
        const p = P({ level, places, kit, styles, limits, minutes, focus, goals, trainDays: WEEKS[n] });
        MIXES.push({ p, r: G.generate(p) });
      }

test('limits: no crunches, jumping or running for a sore back, nothing on hands and knees for sore knees', () => {
  const impact = ['hiit_circuit', 'jump_rope', 'run_intervals', 'easy_run', 'walk_run'];
  for (const { p, r } of MIXES) {
    const ids = allIds(r);
    if (p.limits.back) for (const x of [...impact, 'crunch', 'bicycle_crunch', 'reverse_crunch']) assert.ok(!ids.includes(x), `${x}: ${label(p)}`);
    if (p.limits.knees) {
      for (const x of ['shadow_boxing', 'cat_cow', 'bird_dog']) assert.ok(!ids.includes(x), `${x}: ${label(p)}`);
      const line = r.why.find((w) => /knee limit/.test(w));
      if (line && ids.includes('chair_squat')) assert.match(line, /^Leaves out deep squats and lunges.*The chair squat stays in/);
    }
    if (p.limits.wrists) assert.ok(!ids.includes('bar_dip'), label(p));
    if (p.level === 'new') assert.ok(!ids.includes('push_up'), `full push-ups on day one: ${label(p)}`);
    // legs rest a day between runs and jumps
    const hard = training(r).filter((k) => r.days[k].items.some((it) => impact.includes(it.ex)));
    assert.ok(!adjacentPair(hard), `impact on ${hard}: ${label(p)}`);
  }
});

test('warm-up: a day that opens with legs warms up the legs, short sessions too', () => {
  for (const { p, r } of MIXES) for (const D of days(r)) {
    if (!['legs', 'glutes'].includes(groupOf(D.items[0].ex))) continue;
    assert.ok(['lower', 'glute', 'home_lower', 'home_full', 'short_lower'].includes(D.warm), `${D.name} ${D.warm}: ${label(p)}`);
  }
  const short = G.session(P({ level: 'new', kit: ['dumbbells'] }), { minutes: 20, focus: ['legs', 'glutes'], dow: 1 });
  assert.equal(short.warm, 'short_lower');
  assert.ok(short.mins <= 20);
});

test('weekly sets: no muscle goes past the most for the level', () => {
  const most = { new: 15, returning: 18, some: 22 };
  const key = (id) => { const t = G.tagOf(id); return t.g === 'arms' ? `arms/${t.s}` : t.g; };
  for (const { p, r } of MIXES) {
    const n = {};
    for (const D of days(r)) for (const it of D.items) if (it.sets && !['legs', 'mobility', 'core'].includes(groupOf(it.ex)) && !/dead_hang|scap_pull_up/.test(it.ex)) n[key(it.ex)] = (n[key(it.ex)] || 0) + it.sets;
    // without dumbbells or a gym the few moves left may repeat (a day always has three)
    if (!p.kit.includes('dumbbells') && p.places[0] !== 'gym') continue;
    for (const k of Object.keys(n)) assert.ok(n[k] <= most[p.level], `${k} ${n[k]}: ${label(p)}`);
  }
  // an arm focus trains both sides of the arm
  for (const level of LEVELS) for (const n of [3, 4, 6]) {
    const r = G.generate(P({ level, places: ['gym'], focus: ['arms'], trainDays: WEEKS[n], minutes: 60 }));
    const half = (s) => days(r).reduce((a, D) => a + D.items.reduce((x, it) => x + (G.tagOf(it.ex).g === 'arms' && G.tagOf(it.ex).s === s ? it.sets : 0), 0), 0);
    const [a, b] = [half('biceps'), half('triceps')];
    assert.ok(Math.max(a, b) <= Math.min(a, b) * 1.5, `${level} ${n} days: biceps ${a}, triceps ${b}`);
  }
});

test('dumbbells and a pull-up bar: a beginner rows, the hang comes on top', () => {
  for (const styles of [['weights'], ['weights', 'calisthenics']]) {
    const r = G.generate(P({ styles, kit: ['dumbbells', 'pullup_bar'] }));
    for (const D of days(r)) assert.ok(D.items.some((it) => /row/.test(it.ex)), `${D.name}: ${D.items.map((it) => it.ex)}`);
  }
  const skill = G.generate(P({ styles: ['calisthenics'], kit: ['pullup_bar'], goals: ['skill'], skills: ['pull_up'] }));
  for (const D of days(skill)) assert.ok(D.items.some((it) => it.ex === 'towel_row') && D.items[0].ex === 'dead_hang', D.name);
});

test('true lines: extra work, low energy, strength next to muscle, shorter sessions, no strength work', () => {
  let claimed = 0, eased = 0;
  for (const { p, r } of MIXES) {
    const text = r.why.join(' '), m = /Extra work for ([^.]*)/.exec(text);
    if (p.focus.length) {
      const flat = G.generate({ ...p, focus: [] });
      for (const g of p.focus) {
        const said = !!m && m[1].includes(g === 'core' ? 'belly' : g);
        if (said) { claimed++; assert.ok(sets(r, g) > sets(flat, g), `${g} ${sets(r, g)} against ${sets(flat, g)}: ${label(p)}`); }
        assert.equal(r.meta.focus.includes(g), sets(r, g) > sets(flat, g) && r.meta.focus.includes(g), label(p));
      }
    }
    if (/little less volume/.test(text)) assert.fail(`normal energy: ${label(p)}`);
    if (p.styles.some((s) => s === 'weights' || s === 'calisthenics')) {
      const low = G.generate({ ...p, energy: 'low' }), all = (x) => days(x).reduce((a, D) => a + D.items.reduce((s, it) => s + (it.sets || 0), 0), 0);
      const said = /little less volume/.test(low.why.join(' '));
      if (said) eased++;
      assert.equal(said, all(low) < all(r), `low energy ${all(low)} against ${all(r)}: ${label(p)}`);
    } else if (p.goals.includes('muscle')) assert.ok(r.warnings.some((w) => /needs strength work\. Add weights or calisthenics/.test(w)), label(p));
    const longest = Math.max(...days(r).map((D) => D.mins));
    if (longest <= p.minutes - 10) assert.match(text, /[Ss]horter/, label(p));
  }
  assert.ok(claimed > 50 && eased > 50, `${claimed} claims, ${eased} eased plans`);
  const both = G.generate(P({ level: 'some', places: ['gym'], goals: ['strength', 'muscle'] }));
  assert.equal(both.name, 'Get stronger, 3 days');
  assert.ok(both.why.some((w) => /^For strength, the first weight move of each day uses 5 to 8 reps/.test(w)));
  assert.notDeepEqual(plain(both.days), plain(G.generate(P({ level: 'some', places: ['gym'] })).days));
  assert.ok(G.generate(P({ level: 'new', styles: ['calisthenics', 'cardio'], trainDays: WEEKS[6] })).warnings.some((w) => /lot of training when you are new/.test(w)));
  assert.ok(!MIXES.some(({ r }) => r.warnings.some((w) => /Your core still work in/.test(w))));
});

test('one session: the rope is used, other moves are other moves, short and long sessions say why', () => {
  const rope = [0, 1, 2, 3].map((variant) => G.session(P({ level: 'returning', kit: ['rope'] }), { styles: ['cardio'], minutes: 30, variant, dow: 1 }));
  assert.equal(rope[0].items[0].ex, 'jump_rope');
  assert.equal(new Set(rope.map((D) => D.items[0].ex)).size, 4, rope.map((D) => D.items[0].ex).join());
  const first = G.session(P({ kit: ['rope'] }), { styles: ['cardio'], minutes: 60, dow: 1 });
  assert.ok(!first.items.some((it) => it.ex === 'jump_rope'));
  assert.match(first.note, /\d+ minutes is enough while you are new to cardio\..*Rope skipping/);
  assert.ok(G.session(P({ level: 'returning', kit: ['rope'], limits: { back: true } }), { styles: ['cardio'], dow: 1 }).items.every((it) => it.ex !== 'jump_rope'));
  const mix = G.session(P({ kit: ['dumbbells'] }), { styles: ['weights', 'cardio'], minutes: 20, dow: 1 });
  assert.ok(mix.cardio && mix.cardio.minutes >= 5 && mix.mins <= 20, JSON.stringify(mix));
});

test('plans: the plan from the answers is free at any number of days, also without one from setup', () => {
  const w = load(), PLAN = w.FPPlans, store = w.S.plans;
  const six = w.FPProgram.generate(P({ kit: ['dumbbells'], trainDays: WEEKS[6] })), was = store.active;
  const own = PLAN.saveGenerated(w.FPProgram.generate(P({ kit: ['dumbbells'] })));
  assert.equal(own.ok, true);
  assert.deepEqual(plain(PLAN.saveGenerated(six, { setup: true })), { ok: true, id: 'custom:setup', key: 'setup' });
  assert.equal(store.active, was, 'never switches by itself');
  assert.ok(store.custom.setup.setup === true && store.custom.setup._u > 0 && store.custom[own.key], 'next to the plan built by hand');
  assert.equal(PLAN.saveGenerated(six, { setup: true }).ok, false, 'one of those only');
});

test('plans: deleting the plan in use goes back to a ready-made one that fits the answers', () => {
  const w = load(), PLAN = w.FPPlans, store = w.S.plans;
  w.S.onboarded = true; w.S.grandfathered = false; w.S.profile = P({ _u: 1 });
  w.FPProfile = Object.assign({}, w.FPProfile, { get: () => w.S.profile, recommend: () => 'calisthenics_3' });
  PLAN.saveSetup(w.FPProgram.generate(P({})));
  assert.equal(PLAN.remove('custom:setup'), true);
  assert.equal(store.active, 'tpl:calisthenics_3');
  // no answers to go by: the plan everybody started on
  w.S.profile = null; PLAN.saveSetup(w.FPProgram.generate(P({}))); PLAN.remove('custom:setup');
  assert.equal(store.active, 'tpl:back_friendly_6');
});
