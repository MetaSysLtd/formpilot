# Putting FormPilot on Google Play: the owner checklist

Do these in order. Each step says where to click and what "done" looks like. Some steps wait on Google or Dun & Bradstreet for days or weeks, so start steps 1 and 2 today.

Where things are:
- Android build details: `android/BUILD.md`
- Everything you paste into Play Console: `store/` (start with `store/README.md`)
- Server settings: `.env.example`
- Play Console menus move around. If a menu name here does not match, use the search box at the top of Play Console.

Names used below:
- Package name: `com.metasysltd.formpilot` (can never change after the first upload)
- Products: `pro_monthly`, `pro_yearly` (subscriptions), `pro_lifetime` (one-time)
- Purchase notifications URL: `https://formpilot.metasysltd.com/api/billing/play-rtdn`

---

## Step 1. Account type: open an Organization account (decided)

Your current Play account is **Personal** (checked 12 Dec 2026). A personal account made after 13 Nov 2023 must run a closed test with at least 12 testers for 14 days before it can publish, and there is no way around that. So the plan is a **new Organization account for MetaSys** (steps 2 and 3), which has no forced testing period and shows MetaSys as the seller.

- [ ] Keep the personal account as it is. Publish FormPilot from the new Organization account only.
- [ ] Do not try to fill a closed test with your own extra Google accounts on a couple of phones. Google checks real devices and use, refuses production access, and can suspend the developer account.

## Step 2. Get a D-U-N-S number for the company (free, up to 30 days)

Needed for an Organization account.

- [ ] Look up or request the number for the MetaSys legal entity at Dun & Bradstreet (search "D-U-N-S lookup" on dnb.com; the free request is enough).
- [ ] Write down the **exact** legal name and address on the D&B record. Play checks that they match character for character.
- [ ] Have ready: a company website you can verify in Google Search Console (metasysltd.com), a contact phone and email, and a developer phone and email (both get one-time codes).

Done when: you have the 9-digit D-U-N-S number.

## Step 3. Create the Play developer account

- [ ] Go to play.google.com/console/signup with the Google account the business will use. Choose **Organization**.
- [ ] Pay the one-time registration fee (US$25).
- [ ] Enter the D-U-N-S number, legal name and address exactly as D&B has them. Verify the phones and emails with the codes.
- [ ] Verify the organization website when asked.
- [ ] **Trader status**: you sell Pro, so declare that you **are a trader**. Your business address, phone and email (and from 1 Mar 2027 your D-U-N-S number) will show on the store listing worldwide.
- [ ] Wait for identity verification (often 1 to 7 days).

Done when: Play Console opens without a verification banner.

## Step 4. Payments profile (so Google can pay you)

- [ ] Play Console > Settings > **Payments profile** (or Setup > Payments profile). Create or link a payments profile in the company's name. Pakistan is supported (paid in USD or EUR).
- [ ] Add the bank account and tax details it asks for.
- [ ] Check the **15% service fee** enrolment: search Play Console for "service fee" and make sure the account (or account group) is enrolled in the 15% tier for the first US$1M a year. Without it, the founders lifetime purchase can be charged 30% in some countries.

Done when: Monetize with Play menus no longer ask for a merchant account.

## Step 5. Deploy the website with the Play-ready code

The Android app only shows the website, so the site must be live first.

- [ ] **First**, run `npm run db:migrate` once against the production database (adds the new AI and Play tables). Do this **before** you deploy: the new code reads those tables on every sign-in, so deploying first would break Pro and sync for everyone until the migration runs. It is safe to run while the old code is still live (it only adds tables and columns).
- [ ] Then deploy the current branch to Vercel (production) at https://formpilot.metasysltd.com.
- [ ] In Vercel > Project > Settings > Environment Variables (Production), make sure these are set (the AI and Play values can wait until their steps):
  - Already in use: `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `RESEND_API_KEY`, `MAIL_FROM`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`, `STRIPE_PRICE_LIFETIME`, `FOUNDERS_LIMIT`, `COMP_EMAILS`, `ADMIN_EMAILS`, `SUPPORT_EMAIL`, `CRON_SECRET`
  - AI coach (step 6): `DEEPSEEK_API_KEY` and, if you want to change the defaults, `DEEPSEEK_MODEL`, `AI_SAFETY_CHECK`, `AI_DAILY_BUDGET_USD`, `AI_PRICE_IN_PER_M`, `AI_PRICE_OUT_PER_M`, `AI_CAP_COACH`, `AI_CAP_PARSE`, `AI_CAP_REVIEW`, `AI_DISABLED_COUNTRIES`. Never set `AI_FAKE` in production.
  - Google Play (steps 12 and 13): `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `PLAY_PACKAGE_NAME` (leave empty for the default), `PLAY_RTDN_AUDIENCE`, `PLAY_RTDN_SA_EMAIL`
  - Reviewer sign-in (step 15): `REVIEWER_EMAIL`, `REVIEWER_CODE`
- [ ] Check these open: `/privacy`, `/terms`, `/delete-account`, `/icons/icon-512.png`, and `curl -i https://formpilot.metasysltd.com/.well-known/assetlinks.json` gives `200` with `content-type: application/json` and no redirect.
- [ ] In Vercel > Firewall, make sure Attack Challenge Mode (or any bot challenge) is **off** for `/.well-known/`. A challenge there makes the app show a URL bar.
- [ ] After the new address works, set `newHomeLive: true` in `config.js` and push to main, so the old address (metasysltd.github.io/formpilot) starts offering "Move my workouts".

