# FormPilot

A phone-installable personal trainer for home, gym or outdoors: weights, calisthenics, cardio and mobility, alone
or mixed. Guided workouts, video and animated form demos, set logging, rest timers, progress and safety limits. It works offline and keeps workouts on the phone. Optional accounts add Pro
(Stripe on the website, Google Play Billing in the Android app), cloud sync and an AI coach for Pro users.

Made by MetaSys Solutions LLC. Not medical advice.

**Live today: https://metasysltd.github.io/formpilot/** (GitHub Pages, published from `main`). This is the *static edition*:
everything that works on the phone, free, with no server. The full edition (accounts, Pro, sync, AI coach) is built and
tested here but not online yet: its address, https://formpilot.metasysltd.com, has no DNS record so far.

## Run it locally

```
npm install
npm run dev                     # http://localhost:5174, in-memory database, sign-in codes printed in the terminal
AI_FAKE=1 npm run dev           # the same, with the AI coach switched on through a fake provider (no DeepSeek key)
PORT=5190 AI_FAKE=1 node dev-server.mjs
npm test                        # every test (Node 22.8 or newer)
```

Copy `.env.example` to `.env.local` for real keys. Never commit real values.

Static edition: while `newHomeLive` is `false` in `config.js`, metasysltd.github.io/formpilot runs without the server: no
sign-in, Pro, AI coach, support form, ads or move banner, no `/api` calls, and `welcome.html` stays open
without Pro, prices, trial, ads and accounts: `twa-web-only.js` hides `data-static-hide` and shows `data-static-only`. Mark
anything new about those the same way. To see it on your computer, open the browser console on localhost or
127.0.0.1 and run `localStorage.setItem('formpilot.forceStatic', '1')`, then reload (`removeItem` to go back).
This switch only works on localhost and 127.0.0.1.

Fake AI test words (type them in a coach message or the plain-words box): `__fake_refuse`, `__fake_down`,
`__fake_broke`, `__fake_bad_id`, `__fake_bad_json`.

One machine-dependent failure is known: `tests/play.test.mjs` can report `PKR 850.00` instead of `PKR 850`, because Node's
built-in currency data differs between computers. It is not a bug in the app.

## Web address and going live

`newHomeLive` in `config.js` is the only switch. It decides what the old address does, and which address search engines and
link previews are given (canonical links, Open Graph, JSON-LD, `sitemap.xml`, `robots.txt`, `llms.txt`, `404.html`).

- **Now (`false`):** they all name https://metasysltd.github.io/formpilot/, the only address that opens. Pointing them at an
  address without DNS would tell Google to index pages it cannot load.
- **To switch:** follow step 5 of `PLAY-LAUNCH.md` until the Vercel site opens on https://formpilot.metasysltd.com, then
  set `newHomeLive: true`, run `npm run site:url`, run `npm test`, and push to `main`. The tests fail if the two do not match.
- `delete-account.html` always keeps https://formpilot.metasysltd.com/delete-account as its canonical link, because that is
  the address declared to Google Play. It starts to work when the new address does.
- `appUrl` is the future home. The server, the emails and the Android app use it, so do not change it to the GitHub address.
- On GitHub Pages, crawlers read the `robots.txt` of metasysltd.github.io, not this one. Submit the sitemap address
  (https://metasysltd.github.io/formpilot/sitemap.xml) in Google Search Console yourself.

## Public pages

`welcome.html`, `privacy.html`, `terms.html` and `delete-account.html` share `landing.css`. `landing.js` plays the demo clips
on the welcome page. `twa-web-only.js` opens the app instead of the welcome page in the Android app, hides what the
static edition cannot do, and makes these pages follow the app's theme.
`404.html` is self-contained because it can be shown at any folder depth. Its one inline script (the theme picked in the app) is allowed by its
sha256 hash in `vercel.json`: if you edit it, update the hash (`tests/site.test.mjs` checks it). The dev server shows it too, for any wrong page address. All links are relative, so everything works both at
a domain root and under `/formpilot/`.

The app pictures in `img/` (welcome page, install screen, share picture) are real screenshots with sample workouts. When the
app's main screens change, take them again with `node tools/site-shots.mjs http://localhost:5174` (needs Playwright) and look
at them before committing.

## How it fits together

Front end (vanilla JS, no build step, each file sets one `window.*` global, loaded in this order by `index.html`):

- `data.js` exercises, days, warm-ups and cool-downs, then `moves-strength.js`, `moves-upper.js`, `moves-lower.js` and
  `moves-cardio.js`, which add the exercises for home, calisthenics, cardio and mobility (117 in all). `anim.js`,
  `videos.js` demos. `docs/ANYWHERE-SPEC.md` explains goals, ways to train, places, equipment and exercise fields.
- `profile.js`, `plans.js`, `program.js`, `personal.js`, `support.js` profile, plans, program builder, energy check-in, help.
- `play.js` (`FPPlay`) the Android app: detects the Trusted Web Activity, Google Play prices, buy, restore, manage.
- `ai.js` (`FPAI`, same field lists and caps as `lib/server/ai/validate.js`) the AI coach screen `#/coach`, consent, reports, weekly review card, plain-words program box.
- `account.js` (`FPAccount`) sign-in, Pro screens, cloud sync. Inside the Android app it shows Google Play only.
- `ads.js`, `app.js` (router, screens, logging, safety rules), `sw.js` (offline), `style.css`.

Server (Vercel functions in `api/`, shared code in `lib/server/`, 12 functions at most on the Hobby plan):

- `api/auth/[action].js` sign-in by emailed code. `api/me.js`, `api/sync.js`, `api/export.js`, `api/account.js`.
- `api/billing/[action].js` one router for `checkout` and `portal` (Stripe) and `play-verify` and `play-rtdn`
  (Google Play). The old `/api/checkout` and `/api/portal` addresses are rewritten to it.
- `api/stripe-webhook.js`, `api/ai.js` (DeepSeek, Pro only), `api/admin.js`, `api/support.js`, `api/migrate.js`,
  `api/cron/cleanup.js`.
- Database: Neon Postgres in production, in-memory PGlite in dev and tests. Schema in `db/schema.sql`
  (`npm run db:migrate`). Run the migration against production **before** deploying code that needs new
  tables: it only adds tables and columns, so the old code keeps working while it runs.

## Environment variables

All are listed with notes in `.env.example`. New for the AI coach and the Android app:

- AI: `DEEPSEEK_API_KEY` (empty = every AI button hidden), `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL`, `AI_SAFETY_CHECK`,
  `AI_DAILY_BUDGET_USD`, `AI_PRICE_IN_PER_M`, `AI_PRICE_OUT_PER_M`, `AI_CAP_COACH`, `AI_CAP_PARSE`, `AI_CAP_REVIEW`,
  `AI_DISABLED_COUNTRIES`, `AI_FAKE` (dev and tests only).
- Google Play: `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `PLAY_PACKAGE_NAME`, `PLAY_RTDN_AUDIENCE`, `PLAY_RTDN_SA_EMAIL`.
- App review sign-in: `REVIEWER_EMAIL`, `REVIEWER_CODE`.

## Android app and Google Play

`android/` holds the Bubblewrap manifest and `BUILD.md`. `PLAY-LAUNCH.md` is the step-by-step launch checklist and
`store/` has the store listing and Play Console answers. Android app links are served from
`/.well-known/assetlinks.json` (fill it in with `npm run android:assetlinks`).
