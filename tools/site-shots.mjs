#!/usr/bin/env node
// Takes the real app screenshots used by welcome.html, manifest.webmanifest and the share picture (img/).
// Run it again whenever the app's main screens change, then look at the pictures before committing them.
//
//   PORT=5190 node dev-server.mjs                      (in one terminal)
//   node tools/site-shots.mjs http://localhost:5190    (in another)
//
// Needs Playwright (npm i -g playwright, then npx playwright install chromium); it is not a project dependency.
// The workouts in the pictures are sample data made here in the browser. Nothing is sent anywhere.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const base = (process.argv[2] || 'http://localhost:5174').replace(/\/$/, '') + '/';
const { chromium } = require('playwright');
const NOW = new Date('2026-12-17T10:00:00'); // a Thursday: a training day on the 4-day plan these answers get
mkdirSync(ROOT + 'img', { recursive: true });

const browser = await chromium.launch();

/** png buffer -> webp or jpeg buffer, encoded by the browser so no image library is needed */
async function encode(png, type, quality) {
  const p = await browser.newPage();
  const b64 = await p.evaluate(async ([src, t, q]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    c.getContext('2d').drawImage(im, 0, 0);
    return c.toDataURL(t, q).split(',')[1];
  }, [png.toString('base64'), type, quality]);
  await p.close();
  return Buffer.from(b64, 'base64');
}

async function open(theme) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  // leave the clips loading: the still picture shows (test browsers cannot decode H.264)
  await page.route('**/demos/*.mp4', () => {});
  // the edition people can use today has no accounts, Pro or AI coach, so the pictures must not show any
  await page.addInitScript((t) => { localStorage.setItem('formpilot.forceStatic', '1'); if (!localStorage.getItem('formpilot.v1')) localStorage.setItem('formpilot.v1', JSON.stringify({ settings: { theme: t } })); }, theme);
  await page.goto(base); await page.waitForTimeout(900);
  return { ctx, page };
}
const tap = async (page, sel) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(650); }; // the app ignores taps right after a dialog opens
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(600); };

async function shots(theme) {
  const { ctx, page } = await open(theme);
  const save = async (name) => {
    await page.waitForTimeout(500);
    if (await page.locator('[data-fpai-review], [data-ai=pw]').count()) throw new Error(`${name}: the AI coach is on screen, but the free edition does not have it`);
    const png = await page.screenshot();
    writeFileSync(`${ROOT}img/app-${name}-${theme}.webp`, await encode(png, 'image/webp', 0.84));
    console.log(`img/app-${name}-${theme}.webp`);
  };
  // the real first run, one question at a time
  const pick = (k, ...list) => list.reduce((p, v) => p.then(() => tap(page, `[data-q=pick][data-k="${k}"][data-v="${v}"]`)), Promise.resolve()), next = () => tap(page, '[data-q=next]');
  await next(); await pick('goals', 'muscle', 'strength'); await next(); await pick('styles', 'weights', 'calisthenics'); await next();
  await pick('places', 'gym', 'home'); await pick('kit', 'dumbbells'); await next(); await pick('focus', 'back'); await next(); await pick('level', 'returning'); await next();
  await pick('trainDays', 2, 4, 5, 3); await pick('gymDays', 4); await next(); await tap(page, '[data-q=limit][data-v=back]'); await next();
  await save('plan');
  await next();
  await page.waitForTimeout(400);
  // three weeks of sample workouts on that plan, up to yesterday
  await page.evaluate(() => {
    const S = window.FPApp.S(), days = window.FPApp.planDays(), X = window.FP.exercises;
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    S.onboarded = true;
    for (let back = 24; back >= 1; back--) {
      const d = new Date(); d.setDate(d.getDate() - back);
      if (back === 24) S.startDate = key(d);
      const D = days[d.getDay()]; if (!D || D.rest || !Array.isArray(D.items) || !D.items.length) continue;
      const sets = {};
      D.items.forEach((it) => { const ex = X[it.ex]; if (!ex || ex.type === 'cardio') return; const w = ex.start ? ex.start + (ex.inc || 0) * (back < 9 ? 1 : 0) : 0; sets[it.ex] = [12, 11, 10].slice(0, back > 14 ? 2 : 3).map((r, i) => ({ w, r, e: 2, t: +d + i * 9e4 })); });
      S.sessions[key(d)] = { dow: d.getDay(), soreness: 2, mode: 'normal', energy: 'normal', checks: { w0: true, w1: true, w2: true }, sets, done: true, pain: [], stopped: {} };
    }
    window.FPApp.save();
  });
  await page.reload(); await page.waitForTimeout(500);
  if (await page.locator('#modal:not([hidden]) [data-x=later], #modal:not([hidden]) [data-act=later]').count()) await page.keyboard.press('Escape');
  await go(page, '#/');
  await save('today');
  await go(page, '#/progress'); await save('progress');
  await go(page, '#/go'); await tap(page, '[data-act=goskip]');
  if (await page.locator('[data-act=gowarmskip]').count()) await tap(page, '[data-act=gowarmskip]');
  // the first exercise of the day that has a video
  const i = await page.evaluate(() => window.FPApp.planDays()[new Date().getDay()].items.findIndex((it) => window.FP_VIDEOS[it.ex]));
  await go(page, `#/go/${Math.max(0, i)}`);
  // the clip's own still picture stands in for the moving clip (see the route above)
  await page.evaluate(() => document.querySelectorAll('video.demo').forEach((v) => { v.poster = v.getAttribute('src').replace(/mp4$/, 'jpg'); }));
  await save('set');
  await page.evaluate(() => document.getElementById('hurt').click()); await page.waitForTimeout(900);
  await tap(page, '[data-w=joint]'); await tap(page, '[data-k=dull]');
  await save('hurts');
  await ctx.close();
}

