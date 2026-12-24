# FormPilot: monetization and launch plan

Written 2026-12-10 (what we sell updated 2026-12-23: training anywhere, not only at the gym). Status: proposal, waiting on the owner's go-ahead on the four decisions at the bottom.

## 1. What we are selling

A personal trainer in your pocket for home, the gym or outdoors: weights, calisthenics, cardio and mobility, alone or mixed. It is for people who are new to training or coming back after a break or an injury. Its selling points:

- One plan that fits real life: up to three goals, any mix of ways to train, and home, gym or outdoors by day.
- A form demo for all 117 exercises: video for many, a clear animation for the rest.
- A recorded coach voice that counts the tempo and runs the rest timer.
- Safety built in: a "something hurts" button, joint-friendly limits, and warnings for exercises that load the lower back.
- Works offline, on iPhone and Android, without an App Store install.

The brother's plan becomes the first ready-made plan ("Back-friendly beginner, 6 days").

## 2. Free vs Pro

Safety features are never paywalled.

| | Free | Pro |
|---|---|---|
| Ready-made plans | 1 active plan | All plans, switch any time |
| Plan made from your answers | Yes, any number of days | Yes |
| Build your own plan | 1 plan, up to 4 days | Unlimited plans and days |
| Video demos and angle views | All | All |
| Set logging, rest timer, pain button, safety limits | Yes | Yes |
| Recorded voice coach | Rest timer only | Full tempo coach |
| Progress history | Last 4 weeks | Full history, charts, body measurements, export |
| Smart progression (tells you when to add weight) | No | Yes |
| Exercise swaps and suggestions | No | Yes |
| Cloud backup and sync across devices | No | Yes |
| Ads | Small banner on non-workout screens only | None |

## 3. Pricing (Stripe)

- **Pro monthly: $2.99**
- **Pro yearly: $19.99** (works out to $1.67 a month). This is the plan to push on the paywall.
- **Launch offer:** 7-day free trial, plus a founders' lifetime deal at $39 for the first 200 buyers.

Why not $2? Stripe takes 2.9% + 30 cents per charge. On $2 that is 36 cents (18%). On $19.99 a year it is 88 cents once (4%). The yearly plan keeps far more of the money.

iPhone gets one more advantage: because FormPilot is a web app (PWA), payments go through Stripe directly and Apple takes no cut. A native iPhone app would lose 15 to 30% to Apple.

## 4. Ads: mild and never mid-workout

- **Where ads are allowed:** free users only, as one small banner on the Plan, Progress and Library screens.
- **Where ads never appear:** during a set, a timer, a video demo or the pain flow. No pop-ups and no sound.
- **Optional rewarded ad:** "watch a short ad to unlock Pro for 24 hours". This also works as a free trial that sells Pro.
- **AdMob only works inside a native app.** It cannot show ads in a website or PWA. So:
  - **Web/PWA:** Google AdSense banner, on a `formpilot.metasysltd.com` side-project subdomain (the main metasysltd.com site never runs AdSense, per the MetaSys rule).
  - **Android app (phase 2):** AdMob, on the existing AdMob account (FitGenius Games publisher, Personal Gmail).
- **Revenue reality:** at a few hundred users, ads earn a few dollars a month. Subscriptions are the real income, and the ads mostly exist to make Pro attractive.

## 5. Accounts, profile and planning (to build)

1. **Sign up / log in:** email magic link plus "Sign in with Google". You can use the app without an account; an account is needed for Pro and sync.
2. **Profile:** name, units (kg or lb), experience level, up to three goals (from muscle and fat loss to stamina, a skill, mobility or a habit), ways to train, places, equipment, training days, minutes per session, focus areas, and limitations (lower back, knees, shoulders, neck, wrists). Limitations switch on the matching safety warnings and caps, so the brother's back rules become a setting anyone can turn on.
3. **Onboarding quiz:** a few short questions build a plan for that person.
4. **Plan templates at launch:**
   - Back-friendly beginner, 6 days (the brother's)
   - Full body, 3 days
   - Upper/lower, 4 days
   - Dumbbells only, at home, 3 days
5. **Plan builder:** pick days, add exercises from the library (search, filter by muscle and equipment), set sets, reps and starting weight, and drag to reorder.
6. **Progress and history:** the existing streak, calendar, volume, charts and body log, plus personal records and a weekly summary.
7. **Settings:** theme (match phone, light, dark; done), voice coach, rest timer, units, export/import, delete account.

## 6. How it is built

The house stack, nothing new to pay for except Stripe's per-sale fee:

- **Front end:** the current PWA, moved from GitHub Pages to **Vercel** at **formpilot.metasysltd.com** (DNS at Hostinger). This also lets the GitHub repo go private.
- **Database:** a new **Neon** database in the MetaSys org: users, profiles, plans, workout logs and subscriptions.
- **Server:** Vercel serverless functions for login, sync, Stripe Checkout, the Stripe customer portal and the Stripe webhook that turns Pro on and off.
- **Offline first:** the phone keeps working with no signal and syncs when it is back online.
- **Payments:** Stripe Checkout (hosted, so card details never touch our code) and the Stripe Customer Portal for cancel and upgrade.
- **Android (phase 2):** wrap the same app with Capacitor. Google Play requires Play Billing for subscriptions sold inside an Android app, so on Android Pro is bought through Play, and Pro bought on the web works there too after logging in.

## 7. Legal and trust (must be done before taking money)

- A privacy policy, terms of use and the health disclaimer ("not medical advice"; already in the app).
- A cookie and ad consent banner for EU/UK visitors (required for AdSense).
- Account deletion and data export.
- Video rights: the demo clips were made with ElevenLabs on a paid plan, which allows commercial use. Keep a record of each clip's generation. The 9 newer 3D clips were rendered by us from a CC0 (public domain) body model (`tools/demo3d/`).

## 8. Launch steps

| Phase | What ships | Rough time |
|---|---|---|
| 1. Soft launch | MetaSys theme, all exercise videos, accounts, profile, templates, plan builder, cloud sync, Stripe Pro (test mode first), legal pages, landing page. Live on formpilot.metasysltd.com. | about 1 to 2 weeks of build |
| 2. Money on | Stripe live mode, AdSense banner, launch offer, the brother plus 20 to 30 friends as first users | days after phase 1 |
| 3. Android | Capacitor build, Play Billing, AdMob, Play Store listing | about 1 week |
| 4. Grow | Short-form videos from the demo clips (TikTok, Reels, Shorts), referral reward (a free month per friend), more plans and exercises | ongoing |

## 9. What the owner has to do (Claude cannot)

- **Stripe:** create the two products (Pro monthly $2.99, Pro yearly $19.99) or let Claude create them in test mode, then paste the keys into Vercel's environment settings yourself. Keys never go into chat or code.
- **Hostinger DNS:** add one record for `formpilot.metasysltd.com` pointing to Vercel (Claude will give the exact record).
- **AdSense:** add the subdomain to the existing AdSense account and wait for approval.
- **Google Play (phase 3):** use the existing Play Console; create the subscription products there.

## 10. Decisions needed

1. **Pricing:** $2.99 a month, $19.99 a year, $39 founders' lifetime. OK?
2. **Hosting:** move to Vercel + Neon at formpilot.metasysltd.com, and make the GitHub repo private. OK?
3. **Ads at launch:** a small AdSense banner on non-workout screens for free users. OK, or start with no ads?
4. **The brother:** keep his current data and plan as he moves to an account (recommended), or start him fresh?
