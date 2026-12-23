// The static edition: main is published on the old GitHub Pages address (metasysltd.github.io) before the new
// server exists. There, while FP_CONFIG.newHomeLive is not true, the app must make no /api request at all, show
// no "move my workouts" banner, no prices and no "Go Pro", and keep early users' local Pro features.
// Every front-end file is loaded for real in node:vm with a small fake DOM (same idea as app-prefill.test.mjs),
// in the order index.html loads them, and every route is rendered.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, read(f)]));
const LEGACY = 'metasysltd.github.io';
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d); };

/** A stand-in for any DOM object: every property and call gives another stand-in; set values are kept.
 * querySelector(sel) gives the same child each time, so what a module writes into it can be read back. */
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

/** Load the whole app like index.html does. Returns the window, the fetch log and helpers. */
function boot({ host = LEGACY, state = null, newHomeLive, ls = {}, hash = '#/' } = {}) {
  const store = new Map(Object.entries(ls));
  if (state) store.set('formpilot.v1', JSON.stringify(state));
  const fetches = [];
  const els = new Map();
  // the demo stage draws on a real canvas or video element: leave it out, like a page without one
  const el = (sel) => { if (sel === '#stage') return null; if (!els.has(sel)) els.set(sel, stub()); return els.get(sel); };
  const clicks = [], hashFns = new Set();
  const document = {
    querySelector: (sel) => el(sel),
    querySelectorAll: () => [],
    getElementById: (id) => el('#' + id),
    createElement: () => stub(),
    addEventListener: (type, fn) => { if (type === 'click') clicks.push(fn); },
    removeEventListener() {},
    documentElement: stub(), body: stub(), head: stub(), referrer: '', activeElement: null, visibilityState: 'visible',
  };
  const location = {
    hostname: host, protocol: 'https:', search: '', pathname: host === LEGACY ? '/formpilot/' : '/', hash, href: `https://${host}/`,
    reload() {}, assign(u) { this.href = u; }, replace() {},
  };
  const window = {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: true },
    location, document, history: { length: 1, replaceState() {}, back() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener(type, fn) { if (type === 'hashchange') hashFns.add(fn); }, removeEventListener(type, fn) { hashFns.delete(fn); }, dispatchEvent() {}, scrollTo() {}, scrollY: 0,
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => Date.now() },
    fetch: async (url, init) => {
      fetches.push({ url: String(url), method: (init && init.method) || 'GET' });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ code: 'movecode123456' }), arrayBuffer: async () => new ArrayBuffer(0), blob: async () => null };
    },
  };
  window.window = window;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };
  Object.assign(window, { setTimeout: later, clearTimeout, setInterval: () => 0, clearInterval() {}, console: { log() {}, warn() {}, error: console.error },
    URL, URLSearchParams, AbortController, Blob });
  vm.createContext(window);
  for (const f of SCRIPTS) {
    vm.runInContext(SRC[f], window, { filename: f });
    if (f === 'config.js' && newHomeLive !== undefined) window.FP_CONFIG.newHomeLive = newHomeLive;
  }
  const render = (hash) => { location.hash = hash; window.FPApp.route(); return String(el('#app').innerHTML); };
  const visit = (h) => { location.hash = h; [...hashFns].forEach((fn) => fn()); return String(el('#app').innerHTML); };
  const click = (target) => clicks.forEach((fn) => fn({ target: { closest: (s) => (s === '[data-fpa="migrate"]' ? target : null) }, preventDefault() {} }));
  const modalHtml = () => String(el('#modal').innerHTML) + String(el('#modal').querySelector('.box').innerHTML);
  return { window, fetches, render, visit, modalHtml, click, store };
}
const settle = () => new Promise((r) => setTimeout(r, 30));

