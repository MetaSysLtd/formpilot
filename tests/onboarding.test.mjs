// The first run for new users (profile.js onboardingQuiz): welcome, six one-question screens, "Your plan is
// ready", and the iPhone "Add to Home Screen" sheet after it. Same outputs as before the redesign: the profile,
// the plan pick (active and firstChoice), startDate, onboarded true and grandfathered false for new users.
// profile.js is loaded for real in node:vm with data.js and templates.js; the modal is a small fake whose box
// keeps the HTML, and taps go through the box's one click handler like in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + plus); return keyOf(d); };

function load({ S = { v: 1, onboarded: false }, ua = SAFARI, standalone = false, lang = 'en-GB', staticEdition = true, ls = {} } = {}) {
  const store = new Map(Object.entries(ls));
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
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location, history: { pushState(a, b, h) { location.hash = h; } },
    document: { getElementById: (id) => (id === 'modal' ? modal : id === 'imp' ? { click() { window.pickerOpened = (window.pickerOpened || 0) + 1; } } : null) },
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    removeEventListener: (t, fn) => { listeners[t] = (listeners[t] || []).filter((f) => f !== fn); },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    console,
  };
  window.window = window;
  const ctx = { window, console, Intl, Promise };
  vm.createContext(ctx);
  for (const f of ['data.js', 'templates.js', 'profile.js']) vm.runInContext(read(f), ctx, { filename: f });
  const html = () => (modal.box ? String(modal.box.innerHTML) : '');
  const tap = (q, data = {}, disabled = false) => {
    assert.ok(modal.box, 'the first run is open');
    modal.box.onclick({ target: { closest: () => ({ dataset: Object.assign({ q }, data), disabled }) } });
  };
  const fire = (type) => (listeners[type] || []).slice().forEach((fn) => fn());
  return { window, P: window.FPProfile, S, modal, html, tap, toasts, saves, timers, routes, location, store, fire };
}
const title = (h) => (/<h[12][^>]*id="(?:fpq-title|fpo-sheet-t)"[^>]*>([\s\S]*?)<\/h[12]>/.exec(h) || [])[1].replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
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
  assert.match(h, /M21 55V31C21 19\.5 29 12 41 12h8/, 'the Flight F mark');
  assert.equal((h.match(/class="fpo-cta"/g) || []).length, 1, 'one primary button');
  assert.match(h, />Get started</);
  assert.match(h, />I already use FormPilot</);
  assert.match(h, /class="fpo-quiet"[^>]*>Not medical advice</);
  assert.equal(b.modal.dataset.sticky, '1', 'a tap outside does not close the first run');
  assert.ok(b.modal.box.classes.includes('fpo-box'), 'drawn full screen');
  // the full disclaimer is one tap away, in a sheet
  b.tap('sheet', { v: 'info' });
  assert.match(b.html(), /not medical advice\. If you have an injury/);
  b.tap('close');
  assert.ok(!b.html().includes('fpo-sheet'));
});

test('a full run saves the same outputs as before: profile, plan pick, start week, onboarded, not grandfathered', () => {
  const b = load();
  const done = [];
  b.P.onboardingQuiz((r) => done.push(r));
  const titles = [];
  b.tap('next'); // welcome > goal
  titles.push(title(b.html()));
  assert.match(b.html(), /aria-label="Step 1 of 6"/);
  b.tap('pick', { k: 'goal', v: 'muscle' });
  assert.match(b.html(), /aria-checked="true" data-q="pick" data-k="goal" data-v="muscle"/);
  b.tap('next'); titles.push(title(b.html()));
  b.tap('pick', { k: 'level', v: 'some' });
  b.tap('next'); titles.push(title(b.html()));
  b.tap('pick', { k: 'days', v: '4' });
  b.tap('pick', { k: 'mins', v: '60' });
  b.tap('next'); titles.push(title(b.html()));
  b.tap('pick', { k: 'equip', v: 'gym' });
  b.tap('next'); titles.push(title(b.html()));
  assert.ok(ctaDisabled(b.html()), 'Continue waits for an answer on "Anything to protect?"');
  b.tap('next', {}, true);
  assert.equal(title(b.html()), 'Anything to protect?');
  b.tap('limit', { v: 'none' });
  assert.ok(!ctaDisabled(b.html()));
  b.tap('next'); titles.push(title(b.html()));
  b.tap('pick', { k: 'start', v: 'next' });
  b.tap('next'); titles.push(title(b.html()));
  assert.deepEqual(titles, ["What's your goal?", 'How experienced are you?', 'How many days a week?', 'Where will you train?',
    'Anything to protect?', 'When does week 1 start?', 'Your plan is ready']);
  const ready = b.html();
  assert.match(ready, /Upper\/lower, 4 days/, 'the recommendation for 4 days in a gym');
  assert.match(ready, /Week 1 starts next Monday\./);
  assert.match(ready, /First workout/);
  assert.match(ready, /<span class="n">01<\/span>/);
  assert.match(ready, /2 × /, 'weeks 1 and 2 show 2 sets');
  assert.match(ready, />Start training</);
  assert.equal(b.saves.length, 0, 'nothing is saved before the last tap');
  b.tap('next');
  const S = b.S;
  assert.equal(S.onboarded, true);
  assert.equal(S.grandfathered, false);
  assert.equal(S.startDate, monday(7));
  assert.deepEqual(JSON.parse(JSON.stringify(S.plans)), { custom: {}, active: 'tpl:upper_lower_4', firstChoice: 'tpl:upper_lower_4', _u: 0 });
  const p = S.profile;
  assert.equal(p._u, 0, 'first-run answers carry no edit time');
  assert.deepEqual([p.goal, p.level, p.daysPerWeek, p.minutes, p.equipment, p.units, p.name], ['muscle', 'some', 4, 60, 'gym', 'kg', '']);
  assert.deepEqual(JSON.parse(JSON.stringify(p.limits)), { back: false, knees: false, shoulders: false, neck: false });
  assert.equal(b.saves.length, 1);
  assert.equal(b.modal.hidden, true, 'closed');
  assert.equal(done.length, 1, 'onDone runs inside the last tap');
  assert.equal(done[0].planId, 'tpl:upper_lower_4');
  assert.equal(done[0].startDate, monday(7));
});

