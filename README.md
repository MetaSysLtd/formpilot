# FormPilot

A phone-installable personal trainer for home, gym or outdoors: weights, calisthenics, cardio and mobility, alone
or mixed. Guided workouts, video and animated form demos, set logging, rest timers, progress and safety limits. It works offline and keeps workouts on the phone. Optional accounts add Pro
(Stripe on the website, Google Play Billing in the Android app), cloud sync and an AI coach for Pro users.

Live: https://formpilot.metasysltd.com. Not medical advice.

## Run it locally

```
npm install
npm run dev                     # http://localhost:5174, in-memory database, sign-in codes printed in the terminal
AI_FAKE=1 npm run dev           # the same, with the AI coach switched on through a fake provider (no DeepSeek key)
PORT=5190 AI_FAKE=1 node dev-server.mjs
npm test                        # every test (Node 22.8 or newer)
```

Copy `.env.example` to `.env.local` for real keys. Never commit real values.

Static edition: until the new server is live (`newHomeLive: false` in `config.js`), the old GitHub Pages address
(metasysltd.github.io/formpilot, published from main) runs without the server: no sign-in, Pro, AI coach, support
form, ads or move banner, and no `/api` calls. To see it on your computer, open the browser console on localhost or
127.0.0.1 and run `localStorage.setItem('formpilot.forceStatic', '1')`, then reload (`removeItem` to go back).
This switch only works on localhost and 127.0.0.1.

Fake AI test words (type them in a coach message or the plain-words box): `__fake_refuse`, `__fake_down`,
`__fake_broke`, `__fake_bad_id`, `__fake_bad_json`.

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
