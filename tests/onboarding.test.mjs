// The first run for new users (profile.js onboardingQuiz): welcome, seven one-question screens with many-choice
// answers, "Your plan is ready" with a plan made from them, and the iPhone "Add to Home Screen" sheet after it.
// profile.js is loaded for real in node:vm with data.js and templates.js; the modal is a small fake whose box
// keeps the HTML, and taps go through the box's one click handler like in the browser. The program and plans
// modules are small stand-ins here (made: true) or left out (the ready-made plan is used), except in the last test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + plus); return keyOf(d); };

const plain = (x) => JSON.parse(JSON.stringify(x));
const MOVES = ['moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
// a week with one small workout on each training day
function fakePlan(p) {
  const days = {};
  const more = (g) => (p.focus.includes(g) ? 1 : 0); // a focus area really gets more
  WEEK.forEach((d) => { days[d] = p.trainDays.includes(d) ? { name: 'Day ' + d, focus: '', mins: 40, items: [{ ex: 'push_up', sets: 3 + more('chest') }, { ex: 'plank', sets: 2 + more('core') }] } : { name: 'Rest', rest: true, items: [] }; });
  return { name: 'Made plan', days, why: ['Because you asked.'], warnings: ['Go easy.'], meta: { variant: 0 } };
}
function load({ S = { v: 1, onboarded: false }, ua = SAFARI, standalone = false, lang = 'en-GB', staticEdition = true, ls = {}, made = false, real = false, ss = null } = {}) {
  const store = new Map(Object.entries(ls)), tab = new Map(ss || []), hist = { list: [null], at: 0 };
  const modal = { hidden: true, html: '', box: null, opened: 0, dataset: {} };
  const toasts = [], saves = [], timers = [], routes = [], listeners = {};
  const location = { hash: '#/' };
  const makeBox = () => ({
    innerHTML: '', classes: [], attrs: {}, onclick: null, onkeydown: null,
    classList: { add(c) { this.owner.classes.push(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, scrollTo() {},
    querySelector(sel) { return sel === '#fpo-code' ? (this.code = this.code || { value: '', focus() {} }) : null; },
  });
  const FPApp = {
    S: () => S, save: () => saves.push(1), route: () => routes.push(location.hash), toast: (t) => toasts.push(t),
    modal(html, onMount) {
      modal.hidden = false; modal.opened++; modal.html = html; modal.dataset = {};
      const box = makeBox(); box.classList.owner = box; box.innerHTML = html; modal.box = box;
      onMount({ dataset: modal.dataset, querySelector: (sel) => (sel === '.box' ? box : sel === '[data-hs=ok]' ? (box.ok = box.ok || {}) : null) });
    },
    closeModal() { modal.hidden = true; modal.box = null; },
  };
  const window = {
    FPApp, FP_CONFIG: { staticEdition: () => staticEdition },
    navigator: { userAgent: ua, language: lang, languages: [lang], standalone, platform: 'iPhone', maxTouchPoints: 5 },
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: (k) => (tab.has(k) ? tab.get(k) : null), setItem: (k, v) => tab.set(k, String(v)), removeItem: (k) => tab.delete(k) },
    location, history: {
      get state() { return hist.list[hist.at]; },
      pushState(a, b, h) { if (h) location.hash = h; hist.list.length = hist.at + 1; hist.list.push(a); hist.at++; },
      back() { this.go(-1); },
      go(n) { hist.at = Math.max(0, hist.at + n); (listeners.popstate || []).slice().forEach((fn) => fn({ state: hist.list[hist.at] })); },
    },
    document: { getElementById: (id) => (id === 'modal' ? modal : id === 'imp' ? { click() { window.pickerOpened = (window.pickerOpened || 0) + 1; } } : null) },
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    removeEventListener: (t, fn) => { listeners[t] = (listeners[t] || []).filter((f) => f !== fn); },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    console,
  };
  window.window = window;
  const calls = [];
  if (made) {
    window.FPProgram = { tagOf: (id) => ({ g: id === 'plank' ? 'core' : 'chest' }), generate: (p, o) => { calls.push({ p: plain(p), o: plain(o) }); if (made === 'throws') throw new Error('no plan'); return fakePlan(p); } };
    window.FPPlans = { saveSetup: (r) => {
      if (made === 'refuses') return { ok: false };
      S.plans.custom.setup = { id: 'setup', name: r.name, days: r.days, setup: true, _u: 0, createdAt: 1 };
      S.plans.active = 'custom:setup'; S.plans._u = 99; S._clk = Object.assign(S._clk || {}, { plans: 99 });
      FPApp.save();
      return { ok: true, id: 'custom:setup', key: 'setup' };
    } };
    if (made === 'throws') window.console = { error() {} };
  }
  const ctx = { window, console, Intl, Promise };
  vm.createContext(ctx);
  const files = real ? ['data.js', ...MOVES.filter((f) => existsSync(new URL(`../${f}`, import.meta.url))), 'templates.js', 'profile.js', 'plans.js', 'program.js'] : ['data.js', 'templates.js', 'profile.js'];
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  const html = () => (modal.box ? String(modal.box.innerHTML) : '');
  const tap = (q, data = {}, disabled = false) => {
    assert.ok(modal.box, 'the first run is open');
    modal.box.onclick({ target: { closest: () => ({ dataset: Object.assign({ q }, data), disabled }) } });
  };
  const fire = (type) => (listeners[type] || []).slice().forEach((fn) => fn());
  const pick = (k, v) => tap('pick', { k, v: String(v) });
  // answers the seven questions (only what is given; the rest is a short default) and stops on "Your plan is ready"
  const answer = (a = {}) => {
    a = Object.assign({ goals: ['general'], styles: ['weights'], places: ['gym'], kit: [], focus: [], limits: ['none'] }, a);
    const next = () => { assert.ok(!ctaDisabled(html()), `Continue is ready on "${title(html())}"`); tap('next'); };
    next();
    a.goals.forEach((v) => pick('goals', v)); (a.skills || []).forEach((v) => pick('skills', v)); next();
    a.styles.forEach((v) => pick('styles', v)); next();
    a.places.forEach((v) => pick('places', v));
    if (/What do you have\?/.test(html())) { if (a.kit.length) a.kit.forEach((v) => pick('kit', v)); else pick('kit', 'none'); }
    next();
    a.focus.forEach((v) => pick('focus', v)); next();
    if (a.level) pick('level', a.level); next();
    if (a.days) {
      a.days.filter((d) => ![1, 3, 5].includes(d)).forEach((d) => pick('trainDays', d));
      [1, 3, 5].filter((d) => !a.days.includes(d)).forEach((d) => pick('trainDays', d));
    }
    (a.toggleGym || []).forEach((d) => pick('gymDays', d));
    if (a.minutes) pick('minutes', a.minutes); next();
    a.limits.forEach((v) => tap('limit', { v })); next();
  };
  return { window, calls, pick, answer, P: window.FPProfile, S, modal, html, tap, toasts, saves, timers, routes, location, store, fire, tab, hist };
}
const title = (h) => (/<h[12][^>]*id="(?:fpq-title|fpo-sheet-t)"[^>]*>([\s\S]*?)<\/h[12]>/.exec(h) || [])[1].replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const isOn = (h, k, v) => new RegExp(`aria-(?:pressed|checked)="true"[^>]*data-k="${k}" data-v="${v}"`).test(h);
const ctaDisabled = (h) => /class="fpo-cta" data-q="next" disabled/.test(h);
const EMOJI = /\p{Extended_Pictographic}/u;

test('welcome: the V2 screen with one primary button, the existing-user link and a quiet medical line', () => {
  const b = load();
  const done = [];
  assert.equal(b.P.onboardingQuiz((r) => done.push(r)), true);
  const h = b.html();
  assert.match(h, /fpo-welcome/);
  assert.match(h, /Train safely\.<br><span>Get stronger\.<\/span>/);
  assert.match(h, /form<i>pilot<\/i>/);
  assert.match(h, /by MetaSys/);
  assert.match(h, /at home, outdoors or the gym/, 'not only for the gym');
  assert.match(h, /M21 55V31C21 19\.5 29 12 41 12h8/, 'the Flight F mark');
  assert.equal((h.match(/class="fpo-cta"/g) || []).length, 1, 'one primary button');
  assert.match(h, />Get started</);
  assert.match(h, />I already use FormPilot</);
  assert.match(h, /class="fpo-quiet"[^>]*>Not medical advice</);
  assert.match(h, /<a class="fpo-quiet" href="welcome\.html">See how it works<\/a>/);
  assert.equal(b.modal.dataset.sticky, '1', 'a tap outside does not close the first run');
  assert.ok(b.modal.box.classes.includes('fpo-box'), 'drawn full screen');
  // the full disclaimer is one tap away, in a sheet
  b.tap('sheet', { v: 'info' });
  assert.match(b.html(), /not medical advice\. If you have an injury/);
  b.tap('close');
  assert.ok(!b.html().includes('fpo-sheet'));
});

test('welcome: the Android app never links the public page, which shows web prices', () => {
  const b = load({ made: true });
  b.window.FPPlay = { isTwa: () => true };
  b.P.onboardingQuiz(() => {});
  assert.ok(!b.html().includes('welcome.html'));
  assert.match(b.html(), />Not medical advice</);
});

test('seven questions, one per screen; those that start empty wait for an answer', () => {
  const b = load({ made: true });
  const done = [];
  b.P.onboardingQuiz((r) => done.push(r));
  const titles = [];
  const see = () => titles.push(title(b.html()));
  b.tap('next'); see();
  assert.match(b.html(), /aria-label="Step 1 of 7"/);
  assert.ok(!/aria-pressed="true"/.test(b.html()), 'no goal is picked for you');
  assert.ok(ctaDisabled(b.html()));
  b.tap('next'); assert.equal(title(b.html()), 'What do you want?', 'Continue does nothing yet');
  b.pick('goals', 'muscle'); b.pick('goals', 'fat_loss');
  assert.ok(isOn(b.html(), 'goals', 'muscle') && isOn(b.html(), 'goals', 'fat_loss'), 'two goals at once');
  b.tap('next'); see();
  assert.ok(ctaDisabled(b.html()));
  b.pick('styles', 'weights'); b.pick('styles', 'calisthenics');
  assert.ok(isOn(b.html(), 'styles', 'weights') && isOn(b.html(), 'styles', 'calisthenics'));
  b.tap('next'); see();
  assert.ok(ctaDisabled(b.html()));
  assert.ok(!/What do you have\?/.test(b.html()));
  b.pick('places', 'home');
  assert.match(b.html(), /What do you have\?/);
  assert.ok(ctaDisabled(b.html()), 'kit is asked, with an explicit "Nothing"');
  b.pick('kit', 'dumbbells');
  assert.ok(isOn(b.html(), 'places', 'home') && isOn(b.html(), 'kit', 'dumbbells'), 'home AND dumbbells');
  b.tap('next'); see();
  assert.ok(isOn(b.html(), 'focus', 'all'), 'whole body to start with');
  b.pick('focus', 'chest'); b.pick('focus', 'core');
  assert.ok(!isOn(b.html(), 'focus', 'all'));
  b.tap('next'); see();
  b.pick('level', 'some');
  b.tap('next'); see();
  b.pick('trainDays', 6); b.pick('minutes', 60);
  b.tap('next'); see();
  assert.ok(ctaDisabled(b.html()));
  b.tap('limit', { v: 'none' });
  b.tap('next'); see();
  assert.deepEqual(titles, ['What do you want?', 'How do you like to train?', 'Where will you train?', 'Focus on anything?',
    'How experienced are you?', 'Which days can you train?', 'Anything to protect?', 'Your plan is ready']);
  const ready = b.html();
  assert.match(ready, /Made plan/);
  assert.match(ready, /Build muscle and lose fat, at home\. Extra chest, belly and core\./);
  assert.match(ready, /Because you asked\./); assert.match(ready, /Go easy\./);
  assert.match(ready, /First workout/); assert.match(ready, /2 × /, 'weeks 1 and 2 show 2 sets');
  assert.match(ready, /<b>This week<\/b>/);
  assert.equal(b.saves.length, 0, 'nothing is saved before the last tap');
  b.tap('next');
  const S = b.S, p = plain(S.profile);
  assert.equal(S.onboarded, true);
  assert.equal(S.grandfathered, false);
  assert.equal(S.startDate, monday(0));
  assert.equal(S.plans.active, 'custom:setup');
  assert.equal(S.plans._u, 0, 'first-run plans carry no edit time');
  assert.equal(S._clk, undefined, 'and no edit clocks');
  assert.equal(p._u, 0);
  assert.deepEqual([p.goals, p.styles, p.places, p.kit, p.focus, p.trainDays, p.gymDays, p.minutes, p.level],
    [['muscle', 'fat_loss'], ['weights', 'calisthenics'], ['home'], ['dumbbells'], ['chest', 'core'], [1, 3, 5, 6], [], 60, 'some']);
  assert.deepEqual([p.goal, p.daysPerWeek, p.equipment, p.units, p.name], ['recomp', 4, 'home', 'kg', ''], 'older answers kept in step');
  assert.deepEqual(p.limits, { back: false, knees: false, shoulders: false, neck: false, wrists: false });
  assert.ok(b.calls.some((c) => c.p.focus.join() === 'chest,core'), 'the plan was made from these answers');
  assert.equal(b.modal.hidden, true, 'closed');
  assert.equal(done.length, 1, 'onDone runs inside the last tap');
  assert.equal(done[0].planId, 'custom:setup');
  assert.equal(done[0].startDate, monday(0));
});

test('limits on taps: 3 goals, 2 skills, 3 focus areas, 2 to 6 days; nothing breaks', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.tap('next');
  ['stamina', 'skill', 'habit', 'stress'].forEach((g) => b.pick('goals', g));
  assert.equal(b.toasts.pop(), 'Pick up to 3');
  assert.ok(!isOn(b.html(), 'goals', 'stress'));
  assert.match(b.html(), /Which skill\?/);
  ['pull_up', 'dip', 'push_up'].forEach((k) => b.pick('skills', k));
  assert.equal(b.toasts.pop(), 'Pick up to 2');
  b.pick('goals', 'skill');
  assert.ok(!/Which skill\?/.test(b.html()), 'the skills close with the goal');
  b.pick('goals', 'skill');
  assert.ok(isOn(b.html(), 'skills', 'dip'), 'and are still picked when it opens again');
  b.tap('next'); b.pick('styles', 'mobility'); b.pick('styles', 'weights'); b.tap('next');
  b.pick('places', 'outdoors');
  if (!isOn(b.html(), 'places', 'home')) {
    assert.ok(!/data-q="next"[^>]*disabled/.test(b.html()), 'outdoors alone needs no equipment answer');
    assert.ok(!/data-v="(treadmill|rower|bench)"/.test(b.html()), 'no treadmill in the park');
  }
  b.pick('kit', 'rope'); b.pick('kit', 'none');
  assert.ok(isOn(b.html(), 'kit', 'none') && !isOn(b.html(), 'kit', 'rope'), '"Nothing" clears the rest');
  b.pick('places', 'outdoors');
  assert.ok(ctaDisabled(b.html()), 'no place: Continue waits');
  b.pick('places', 'gym');
  assert.ok(!/What do you have\?/.test(b.html()), 'a gym has everything');
  assert.ok(!ctaDisabled(b.html()));
  b.tap('next');
  ['arms', 'legs', 'back', 'glutes'].forEach((f) => b.pick('focus', f));
  assert.equal(b.toasts.pop(), 'Pick up to 3');
  b.pick('focus', 'all');
  assert.ok(isOn(b.html(), 'focus', 'all') && !isOn(b.html(), 'focus', 'arms'), '"Whole body" clears them');
  b.tap('next'); b.tap('next');
  assert.ok(!/Which are gym days\?/.test(b.html()), 'only asked with a gym and another place');
  b.pick('trainDays', 1); b.pick('trainDays', 3);
  assert.equal(b.toasts.pop(), 'Keep at least 2 days');
  [1, 2, 4, 6, 0].forEach((d) => b.pick('trainDays', d));
  assert.equal(b.toasts.pop(), 'Keep one rest day');
  b.tap('next'); b.tap('limit', { v: 'none' }); b.tap('next'); b.tap('next');
  assert.deepEqual(plain(b.S.profile.trainDays), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(plain(b.S.profile.goals), ['stamina', 'habit', 'skill']);
});

test('"Something else": own words are enough on their own, and stay out of the way otherwise', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.tap('next');
  b.pick('other', 'other');
  assert.match(b.html(), /id="fpo-note"/); assert.match(b.html(), /id="fpo-date"/);
  assert.ok(ctaDisabled(b.html()), 'an empty field is not an answer');
  b.modal.box.oninput({ target: { id: 'fpo-note', value: 'Play football with my kids' } });
  b.modal.box.onchange({ target: { id: 'fpo-date', value: '2027-06-01' } });
  b.tap('next');
  assert.equal(title(b.html()), 'How do you like to train?');
  b.tap('back');
  assert.match(b.html(), /value="Play football with my kids"/, 'kept going back');
  b.tap('next'); b.pick('styles', 'cardio'); b.tap('next'); b.pick('places', 'gym');
  for (let i = 0; i < 4; i++) b.tap('next');
  b.tap('limit', { v: 'none' }); b.tap('next');
  assert.match(b.html(), /Play football with my kids, at the gym\./);
  b.tap('next');
  const p = plain(b.S.profile);
  assert.deepEqual([p.goals, p.goalNote, p.goalDate], [['general'], 'Play football with my kids', '2027-06-01']);
});

test('gym on some days and home on others', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.answer({ places: ['gym', 'home'], kit: ['bands'], days: [1, 3, 5, 6], toggleGym: [3] });
  b.tap('back'); b.tap('back');
  assert.match(b.html(), /Which are gym days\?/);
  assert.ok(isOn(b.html(), 'gymDays', 3));
  // Monday, Friday and Wednesday are gym days: taking Saturday too would leave none for home
  b.pick('gymDays', 6);
  assert.equal(b.toasts.pop(), 'Keep one day away from the gym');
  b.pick('gymDays', 5); b.pick('gymDays', 3); b.pick('gymDays', 1);
  assert.equal(b.toasts.pop(), 'Keep one gym day');
  b.tap('next'); b.tap('next'); b.tap('next');
  const p = plain(b.S.profile);
  assert.deepEqual([p.places, p.kit, p.trainDays, p.gymDays, p.equipment], [['home', 'gym'], ['bands'], [1, 3, 5, 6], [1], 'gym']);
});

test('the start week: a small row with Change on the ready screen', () => {
  for (const [v, plus, label] of [['next', 7, 'Next Monday'], ['last', -7, 'Last week'], ['this', 0, 'This week']]) {
    const b = load({ made: true });
    b.P.onboardingQuiz(() => {});
    b.answer();
    b.tap('sheet', { v: 'start' });
    assert.equal(title(b.html().slice(b.html().indexOf('fpo-sheet"'))), 'When does week 1 start?');
    b.pick('start', v);
    b.tap('close');
    assert.ok(b.html().includes(`<b>${label}</b>`));
    b.tap('next');
    assert.equal(b.S.startDate, monday(plus));
  }
});

test('today becomes the first workout when it is a rest day, but not when week 1 is next Monday', () => {
  const today = new Date().getDay();
  const days = WEEK.filter((d) => d !== today).slice(0, 3);
  for (const start of ['this', 'next']) {
    const b = load({ made: true });
    const sess = { dow: today, sets: {} };
    b.window.FPApp.session = () => sess;
    b.P.onboardingQuiz(() => {});
    b.answer({ days });
    b.pick('start', start);
    b.tap('next');
    assert.deepEqual(plain(b.S.profile.trainDays), days);
    assert.equal(sess.dow, start === 'this' ? days[0] : today);
  }
});

test('no plan could be made (module missing, an error, or it is not stored): a fitting ready-made plan is used', () => {
  for (const made of [false, 'throws', 'refuses']) {
    const b = load({ made });
    b.P.onboardingQuiz(() => {});
    b.answer({ goals: ['strength'], days: [1, 2, 4, 5], minutes: 60, level: 'some' });
    if (made !== 'refuses') assert.match(b.html(), /Upper\/lower, 4 days/);
    b.tap('next');
    assert.equal(b.S.onboarded, true);
    assert.deepEqual(plain(b.S.plans), { custom: {}, active: 'tpl:upper_lower_4', firstChoice: 'tpl:upper_lower_4', _u: 0 }, String(made));
  }
});

test('screens stay short: headlines of 6 words or fewer, no em dashes, no emoji', () => {
  const b = load({ staticEdition: false, made: true });
  b.P.onboardingQuiz(() => {});
  let seen = 0;
  const check = () => {
    const h = b.html(); seen++;
    const t = title(h);
    for (const m of h.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g)) {
      const words = m[1].replace(/<[^>]+>/g, ' ').trim().split(/\s+/);
      assert.ok(words.length <= 6, `"${words.join(' ')}" is 6 words or fewer`);
    }
    assert.ok(!h.includes('—'), `em dash on "${t}"`);
    assert.ok(!EMOJI.test(h.replace(/°/g, '')), `emoji on "${t}"`);
    assert.ok(!/ on(?:click|input|change)=/.test(h), 'no inline handlers');
  };
  check();
  for (const s of ['info', 'back']) { b.tap('sheet', { v: s }); check(); b.tap('close'); }
  b.tap('next');
  b.pick('goals', 'skill'); b.pick('other', 'other'); check(); b.tap('next');
  b.pick('styles', 'cardio'); check(); b.tap('next');
  b.pick('places', 'gym'); b.pick('places', 'home'); b.pick('kit', 'none'); check(); b.tap('next');
  check(); b.tap('next'); check(); b.tap('next'); check(); b.tap('next');
  b.tap('limit', { v: 'back' }); check(); b.tap('next'); check();
  for (const s of ['plans', 'start']) { b.tap('sheet', { v: s }); check(); b.tap('close'); }
  assert.equal(seen, 13);
});