// The brother: onboarded on the old address before profiles, Pro or accounts existed.
const brother = () => ({
  v: 1, created: daysAgo(200), onboarded: true, startDate: daysAgo(200),
  settings: { rest: 75, coach: true, voice: true, theme: 'system', rotWeeks: 5, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
  sessions: {
    [daysAgo(60)]: { dow: 1, done: true, sets: { chest_press_machine: [{ w: 40, r: 10, e: 2 }, { w: 40, r: 10, e: 2 }] } },
    [daysAgo(2)]: { dow: 1, done: true, sets: { chest_press_machine: [{ w: 45, r: 10, e: 2 }, { w: 45, r: 9, e: 1 }] } },
  },
  body: [{ date: daysAgo(30), weight: 80 }], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {},
});
// A brand-new visitor who just finished the quiz (the quiz writes grandfathered: false).
const newcomer = () => Object.assign(brother(), { grandfathered: false, profile: { name: '', units: 'kg', level: 'some', goal: 'muscle', daysPerWeek: 3, minutes: 45, equipment: 'gym', limits: { back: false, knees: false, shoulders: false, neck: false }, focus: [], energy: 'medium', _u: 1 } });

const ROUTES = ['#/', '#/extras', '#/go', '#/go/0', '#/go/done', '#/day/1', '#/ex/chest_press_machine', '#/ex/chest_press_machine/v', '#/sug/1/0', '#/plan', '#/plans', '#/plans/new',
  '#/lib', '#/progress', '#/progress/chest_press_machine', '#/settings', '#/profile', '#/program', '#/support', '#/coach',
  '#/account', '#/pro', '#/import/abcdefghijkl'];
const PITCH = /\$\s?\d|Go Pro|go Pro|See Pro|per month|per year|\/month|\/year|free trial|Sign in|sign-in code|Move my workouts|new home/;
const apiCalls = (fetches) => fetches.filter((f) => /\/api\//.test(f.url));

describe('static edition on the old address (newHomeLive false)', () => {
  test('config.js: newHomeLive is false and staticEdition() follows the host and the flag', () => {
    const { window } = boot({ state: brother() });
    assert.equal(window.FP_CONFIG.newHomeLive, false);
    assert.equal(window.FP_CONFIG.staticEdition(), true);
    window.FP_CONFIG.newHomeLive = true;
    assert.equal(window.FP_CONFIG.staticEdition(), false);
    assert.equal(boot({ host: 'formpilot.metasysltd.com', state: brother() }).window.FP_CONFIG.staticEdition(), false);
    // the localhost switch works on localhost and 127.0.0.1 only
    const force = { 'formpilot.forceStatic': '1' };
    assert.equal(boot({ host: 'localhost', state: brother(), ls: force }).window.FP_CONFIG.staticEdition(), true);
    assert.equal(boot({ host: '127.0.0.1', state: brother(), ls: force }).window.FP_CONFIG.staticEdition(), true);
    assert.equal(boot({ host: 'localhost', state: brother() }).window.FP_CONFIG.staticEdition(), false);
    assert.equal(boot({ host: 'formpilot.metasysltd.com', state: brother(), ls: force }).window.FP_CONFIG.staticEdition(), false);
  });

  for (const [who, make] of [['early user', brother], ['new visitor', newcomer]]) {
    test(`${who}: no fetch at all while loading and rendering every route`, async () => {
      const b = boot({ state: make() });
      await settle();
      for (const r of ROUTES) b.render(r);
      await settle();
      assert.deepEqual(b.fetches, []);
    });

    test(`${who}: no move banner, prices, "Go Pro", sign-in, AI coach or support form on any route`, () => {
      const b = boot({ state: make() });
      for (const r of ROUTES) {
        const h = b.render(r);
        assert.ok(h.length > 50 && !h.includes('did not load'), `${r} rendered`);
        assert.equal(h.match(PITCH), null, `${r}: "${(h.match(PITCH) || [])[0]}"`);
        assert.ok(!h.includes('fpa-migrate'), `${r}: move banner`);
        assert.ok(!h.includes('fpad'), `${r}: ad slot`);
        assert.ok(!h.includes('href="#/coach"') && !h.includes('fpai-locked'), `${r}: AI coach entry`);
        assert.ok(!/data-fpa="(checkout|portal|signout|delete|export|sync|migrate)"/.test(h), `${r}: server button`);
        assert.ok(!h.includes('\u2014'), `${r}: em dash`);
      }
      assert.match(b.render('#/settings'), /Accounts, Pro and the AI coach are coming soon\./);
      assert.ok(!b.render('#/settings').includes('id="movecode"'));
      const sup = b.render('#/support');
      assert.ok(sup.includes('href="mailto:support@metasysltd.com'));
      assert.ok(!sup.includes('<form') && !sup.includes('fps-form'));
      assert.match(b.render('#/pro'), /coming soon/);
      assert.match(b.render('#/account'), /coming soon/);
      assert.match(b.render('#/coach'), /The AI coach is coming soon\./);
    });
  }

  test('server functions called directly make no request either', async () => {
    const b = boot({ state: newcomer(), ls: { 'formpilot.acct': JSON.stringify({ user: { id: 'u1', email: 'a@example.com' }, entitlement: { pro: true, plan: 'yearly' }, checkedAt: Date.now() }) } });
    const A = b.window.FPAccount;
    assert.equal(await A.refresh(), false);
    await A.signIn('a@example.com');
    await A.signInWithCode('a@example.com', '123456');
    await A.signOut();
    await A.startCheckout('yearly');
    await A.openPortal();
    await A.exportCloud();
    assert.equal((await A.syncNow()).ok, false);
    A.scheduleSync(0);
    await b.window.FPAI.refresh(true);
    assert.equal(b.window.FPAI.enabled(), false);
    await A.mountImport('abcdefghijkl');
    await settle();
    assert.deepEqual(apiCalls(b.fetches), []);
    assert.equal(b.window.FPAds.slot('progress'), '');
  });

  test('the paywall says coming soon, with no price and no See Pro button', () => {
    const b = boot({ state: newcomer() });
    b.window.FPAccount.paywall('history');
    const h = b.modalHtml();
    assert.match(h, /coming soon/);
    assert.equal(h.match(PITCH), null);
    assert.ok(!h.includes('data-fpa-pw="go"') && !h.includes('data-fpa-pw=go'));
  });

  test('the early user keeps local Pro features, no ads and no quiz', () => {
    const S = brother();
    const b = boot({ state: S });
    assert.equal(S.grandfathered, undefined, 'the test state itself is untouched');
    const saved = JSON.parse(b.store.get('formpilot.v1'));
    assert.equal(saved.grandfathered, true, 'grandfathered on first load');
    assert.equal(b.window.FPAccount.isPro(), true);
    assert.equal(b.window.FPApp.isPro(), true);
    assert.equal(b.window.FPAds.slot('progress'), '');
    assert.ok(!b.modalHtml().includes('fpo-'), 'no onboarding (welcome or quiz)');
    const settings = b.render('#/settings');
    assert.match(settings, /Early user/);
    // full history (Pro) instead of the 4-week free view
    const prog = b.render('#/progress');
    assert.ok(!prog.includes('Showing your last 4 weeks'));
    assert.ok(prog.includes("Save today's measurements"), 'body log is open');
  });

  test('a new visitor still gets the onboarding quiz', () => {
    const S = newcomer();
    S.onboarded = false;
    delete S.grandfathered;
    const b = boot({ state: S });
    assert.match(b.modalHtml(), /Train safely\./, 'the welcome screen is shown');
    assert.ok(b.modalHtml().includes('fpo-welcome'));
    assert.deepEqual(b.fetches, []);
  });
});

describe('outside the static edition nothing changed', () => {
  test('old address with newHomeLive true: the move banner and /api/migrate are back', async () => {
    const b = boot({ state: brother(), newHomeLive: true });
    await settle();
    // as before: no account or sync calls there (the AI status check on load is unchanged too)
    assert.deepEqual(b.fetches.map((f) => f.url), ['https://formpilot.metasysltd.com/api/ai']);
    b.fetches.length = 0;
    const today = b.render('#/');
    assert.ok(today.includes('FormPilot has a new home') && today.includes('data-fpa="migrate"'));
    assert.ok(b.render('#/settings').includes('fpa-migrate'));
    b.click(stub());
    await settle();
    assert.deepEqual(b.fetches.map((f) => [f.method, f.url]), [['POST', 'https://formpilot.metasysltd.com/api/migrate']]);
  });

  test('the new address: account and AI status are fetched, Pro is offered, no banner', async () => {
    const b = boot({ host: 'formpilot.metasysltd.com', state: newcomer() });
    await settle();
    const urls = b.fetches.map((f) => f.url);
    assert.ok(urls.includes('/api/me'), urls.join());
    assert.ok(urls.includes('/api/ai'), urls.join());
    const settings = b.render('#/settings');
    assert.ok(settings.includes('href="#/pro">Go Pro</a>'));
    assert.ok(settings.includes('id="movecode"'));
    assert.ok(!settings.includes('fpa-migrate'));
    assert.match(b.render('#/pro'), /\$19\.99\/year/);
    assert.match(b.render('#/pro'), /data-fpa="checkout"[^>]*>Start 7-day free trial</, 'the button keeps the promise of the website');
    assert.ok(b.render('#/support').includes('id="fps-form"'));
    b.window.FPAccount.paywall('history');
    assert.ok(b.modalHtml().includes('data-fpa-pw="go"'));
  });
});

// welcome.html is the public introduction. In the static edition it stays open without prices, trial, ads and accounts;
// in the Android app it opens the app. Neither may be mistaken for the other.
describe('public pages (welcome, privacy, terms, delete-account)', () => {
  const PAGES = ['welcome.html', 'privacy.html', 'terms.html', 'delete-account.html'];

  function page({ host = LEGACY, file = 'privacy.html', newHomeLive, ls = {}, twa = false } = {}) {
    const links = [
      { href: 'welcome.html' }, { href: './' }, { href: '/delete-account' }, { href: 'terms.html' },
    ].map((l) => ({ getAttribute: () => l.href, setAttribute(k, v) { l.href = v; }, get href() { return l.href; }, l }));
    const web = { hidden: false }, app = { hidden: true }, paid = { hidden: false }, only = { hidden: true };
    const offers = { textContent: '{"offers":[{"price":"0"},{"price":"19.99"}]}' };
    const session = new Map(twa ? [['formpilot.twa', '1']] : []);
    const replaced = [];
    const window = {
      localStorage: { getItem: (k) => (k in ls ? ls[k] : null) },
      sessionStorage: { getItem: (k) => (session.has(k) ? session.get(k) : null), setItem: (k, v) => session.set(k, v) },
      location: { hostname: host, pathname: (host === LEGACY ? '/formpilot/' : '/') + file, search: '', replace: (u) => replaced.push(u) },
      document: {
        readyState: 'complete', referrer: '',
        querySelectorAll: (sel) => (sel === 'a[href]' ? links : sel === '[data-web-only]' ? [web] : sel === '[data-app-only]' ? [app] : sel === '[data-static-hide]' ? [paid] : sel === '[data-static-only]' ? [only] : /ld\+json/.test(sel) ? [offers] : []),
        documentElement: { dataset: {} },
        addEventListener() {},
      },
      URLSearchParams,
    };
    window.window = window;
    vm.createContext(window);
    vm.runInContext(read('config.js'), window);
    if (newHomeLive !== undefined) window.FP_CONFIG.newHomeLive = newHomeLive;
    vm.runInContext(read('twa-web-only.js'), window);
    return { hrefs: links.map((l) => l.l.href), web, app, paid, only, session, replaced, prices: JSON.parse(offers.textContent).offers.map((o) => o.price), edition: window.document.documentElement.dataset.edition };
  }

  test('every public page loads config.js before twa-web-only.js', () => {
    for (const f of PAGES) {
      const html = read(f);
      const c = html.indexOf('<script src="config.js"></script>'), t = html.indexOf('<script src="twa-web-only.js"></script>');
      assert.ok(c > 0 && c < t, `${f} loads config.js first`);
    }
  });

  test('app pictures and the browser bar follow the theme picked in the app', () => {
    const DARK = '(prefers-color-scheme: dark)', LIGHT = '(prefers-color-scheme: light)';
    const run = (theme) => {
      const media = [DARK, LIGHT], ready = [];
      const window = {
        localStorage: { getItem: () => JSON.stringify({ settings: { theme } }) }, sessionStorage: { getItem: () => null, setItem() {} }, URLSearchParams,
        location: { hostname: 'formpilot.metasysltd.com', pathname: '/welcome', search: '', replace() {} },
        document: { readyState: 'loading', referrer: '', documentElement: { dataset: {} }, addEventListener: (k, f) => ready.push(f),
          querySelectorAll: (sel) => (sel === '[media*="prefers-color-scheme"]' ? media.map((m, i) => ({ m, i })).filter((x) => x.m.includes('prefers-color-scheme')).map((x) => ({ getAttribute: () => media[x.i], setAttribute: (k, v) => { media[x.i] = v; } })) : []) },
      };
      window.window = window; vm.createContext(window);
      for (const f of ['config.js', 'twa-web-only.js']) vm.runInContext(read(f), window);
      const bar = media.slice(); media.push(DARK); // the pictures come after the script
      ready.forEach((f) => f());
      return [...bar, media[2]];
    };
    assert.deepEqual(run('light'), ['not all', 'all', 'not all']);
    assert.deepEqual(run('dark'), ['all', 'not all', 'all']);
    assert.deepEqual(run('system'), [DARK, LIGHT, DARK]);
  });

  test('static edition: welcome.html stays open without Pro, prices and accounts, no Android flag', () => {
    const p = page();
    assert.deepEqual(p.hrefs, ['welcome.html', './', 'delete-account.html', 'terms.html']);
    assert.equal(p.web.hidden, false, 'legal text is left as it is');
    assert.equal(p.app.hidden, true);
    assert.equal(p.session.get('formpilot.twa'), undefined, 'play.js must not think it runs in the Android app');
    for (const w of [page({ file: 'welcome.html' }), page({ file: 'welcome.html', host: 'localhost', ls: { 'formpilot.forceStatic': '1' } })]) {
      assert.deepEqual(w.replaced, []);
      assert.deepEqual([w.edition, w.paid.hidden, w.only.hidden, w.prices.join()], ['static', true, false, '0']);
    }
  });

  test('static edition: a person who already trains goes from the legal pages back to the app', () => {
    const ls = { 'formpilot.v1': '{"settings":{}}' };
    assert.equal(page({ ls }).hrefs[0], './');
    assert.equal(page({ ls, file: 'welcome.html' }).hrefs[0], 'welcome.html');
  });

  test('Android app: welcome.html opens the app, also at the static address, and links skip it', () => {
    for (const host of [LEGACY, 'formpilot.metasysltd.com']) {
      assert.deepEqual(page({ host, twa: true, file: 'welcome.html' }).replaced, ['./']);
      const p = page({ host, twa: true });
      assert.equal(p.hrefs[0], './'); assert.equal(p.web.hidden, true); assert.equal(p.app.hidden, false);
    }
  });

  test('what a visitor reads on welcome.html in the static edition: no price, Pro offer, trial, ad or sign-in', () => {
    // drop every element marked data-static-hide, counting nested tags of the same name
    let html = read('welcome.html').replace(/<head>[\s\S]*?<\/head>/, '');
    for (let m; (m = /<([a-z0-9]+)\b[^>]*\sdata-static-hide[^>]*>/.exec(html));) {
      const tag = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'g'); tag.lastIndex = m.index;
      let depth = 0, t; do { t = tag.exec(html); depth += t[1] ? -1 : 1; } while (depth);
      html = html.slice(0, m.index) + html.slice(tag.lastIndex);
    }
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(text.includes('Accounts and Pro are coming soon.'));
    assert.doesNotMatch(text.replace('Accounts and Pro are coming soon.', ''), /\$\s?\d|\bPro\b|trial|sign-in|\bad\b|cloud backup|Pricing|prices|billing|lifetime/i);
    assert.equal((text.match(/Do I need an account\?/g) || []).length, 1);
    assert.match(read('landing.css'), /:root\[data-edition="static"\] \[data-static-hide\] \{ display: none !important; \}/, 'never flashes while loading');
  });

  test('outside the static edition the public pages are unchanged', () => {
    for (const opts of [{ newHomeLive: true }, { host: 'formpilot.metasysltd.com' }, { host: 'localhost' }]) {
      const p = page(opts);
      assert.deepEqual(p.hrefs, ['welcome.html', './', '/delete-account', 'terms.html'], JSON.stringify(opts));
      assert.deepEqual(page({ ...opts, file: 'welcome.html' }).replaced, []);
      assert.equal(p.session.get('formpilot.twa'), undefined);
      assert.deepEqual([p.edition, p.paid.hidden, p.only.hidden, p.prices.length], [undefined, false, true, 2]);
    }
  });
});

describe('a first-time visitor opens a link from the public pages', () => {
  const FIRST_RUN = /fpo-welcome/;
  const LINKS = { '#/support': /Help and support/, '#/pro': /Pro/, '#/lib': /Exercise library/, '#/ex/goblet_squat/v': /Goblet squat/i, '#/settings': /Settings/, '#/account': /account/i };
  for (const host of [LEGACY, 'formpilot.metasysltd.com']) {
    for (const [hash, shows] of Object.entries(LINKS)) {
      test(`${host} ${hash}: the screen shows, and the first run waits for Today`, () => {
        const a = boot({ host, hash });
        assert.match(a.visit(hash), shows);
        assert.doesNotMatch(a.modalHtml(), FIRST_RUN);
        a.visit('#/settings'); // the Back button of these screens
        assert.doesNotMatch(a.modalHtml(), FIRST_RUN);
        a.visit('#/');
        assert.match(a.modalHtml(), FIRST_RUN);
      });
    }
  }
  test('Today and Plan still start with the first run', () => {
    for (const hash of ['', '#/', '#/plan', '#/go']) assert.match(boot({ hash }).modalHtml(), FIRST_RUN, hash);
  });
});