Changing an env var needs a new deployment before it takes effect.

## Step 6. Switch on the AI coach (optional, any time)

- [ ] Create an account at platform.deepseek.com, add a **small** prepaid balance (it is the hard stop if anything goes wrong), and create an API key.
- [ ] Set `DEEPSEEK_API_KEY` in Vercel and redeploy. Defaults: model `deepseek-flash`, safety check high, daily budget US$5, caps 20 coach messages, 5 program reads and 2 weekly reviews per person per day.
- [ ] Check `/admin` > AI shows "configured" and today's spend.
- [ ] Recheck DeepSeek's prices and model names once a month (api-docs.deepseek.com/quick_start/pricing) and update `AI_PRICE_IN_PER_M` / `AI_PRICE_OUT_PER_M` if they change.

Without the key, every AI button stays hidden and the app works as before. Your decisions to confirm before launch are in `docs/PHASE3-SPEC.md` section 15 (consent wording, founders seats via Play).

## Step 7. Create and back up the upload key (once)

- [ ] On this Mac the build tools are already set up (Java 17, Android tools, `~/.bubblewrap/config.json`; see `android/BUILD.md` step 1 if you ever build on another computer).
- [ ] Follow `android/BUILD.md` step 2: create `~/.formpilot-keys/upload.jks` with keytool, alias `upload`, a **letters and digits only** password.
- [ ] Save the keystore file, the alias and the password in your password manager, plus one offline copy.
- [ ] Never copy the keystore into the repo or any shared folder.

## Step 8. Build the first release bundle

- [ ] `npm run android:generate`
- [ ] Export the password (see `android/BUILD.md` step 4), then `npm run android:build-release`
- [ ] You now have `android/app-release-bundle.aab` (for Play) and `android/app-release-signed.apk` (for your own phone).
- [ ] Print your upload key fingerprint and keep it handy: `npm run android:fingerprint`

## Step 9. Create the app in Play Console

- [ ] Play Console > Home > **Create app**.
  - App name: `FormPilot: Workout Trainer`
  - Default language: English (United States)
  - App or game: **App**
  - Free or paid: **Free** (it is free to download; Pro is sold inside it)
  - Tick the declarations (Developer Program Policies, US export laws) and click **Create app**.

## Step 10. Upload to internal testing (this turns on Play App Signing)

- [ ] Test and release > Testing > **Internal testing** > Create new release.
- [ ] Play App Signing: accept "Google-generated key" (the default). Do not upload your own app signing key.
- [ ] Upload `android/app-release-bundle.aab`. Release name `1.0.0 (1)`. Release notes: from `store/listing.md`.
- [ ] Save, review, and roll out to internal testing (you add testers in step 14).

## Step 11. Asset links: let the app open full screen

- [ ] Test and release > Setup > **App integrity** > App signing tab. Copy **every** SHA-256 certificate fingerprint shown under "App signing key certificate" (with quantum-ready hybrid signing there can be up to three).
- [ ] In the repo:
  ```
  npm run android:assetlinks -- --play <FIRST_SHA256> --play <SECOND_SHA256> --upload <UPLOAD_SHA256>
  npm run android:assetlinks -- --check --strict
  ```
- [ ] Deploy, then check: `curl -i https://formpilot.metasysltd.com/.well-known/assetlinks.json` shows `200`, `application/json`, and your fingerprints.
- [ ] Optional: Play Console also shows a ready-made Digital Asset Links JSON on the same page. Your file must contain the same fingerprints.