test('protect: picks switch on the limits and the back-friendly plan; "None of these" clears them; back keeps answers', () => {
  const b = load();
  b.P.onboardingQuiz(() => {});
  b.answer({ limits: ['back', 'wrists'] });
  assert.match(b.html(), /Back-friendly beginner, 6 days/);
  // 3 days picked, a 6-day plan recommended: one short line says why, so the answers do not look ignored
  assert.match(b.html(), /class="fpo-fit">Built around your back\. Train the 3 days you can\.</);
  b.tap('back');
  assert.equal(title(b.html()), 'Anything to protect?');
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="wrists"/, 'answers are kept going back');
  b.tap('limit', { v: 'none' });
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="none"/);
  assert.match(b.html(), /aria-pressed="false" data-q="limit" data-v="back"/);
  for (let i = 0; i < 6; i++) b.tap('back');
  assert.equal(title(b.html()), 'What do you want?');
  assert.ok(isOn(b.html(), 'goals', 'general'), 'all the way back too');
  for (let i = 0; i < 8; i++) b.tap('next');
  assert.deepEqual(plain(b.S.profile.limits), { back: false, knees: false, shoulders: false, neck: false, wrists: false });
  assert.equal(b.S.plans.active, 'tpl:full_body_3');
});

test('Change plan: yours first, then the ready-made plans that fit; a picked one becomes the free first choice', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.answer({ places: ['home'], kit: ['dumbbells'] });
  b.tap('sheet', { v: 'plans' });
  const sheet = b.html();
  assert.match(sheet, /Pick a plan/);
  assert.match(sheet, /Free includes one ready-made plan\./);
  const order = [...sheet.matchAll(/data-q="plan" data-v="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(order[0], 'made');
  assert.equal(order[1], 'db_home_3', 'the best fit is next');
  assert.ok(order.indexOf('full_body_3') > order.indexOf('db_home_3'));
  assert.match(sheet, /Needs a gym/);
  assert.match(sheet, /aria-checked="true" data-q="plan" data-v="made"/);
  b.tap('plan', { v: 'db_home_3' });
  b.tap('close');
  assert.match(b.html(), /Dumbbells at home, 3 days/);
  b.tap('next');
  assert.equal(b.S.plans.active, 'tpl:db_home_3');
  assert.equal(b.S.plans.firstChoice, 'tpl:db_home_3');
  assert.deepEqual(plain(b.S.plans.custom), {}, 'the made plan is not stored');
  assert.equal(b.S.startDate, monday(0), 'this week by default');
});

test('"I already use FormPilot": the static edition offers only the backup file; it opens Import in Settings', () => {
  const b = load({ staticEdition: true });
  b.P.onboardingQuiz(() => {});
  b.tap('sheet', { v: 'back' });
  const h = b.html();
  assert.match(h, /Welcome back/);
  assert.match(h, /data-q="restore"/);
  assert.ok(!/data-q="signin"|data-q="code"|Sign in|move code/i.test(h), 'no server-only options');
  b.tap('restore');
  assert.equal(b.modal.hidden, true);
  assert.equal(b.location.hash, '#/settings');
  assert.deepEqual(b.routes, ['#/settings'], 'Settings is drawn once');
  assert.equal(b.window.pickerOpened, 1, 'the Import file picker opens from the same tap');
  assert.equal(b.S.onboarded, false, 'nothing is saved by the first run itself');
  // nothing restored and the person moves on: the welcome comes back
  b.location.hash = '#/plan';
  b.fire('hashchange');
  assert.equal(b.modal.hidden, false);
  assert.match(b.html(), /fpo-welcome/);
});

test('"I already use FormPilot" outside the static edition: sign in and the move code too', () => {
  const b = load({ staticEdition: false });
  b.P.onboardingQuiz(() => {});
  b.tap('sheet', { v: 'back' });
  assert.match(b.html(), /data-q="signin"/);
  assert.match(b.html(), /data-q="code"/);
  b.tap('code');
  assert.match(b.html(), /id="fpo-code"/);
  b.modal.box.code.value = 'abc';
  b.tap('code-go');
  assert.equal(b.toasts.pop(), 'Paste the whole move code');
  b.modal.box.code.value = 'https://formpilot.metasysltd.com/#/import/abcdefghijkl';
  b.tap('code-go');
  assert.equal(b.location.hash, '#/import/abcdefghijkl');
  assert.equal(b.modal.hidden, true);
  // still on the import screen: wait; once the import set the phone up, the first run stays away
  b.fire('hashchange');
  assert.equal(b.modal.hidden, true);
  b.S.onboarded = true;
  b.location.hash = '#/';
  b.fire('hashchange');
  assert.equal(b.modal.hidden, true);
});

test('an existing profile (not onboarded yet) keeps its answers in the quiz', () => {
  const S = { v: 1, onboarded: false, profile: { units: 'lb', goal: 'fat_loss', level: 'returning', daysPerWeek: 5, minutes: 30, equipment: 'home', limits: { knees: true } } };
  const b = load({ S });
  b.P.onboardingQuiz(() => {});
  b.tap('next');
  assert.ok(isOn(b.html(), 'goals', 'fat_loss'));
  b.tap('next'); b.tap('next');
  assert.ok(isOn(b.html(), 'places', 'home') && isOn(b.html(), 'kit', 'dumbbells'));
  for (let i = 0; i < 4; i++) b.tap('next');
  assert.ok(!ctaDisabled(b.html()), 'limits were already answered');
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="knees"/);
  b.tap('next'); b.tap('next');
  assert.deepEqual(plain(S.profile.trainDays), [1, 2, 3, 5, 6]);
  assert.equal(S.profile.units, 'lb');
  assert.equal(S.profile.limits.knees, true);
  assert.equal(S.plans.active, 'tpl:db_home_3');
});

