#!/usr/bin/env node
// Takes the Google Play pictures in store/images/ from the real app (store/screenshot-plan.md): six phone shots at
// 1080 x 1920 and the 1024 x 500 feature graphic. Run it again whenever the main screens change, then look at them.
//
//   PORT=5193 AI_FAKE=1 COMP_EMAILS=shots@example.com node dev-server.mjs     (in one terminal)
//   node tools/store-shots.mjs http://localhost:5193                          (in another)
//
// Needs Playwright, like tools/site-shots.mjs. The workouts are sample data; the coach reply comes from the fake AI.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const base = (process.argv[2] || 'http://localhost:5193').replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error('Only for a dev server on this computer');
const MAIL = 'shots@example.com';
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.route('**/demos/*.mp4', () => {}); // test browsers cannot decode H.264: the clip's still picture shows
  const tap = async (sel) => { await page.locator(sel).first().click({ timeout: 6000 }); await page.waitForTimeout(650); }; // the app ignores taps right after a dialog opens
  const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(700); };
  const stills = () => page.evaluate(() => Promise.all([...document.querySelectorAll('video.demo')].map(async (v) => {
    const im = new Image(); im.src = v.getAttribute('src').replace(/mp4$/, 'jpg'); await im.decode();
    v.poster = im.src; v.style.aspectRatio = `${im.width} / ${im.height}`; // the shape the clip itself would give
  })));
  const save = async (name) => {
    await stills();
    await page.waitForFunction(() => { const t = document.getElementById('toast'); return !t || getComputedStyle(t).opacity === '0' || !t.textContent.trim(); }, null, { timeout: 15000 });
    const text = await page.evaluate(() => document.body.innerText);
    if (/Go Pro|Development code|\$\d|Rs ?\d|PKR/.test(text)) throw new Error(`${name}: a price, an upgrade prompt or developer text is on screen`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${ROOT}store/images/${name}.png` });
    console.log(`store/images/${name}.png`);
  };

  // the first run, answered as in the plan; training days are chosen so that today is one of them
  await page.goto(`${base}/?source=twa`); await page.waitForTimeout(900);
  const pick = async (k, ...list) => { for (const v of list) await tap(`[data-q=pick][data-k="${k}"][data-v="${v}"]`); }, next = () => tap('[data-q=next]');
  const today = new Date().getDay(), want = [0, 2, 3, 5].map((n) => (today + n) % 7);
  await next(); await pick('goals', 'muscle', 'stamina'); await next(); await pick('styles', 'weights', 'calisthenics'); await next();
  await pick('places', 'home', 'gym'); await pick('kit', 'dumbbells', 'bench'); await next(); await pick('focus', 'chest', 'core'); await next(); await pick('level', 'some'); await next();
  await pick('trainDays', ...want.filter((d) => ![1, 3, 5].includes(d)), ...[1, 3, 5].filter((d) => !want.includes(d))); await pick('minutes', 45); await next();
  await tap('[data-q=limit][data-v=back]'); await next(); await next();

  // three weeks of sample workouts on that plan, up to yesterday
  await page.evaluate(() => {
    const S = window.FPApp.S(), days = window.FPApp.planDays(), X = window.FP.exercises;
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (let back = 23; back >= 1; back--) {
      const d = new Date(); d.setDate(d.getDate() - back); d.setHours(9, 0, 0, 0);
      if (back === 23) S.startDate = key(d);
      const D = days[d.getDay()]; if (!D || D.rest || !Array.isArray(D.items) || !D.items.length) continue;
      const sets = {};
      D.items.forEach((it) => { const ex = X[it.ex]; if (!ex || ex.type === 'cardio') return; const w = ex.start ? ex.start + (ex.inc || 0) * (back < 9 ? 1 : 0) : 0; sets[it.ex] = [12, 11, 10].slice(0, back > 14 ? 2 : 3).map((r, i) => ({ w, r, e: 2, t: +d + i * 9e4 })); });
      S.sessions[key(d)] = { dow: d.getDay(), soreness: 2, mode: 'normal', energy: 'normal', checks: { w0: true, w1: true, w2: true }, sets, done: true, pain: [], stopped: {} };
    }
    window.FPApp.save();
  });

  // sign in; the address has Pro on this dev server, so no ad and no upgrade prompt shows
  const status = await page.evaluate(async (email) => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-FP': '1' }, body: JSON.stringify(b) });
    const { devCode } = await (await post('/api/auth/start', { email })).json();
    return (await post('/api/auth/code', { email, code: devCode })).status;
  }, MAIL);
  if (status !== 200) throw new Error(`Sign-in failed (${status}). Start the dev server as shown at the top of this file`);
  await page.goto(`${base}/?source=twa`); await page.waitForTimeout(1500);
  const closeSheet = async () => { if (await page.locator('#modal:not([hidden])').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); } };
  await closeSheet();

  await go('#/'); await save('phone-1');
  await go('#/ex/goblet_squat/v'); await page.getByText('Side view', { exact: true }).first().click(); await page.waitForTimeout(1900); await save('phone-2'); // the drawn demo, part way down, with its angle
  await go('#/progress'); await page.evaluate(() => { const h = [...document.querySelectorAll('#app *')].find((x) => !x.children.length && /^Last \d+ weeks$/i.test(x.textContent.trim())); if (!h) throw new Error('Progress: no Last weeks heading'); window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 24, behavior: 'instant' }); }); await page.waitForTimeout(500);
  await save('phone-5');

  await go('#/go'); await tap('[data-act=goskip]');
  if (await page.locator('[data-act=gowarmskip]').count()) await tap('[data-act=gowarmskip]');
  const i = await page.evaluate(() => window.FPApp.planDays()[new Date().getDay()].items.findIndex((it) => window.FP_VIDEOS[it.ex]));
  await go(`#/go/${Math.max(0, i)}`);
  await page.evaluate(() => document.getElementById('hurt').click()); await page.waitForTimeout(900);
  await tap('[data-w=back]'); await tap('[data-k=dull]');
  await save('phone-4');
  await page.goto(`${base}/?source=twa#/coach`); await page.reload(); await page.waitForTimeout(1500);
  await page.getByText('What should I focus on this week?').first().click(); await page.waitForTimeout(700);
  const agree = page.getByRole('button', { name: 'Agree', exact: true }); // the consent sheet comes before the first question
  if (await agree.count()) { await agree.click(); await page.waitForTimeout(1200); }
  if (!(await page.locator('.fpai-label').count())) { const q = page.getByText('What should I focus on this week?').first(); if (await q.count()) await q.click(); }
  await page.locator('.fpai-label').first().waitFor({ timeout: 15000 });
  await save('phone-6');

  // last, because a logged set changes the day: one set done, the rest timer running
  await go(`#/go/${Math.max(0, i)}`); await tap('[data-act=godone]');
  if (await page.locator('[data-e="2"]').count()) await tap('[data-e="2"]');
  await save('phone-3');
  await ctx.close();

  const g = await browser.newPage({ viewport: { width: 1024, height: 500 } });
  await g.goto(new URL('../store/feature-graphic.html', import.meta.url).href); await g.evaluate(() => document.fonts.ready);
  await g.screenshot({ path: `${ROOT}store/images/feature-graphic.png` }); console.log('store/images/feature-graphic.png');
} finally { await browser.close(); }