/** The picture shown when a link to FormPilot is shared (1200 x 630). */
async function shareCard() {
  const uri = (f, mime) => `data:${mime};base64,${readFileSync(ROOT + f).toString('base64')}`;
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<!doctype html><style>
    @font-face{font-family:Manrope;font-weight:800;src:url(${uri('fonts/manrope-latin-800-normal.woff2', 'font/woff2')})}
    @font-face{font-family:Inter;font-weight:500;src:url(${uri('fonts/inter-latin-500-normal.woff2', 'font/woff2')})}
    *{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;font-family:Inter;color:#0E2230;
      background:radial-gradient(620px 520px at 72% 18%,#fff,transparent 70%),radial-gradient(700px 500px at 100% 100%,#9fd9d6,transparent 72%),linear-gradient(160deg,#dcebf0,#c4dfe4)}
    .t{position:absolute;left:72px;top:72px;width:590px;height:486px;display:flex;flex-direction:column}
    .b{display:flex;align-items:center;gap:12px;font:800 34px Manrope;letter-spacing:-.045em}.b img{width:46px}
    h1{font:800 64px/1.05 Manrope;letter-spacing:-.045em;margin-top:auto}
    p{font-size:28px;line-height:1.4;font-weight:500;color:#33505d;margin-top:24px}
    .p{position:absolute;width:292px;padding:9px;border-radius:46px;background:linear-gradient(160deg,#33424b,#10181d);box-shadow:0 40px 70px -24px rgba(10,50,62,.55),inset 0 1px 0 rgba(255,255,255,.35)}
    .p img{display:block;width:100%;border-radius:37px}.p1{left:680px;top:64px}.p2{left:930px;top:150px}</style>
    <div class="t"><div class="b"><img src="${uri('icons/formpilot-mark.svg', 'image/svg+xml')}">formpilot</div>
    <h1>Know exactly what to do, wherever you&nbsp;train</h1><p>Home, gym or outdoors. Guided workouts, form demos and safety limits.</p></div>
    <div class="p p2"><img src="${uri('img/app-set-dark.webp', 'image/webp')}"></div><div class="p p1"><img src="${uri('img/app-today-light.webp', 'image/webp')}"></div>`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  writeFileSync(ROOT + 'img/share.jpg', await encode(await page.screenshot(), 'image/jpeg', 0.86));
  console.log('img/share.jpg');
}

try { await Promise.all([shots('light'), shots('dark')]); await shareCard(); } finally { await browser.close(); }