Done when: the app installed from internal testing opens with **no URL bar** at the top. If you see a URL bar, the fingerprints or the file are wrong (or cached: wait an hour or clear Chrome's data on the test phone).

## Step 12. Create the three products

Monetize with Play > Products. Product IDs can never be reused, even after deleting, so type them exactly.

- [ ] **Subscriptions** > Create subscription: Product ID `pro_monthly`, name "FormPilot Pro monthly". Add a base plan: ID `monthly`, **Auto-renewing**, billing period **1 month**, grace period default, price US$2.99 (let Play convert other countries, then review). **No offers** (no free trial, no intro price) at launch. Activate the base plan.
- [ ] Create subscription: Product ID `pro_yearly`, name "FormPilot Pro yearly". Base plan ID `yearly`, Auto-renewing, **1 year**, US$19.99. No offers. Activate.
- [ ] **One-time products** (In-app products) > Create product: Product ID `pro_lifetime`, name "FormPilot Pro founders lifetime", description "Pro for as long as FormPilot runs. No subscription.", price US$39. Activate. (The app never "consumes" it, so each account can buy it once.)

Each product must have exactly one base plan. The Android billing bridge only sees the first plan or offer of a product, so extra plans or offers would be ignored or picked at random.

## Step 13. Let the server check purchases (Google Cloud service account)

- [ ] Go to console.cloud.google.com. Create a project (for example "formpilot-play") or pick an existing one.
- [ ] APIs and Services > Library > search **Google Play Android Developer API** > Enable.
- [ ] IAM and Admin > Service accounts > **Create service account**, name `formpilot-play`. No project roles needed. Open it > Keys > Add key > Create new key > **JSON**. A file downloads.
- [ ] Play Console > **Users and permissions** (account level) > Invite new users > paste the service account email (ends in `iam.gserviceaccount.com`). Under App permissions add FormPilot, and grant:
  - **View financial data, orders, and cancellation survey responses**
  - **Manage orders and subscriptions**
  Click Invite user. (Linking a Cloud project on an "API access" page is no longer needed.)
- [ ] Turn the key into one line and put it in Vercel as `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`:
  ```
  base64 -i ~/Downloads/<the-key-file>.json | tr -d '\n' | pbcopy
  ```
  Paste into Vercel, then **delete the downloaded file** (or move it into your password manager). Never commit it.
- [ ] Redeploy. Permissions can take up to 24 hours to start working; purchases made before then are retried automatically by the app and the notifications.

## Step 14. Purchase notifications (Pub/Sub)

These tell the server when a subscription renews, is cancelled or refunded.

- [ ] Cloud console, same project: Pub/Sub > Topics > **Create topic**, ID `play-billing`. Note the full name `projects/<project-id>/topics/play-billing`.
- [ ] On that topic: Permissions > Add principal `google-play-developer-notifications@system.gserviceaccount.com`, role **Pub/Sub Publisher**.
- [ ] IAM and Admin > Service accounts > Create service account `play-rtdn-push` (this one signs the push requests). Note its email.
- [ ] IAM: give the Pub/Sub service agent (`service-<project-number>@gcp-sa-pubsub.iam.gserviceaccount.com`) the role **Service Account Token Creator** on `play-rtdn-push` (open the service account > Permissions > Grant access).
- [ ] Pub/Sub > Subscriptions > **Create subscription** on topic `play-billing`:
  - Delivery type: **Push**
  - Endpoint URL: `https://formpilot.metasysltd.com/api/billing/play-rtdn`
  - Tick **Enable authentication**, service account `play-rtdn-push`, Audience: `https://formpilot.metasysltd.com/api/billing/play-rtdn` (or any string you choose; it must match the env var).
  - Retry policy: exponential backoff. Create.
- [ ] Vercel: set `PLAY_RTDN_AUDIENCE` to that audience and `PLAY_RTDN_SA_EMAIL` to the `play-rtdn-push` email. Redeploy.
- [ ] Play Console > Monetize with Play > **Monetization setup** > Real-time developer notifications: topic name `projects/<project-id>/topics/play-billing`, notification content **Subscriptions, voided purchases, and all one-time products**. Save, then **Send test message**.
- [ ] Vercel > Logs: the test message should reach `/api/billing/play-rtdn` with status 200.

## Step 15. Reviewer account

- [ ] Follow `store/app-access.md`: set `REVIEWER_EMAIL` and `REVIEWER_CODE` in Vercel, give that email Pro on `/admin`, redeploy, test it on your phone, then fill in App access in Play Console.

## Step 16. Test everything on the internal track

- [ ] Play Console (account level) > Settings > **License testing**: add your Gmail and any testers' Gmail addresses. License testers are never charged.
- [ ] Test and release > Testing > Internal testing > Testers: create an email list with the same addresses, save, copy the **opt-in link**, open it on your Android phone and install FormPilot from Play.
- [ ] On the phone check, in order:
  1. The app opens full screen, no URL bar (step 11).
  2. Settings > Go Pro shows Google Play prices, the "renews automatically, cancel any time in Google Play" text, and **no** website prices or Stripe buttons anywhere.
  3. Sign in, buy **monthly** with a test card ("Test card, always approves"). Pro turns on. `/admin` shows a Play purchase for your user.
  4. Manage or cancel in Google Play opens the Play subscription page. Cancel there: Pro stays on until the end of the period (test subscriptions renew every few minutes, so this is quick).
  5. Buy **yearly** and **lifetime** the same way (lifetime disappears once owned).
  6. Uninstall, reinstall, sign in, tap **Restore purchases**: Pro comes back.
  7. A Stripe buyer from the website who signs in on the phone keeps Pro, and sees no Stripe prices.
  8. If the AI coach is on: consent sheet, a question, the "AI reply" label, Report, a pain message ("my knee hurts" opens the Something hurts check, no AI).
  9. Rotate a tablet or foldable to landscape: the layout stays centred and usable.
  10. Settings > Account > Delete account works, and `/delete-account` opens.
- [ ] Write down what you tested for the AI coach (questions asked, any bad replies, what you changed). Google may ask for this "safety testing" record.

## Step 17. Fill in App content and the store listing

Play Console > Policy and programs > **App content**. Use `store/README.md`, which lists every item and its answer:

- [ ] Privacy policy: `https://formpilot.metasysltd.com/privacy`
- [ ] App access: `store/app-access.md`
- [ ] Ads: **Yes** (`store/ads.md`)
- [ ] Content rating: `store/content-rating.md`
- [ ] Target audience: **18 and over**, Restrict Minor Access on (`store/target-audience.md`)
- [ ] Data safety: `store/data-safety.md` (deletion URL `https://formpilot.metasysltd.com/delete-account`)
- [ ] Health apps: **Activity and Fitness** and **Nutrition and Weight Management** (`store/health-declaration.md`)
- [ ] Financial features: none. Government apps: no. News: no. Advertising ID: no.

Grow users > Store presence > **Store listings** > Default listing:

- [ ] App name, short description, full description: `store/listing.md`
- [ ] App icon: `icons/icon-512.png`
- [ ] Feature graphic: export `store/feature-graphic.html` (instructions inside it)
- [ ] Phone screenshots: `store/screenshot-plan.md`
- [ ] Store settings: category **Health & Fitness**, contact email `support@metasysltd.com`, website `https://formpilot.metasysltd.com/welcome`.

## Step 18. Closed testing

- [ ] Test and release > Testing > **Closed testing** > create a track, add testers (an email list or a Google Group), promote the internal release to it, and send testers the opt-in link.
- [ ] Organization account: not required. Optional: run it for a few days with family and friends so real people try the AI coach and billing before strangers do. You can skip straight to step 19.
- [ ] (Only if you ever publish from a personal account made after 13 Nov 2023: at least 12 real testers opted in for 14 days in a row, then Dashboard > Apply for production.)

## Step 19. Production

- [ ] Test and release > **Production** > Countries / regions: add the countries you want (all is fine; the AI coach can be hidden per country with `AI_DISABLED_COUNTRIES` if you ever need to).
- [ ] Create new release > add from library (the tested bundle) > release notes > **staged rollout**, for example 20%.
- [ ] Publishing overview: send the changes for review. First reviews often take a few days, sometimes longer.
- [ ] When it is live: install from the public listing, buy nothing, and check the listing, the "Contains ads" and "In-app purchases" labels, and the Data safety section.
- [ ] Raise the rollout to 100% once crash-free and no complaints for a few days.

## Step 20. After launch

- [ ] Keep `REVIEWER_EMAIL` and `REVIEWER_CODE` set: Google reviews every update and checks apps at random.
- [ ] Watch `/admin`: AI spend against the budget, open AI reports, Play purchases.
- [ ] Top up DeepSeek before the balance runs out (an empty balance makes the coach "rest"; the server logs it loudly).
- [ ] Each new Android build: raise `appVersionCode` in `android/twa-manifest.json` (see `android/BUILD.md` step 6). Website-only changes need no new build.
- [ ] Before mid-2027: update Bubblewrap so the app uses Play Billing Library 9 (Library 8 is refused for updates from 31 Aug 2027), and watch for the next required target API level (usually announced for August).
- [ ] Switch the icon URLs in `android/twa-manifest.json` to the formpilot.metasysltd.com copies before the next build (`android/BUILD.md`).
- [ ] Redo the content rating questionnaire and Data safety whenever a feature changes what you collect or share.