test('units: kg by default, lb for US-style phones in America and for Liberia and Myanmar', () => {
  const run = (lang) => { const b = load({ lang }); b.P.onboardingQuiz(() => {}); b.answer(); b.tap('next'); return b.S.profile.units; };
  assert.equal(run('en-GB'), 'kg');
  assert.equal(run('ur-PK'), 'kg');
  assert.equal(run('en-LR'), 'lb');
  const usTz = /^(America\/|US\/|Pacific\/Honolulu)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  assert.equal(run('en-US'), usTz ? 'lb' : 'kg');
});

test('Add to Home Screen sheet: after the first run, iPhone Safari only, not the home-screen app, once', () => {
  const b = load();
  b.P.onboardingQuiz(() => {});
  b.answer(); b.tap('next');
  assert.equal(b.timers.length, 1, 'the tip waits for Today to show');
  b.timers[0]();
  const h = String(b.modal.box.innerHTML);
  assert.match(h, /Keep FormPilot handy/);
  assert.match(h, /Tap Share/);
  assert.match(h, /Add to Home Screen/);
  assert.equal((h.match(/class="fpo-cta"/g) || []).length, 1);
  assert.ok(b.modal.box.classes.includes('fpo-hs-box'));
  b.modal.box.ok.onclick();
  assert.equal(b.modal.hidden, true);
  assert.equal(b.P.maybeHomeSheet(), false, 'only once');
  assert.equal(load({ standalone: true }).P.maybeHomeSheet(), false, 'not in the home-screen app');
  assert.equal(load({ ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36' }).P.maybeHomeSheet(), false, 'not on Android');
  assert.equal(load({ ua: SAFARI.replace('Version/18.1', 'CriOS/130.0') }).P.maybeHomeSheet(), false, 'not in Chrome on iPhone');
  assert.equal(load({ ls: { 'formpilot.homeSheet': '1' } }).P.maybeHomeSheet(), false, 'already shown in this browser');
  assert.equal(load().P.maybeHomeSheet(), true, 'a fresh iPhone Safari');
});

test('existing users never see the first run: their profile is added silently and no quiz opens', () => {
  const S = { v: 1, onboarded: true, startDate: '2026-06-01', sessions: {}, body: [], log: [], settings: {} };
  const b = load({ S });
  assert.equal(b.P.ensureProfileForExisting(), true);
  assert.equal(S.grandfathered, true);
  assert.equal(b.modal.opened, 0);
});

test('the cloud copy arriving during the first run closes it and shows the app', () => {
  const b = load({ staticEdition: false });
  b.P.onboardingQuiz();
  b.fire('fpaccount:merged');
  assert.equal(b.modal.hidden, false, 'a merge without a finished setup keeps the first run');
  b.S.onboarded = true;
  b.S.sessions = { '2026-12-22': { sets: {} } };
  b.fire('fpaccount:merged');
  assert.equal(b.modal.hidden, true);
  assert.equal(b.routes.length, 1, 'the screen underneath is drawn again');
  assert.equal(b.toasts.length, 1);
  b.fire('fpaccount:merged');
  assert.equal(b.routes.length, 1, 'only once');
});

test('the owner\'s case with the real modules: home, dumbbells, chest and belly', () => {
  const b = load({ real: true });
  b.P.onboardingQuiz(() => {});
  b.answer({ goals: ['muscle', 'fat_loss'], places: ['home'], kit: ['dumbbells'], focus: ['chest', 'core'] });
  const h = b.html();
  assert.match(h, /Build muscle and lose fat, at home\. Extra chest, belly and core\./);
  b.tap('next');
  assert.equal(b.S.onboarded, true);
  assert.equal(b.S.plans.active, 'custom:setup');
  assert.equal(b.S.plans._u, 0);
  const plan = b.S.plans.custom.setup;
  const train = WEEK.filter((d) => plan.days[d] && !plan.days[d].rest);
  assert.deepEqual(train, [1, 3, 5]);
  const X = b.window.FP.exercises;
  const sets = {};
  train.forEach((d) => plan.days[d].items.forEach((it) => {
    assert.ok(X[it.ex], it.ex);
    const g = b.window.FPPlans.muscleOf ? b.window.FPPlans.muscleOf(it.ex) : X[it.ex].g;
    sets[g] = (sets[g] || 0) + (it.sets || X[it.ex].sets || 1);
  }));
  assert.ok(sets.chest >= 6, `chest sets a week: ${sets.chest}`);
  assert.ok(sets.core >= 6, `core sets a week: ${sets.core}`);
});

test('phone Back goes to the question before, and a reload carries on with the answers', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.tap('next'); b.pick('goals', 'muscle'); b.tap('next'); b.pick('styles', 'weights'); b.tap('next');
  assert.equal(title(b.html()), 'Where will you train?');
  b.window.history.back();
  assert.equal(title(b.html()), 'How do you like to train?');
  assert.ok(isOn(b.html(), 'styles', 'weights'));
  b.tap('back');
  assert.equal(title(b.html()), 'What do you want?', 'the arrow on screen and the phone button count the same steps');
  assert.equal(b.hist.at, 1);
  b.tap('next'); b.tap('next'); b.pick('places', 'home');
  // the same tab, loaded again
  const c = load({ made: true, ss: b.tab });
  c.P.onboardingQuiz(() => {});
  assert.equal(title(c.html()), 'Where will you train?');
  assert.ok(isOn(c.html(), 'places', 'home')); assert.ok(ctaDisabled(c.html()), 'the kit is still to be answered');
  assert.ok(!/aria-pressed="true"[^>]*data-k="kit"/.test(c.html()));
  c.pick('kit', 'none');
  for (let i = 0; i < 4; i++) c.tap('next');
  c.tap('limit', { v: 'none' }); c.tap('next'); c.tap('next');
  assert.deepEqual([plain(c.S.profile.goals), plain(c.S.profile.styles)], [['muscle'], ['weights']]);
  assert.equal(c.tab.has('formpilot.setup'), false, 'nothing is left behind');
});

test('only cardio or stretching: the focus question is not asked and nothing "extra" is promised', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.tap('next'); b.pick('goals', 'stamina'); b.tap('next'); b.pick('styles', 'cardio');
  b.tap('next'); b.pick('places', 'gym');
  b.tap('next');
  assert.equal(title(b.html()), 'How experienced are you?');
  assert.match(b.html(), /aria-label="Step 4 of 6"/);
  b.tap('back');
  assert.equal(title(b.html()), 'Where will you train?');
  b.tap('next'); b.tap('next'); b.tap('next'); b.tap('limit', { v: 'none' }); b.tap('next');
  assert.equal(title(b.html()), 'Your plan is ready');
  assert.ok(!/Extra /.test(b.html()));
});

test('the ready screen tells what the plan really is: extra work, minutes, skills, missing kit, sides', () => {
  const b = load({ made: true });
  const make = b.window.FPProgram.generate;
  b.window.FPProgram.generate = (p, o) => {
    const r = make(Object.assign({}, p, { focus: p.focus.filter((f) => f !== 'core') }), o);
    r.warnings = ['Pull-ups need a bar. Until that changes, similar moves build the strength.', 'Go easy.'];
    WEEK.filter((d) => !r.days[d].rest).forEach((d, i) => { r.days[d].mins = 25 + i * 5; r.days[d].items.unshift({ ex: 'half_kneel', sets: 3, reps: [8, 12] }, { ex: 'open_set', sets: 2 }); });
    return r;
  };
  Object.assign(b.window.FP.exercises, { half_kneel: { name: 'Row', type: 'reps', sides: true, sets: 3, reps: [8, 12] }, open_set: { name: 'Open', type: 'reps', amrap: true, sets: 2, reps: [5, 20] } });
  b.P.onboardingQuiz(() => {});
  b.answer({ goals: ['skill'], skills: ['pull_up'], focus: ['chest', 'core'], places: ['home'], kit: ['dumbbells'], minutes: 60, level: 'new' });
  const h = b.html();
  assert.match(h, /Learn pull-ups, at home\./);
  assert.match(h, /Extra chest\./, 'only what really gets more sets');
  assert.match(h, /3 days a week · 25 to 35 min/);
  assert.match(h, /Shorter than your 60 minutes on purpose/);
  assert.match(h, /class="fpo-fit">Pull-ups need a bar\./, 'outside "Why this plan"');
  assert.ok(!/<li>Pull-ups need/.test(h)); assert.match(h, /<li>Go easy\./);
  assert.match(h, /8–12 each side/); assert.match(h, /sets, stop 2 reps early/); assert.ok(!/short of max/.test(h));
});

test('the first choice is settled in setup, so signing in later keeps the account\'s own', () => {
  const b = load({ made: true });
  b.P.onboardingQuiz(() => {});
  b.answer(); b.tap('next');
  assert.equal(b.S.plans.firstChoice, 'custom:setup');
  const before = JSON.stringify(b.S);
  assert.equal(b.P.ensureProfileForExisting(), false, 'the next start has nothing to add, so nothing counts as an edit');
  assert.equal(JSON.stringify(b.S), before);
});
