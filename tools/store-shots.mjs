#!/usr/bin/env node
// Makes the Google Play pictures in store/images/ from the real app: six phone pictures (1080 x 1920), each a real app screen
// under a short caption, and the feature graphic (1024 x 500, also written to store/feature-graphic.html).
// Run it again whenever the main screens change, then look at every picture before uploading it.
//
//   PORT=5190 node dev-server.mjs                       (in one terminal)
//   node tools/store-shots.mjs http://localhost:5190    (in another)
//
// Needs Playwright (npm i -g playwright); it is not a project dependency. The workouts are sample data made in the browser.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const base = (process.argv[2] || 'http://localhost:5174').replace(/\/$/, '') + '/';
const NOW = new Date('2026-12-17T10:00:00');
const OUT = `${ROOT}store/images/`;
mkdirSync(OUT, { recursive: true });
const uri = (f, mime) => `data:${mime};base64,${readFileSync(ROOT + f).toString('base64')}`;
const FONTS = `@font-face{font-family:Manrope;font-weight:800;src:url(${uri('fonts/manrope-latin-800-normal.woff2', 'font/woff2')})}
  @font-face{font-family:Inter;font-weight:500;src:url(${uri('fonts/inter-latin-500-normal.woff2', 'font/woff2')})}`;
const MARK = uri('icons/formpilot-mark.svg', 'image/svg+xml');
const CAPTIONS = [
  ['today', "Today's workout,<br>ready"], ['set', 'A demo for<br>every move'], ['plan', 'Built to protect<br>your back'],
  ['hurts', 'Pain button,<br>clear next step'], ['progress', 'See your<br>progress'], ['places', 'Home, gym<br>or outdoors'],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.clock.setFixedTime(NOW);
await page.route('**/demos/*.mp4', () => {}); // the clip's own still picture shows instead
// the free edition: no accounts, prices or AI coach in any picture
await page.addInitScript(() => { localStorage.setItem('formpilot.forceStatic', '1'); if (!localStorage.getItem('formpilot.v1')) localStorage.setItem('formpilot.v1', JSON.stringify({ settings: { theme: 'dark' } })); });
await page.goto(base); await page.waitForTimeout(900);
const tap = async (sel) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(650); };
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(700); };
const next = () => tap('[data-q=next]');
const pick = async (k, ...list) => { for (const v of list) await tap(`[data-q=pick][data-k="${k}"][data-v="${v}"]`); };
const shot = {};
const save = async (name) => {
  await page.waitForTimeout(500);
  if (await page.locator('[data-fpai-review], [data-ai=pw]').count()) throw new Error(`${name}: the AI coach is on screen, but the free edition does not have it`);
  shot[name] = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
};

await next(); await pick('goals', 'muscle', 'strength'); await next(); await pick('styles', 'weights', 'calisthenics'); await next();
await pick('places', 'gym', 'home'); await pick('kit', 'dumbbells'); await page.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await save('places');
await next(); await pick('focus', 'back'); await next(); await pick('level', 'returning'); await next();
await pick('trainDays', 2, 4, 5, 3); await pick('gymDays', 4); await next(); await tap('[data-q=limit][data-v=back]'); await next();
await save('plan');
await next();
await page.evaluate(() => { // sample workouts on that plan, up to yesterday
  const S = window.FPApp.S(), days = window.FPApp.planDays(), X = window.FP.exercises;
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  S.onboarded = true;
  for (let back = 45; back >= 1; back--) {
    const d = new Date(); d.setDate(d.getDate() - back);
    if (back === 45) S.startDate = key(d);
    const D = days[d.getDay()]; if (!D || D.rest || !Array.isArray(D.items) || !D.items.length || back === 17) continue;
    const sets = {}, up = Math.floor((45 - back) / 14);
    D.items.forEach((it) => { const ex = X[it.ex]; if (!ex || ex.type === 'cardio') return; const w = ex.start ? ex.start + (ex.inc || 0) * up : 0; sets[it.ex] = [12, 11, 10].slice(0, back > 31 ? 2 : 3).map((r, i) => ({ w, r, e: 2, t: +d + i * 9e4 })); });
    S.sessions[key(d)] = { dow: d.getDay(), soreness: 2, mode: 'normal', energy: 'normal', checks: { w0: true, w1: true, w2: true }, sets, done: true, pain: [], stopped: {} };
  }
  window.FPApp.save();
});
await page.reload(); await page.waitForTimeout(600);
if (await page.locator('#modal:not([hidden]) [data-x=later], #modal:not([hidden]) [data-act=later]').count()) await page.keyboard.press('Escape');
await go('#/'); await save('today');
await go('#/progress'); await save('progress');
await go('#/go'); await tap('[data-act=goskip]');
if (await page.locator('[data-act=gowarmskip]').count()) await tap('[data-act=gowarmskip]');
const i = await page.evaluate(() => window.FPApp.planDays()[new Date().getDay()].items.findIndex((it) => it.ex === 'lat_pulldown'));
await go(`#/go/${Math.max(0, i)}`);
await page.evaluate(() => document.querySelectorAll('video.demo').forEach((v) => { v.poster = v.getAttribute('src').replace(/mp4$/, 'jpg'); }));
await save('set');
await page.evaluate(() => document.getElementById('hurt').click()); await page.waitForTimeout(900);
await tap('[data-w=joint]'); await tap('[data-k=dull]');
await save('hurts');
await ctx.close();

