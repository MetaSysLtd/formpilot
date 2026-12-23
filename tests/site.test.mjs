// The public site: addresses, search and sharing data, true facts, links, and the 404 page.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { FILES, PAGES_HOME, outdated, pageUrl, rewrite, site, sitemap } from '../tools/site-url.mjs';
import { TRIAL_DAYS } from '../lib/server/billing/checkout.js';

const at = (f) => new URL(`../${f}`, import.meta.url);
const read = (f) => readFileSync(at(f), 'utf8');
const PAGES = ['index.html', 'welcome.html', 'privacy.html', 'terms.html', 'delete-account.html'];
const meta = (html, key) => (html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`)) || [])[1];
const jsonld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

const data = (() => {
  const window = {};
  for (const f of ['data.js', 'moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js', 'videos.js', 'templates.js']) new Function('window', read(f))(window);
  return window;
})();

describe('public address', () => {
  test('every page, the sitemap, robots.txt and llms.txt match newHomeLive in config.js', () => {
    assert.deepEqual(Object.keys(outdated()), [], 'run: npm run site:url');
  });

  test('delete-account.html: the canonical is the Google Play address, link previews open the address that works today', () => {
    const now = site(), html = read('delete-account.html'), canonical = (t) => t.match(/rel="canonical" href="([^"]*)"/)[1];
    for (const [live, og] of [[false, PAGES_HOME + 'delete-account.html'], [true, 'https://formpilot.metasysltd.com/delete-account']]) {
      const t = rewrite('delete-account.html', html, { ...now, live });
      assert.equal(meta(t, 'og:url'), og);
      assert.equal(canonical(t), 'https://formpilot.metasysltd.com/delete-account');
    }
  });

  test('switching to the new home and back changes every address and loses nothing', () => {
    const now = site(), live = { ...now, live: true }, old = { ...now, live: false };
    for (const f of FILES) {
      const start = rewrite(f, read(f), old), there = rewrite(f, start, live);
      assert.ok(!there.includes(PAGES_HOME), `${f} has no old address left`);
      assert.equal(rewrite(f, there, old), start, `${f} comes back the same`);
    }
    assert.equal(pageUrl('privacy', live), 'https://formpilot.metasysltd.com/privacy'); // cleanUrls on Vercel
    assert.equal(pageUrl('privacy', old), 'https://metasysltd.github.io/formpilot/privacy.html');
    assert.equal(pageUrl('welcome', old), PAGES_HOME + 'welcome.html', 'the static edition shows the welcome page without prices');
    assert.match(rewrite('welcome.html', read('welcome.html'), old), /rel="canonical" href="https:\/\/metasysltd\.github\.io\/formpilot\/welcome\.html"/);
    assert.match(rewrite('welcome.html', read('welcome.html'), live), /rel="canonical" href="https:\/\/formpilot\.metasysltd\.com\/welcome"/);
    assert.match(rewrite('welcome.html', read('welcome.html'), live), /og:url" content="https:\/\/formpilot\.metasysltd\.com\/welcome"/);
    assert.match(rewrite('index.html', read('index.html'), live), /rel="canonical" href="https:\/\/formpilot\.metasysltd\.com\/"/, 'the app keeps its own address');
    assert.ok(sitemap(live).includes('/welcome<') && sitemap(old).includes('/formpilot/welcome.html<'));
    const llms = read('llms.txt'), there = rewrite('llms.txt', llms, live);
    assert.ok(there.includes('[Features, prices and questions](https://formpilot.metasysltd.com/welcome)'));
    assert.ok(rewrite('llms.txt', there, old).includes('[Features and questions](https://metasysltd.github.io/formpilot/welcome.html)'), 'no prices promised there');
    assert.equal(rewrite('llms.txt', there, live), there, 'running it twice adds the line once');
  });
});

describe('llms.txt and Pro', () => {
  const now = site(), llms = read('llms.txt'), line = (t) => t.match(/^- Pro.*$/gm);
  const old = rewrite('llms.txt', llms, { ...now, live: false }), live = rewrite('llms.txt', llms, { ...now, live: true });
  test('before the new home is live, Pro is named as not on sale and its prices as planned', () => {
    assert.equal(line(old).length, 1);
    assert.match(line(old)[0], /^- Pro, coming soon, not on sale yet: every ready-made plan.*Planned prices: US\$2\.99 a month, US\$19\.99 a year, or US\$39 once for the first 200 buyers\. Pro will need an account\. Nothing can be bought today/);
  });
  test('once it is live, Pro is on sale with the same features and prices, and the switch works both ways', () => {
    assert.equal(line(live).length, 1);
    assert.match(line(live)[0], /^- Pro: every ready-made plan.*no ads\. US\$2\.99 a month, US\$19\.99 a year, or US\$39 once for the first 200 buyers\. Pro needs an account\./);
    assert.doesNotMatch(line(live)[0], /not on sale|Planned|Nothing can be bought/);
    assert.equal(rewrite('llms.txt', live, { ...now, live: false }), old); assert.equal(rewrite('llms.txt', old, { ...now, live: true }), live);
    assert.equal(rewrite('llms.txt', old, { ...now, live: false }), old, 'running it twice changes nothing');
  });
});

describe('search and sharing', () => {
  test('each page has one title, one description, a canonical, a language and share data', () => {
    const titles = new Set(), descriptions = new Set();
    for (const f of PAGES) {
      const html = read(f), title = html.match(/<title>([^<]+)<\/title>/)[1], d = meta(html, 'description');
      assert.match(html, /<html lang="en">/, f);
      assert.equal(html.match(/<title>/g).length, 1, f);
      assert.equal(html.match(/rel="canonical"/g).length, 1, f);
      assert.ok(title.length >= 15 && title.length <= 65, `${f} title: ${title.length}`);
      assert.ok(d.length >= 70 && d.length <= 200, `${f} description: ${d.length}`);
      for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) assert.ok(meta(html, k), `${f} ${k}`);
      assert.equal(meta(html, 'twitter:card'), 'summary_large_image', f);
      titles.add(title); descriptions.add(d);
    }
    assert.equal(titles.size, PAGES.length); assert.equal(descriptions.size, PAGES.length);
  });

  test('the app page and the welcome page say the same thing about the product', () => {
    const app = read('index.html'), welcome = read('welcome.html'), total = Object.keys(data.FP.exercises).length;
    for (const k of ['og:title', 'og:description', 'og:image:alt']) assert.equal(meta(app, k), meta(welcome, k), k);
    const h1 = welcome.match(/<h1>([\s\S]*?)<\/h1>/)[1].replace(/&nbsp;/g, ' ');
    assert.equal(meta(app, 'og:title').toLowerCase(), `FormPilot: ${h1}`.toLowerCase());
    for (const s of [meta(app, 'description'), meta(welcome, 'description'), app.match(/<noscript>([\s\S]*?)<\/noscript>/)[1]]) {
      for (const w of ['eights', 'calisthenics', 'cardio', 'mobility', 'outdoors', `${total} exercises`]) assert.ok(s.includes(w), `${w}: ${s}`);
    }
    assert.doesNotMatch(app, /gym workouts|at the gym"/);
  });

  test('the main menu names each part of the page once, in the bar and in the phone menu', () => {
    const nav = read('welcome.html').match(/<nav class="nav"[\s\S]*?<\/nav>/)[0];
    const bar = [...nav.matchAll(/<a class="link" href="([^"]+)"/g)].map((m) => m[1]);
    const sheet = [...nav.match(/<div class="menu-sheet">([\s\S]*?)<\/div>/)[1].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(bar.length >= 4); assert.equal(new Set(bar).size, bar.length); assert.deepEqual(sheet, bar);
  });

  test('manifest colours are the dark scene colour of the app, so opening it does not flash another colour', () => {
    const m = JSON.parse(read('manifest.webmanifest')), dark = read('index.html').match(/<meta name="theme-color" content="([^"]+)"/)[1];
    assert.equal(m.theme_color, dark); assert.equal(m.background_color, dark);
  });

  test('the share picture is a real 1200 x 630 JPEG', () => {
    const b = readFileSync(at('img/share.jpg'));
    assert.equal(b.readUInt16BE(0), 0xffd8);
    let i = 2; while (!(b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2)) i += 2 + b.readUInt16BE(i + 2);
    assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630]);
    assert.ok(b.length < 300_000);
  });

  test('JSON-LD parses, names the company, and has no ratings or reviews', () => {
    for (const f of ['index.html', 'welcome.html']) {
      const [d, ...more] = jsonld(read(f));
      assert.equal(more.length, 0); assert.equal(d['@type'], 'WebApplication');
      assert.equal(d.publisher.name, 'MetaSys Solutions LLC');
      assert.ok(!/aggregateRating|reviewRating|"review"/i.test(JSON.stringify(d)), f);
      assert.equal(d.description, meta(read(f), 'description'), f);
    }
    // Pro cannot be bought in the static edition, so the app page only offers what is free everywhere
    assert.equal(jsonld(read('index.html'))[0].offers.price, '0');
  });
});

describe('facts on the public pages match the code', () => {
  const welcome = read('welcome.html'), llms = read('llms.txt');
  const total = Object.keys(data.FP.exercises).length, withVideo = Object.keys(data.FP.exercises).filter((k) => data.FP_VIDEOS[k]).length;

  test('exercise and video counts', () => {
    assert.ok(welcome.includes(`All ${total} exercises come with a demo`));
    assert.ok(welcome.includes(`${withVideo} have a video, the other ${total - withVideo} have a clear animation`));
    assert.ok(llms.includes(`all ${total} exercise demos (${withVideo} videos, ${total - withVideo} animations)`));
  });

  test('prices are the ones on the Pro screen, and the trial length is the one the checkout gives', () => {
    const account = read('account.js');
    for (const p of ['$19.99', '$2.99', '$39']) { assert.ok(welcome.includes(`<b>${p}</b>`), p); assert.ok(account.includes(p), p); assert.ok(llms.includes(p), p); }
    assert.deepEqual(jsonld(welcome)[0].offers.map((o) => Number(o.price)), [0, 2.99, 19.99, 39]);
    assert.ok(welcome.includes(`${TRIAL_DAYS}-day free trial`));
  });

  test('llms.txt names every ready-made plan', () => {
    assert.equal(data.FP_TEMPLATES.length, 10);
    for (const t of data.FP_TEMPLATES) assert.ok(llms.toLowerCase().includes(`${t.name.split(',')[0].toLowerCase()} (${t.daysPerWeek} days)`), t.name);
  });

  test('no placeholders, em dashes, emoji or TM on public pages; the company is named in full', () => {
    for (const f of [...PAGES, '404.html', 'llms.txt', 'manifest.webmanifest']) {
      const s = read(f);
      assert.ok(!/—|&mdash;|™|&trade;|\[(COMPANY|COUNTRY)|lorem/i.test(s), f);
      assert.ok(!/\p{Extended_Pictographic}/u.test(s.replace(/©/g, '')), `${f} emoji`);
    }
    for (const f of ['welcome.html', 'privacy.html', 'terms.html', 'delete-account.html']) assert.match(read(f), /2026 <a href="https:\/\/metasysltd\.com" rel="noopener">MetaSys Solutions LLC/, f);
  });
});

describe('privacy statements match the server code', () => {
  const del = read('delete-account.html'), privacy = read('privacy.html');

  test('every page that says what DeepSeek gets names the profile details, not only the workout numbers', () => {
    const prompts = read('lib/server/ai/prompts.js');
    for (const k of ['ctx.age', 'ctx.sex', 'ctx.heightCm', 'ctx.weightKg', 'ctx.limits', 'ctx.goal', 'ctx.level', 'ctx.equipment']) assert.ok(prompts.includes(k), k);
    const said = del.match(/<p>Data already sent to DeepSeek[\s\S]*?<\/p>/)[0];
    for (const w of ['workout numbers', 'limits', 'goal', 'experience', 'equipment', 'age', 'sex', 'height', 'weight', 'messages', 'random code', 'privacy.html#ai']) assert.ok(said.includes(w), w);
    for (const f of ['privacy.html', 'terms.html', 'delete-account.html']) assert.doesNotMatch(read(f), /workout numbers(, limits)? and (your )?messages?\b/, f);
  });

  test('deletion: what Stripe and the server keep, and what the export leaves out, is said plainly', () => {
    assert.match(read('lib/server/billing/checkout.js'), /customers\.create\(\s*\{ email: user\.email, name: user\.name/);
    assert.ok(!/customers\.del\b/.test(read('api/account.js')), 'if the Stripe customer is deleted one day, change both pages');
    for (const html of [del, privacy]) {
      assert.ok(html.includes('Stripe holds a customer record with your email'));
      assert.ok(html.includes('does not delete it') && html.includes("Stripe's payment number"));
      assert.match(html, /up to 2 days under a (one-way )?scrambled code made from your email/);
    }
    assert.ok(!/without your email, for as long|everything we hold for your account|export or delete everything/.test(del + privacy));
  });

  test('conditions are stated: pain check, phone-only edition, ads, cloud copy, adults only, cancelling', () => {
    const terms = read('terms.html');
    assert.ok(terms.includes('usually get a fixed safety answer') && terms.includes('it can miss some') && !terms.includes('about pain get a fixed'));
    for (const html of [terms, privacy]) assert.match(html, /Where the app says accounts and Pro are coming soon/);
    assert.ok(privacy.includes('may see one small Google ad') && privacy.includes('With Pro, also a copy of your workout data'));
    assert.match(privacy, /only accepts an age of 18 or over/);
    assert.match(read('profile.js'), /id="pf-age"[^>]*min="18"/);
    const account = read('account.js');
    assert.ok(!/two taps/i.test(account)); assert.equal(account.match(/Cancel any time in Settings\./g).length, 3);
  });

  test('the lower-back promise says when the note before a set appears', () => {
    assert.match(read('app.js'), /ex\.lumbar && limits\(\)\.back \?/);
    assert.ok(read('welcome.html').includes('Tick lower back in your profile and you also see'));
    for (const [id, ex] of Object.entries(data.FP.exercises)) if (ex.lumbar) assert.ok(ex.cautions.some((c) => c.back), id);
  });
});

describe('links and files', () => {
  test('every local link, picture and contents entry exists, under any folder', () => {
    for (const f of PAGES) {
      const html = read(f), ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      const refs = [...html.matchAll(/\s(?:href|src|srcset)="([^"]+)"/g)].map((m) => m[1]);
      for (const r of refs) {
        if (/^(https?:|mailto:|data:)/.test(r)) continue;
        if (r.startsWith('#')) { if (f !== 'index.html') assert.ok(ids.has(r.slice(1)), `${f} ${r}`); continue; }
        // twa-web-only.js corrects this one link on GitHub Pages; every other link must be relative
        if (r === '/delete-account') continue;
        assert.ok(!r.startsWith('/'), `${f}: ${r} would break under /formpilot/`);
        const [path, hash] = r.split('#');
        if (path !== './') assert.ok(existsSync(at(path)), `${f}: ${r}`);
        if (hash && path.endsWith('.html')) assert.ok(read(path).includes(`id="${hash}"`), `${f}: ${r}`);
      }
    }
  });

  test('manifest: relative addresses, and every icon, screenshot and shortcut exists', () => {
    const m = JSON.parse(read('manifest.webmanifest')), app = read('app.js');
    assert.equal(m.id, '/', 'changing the id would make installed copies a different app');
    assert.equal(m.start_url, './'); assert.equal(m.scope, './');
    for (const x of [...m.icons, ...m.screenshots]) assert.ok(existsSync(at(x.src)), x.src);
    for (const s of m.shortcuts) { assert.match(s.url, /^\.\/#\//); const p = s.url.split('#/')[1]; if (p) assert.ok(app.includes(`'${p}'`), s.url); }
  });

  test('404.html needs no other file, runs only the theme script that vercel.json allows, and stays out of search', () => {
    const html = read('404.html'), scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1); assert.ok(scripts[0][0].startsWith('<script>'), 'inline, no src');
    assert.ok(read('vercel.json').includes(`'sha256-${createHash('sha256').update(scripts[0][1]).digest('base64')}'`), 'the hash in vercel.json is up to date');
    const run = (saved) => { const document = { documentElement: { dataset: {} } }; new Function('localStorage', 'document', scripts[0][1])({ getItem: () => saved }, document); return document.documentElement.dataset.theme; };
    assert.equal(run('{"settings":{"theme":"dark"}}'), 'dark'); assert.equal(run('{"settings":{"theme":"light"}}'), 'light');
    for (const s of ['{"settings":{"theme":"system"}}', null, 'broken']) assert.equal(run(s), undefined, 'follows the phone');
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.ok(!/<link|\ssrc=/.test(html));
    for (const [, h] of html.matchAll(/href="([^"]+)"/g)) assert.match(h, /^(https:|mailto:)/);
  });

  test('the dev server answers a wrong page address with 404.html, and hides files with plain text', async () => {
    const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
    const child = spawn(process.execPath, ['dev-server.mjs'], { cwd: at('.'), env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise((ok, no) => { child.stdout.once('data', ok); child.once('exit', () => no(new Error('the dev server stopped'))); });
      const get = async (p, o) => { const r = await fetch(`http://localhost:${port}${p}`, o); return [r.status, r.headers.get('content-type').split(';')[0], await r.text()]; };
      for (const p of ['/nope', '/nope/deeper', '/nope.html']) assert.deepEqual(await get(p), [404, 'text/html', read('404.html')], p);
      assert.deepEqual(await get('/nope', { method: 'HEAD' }), [404, 'text/html', '']);
      for (const p of ['/nope.js', '/img/nope.webp', '/lib/nope', '/api-x.css', '/package.json', '/.env', '/%2e%2e%2fx']) assert.deepEqual(await get(p), [404, 'text/plain', 'Not found'], p);
      assert.deepEqual((await get('/privacy')).slice(0, 2), [200, 'text/html']);
      assert.equal((await get('/.well-known/assetlinks.json'))[1], 'application/json');
    } finally { child.kill(); }
  });

  test('robots.txt keeps crawlers out of admin and the API only', () => {
    const r = read('robots.txt');
    assert.deepEqual([...r.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1]), ['/admin', '/api/']);
  });
});