test('screens stay short: headlines of 6 words or fewer, no em dashes, no emoji', () => {
  const b = load({ staticEdition: false });
  b.P.onboardingQuiz(() => {});
  const seen = [];
  const check = () => {
    const h = b.html();
    seen.push(h);
    const t = title(h);
    for (const m of h.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g)) {
      const words = m[1].replace(/<[^>]+>/g, ' ').trim().split(/\s+/);
      assert.ok(words.length <= 6, `"${words.join(' ')}" is 6 words or fewer`);
    }
    assert.ok(!h.includes('—'), `em dash on "${t}"`);
    assert.ok(!EMOJI.test(h.replace(/°/g, '')), `emoji on "${t}"`);
  };
  check();
  for (const s of ['info', 'back']) { b.tap('sheet', { v: s }); check(); b.tap('close'); }
  b.tap('next');
  for (let i = 0; i < 7; i++) {
    if (i === 4) b.tap('limit', { v: 'back' });
    check();
    if (i === 6) { b.tap('sheet', { v: 'plans' }); check(); b.tap('close'); }
    else b.tap('next');
  }
  assert.equal(seen.length, 11);
});

test('protect: picks switch on the limits and the back-friendly plan; "None of these" clears them; back keeps answers', () => {
  const b = load();
  b.P.onboardingQuiz(() => {});
  for (let i = 0; i < 5; i++) b.tap('next', {}, false);
  assert.equal(title(b.html()), 'Anything to protect?');
  b.tap('limit', { v: 'back' });
  b.tap('limit', { v: 'neck' });
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="back"/);
  b.tap('next'); b.tap('next');
  assert.match(b.html(), /Back-friendly beginner, 6 days/);
  assert.match(b.html(), /Gentle ramp-up for your back and neck\./);
  // 3 days picked, a 6-day plan recommended: one short line says why, so the answers do not look ignored
  assert.match(b.html(), /class="fpo-fit">Built around your back\. Train the 3 days you can\.</);
  b.tap('back'); b.tap('back');
  assert.equal(title(b.html()), 'Anything to protect?');
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="neck"/, 'answers are kept going back');
  b.tap('limit', { v: 'none' });
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="none"/);
  assert.match(b.html(), /aria-pressed="false" data-q="limit" data-v="back"/);
  b.tap('next'); b.tap('next'); b.tap('next');
  assert.deepEqual(JSON.parse(JSON.stringify(b.S.profile.limits)), { back: false, knees: false, shoulders: false, neck: false });
  assert.equal(b.S.plans.active, 'tpl:full_body_3');
});

test('a different plan can be picked on "Your plan is ready" and becomes the free first choice', () => {
  const b = load();
  b.P.onboardingQuiz(() => {});
  for (let i = 0; i < 5; i++) b.tap('next');
  b.tap('limit', { v: 'none' });
  b.tap('next'); b.tap('next');
  b.tap('sheet', { v: 'plans' });
  const sheet = b.html();
  assert.match(sheet, /Pick a plan/);
  assert.match(sheet, /Recommended/);
  assert.match(sheet, /Free includes one ready-made plan\./);
  b.tap('plan', { v: 'db_home_3' });
  b.tap('close');
  assert.match(b.html(), /Dumbbells at home, 3 days/);
  b.tap('next');
  assert.equal(b.S.plans.active, 'tpl:db_home_3');
  assert.equal(b.S.plans.firstChoice, 'tpl:db_home_3');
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
  assert.match(b.html(), /aria-checked="true" data-q="pick" data-k="goal" data-v="fat_loss"/);
  for (let i = 0; i < 4; i++) b.tap('next');
  assert.ok(!ctaDisabled(b.html()), 'limits were already answered');
  assert.match(b.html(), /aria-pressed="true" data-q="limit" data-v="knees"/);
  b.tap('next'); b.tap('next'); b.tap('next');
  assert.equal(S.profile.units, 'lb');
  assert.equal(S.profile.limits.knees, true);
  assert.equal(S.plans.active, 'tpl:db_home_3');
});

test('units: kg by default, lb for US-style phones in America and for Liberia and Myanmar', () => {
  const run = (lang) => { const b = load({ lang }); b.P.onboardingQuiz(() => {}); for (let i = 0; i < 6; i++) b.tap('next', {}); b.tap('limit', { v: 'none' }); b.tap('next'); b.tap('next'); b.tap('next'); return b.S.profile.units; };
  assert.equal(run('en-GB'), 'kg');
  assert.equal(run('ur-PK'), 'kg');
  assert.equal(run('en-LR'), 'lb');
  const usTz = /^(America\/|US\/|Pacific\/Honolulu)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  assert.equal(run('en-US'), usTz ? 'lb' : 'kg');
});

test('Add to Home Screen sheet: after the first run, iPhone Safari only, not the home-screen app, once', () => {
  const b = load();
  b.P.onboardingQuiz(() => {});
  for (let i = 0; i < 5; i++) b.tap('next');
  b.tap('limit', { v: 'none' });
  b.tap('next'); b.tap('next'); b.tap('next');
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