const paint = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const ready = () => paint.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((x) => x.decode())]));
let k = 0;
for (const [name, words] of CAPTIONS) {
  k += 1;
  await paint.setContent(`<!doctype html><style>${FONTS}
    *{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;overflow:hidden;position:relative;color:#F2F8FA;
      background:radial-gradient(900px 620px at ${k % 2 ? '82%' : '18%'} 4%,rgba(23,180,204,.42),transparent 72%),radial-gradient(900px 800px at ${k % 2 ? '8%' : '92%'} 62%,rgba(45,212,191,.16),transparent 72%),linear-gradient(180deg,#0F2A33,#0A161C 60%)}
    h1{position:absolute;left:96px;right:96px;top:74px;font:800 88px/1.04 Manrope;letter-spacing:-.045em}
    img.s{position:absolute;left:96px;top:314px;width:888px;border-radius:64px;box-shadow:0 0 0 2px rgba(255,255,255,.14),0 60px 120px -30px rgba(0,0,0,.75)}</style>
    <h1>${words}</h1><img class="s" src="${shot[name]}">`);
  await ready();
  writeFileSync(`${OUT}phone-${k}.png`, await paint.screenshot());
  console.log(`store/images/phone-${k}.png  ${name}`);
}

// The feature graphic: a self-contained page, so it can be opened and exported again without this script.
await paint.setViewportSize({ width: 640, height: 1150 });
await paint.setContent(`<style>*{margin:0}img{width:640px;display:block}</style><img src="${shot.today}">`); await ready();
const small = `data:image/jpeg;base64,${(await paint.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')}`;
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>FormPilot feature graphic (1024 x 500)</title>
<meta name="viewport" content="width=1024">
<!--
  Google Play feature graphic, written by tools/store-shots.mjs (change it there). Self-contained: no network needed.
  The finished picture is store/images/feature-graphic.png. Upload it in Play Console > Grow users > Store presence >
  Store listings > Feature graphic. Rules: no prices, no rankings, nothing aimed at children.
-->
<style>
  ${FONTS}
  html, body { margin: 0; padding: 0; background: #0A161C; }
  #graphic { position: relative; width: 1024px; height: 500px; overflow: hidden; box-sizing: border-box; color: #F2F8FA;
    background: radial-gradient(560px 420px at 78% 20%, rgba(23,180,204,.45), transparent 72%), radial-gradient(520px 420px at 6% 104%, rgba(45,212,191,.22), transparent 72%), linear-gradient(150deg, #0F2A33, #0A161C 62%); }
  .brand { position: absolute; left: 72px; top: 92px; display: flex; align-items: center; gap: 14px; font: 800 44px/1 Manrope; letter-spacing: -.045em; }
  .brand img { width: 58px; height: 58px; }
  h1 { position: absolute; left: 72px; top: 196px; margin: 0; font: 800 76px/1.04 Manrope; letter-spacing: -.045em; }
  h1 span { color: #3FD6C8; }
  .phone { position: absolute; left: 682px; top: 52px; width: 270px; border-radius: 34px; transform: rotate(4deg); box-shadow: 0 0 0 7px #16262D, 0 0 0 8px rgba(255,255,255,.22), 0 50px 90px -20px rgba(0,0,0,.8); }
</style>
</head>
<body>
<div id="graphic" role="img" aria-label="FormPilot. Train safely. Get stronger. The Today screen of the app.">
  <div class="brand"><img alt="" src="${MARK}">formpilot</div>
  <h1>Train safely.<br><span>Get stronger.</span></h1>
  <img class="phone" alt="" src="${small}">
</div>
</body>
</html>
`;
writeFileSync(`${ROOT}store/feature-graphic.html`, html);
await paint.setViewportSize({ width: 1024, height: 500 });
await paint.setContent(html); await ready();
writeFileSync(`${OUT}feature-graphic.png`, await paint.screenshot());
console.log('store/feature-graphic.html, store/images/feature-graphic.png');
await browser.close();