describe('offline pages (sw.js)', () => {
  /** Run the real service worker with a fake cache and no network. dir: '/' (Vercel) or '/formpilot/' (GitHub Pages). */
  async function offline(dir, cleanUrls, lost = () => false) {
    const store = new Map(), on = {}, origin = 'https://example.test';
    const abs = (x) => new URL(typeof x === 'string' ? x : x.url, origin + dir + 'sw.js');
    const fresh = (u) => { const r = new Response('body of ' + u.pathname); if (cleanUrls && /\.html$/.test(u.pathname)) Object.defineProperty(r, 'redirected', { value: true }); return r; };
    const cache = { addAll: async (list) => { for (const f of list) { const u = abs(f); store.set(u.pathname, u); } }, add: async (f) => { if (lost(f)) throw new Error('no signal'); const u = abs(f); store.set(u.pathname, u); }, put: async () => {} };
    const caches = { open: async () => cache, keys: async () => [], match: async (x) => { const u = store.get(abs(x).pathname); return u && fresh(u); } };
    const self = { addEventListener: (t, fn) => { on[t] = fn; }, skipWaiting() {}, clients: { claim() {} } };
    const Redirect = class extends Response { static redirect(url, status) { return { redirect: url, status }; } };
    vm.runInNewContext(read('sw.js'), { self, caches, Response: Redirect, URL, location: abs('sw.js'), fetch: async () => { throw new TypeError('offline'); }, Promise });
    let ready; on.install({ waitUntil: (p) => { ready = p; } }); await ready;
    return async (path, mode = 'navigate') => {
      let answer; on.fetch({ request: { method: 'GET', url: origin + path, mode, headers: new Headers() }, respondWith: (p) => { answer = p; }, waitUntil() {} });
      const r = await answer;
      return r.redirect ? '-> ' + r.redirect.replace(origin, '') : r.type === 'error' ? 'error' : (r.redirected ? 'redirected ' : '') + (await r.clone().text()).replace('body of ', '');
    };
  }
  for (const [dir, clean] of [['/', true], ['/formpilot/', false]]) {
    test(`under ${dir}: the app, the welcome page and the legal pages open, a wrong address goes to the app`, async () => {
      const get = await offline(dir, clean);
      assert.equal(await get(dir), dir);
      assert.equal(await get(dir + '?source=twa'), dir, 'the Android start address');
      for (const p of ['welcome', 'privacy', 'terms', 'delete-account']) {
        assert.equal(await get(`${dir}${p}.html`), `${dir}${p}.html`);
        assert.equal(await get(dir + p), `${dir}${p}.html`, 'with and without .html');
      }
      for (const p of ['nonsense', 'nonsense/a', 'index.html']) assert.equal(await get(dir + p), '-> ' + dir, p);
      assert.equal(await get(dir + 'nonsense/style.css', 'no-cors'), 'error', 'only pages are sent to the app');
      assert.equal(await get(dir + 'landing.css', 'no-cors'), dir + 'landing.css');
    });
    test(`under ${dir}: everything the welcome page loads is saved, and a picture that fails does not stop it from opening`, async () => {
      const html = read('welcome.html'), get = await offline(dir, clean);
      const refs = [...html.matchAll(/<(?:link|script|img|source)\b[^>]*?\s(?:href|src|srcset)="([^"]+)"/g)].map((m) => m[1]).filter((r) => !/^https?:/.test(r));
      assert.ok(refs.filter((r) => r.endsWith('.webp')).length >= 10 && refs.includes('landing.js'));
      for (const r of refs) assert.equal(await get(dir + r, 'no-cors'), dir + r);
      const weak = await offline(dir, clean, (f) => /webp|jpg/.test(f));
      assert.equal(await weak(dir + 'welcome.html'), dir + 'welcome.html');
      assert.equal(await weak(dir + 'img/app-set-dark.webp', 'no-cors'), 'error');
    });
  }
});
