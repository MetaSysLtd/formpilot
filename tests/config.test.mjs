// Static checks of the files that wire everything together and have no other tests: the service worker
// (sw.js), vercel.json (headers, rewrites, function limits) and the public pages shown inside the Android
// app (no website purchase text there).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const exists = (f) => existsSync(new URL(`../${f}`, import.meta.url));

describe('sw.js', () => {
  const SW = read('sw.js');

  test('every precached file exists, and the new modules are in the list', () => {
    const voice = JSON.parse(SW.match(/const VOICE = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
    const list = SW.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
    const files = [...list.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
    assert.ok(files.length > 15);
    for (const f of files) assert.ok(exists(f), `precached file is missing: ${f}`);
    for (const k of voice) assert.ok(exists(`voice/${k}.mp3`), `voice/${k}.mp3`);
    for (const f of ['app.js', 'ai.js', 'play.js', 'account.js', 'data.js', 'style.css']) assert.ok(files.includes(f), `${f} is precached`);
    // every script index.html loads is precached, so the app opens offline
    const scripts = [...read('index.html').matchAll(/<script[^>]+src="\.?\/?([^"?]+)"/g)].map((m) => m[1]).filter((f) => !/^https?:/.test(f));
    for (const f of scripts) assert.ok(files.includes(f), `index.html loads ${f} but sw.js does not precache it`);
  });

  test('a versioned cache name, and the API, app links and admin page are never cached', () => {
    assert.match(SW, /const CACHE = 'formpilot-v\d+';/);
    assert.ok(SW.includes("url.pathname.indexOf('/api/') >= 0) return;"));
    assert.ok(SW.includes("url.pathname.indexOf('/.well-known/') === 0) return;"));
    assert.ok(/\\\/admin/.test(SW));
    assert.ok(SW.includes("if (req.method !== 'GET') return;"));
  });
});

describe('vercel.json', () => {
  const V = JSON.parse(read('vercel.json'));
  const headersFor = (source) => Object.fromEntries((V.headers.find((h) => h.source === source)?.headers || []).map((h) => [h.key, h.value]));

  test('Permissions-Policy allows the Payment Request API on our own pages only', () => {
    const p = headersFor('/(.*)')['Permissions-Policy'];
    assert.ok(p.split(',').map((x) => x.trim()).includes('payment=(self)'), p);
    assert.ok(!/payment=\(\)/.test(p));
  });

  test('the old /api/checkout and /api/portal addresses go to the billing router', () => {
    const rw = Object.fromEntries(V.rewrites.map((r) => [r.source, r.destination]));
    assert.equal(rw['/api/checkout'], '/api/billing/checkout');
    assert.equal(rw['/api/portal'], '/api/billing/portal');
    assert.ok(exists('api/billing/[action].js'));
    assert.ok(!exists('api/checkout.js') && !exists('api/portal.js'));
  });

  test('assetlinks.json is served as JSON, never cached, never redirected', () => {
    const h = headersFor('/.well-known/assetlinks.json');
    assert.equal(h['Content-Type'], 'application/json');
    assert.equal(h['Cache-Control'], 'no-store');
    for (const r of V.redirects) assert.ok(!/well-known/.test(r.source), `redirect touches .well-known: ${r.source}`);
    assert.ok(exists('.well-known/assetlinks.json'));
    JSON.parse(read('.well-known/assetlinks.json'));
  });

  test('the AI function has room for the DeepSeek retries, and the API is never cached', async () => {
    const { DEADLINE_MS } = await import('../lib/server/ai/deepseek.js');
    assert.ok(V.functions['api/ai.js'].maxDuration * 1000 >= DEADLINE_MS + 10000);
    assert.equal(headersFor('/api/(.*)')['Cache-Control'], 'no-store');
  });
});

describe('public pages inside the Android app', () => {
  // Inside the app Pro is sold only through Google Play: website purchase steps must be hidden there.
  const PAGES = ['terms.html', 'privacy.html', 'delete-account.html'];
  const STRIPE_HOW = /Bought on our website \(Stripe\)|You can buy Pro on our website|Manage billing/;

  test('every website purchase block carries data-web-only, with a neutral app-only line', () => {
    for (const f of PAGES) {
      const html = read(f);
      assert.ok(html.includes('<script src="twa-web-only.js"></script>'), `${f} loads twa-web-only.js`);
      assert.ok(html.includes('data-app-only hidden'), `${f} has an app-only line`);
      // strip every data-web-only element (a <p> or a <div> block) and check nothing about buying on the website is left
      const left = html.replace(/<div data-web-only>[\s\S]*?<\/div>/g, '').replace(/<p data-web-only>[\s\S]*?<\/p>/g, '');
      const hit = left.match(STRIPE_HOW);
      assert.equal(hit, null, `${f}: "${hit && hit[0]}" is shown inside the app`);
    }
  });

  test('twa-web-only.js hides web-only parts and shows app-only parts, and never trusts Digital Goods alone', () => {
    const js = read('twa-web-only.js');
    assert.ok(js.includes("querySelectorAll('[data-web-only]')"));
    assert.ok(js.includes("querySelectorAll('[data-app-only]')"));
    assert.ok(!/['"]getDigitalGoodsService['"]\s+in\s+window/.test(js));
  });
});
