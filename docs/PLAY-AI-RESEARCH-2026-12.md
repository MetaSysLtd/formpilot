

######## BILLING ########
## FormPilot on Google Play: payments brief (checked 2026-12-12)

### 1. Do we have to use Google Play Billing?
**Outside the US: yes.** Play's Payments policy (live page, (c)2026) says in-app purchases of "subscriptions, app features" must "use Google Play's billing system for those transactions unless Section 3, 8, or 9 applies". Section 4 adds that apps "may not lead users to a payment method other than Google Play's billing system". That covers buttons, webviews, promotions and wording that encourages buying outside the app. Source: https://support.google.com/googleplay/android-developer/answer/9858738. The Chrome TWA docs say the same: "Apps on Google Play that sell digital goods or subscriptions must use Google Play Billing" (https://developer.chrome.com/docs/android/trusted-web-activity/billing). Pro at $2.99/mo and $19.99/yr, plus the $39 lifetime unlock, are all in scope.

**US (Epic v. Google injunction, in force since 2025-10-29):** Google "will not require the use of Google Play Billing" for US users. Developers may tell users about outside prices and link out. Google points them to two optional programs, *external content links* and *alternative billing*. Since 2026-10-01, developers enrolled in those programs must report transactions and pay fees (notice dated 2026-07-22). The link-out fee for subscriptions is 10% on the first $1M; the 5% Play billing fee does not apply. Linking to a download costs a per-install fee (apps $2.85). The in-app link must use Play Billing Library 8.2.1+ native APIs (`isBillingProgramAvailableAsync`, `createBillingProgramReportingDetailsAsync`, `launchExternalLink`). Sources: https://support.google.com/googleplay/android-developer/answer/15582165 , https://support.google.com/googleplay/android-developer/answer/16470497 , https://developer.android.com/google/play/billing/externalcontentlinks/integration . On 2026-03-04 Google and Epic signed a settlement. In July 2026 they withdrew their joint request to change the injunction, and the fee deal still stands (https://www.macrumors.com/2026/07/15/google-third-party-app-stores/). The program page says Google "may modify or end" it, so the US terms can still change.

**Other regions:** A "billing choice" program (your own billing, or a web link, offered next to Play Billing) opened 2026-06-30 for the UK and EEA, and 2026-09-30 for Australia and Japan. The US is listed as "N/A" and keeps its existing programs (https://support.google.com/googleplay/android-developer/answer/17161464). EEA user choice billing requires the developer to be "registered as a business" and to report each transaction within 24 hours through the alternative billing APIs (https://support.google.com/googleplay/android-developer/answer/12348241). India and South Korea have alternative billing at a fee 4 points lower (https://support.google.com/googleplay/android-developer/answer/112622). I could not confirm the current India/Korea/Indonesia program details from a primary page, so check before relying on them.

**The catch for a TWA:** every alternative program depends on native Play Billing Library APIs. The web-side Digital Goods API only supports Play Billing. I found no Bubblewrap or android-browser-helper support for external links or alternative billing, so using them means writing custom native Android code. Medium confidence, based on the absence of any documentation.

**The money:** on a $2.99 plan, Stripe (about 2.9% + $0.30, so roughly 12.9%) plus Google's 10% link-out fee comes to about 23%. Play Billing is 15%. Linking out costs more, not less.

**Safest worldwide setup for a tiny developer:** Play Billing only inside the Android app, everywhere. No Stripe links, no web prices and no "buy on our site" text in the app. Stripe stays on the website only.

### 2. Web buyers signing in on Android
- **Unlocking Pro is allowed.** Google's Payments FAQ says a user can "log in when the app opens and access content paid for somewhere else", and also: "We do not require parity across platforms." Source: https://support.google.com/googleplay/android-developer/answer/10281818. One gap: the FAQ's example is a consumption-only app. Our app will also sell through Play Billing, and I found no explicit wording for that mixed case. The policy restricts *leading users to* other payment methods, not *honoring* purchases. Unlocking Pro from a server-side entitlement is widely done and low risk (medium-high confidence).
- **Showing web prices or "buy on web" text:**
  - Outside the US: no. Even the "Go to our website to upgrade" style wording is allowed only for consumption-only apps, meaning apps that sell nothing in-app. FormPilot sells in-app.
  - US: allowed only through the enrolled external-content-links program, with its fees and native APIs.
  - Prices shown in the app must match the Play price (Policy section 6). Read them from `getDetails()`.
  - Practical rule: when running inside the TWA (detect `'getDigitalGoodsService' in window` or `document.referrer` starting with `android-app://`), hide all Stripe and web-price UI. Show a neutral "Pro active" state for web buyers.

### 3. Play Billing from a TWA (Digital Goods API + Payment Request)
- **Status:** Supported in Chrome 101+ on Android and ChromeOS, and only inside a TWA (https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing). The spec is still a WICG draft dated 2022-03-18, not a W3C standard (https://wicg.github.io/digital-goods/). It works in production but changes slowly.
- **Bubblewrap:** set `features.playBilling.enabled: true` in `twa-manifest.json`, then run `bubblewrap update` and `bubblewrap build`.
  - Play has required Billing Library 8 for new apps and updates since **2026-08-31**.
  - Bubblewrap **v1.25.0+** ships `androidbrowserhelper:billing:1.2.0` (Play Billing Library 8.3.0) and targetSdk 36 (https://github.com/GoogleChromeLabs/bubblewrap/issues/1048 , https://github.com/GoogleChrome/android-browser-helper/issues/605).
  - The latest is v1.28.1 (Dec 2026), which raised minSdk to 24 (https://github.com/GoogleChromeLabs/bubblewrap/releases).
- **Known issues in 2025-2026:**
  - With billing 1.2.0, `listPurchaseHistory()` always returns `[]`.
  - Subscription `getDetails()` is a "lossy conversion" that returns only the first eligible base plan or offer. You cannot list the other plans or offers. Source: migration guide at https://github.com/GoogleChrome/android-browser-helper/blob/main/playbilling/docs/play-billing-library-8-migration.md.
  - Testers of 1.2.0 checked only one-time products. Subscription-offer paths were not reported as tested.
  - One Samsung billing-screen complaint is reported in that issue thread.
  - The Digital Goods API has no idea who the user is, and it cannot list product IDs.
- **Client steps:**
  1. `const s = await window.getDigitalGoodsService('https://play.google.com/billing')` inside try/catch. If it fails, use the web flow.
  2. `await s.getDetails(['pro_monthly','pro_yearly','pro_lifetime'])` returns title, price, type, subscriptionPeriod, freeTrialPeriod and introductoryPrice.
  3. Buy: `new PaymentRequest([{supportedMethods:'https://play.google.com/billing', data:{sku:'pro_yearly'}}], {total:{label:'Total',amount:{currency:'USD',value:'0'}}})`, then `.show()`. The `total` field is required but ignored. You cannot pass a base plan or offer ID.
  4. Send `response.details.purchaseToken` plus the signed-in user ID to the backend. Then call `response.complete('success'|'fail')`. An `AbortError` means the user cancelled.
  5. Acknowledge on the server.
  6. Never `consume()` the lifetime product, because it is non-consumable.
  7. Restore: `s.listPurchases()` returns active subscriptions and unconsumed products. Send each token to the backend to verify.
- **Design tip:** because of the flattening, make monthly and yearly **separate subscription products**, each with one base plan. Skip trials and intro offers at launch, or test them first on the internal track. Whether the auto-picked offer is actually applied at checkout is not documented.
- **Testing:** needs Android 9+, the `chrome://flags#enable-debug-for-store-billing` flag for sideloaded builds, HTTPS, a merchant account, and an app published to a test track.

### 4. Server side (Vercel functions)
- **Verify:**
  - Subscriptions: `purchases.subscriptionsv2.get`.
  - One-time: `purchases.products.get`, or the newer `purchases.productsv2.getproductpurchasev2` (GET `.../purchases/productsv2/tokens/{token}`).
  - Use the token as the primary key. Grant only when the state is PURCHASED, never PENDING. On upgrades, revoke the access granted to the old `linkedPurchaseToken`.
  - Acknowledge with `purchases.subscriptions.acknowledge` or `purchases.products.acknowledge`. **If you do not acknowledge within 3 days, the purchase is auto-refunded.**
  - To reject a bad purchase, use `subscriptionsv2.revoke` with `fullRefund`, or `orders.refund` with revoke.
  - Source: https://developer.android.com/google/play/billing/security
- **Service account (current steps):**
  1. Create or choose a Cloud project.
  2. Enable the Google Play Android Developer API.
  3. Create a service account.
  4. In Play Console, go to **Users and permissions > Invite new users**, enter the service account email, and grant "View financial data, orders, and cancellation survey responses" and "Manage orders and subscriptions".
  - Linking on the API access page is no longer needed. Google says: "You no longer need to link your developer account to a Google Cloud Project" (https://developers.google.com/android-publisher/getting_started).
- **RTDN:**
  1. Create a Pub/Sub topic.
  2. Grant `google-play-developer-notifications@system.gserviceaccount.com` the Pub/Sub Publisher role on it.
  3. Create a **push** subscription to `https://formpilot.metasysltd.com/api/play/rtdn`.
  4. In Play Console, go to **Monetize > Monetization setup > Real-time developer notifications** and enter `projects/{id}/topics/{name}`. Pick "subscriptions and one-time products" and click Send Test Message.
  - Notifications only say that something changed, so always re-fetch the purchase state from the API. Source: https://developer.android.com/google/play/billing/getting-ready
- **Securing the push endpoint:** turn on push authentication with a service account and set an audience. Pub/Sub then sends an OIDC JWT in `Authorization: Bearer`. Check it with `google-auth-library` `verifyIdToken({idToken, audience})`. Also check that `iss` is accounts.google.com, that `email` is the push service account, and that `email_verified` is true. The Pub/Sub service agent needs the Token Creator role on that account (https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions).
- **Trials and intro offers:** set these up as offers on a base plan, for example a 7-day free trial followed by an intro price. Eligibility can be new customers only, upgrades, or developer-determined. The listing must clearly state the trial length, the auto-renewal and how to cancel (https://support.google.com/googleplay/android-developer/answer/12154973).
- **Fees:**
  - US, EEA and UK since 2026-06-30 (AU and JP since 2026-09-30): a 10% service fee on the first $1M of yearly earnings and on all auto-renewing subscriptions, plus a 5% billing fee when Play Billing is used. That is **15% in practice** for both the subscriptions and the $39 lifetime (while under $1M).
  - Rest of world until the new structure rolls out: subscriptions 15%, other sales 15% on the first $1M if you are in the 15% tier, otherwise 30%.
  - Sources: https://support.google.com/googleplay/android-developer/answer/112622 , https://android-developers.googleblog.com/2026/06/play-expanded-billing.html (2026-06-24).
  - One secondary source (Adapty, 2026-06-25) says most other markets follow in September 2027. Unconfirmed.
  - Pakistan supports both developer and merchant (payments profile) registration (https://support.google.com/googleplay/android-developer/answer/9306917).

--- RECOMMENDATION ---
Ship the Android app with Google Play Billing only, in every country, and keep Stripe on the website only.

**What to build**
1. **Build tool:** use Bubblewrap 1.28.x with playBilling enabled (billing 1.2.0, Play Billing Library 8.3.0).
2. **Products:**
   - Two separate subscription products, pro_monthly ($2.99) and pro_yearly ($19.99), each with a single base plan. This avoids the bug where the app only sees the first plan.
   - One non-consumable product, pro_lifetime ($39). Never consume it.
   - No free trials or intro offers at launch, because the TWA code picks the offer automatically and that is not documented.
3. **Inside the TWA:** hide all Stripe buttons, web prices and "buy on our site" text, and show the Play prices from getDetails(). Web buyers who sign in still get Pro from the server.
4. **Backend endpoints on Vercel:**
   - /api/play/verify: links the purchase token to the signed-in user, checks it with subscriptionsv2.get or products.get, grants Pro, then acknowledges well inside the 3-day window.
   - /api/play/rtdn: Pub/Sub push endpoint, protected by OIDC token checks.
5. **Restore:** restore purchases with listPurchases(). Keep your own purchase history on the server, because listPurchaseHistory() now returns nothing.

**What to skip for now**
Skip the US external content links program and the EEA/UK billing choice program. They need custom native Android code that the TWA tools do not provide. They add reporting work and fees (10% since 2026-10-01 in the US). On a $2.99 plan, Stripe's fees plus Google's 10% come to more than Play's 15%. Revisit only if yearly or lifetime sales get large, or if the US injunction terms change.

**Owner tasks**
- Play merchant/payments profile (Pakistan is supported).
- Create the products in Play Console.
- Service account invited with the two financial permissions.
- Pub/Sub topic and push subscription.
- An internal test track with license testers.

--- FACT-CHECK CORRECTIONS ---
* [corrected] The US external content links fee is 10% on subscriptions and on the first $1M, with no 5% billing fee. It requires Play Billing Library 8.2.1+ native APIs (launchExternalLink etc.).
  -> Auto-renewing subscriptions are 10% at every revenue level, not only on the first $1M. Other in-app offers (for example the $39 lifetime) are 10% on the first US$1M of annual earnings. Above that, standard rates are 20% for 'new installs' (first install or update on or after 2026-06-30) and 25% for existing installs. The table on the page flattens badly, so confirm the exact rates in Play Console. The page does not mention a 5% billing fee; the June 2026 Google blog says none applies to external links. App-download links cost a fixed fee per install: apps $2.85, games $3.65. PBL 8.2.1+ and the API names (enableBillingProgram with EXTERNAL_CONTENT_LINK, isBillingProgramAvailableAsync, createBillingProgramReportingDetailsAsync, launchExternalLink) are confirmed. Links must be limited to US users, and you must provide customer support, a dispute process and refunds. The page says Google 'reserves the right to modify or terminate this program'. (https://support.google.com/googleplay/android-developer/answer/16470497 ; https://developer.android.com/google/play/billing/externalcontentlinks/integration (both live Dec 2026))
* [corrected] Play Billing Library 8 has been required for new apps and updates since 2026-08-31. Bubblewrap v1.25.0+ ships androidbrowserhelper billing 1.2.0 (PBL 8.3.0) and targetSdk 36. The latest Bubblewrap is v1.28.1 (Dec 2026, minSdk 24).
  -> Mostly right, but it leaves out a deadline that matters. The 2026-08-31 date is the PBL 7 cutoff (extension to 2026-11-01), so PBL 8+ is now required. PBL 8 has its own cutoff: 2027-08-31 for new apps and updates (extension to 2027-11-01). The current native library is already 9.2.1 (developer.android.com/google/play/billing/getting-ready). androidbrowserhelper billing 1.2.0 uses PBL 8.3.0, so FormPilot's TWA will need another billing bump before Aug 2027, and Google ABH has lagged before (issue #605 was opened a month before the 2026 deadline). The Bubblewrap v1.25.0 fix (billing 1.2.0 with PBL 8.3.0, targetSdk 36) is confirmed by the maintainer in #1048. v1.28.1 (Dec 1, 'Latest') raised the default and minimum minSdk to 24 (#1083). The releases page omits years, so '2026' is inferred, but it is consistent with the footer and issue dates. (https://developer.android.com/google/play/billing/deprecation-faq ; https://github.com/GoogleChromeLabs/bubblewrap/issues/1048 (closed 2026-11-30) ; https://github.com/GoogleChrome/android-browser-helper/issues/605 (closed 2026-12-01) ; https://github.com/GoogleChromeLabs/bubblewrap/releases)
* [corrected] The rest-of-world rollout of the new fee structure is expected around September 2027.
  -> Now confirmed by a primary Google page, not only Adapty: 'Rest of World' is scheduled for 2027-09-30. The same page adds a phase the brief missed: Korea, Turkey and South Africa on 2026-12-31. Google says billing-fee details for markets outside the US/UK/EEA are still to be announced, so the post-rollout rate for rest-of-world is not yet known. (https://support.google.com/googleplay/android-developer/answer/16954621 ('Understanding Google Play's lower service fees', live Dec 2026))
* [corrected] Trials and intro offers: the listing must clearly state the trial length, auto-renewal and how to cancel (answer 12154973).
  -> These disclosure rules come from the Subscriptions policy (9900533), not 12154973, and they apply in the app: 'in-app promotions, splash screens, and subscription plan selection screens', before enrollment, not only in the store listing. The same policy requires 'in your app access to an easy-to-use, online method to cancel the subscription' (for example a link to the Play Subscription Center). The brief's build plan leaves this out. The 12154973 facts (trials of 3 days to 3 years; eligibility types: new customer, upgrade, developer determined) are confirmed. (https://support.google.com/googleplay/android-developer/answer/9900533 (Subscriptions policy) ; https://support.google.com/googleplay/android-developer/answer/12154973)

--- CORRECTED RECOMMENDATION ---
The brief's overall direction holds after fact-checking. Ship the Android app with Google Play Billing only, in every country, and keep Stripe on the website only. Corrections and additions:

1. Build: use Bubblewrap 1.28.x (Dec 2026, minSdk 24, targetSdk 36) with features.playBilling enabled. That gives androidbrowserhelper billing 1.2.0 on Play Billing Library 8.3.0, which meets today's rule (the PBL 7 cutoff was 2026-08-31, extension to 2026-11-01). New deadline: PBL 8 itself stops being accepted for new apps and updates on 2027-08-31 (extension 2027-11-01). Plan a billing-library bump by mid-2027 and watch android-browser-helper for a PBL 9 release (native PBL is already at 9.2.1).

2. Products: pro_monthly ($2.99) and pro_yearly ($19.99) as two separate subscription products, each with one base plan, because getDetails() only returns the first eligible base plan or offer. pro_lifetime ($39) as a one-time non-consumable product; acknowledge it, never consume it. No trials or intro offers at launch. If added later, show trial length, the price after, auto-renewal and how to cancel on the in-app plan screen, not only in the listing (Subscriptions policy 9900533).

3. Inside the TWA: hide all Stripe buttons, web prices and 'buy on our site' text, and show Play prices from getDetails(). Web buyers who sign in still get Pro from the server (consumption-only FAQ, no parity required). Honoring purchases in a mixed app is a reasonable inference, not an explicit rule. Add an in-app 'Manage or cancel subscription' link to the Play Subscription Center; the Subscriptions policy requires an online cancel method in the app, and the brief left this out.

4. Backend on Vercel: /api/play/verify uses purchaseToken as the primary key (never orderId). It checks with subscriptionsv2.get or products.get (or productsv2), grants only on PURCHASED, revokes the old linkedPurchaseToken, and acknowledges right away (auto-refund after 3 days). Reject bad purchases with subscriptionsv2.revoke plus fullRefund, or with orders.refund using revoke=true. /api/play/rtdn is a Pub/Sub push endpoint protected by OIDC checks (signature, aud, iss, email, email_verified). Choose 'all notifications for subscriptions and one-time products' so the lifetime purchase and refunds arrive. Also handle voided purchases.

5. Restore: use listPurchases() and keep your own history on the server, because listPurchaseHistory() always returns []. Test subscriptions on the internal track before launch: the billing 1.2.0 subscription path has no public test reports, and a Samsung billing-screen issue is still open.

6. Skip the US external content links program and the UK/EEA/AU/JP billing choice program for now. Both need native PBL code that the TWA tools do not provide, plus 24-hour or monthly transaction reporting, refunds and dispute handling, and enrollment. In the US, enrollment is the actual condition for linking out, not a free option. Correct fee facts: link-out subscriptions are 10% at every revenue level; one-time sales are 10% on the first $1M, then about 20% (new installs) or 25% (existing installs). On $2.99 linking out costs more than Play (about 23% vs 15%). On yearly and lifetime it is only about 0.5 to 1.5 points cheaper before international card fees, so it is not worth the work at launch.

7. Fees to plan for: 15% (10% service + 5% billing) in US/EEA/UK from 2026-06-30 and AU/JP from 2026-09-30; KR/TR/ZA from 2026-12-31; rest of world (likely including Pakistan and India) from 2027-09-30. Until then, rest of world is 15% on subscriptions, and 15% on the first $1M of other sales only if you are in the 15% tier, otherwise 30%. Check in Play Console that the account is enrolled, or the $39 lifetime may be charged 30% outside the new-fee regions.

Owner tasks (unchanged, plus one): Play payments profile (Pakistan supports both developer and merchant registration, paid in USD or EUR); create the three products; Cloud project with the Play Developer API enabled, service account invited with 'View financial data, orders, and cancellation survey responses' and 'Manage orders and subscriptions'; Pub/Sub topic with google-play-developer-notifications@system.gserviceaccount.com as Publisher, a push subscription with authentication, and the Pub/Sub service agent given Token Creator; internal test track with license testers; confirm 15% service-fee tier enrollment.

Still uncertain: current Indonesia alternative-billing terms; post-2027 billing-fee rates for rest of world (Google says it will announce them 'soon'); whether the getDetails() auto-picked offer is the one applied at checkout; and the exact cells of Google's flattened fee tables, so confirm rates in Play Console.

######## PACKAGING ########
## Packaging FormPilot as a Google Play app (status at 2026-12-12)

All research was read-only. I did not edit any file in the repo and ran no git commands. The Bubblewrap facts come from the npm registry and from reading the published 1.28.1 package source, unpacked in /private/tmp/claude-501/s/930108523869/scratchpad/bw.

### 1. Bubblewrap CLI
- **Version.** The latest is `@bubblewrap/cli` and `@bubblewrap/core` **1.28.1**, published 2026-12-01. The releases before it were 1.28.0 (2026-11-26), 1.27.0 (2026-10-09) and 1.25.0 (2026-07-31).
- **Node.** Needs Node 18 or newer (`engines >=18.0.0`, raised from 14 in 1.27.0). This Mac already has Node v26.
- **JDK and Android SDK.** Any Bubblewrap command first loads `~/.bubblewrap/config.json`, which holds `jdkPath` and `androidSdkPath`. If they are missing, it asks you three things:
  1. Whether to install the JDK. It downloads **Temurin JDK 17.0.11+9** (Apple Silicon or Intel build) into `~/.bubblewrap/jdk`.
  2. Whether to install the Android SDK. It downloads command-line tools `6609375` into `~/.bubblewrap/android_sdk`.
  3. Whether you accept the Android SDK terms. You must answer this one yourself.
- **Build tools.** On the first build it runs `sdkmanager` to install build-tools **36.1.0**, and asks you to accept the licence there too.
- **Java version.** The README says JDK 17 exactly: lower cannot compile, and higher breaks the command-line tools.
- **Generated project.** Uses Android Gradle Plugin 8.9.1, Gradle 8.11.1, `compileSdkVersion 36`, and a hard-coded `targetSdkVersion 36`.
- **twa-manifest.json fields.**
  - Required: `packageId`, `host`, `name`, `startUrl`, `iconUrl` (at least 512 px), `themeColor`, `themeColorDark`, `navigationColor`, `backgroundColor`, `enableNotifications`, `signingKey {path, alias}`, `splashScreenFadeOutDuration`.
  - Optional:
    - `maskableIconUrl`, `monochromeIconUrl`
    - `display`: standalone, fullscreen or fullscreen-sticky
    - `orientation`
    - `fallbackType`: customtabs (default) or webview
    - `shortcuts`: same format as web manifest shortcuts
    - `features.playBilling.enabled`: Bubblewrap refuses this unless `enableNotifications` is true
    - `appVersionCode`, `appVersion` (the version name)
    - `minSdkVersion`: default and minimum is 24 since 1.28.1
    - `fingerprints`, `additionalTrustedOrigins`
  - **There is no `targetSdkVersion` field.** The target is fixed in the template.
- **Running without prompts.** `init` asks questions. But `bubblewrap update --manifest=./twa-manifest.json --skipVersionUpgrade` builds the whole Android project from a hand-written twa-manifest.json with no prompts once the config exists. It also writes `manifest-checksum.txt`, so `build` does not stop to ask.
  - `build` reads `BUBBLEWRAP_KEYSTORE_PASSWORD` and `BUBBLEWRAP_KEY_PASSWORD` from the environment.
  - `update` deletes and rebuilds the generated project, so any hand edits are lost.
  - It also downloads `iconUrl`, so the site must be live first.
  - Avoid `"` and `$` in passwords, because they are passed quoted on the command line.
- **The validator is out of date.** `bubblewrap validate` still asks PageSpeed Insights for the "pwa" score, and that category was removed in Lighthouse 12 (2024). In 1.28.1, `build` no longer runs that check, so ignore `validate` and `--skipPwaValidation`.
- **PWABuilder.** Its Android export runs Bubblewrap behind a web page. It gives you an .aab, an assetlinks.json, and a keystore plus a text file with the key passwords. The key is created on their server, and I could not confirm which Bubblewrap version (and so which targetSdk) it uses today.
- **Which to use.** The Bubblewrap CLI run locally. You control the key, the target is known to be 36, and the build is repeatable. Keep PWABuilder as a backup only.

### 2. Target API level
- Since **31 Aug 2026**, new apps and app updates must target **Android 16 (API 36)**. Extensions ran only to 1 Nov 2026 and are now over. Existing apps must target 35 or higher to stay visible to new users on newer Android.
- Bubblewrap 1.25.0 and later already outputs targetSdk 36, so **no manual change is needed**.
- The next step up to API 37 has not been announced. Going by the yearly pattern it would be around Aug 2027, but that is a guess.
- One side effect of targeting 36: on large screens (600 dp and wider) Android 16 ignores portrait-only locks. FormPilot's layout should cope with landscape on tablets. This is from memory, not checked against a source.

### 3. Digital Asset Links
- **File.** `/.well-known/assetlinks.json` holds an array with `relation: ["delegate_permission/common.handle_all_urls"]` and `target: {namespace: "android_app", package_name, sha256_cert_fingerprints: [...]}`. Chrome's parser is strict, so a single trailing comma breaks it.
- **Which fingerprints to list.**
  - Every SHA-256 shown under the "App signing key" section of Play Console (Release > Setup > App integrity / Play app signing).
  - The upload key's SHA-256, so test builds you install yourself also work.
- **New in 2026.** Play now puts new apps on "quantum-ready hybrid signing", which uses **three keys**: one classical key for Android 16 and lower, plus a new classical key and a post-quantum key for Android 17 and up. Google says to copy all three into `assetlinks.json` if you use App Links. Which one Chrome checks for a TWA on Android 17 is not documented, so list every SHA-256 Play shows.
- **On Vercel.**
  - Put the file at `<repo>/.well-known/assetlinks.json`. `cleanUrls` only affects `.html` files, and `.json` is served as `application/json`.
  - Add an explicit `Content-Type: application/json` header rule for `/.well-known/assetlinks.json` to be safe.
  - Make sure there is no redirect and no Vercel firewall challenge (Attack Challenge Mode has been seen returning 403 on this path).
  - Check with `curl -i https://formpilot.metasysltd.com/.well-known/assetlinks.json`.
- **If verification fails.** The app opens as a Custom Tab with a browser bar at the top. Under the 2020 Chrome 86 quality rules, a failed check at launch was meant to crash the app.

### 4. Quality bar
- The TWA needs **Chrome 72 or newer**.
- Google says TWA content should meet the "add to home screen" (installable) criteria. FormPilot's manifest and service worker already meet them: `sw.js` falls back to the cached app shell when offline.
- Chrome 86 (2020) listed three failures that could crash the app: a failed Digital Asset Links check at launch, no HTTP 200 for an offline request, and a 404 or 5xx page. Whether Chrome still crashes today or only shows a warning toast is **unconfirmed** (Chromium source has a warning-only flag). Treat all three as must-pass.
- **Device without a TWA-capable browser.** The app uses the default browser if it supports TWA, then any browser that does. Otherwise it falls back to `fallbackType`:
  - `customtabs`: shows a URL bar.
  - `webview`: no URL bar, but separate storage and weaker features.
  - Recommendation: keep `customtabs`.
- **Play reviewers.** Apps that are only a wrapper around a website risk the "webview spam / minimum functionality" policy. Make sure the listing and app show real app value, such as offline workouts and logging.

### 5. AdSense inside the TWA
- **Allowed by AdSense.** The AdSense Program policies (last updated 4 Aug 2026) list Chrome Custom Tabs and Trusted Web Activities as supported "web content viewing frames" on Android.
- **AdMob is not needed** (and a pure TWA has no native code to add it to). The existing AdSense banner can stay for free users.
- **On the Play side:**
  - Answer **Yes** to "Contains ads" in Play Console App content. The help page only names SDK ads, so it is unclear whether web-served ads count; declaring Yes is the safe choice.
  - Follow the Play Ads policy.
- **Separate issue, outside this brief.** Selling Pro through Stripe inside a Play-distributed app runs into the Play Payments policy. `features.playBilling` (Digital Goods API) is the TWA route for that.

### 6. Signing
- New apps upload an **.aab**; this has been required for new apps since Aug 2021. Play App Signing is on by default.
- Your Bubblewrap key is the **upload key**. It must be RSA with at least 2048 bits. If you lose it, Play support can reset it.
- Google holds the **app signing key(s)** that sign what users download.
- **Back up** `android.keystore`, its alias (`android`) and its password(s) in a password manager plus one offline copy. Also back up `twa-manifest.json`.
- **Never put the keystore in the FormPilot repo.** Vercel publishes the repo root as a static site, so a keystore there would be downloadable by anyone. Keep the Android project in a separate folder or private repo.
- With the PKCS12 keystore format, the key password equals the store password.

### Commands to build a signed .aab on macOS with no Java or Android installed
```
npm i -g @bubblewrap/cli@1.28.1
bubblewrap doctor        # first run: answer Y (JDK 17), Y (Android SDK); YOU read and accept the SDK terms
mkdir -p ~/formpilot-android && cd ~/formpilot-android
# create twa-manifest.json (template below), with the site already live at formpilot.metasysltd.com
~/.bubblewrap/jdk/jdk-17.0.11+9/Contents/Home/bin/keytool -genkeypair -v -keystore ./android.keystore -alias android -keyalg RSA -keysize 4096 -validity 10000 -storetype PKCS12
bubblewrap update --manifest=./twa-manifest.json --skipVersionUpgrade
read -s "BUBBLEWRAP_KEYSTORE_PASSWORD?Keystore password: "; echo; export BUBBLEWRAP_KEYSTORE_PASSWORD; export BUBBLEWRAP_KEY_PASSWORD="$BUBBLEWRAP_KEYSTORE_PASSWORD"
bubblewrap build --manifest=./twa-manifest.json   # accept build-tools licence on first run
# outputs: ./app-release-bundle.aab (upload to Play) and ./app-release-signed.apk (sideload test)
bubblewrap fingerprint add <UPLOAD_KEY_SHA256> --name upload        # SHA-256 from: keytool -list -v -keystore android.keystore -alias android
bubblewrap fingerprint add <EACH_PLAY_SIGNING_SHA256> --name play   # repeat for every key Play Console shows
bubblewrap fingerprint generateAssetLinks --output=assetlinks.json  # copy into <repo>/.well-known/ and deploy
```
twa-manifest.json template, with values taken from the repo's manifest.webmanifest. The `packageId` is a suggestion and can never change after the first upload:
```
{"packageId":"com.metasysltd.formpilot","host":"formpilot.metasysltd.com","name":"FormPilot: Personal Trainer","launcherName":"FormPilot","startUrl":"/","display":"standalone","orientation":"portrait","themeColor":"#0b0f17","themeColorDark":"#0b0f17","navigationColor":"#0b0f17","navigationColorDark":"#0b0f17","backgroundColor":"#0b0f17","iconUrl":"https://formpilot.metasysltd.com/icons/icon-512.png","maskableIconUrl":"https://formpilot.metasysltd.com/icons/icon-512-maskable.png","enableNotifications":false,"fallbackType":"customtabs","splashScreenFadeOutDuration":300,"signingKey":{"path":"./android.keystore","alias":"android"},"appVersionCode":1,"appVersion":"1.0.0","minSdkVersion":24,"features":{},"fingerprints":[]}
```
For each new release, raise `appVersionCode` by 1 (or drop `--skipVersionUpgrade` from `update`), then run `bubblewrap build` again.

### Sources
- npm registry: https://registry.npmjs.org/@bubblewrap/cli (checked 2026-12-12)
- Bubblewrap releases: https://github.com/GoogleChromeLabs/bubblewrap/releases
- Bubblewrap CLI README: https://github.com/GoogleChromeLabs/bubblewrap/blob/main/packages/cli/README.md
- Target SDK requirements: https://developer.android.com/google/play/requirements/target-sdk and https://support.google.com/googleplay/android-developer/answer/11926878
- TWA concepts and signing: https://developer.chrome.com/docs/android/trusted-web-activity/android-for-web-devs
- TWA quick start: https://developer.chrome.com/docs/android/trusted-web-activity/quick-start
- TWA overview: https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities
- Chrome 86 quality criteria: https://developer.chrome.com/docs/android/trusted-web-activity/whats-new.md.txt and https://blog.chromium.org/2020/06/changes-to-quality-criteria-for-pwas.html
- Lighthouse PWA category removed: https://developer.chrome.com/blog/update-install-criteria
- AdSense Program policies: https://support.google.com/adsense/answer/48182
- Play "Contains ads": https://support.google.com/googleplay/android-developer/answer/9859455
- Play App Signing: https://support.google.com/googleplay/android-developer/answer/9842756
- App bundle requirement: https://android-developers.googleblog.com/2021/06/the-future-of-android-app-bundles-is.html
- PWABuilder Android docs: https://raw.githubusercontent.com/pwa-builder/pwabuilder/main/docs/builder/android.md
- Vercel firewall on .well-known: https://community.vercel.com/t/well-known-should-be-exempt-from-attack-challenge-mode/45602
- Webview spam policy: https://android-developers.googleblog.com/2020/10/developer-tips-and-guides-common-policy.html

--- RECOMMENDATION ---
Use the Bubblewrap CLI 1.28.1 on this Mac, in a separate folder outside the FormPilot repo (for example ~/formpilot-android), driven by a hand-written twa-manifest.json and `bubblewrap update` then `bubblewrap build`. It already targets API 36, so it meets the current Play rule with no manual change. Create the upload key yourself with keytool (RSA 4096, PKCS12) and back it up along with its password. Upload the .aab and let Play App Signing hold the release keys. Then put every SHA-256 shown under App signing in Play Console, plus the upload key's SHA-256, into /.well-known/assetlinks.json in the FormPilot repo. Deploy it on Vercel with an explicit application/json header, and check it with curl (HTTP 200, no redirect, no firewall challenge). Keep fallbackType "customtabs". Keep the AdSense banner, since AdSense allows Trusted Web Activities, and declare "Contains ads" in Play Console. Keep PWABuilder only as a backup. Separately, settle the Stripe versus Play Billing question before submitting: it is the bigger policy risk, and features.playBilling is the TWA route for it.

--- FACT-CHECK CORRECTIONS ---
* [corrected] Latest Bubblewrap is @bubblewrap/cli 1.28.1 (2026-12-01) and it needs Node 18 or newer. Earlier releases were 1.28.0 (2026-11-26), 1.27.0 (2026-10-09) and 1.25.0 (2026-07-31).
  -> 1.28.1 as latest, its date and engines node >=18.0.0 are all confirmed (npm dist-tag latest = 1.28.1, published 2026-12-01T14:30Z). Small fix: the list of earlier releases leaves out 1.26.0, published to npm on 2026-10-08. The Node 14 to 18 bump happened in 1.27.0, as the brief says. (https://registry.npmjs.org/@bubblewrap/cli (queried 2026-12-12); https://github.com/GoogleChromeLabs/bubblewrap/releases (checked 2026-12-12))
* [corrected] Targeting API 36 means Android 16 ignores portrait-only locks on large screens (600 dp and wider). This was from memory and not checked.
  -> Now verified, with a nuance. For apps targeting API 36 on displays with smallest width >= 600dp, Android 16 ignores orientation, aspect-ratio and resizability limits (portrait, landscape and similar values), with games exempt. At API 36 a developer opt-out still exists: the android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY manifest property. Google planned to remove that opt-out at API 37. The Bubblewrap template does not set the opt-out, so FormPilot's 'orientation: portrait' will be ignored on tablets and the web layout must handle landscape. (https://android-developers.googleblog.com/2025/01/orientation-and-resizability-changes-in-android-16.html ; https://developer.android.com/develop/adaptive-apps/guides/app-orientation-aspect-ratio-resizability)
* [corrected] `bubblewrap update --manifest=... --skipVersionUpgrade` builds the project from a hand-written twa-manifest.json with no prompts and writes manifest-checksum.txt. `build` reads BUBBLEWRAP_KEYSTORE_PASSWORD and BUBBLEWRAP_KEY_PASSWORD. Avoid " and $ in passwords.
  -> Mostly confirmed (update.js/shared.js updateProject, build.js lines 89-90, manifest-checksum.txt handling). Fixes: (1) update refuses to continue (returns false) if features.playBilling.enabled is true while enableNotifications is false. (2) update fails if iconUrl cannot be fetched and validated. (3) On passwords, build.js wraps them as "${password}" with no escaping when it calls apksigner and jarsigner, so avoid backtick and backslash too, not just " and $. Keytool calls do escape these, but build does not. Safest is letters and digits only, at least 6 characters (the interactive prompt requires 6). (@bubblewrap/cli 1.28.1 dist/lib/cmds/shared.js, build.js, core dist/lib/util.js escapeDoubleQuotedShellString, core dist/lib/androidSdk/AndroidSdkTools.js)
* [corrected] Declare 'Contains ads' as Yes. The help page only names SDK ads, so it is unclear whether web-served ads count.
  -> The recommendation (Yes) is right, but the reasoning is wrong. The page does not limit ads to SDKs. It says ads include 'ads delivered through third-party ad SDKs, display ads, native ads, or banner ads', and it also covers house ads. FormPilot's AdSense banner is a display/banner ad shown inside the app, so 'Contains ads: Yes' is clearly required, not just the cautious choice. (https://support.google.com/googleplay/android-developer/answer/9859455 (fetched 2026-12-12))
* [unverified] Whether Chrome still crashes the app for the 2020 quality failures (failed asset links, offline non-200, 404/5xx) or only shows a toast is unconfirmed.
  -> Still unverified. Chrome's 'What's new for Web In Play' page, dated December 2, 2020, still lists all three as crash triggers and has no later note about postponing, a toast, or a rollback. No primary source from 2021-2026 says it changed. Treat all three as must-pass, as the brief does. (https://developer.chrome.com/docs/android/trusted-web-activity/whats-new.md.txt (only date on page: 2020-12-02); https://goo.gle/twa-quality-criteria-update)
* [unverified] PWABuilder's Android export runs Bubblewrap and returns an .aab, assetlinks.json and a server-generated keystore with passwords. Its Bubblewrap version and targetSdk are unverified.
  -> Still unverified. PWABuilder issue #6160 (opened 2026-07-21) asked to raise the template target from 35 to 36. It was closed on 2026-07-22 as a duplicate of #6159, with no comment saying the change shipped. Check the targetSdk of any PWABuilder-made .aab before uploading. This supports keeping it as backup only. (https://github.com/pwa-builder/pwabuilder/issues/6160 (fetched 2026-12-12))
* [corrected] (Missing from brief) Launch gating for a new personal Play developer account.
  -> The brief leaves out a launch blocker. Personal developer accounts created after Nov 13, 2023 must run a closed test with at least 12 testers opted in continuously for at least 14 days before they can apply for production access. If the MetaSys account is an organization account this does not apply. Check which kind of account it is. (https://support.google.com/googleplay/android-developer/answer/14151465)
* [corrected] (Context for brief section 5) Stripe inside a Play app conflicts with the Play Payments policy, and features.playBilling is the TWA route.
  -> Partly out of date. In the US only, after the Epic v. Google injunction (upheld by the Ninth Circuit 2025-09-12, order runs to 2027-11-01), Google offers opt-in alternative billing and external content links programs. Alternative billing is listed at 10% for auto-renewing subscriptions and 25% for other digital items, and enrolled developers must report transactions. Sources disagree on the start date (Oct 29 vs Dec 9, 2025). Outside the US, Play Billing is still required for digital subscriptions sold in the app. This is region-dependent and should be confirmed by whoever does the payments research. (https://support.google.com/googleplay/android-developer/answer/15582165 ; https://support.google.com/googleplay/android-developer/answer/16497028)

--- CORRECTED RECOMMENDATION ---
The brief's packaging plan holds up. Keep it, with these changes:
- Run Bubblewrap CLI 1.28.1 on this Mac, in a folder outside the FormPilot repo such as ~/formpilot-android.
  - It outputs compileSdk and targetSdk 36, minSdk 24, AGP 8.9.1 and Gradle 8.11.1, which meets the current Play rule (API 36 since 31 Aug 2026; extensions ended 1 Nov 2026).
  - First run: let it install Temurin JDK 17.0.11+9 and command-line tools 6609375. The owner must accept the SDK and build-tools licences personally.
  - Build the project with `bubblewrap update --manifest=./twa-manifest.json --skipVersionUpgrade`, then `bubblewrap build`, passing BUBBLEWRAP_KEYSTORE_PASSWORD and BUBBLEWRAP_KEY_PASSWORD.
  - Use a password of letters and digits only. `build` wraps it in double quotes with no escaping, so $, ", backtick and backslash can all break it.
  - The site and icon URLs must be live before `update`, because it downloads and checks iconUrl.
- Signing:
  - Create the upload key yourself with keytool (RSA 4096, PKCS12). Back up the keystore, alias, password and twa-manifest.json in a password manager plus one offline copy.
  - Never put any of this in the FormPilot repo. There is no .vercelignore and vercel.json only hides a few folders, so anything new at the root would be downloadable.
  - Upload the .aab. Play will put the app on quantum-ready hybrid signing (three Google-generated keys).
- Asset links:
  - Put every SHA-256 that Play Console App integrity shows, plus the upload key's SHA-256, into <repo>/.well-known/assetlinks.json.
  - Serve it with an explicit application/json header and check it with curl (200, no redirect).
  - Keep watching for Vercel Attack Challenge Mode returning 403 there. That is a single community report from July 2026, not documented behaviour, but it would drop the app into URL-bar Custom Tab mode.
- Quality bar: treat the three Chrome 86 failures as must-pass. There is no newer primary source saying the crash behaviour was relaxed. Keep fallbackType "customtabs".
- Large screens: targeting API 36 means Android 16 ignores the portrait lock on screens 600 dp and wider. Either make the web layout work in landscape on tablets, or add the PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY opt-out by hand. That opt-out is temporary (planned removal at API 37), and `bubblewrap update` wipes hand edits.
- Ads:
  - Keep the AdSense banner. AdSense policies (updated 2026-08-04) allow ads in TWAs and Custom Tabs.
  - Declare "Contains ads: Yes". The Play page covers display and banner ads, not only SDK ads, so this is required, not optional.
- Before submitting:
  - Check whether the Play developer account is personal and was created after 13 Nov 2023. If so, a 12-tester, 14-day closed test is needed before production access.
  - Settle payments. Outside the US, Pro sold in the app needs Play Billing (features.playBilling, which also needs enableNotifications: true). In the US, Google's opt-in alternative billing and external-links programs are an option, with service fees. If you go with Play Billing, also change the `payment=()` entry in vercel.json's Permissions-Policy header, because it turns off the Payment Request API that TWA Play Billing uses.
- PWABuilder: keep it as backup only, and check the targetSdk of any .aab it makes. A July 2026 request to move it to API 36 was closed without confirmation that the change shipped.

######## LISTING ########
## FormPilot on Google Play: account, listing and policy forms (checked 2026-12-12)

I could not reach the Play Console itself. Every answer below comes from Google's public help pages, fetched today. Most of those pages carry no "last updated" date, so "current" means "live on 2026-12-12".

### 1. Developer account

| Item | Answer for FormPilot | Source |
|---|---|---|
| Personal vs organization | **Organization account under the MetaSys legal entity.** Two reasons. First, it avoids the closed-testing gate that personal accounts face. Second, the store listing then shows a company as the seller of a paid health-adjacent app. Google says developers of "Health apps, such as Medical apps and Human Subjects Research apps" must register as an organization. A fitness tracker is not named in that list, so for FormPilot an organization account is a choice, not a requirement (medium confidence). | support.google.com/googleplay/android-developer/answer/10788890 ; /answer/13628312 |
| Testing gate | Personal accounts created after 13 Nov 2023 need a closed test with **at least 12 testers, opted in continuously for 14 days**. Only then can they "Apply for production", and that review takes up to about 7 days. An open test does not count. Production and pre-registration stay locked until approved. The help page only mentions personal accounts, so I infer organization accounts are exempt. | support.google.com/googleplay/android-developer/answer/14151465 |
| D-U-N-S | Required for organization accounts. It is free from Dun & Bradstreet and can take up to 30 days, so **start this now**. The legal name and address must exactly match the D&B record. You also need an organization website and a verified developer phone number. | /answer/13628312 |
| Identity verification | Both account types: a Google payments profile with your legal name and address, plus one-time-code checks on email and phone. One-time registration fee: the page does not state the amount (widely reported as US$25, not confirmed). | /answer/13628312 |
| EU trader status | Selling Pro makes you a "trader" in the EEA and UK. Your address and phone number will be shown publicly on the listing. | /answer/13628312 |
| Android developer verification (sideloading) | **Nothing extra for Play-only apps.** Google says Play developers who completed Play Console verification are "automatically registered". It is enforced in Brazil, Indonesia, Singapore and Thailand since 30 Sep 2026, and goes global in 2027. If you ever give out the APK outside Play, register that signing key in Play Console. | developer.android.com/developer-verification/guides |

### 2. Store listing assets and rules

- **App name:** 30 characters max. No "Free", "No Ads", "Best", "#1", emojis or pricing. Example: "FormPilot: Gym Trainer" (22 characters). (/answer/13393723)
- **Short description:** 80 characters. **Full description:** 4,000 characters. (/answer/13393723, /answer/9866151)
- **Icon:** 512x512 px, 32-bit PNG with transparency, 1 MB max. (/answer/9866151)
- **Feature graphic:** 1024x500 px, JPEG or 24-bit PNG with no transparency. Keep key elements in the centre. (/answer/9866151)
- **Phone screenshots:**
  - 2 to 8 images, PNG or JPEG, 8 MB max each.
  - Each side 320 to 3,840 px, and the long side at most 2.3x the short side.
  - To be eligible for promotion: at least 4 shots of at least 1080x1920 (9:16).
  - No hands or device frames, clean status bar, real app screens first.
  - Alt text: 140 characters max.
  - Source: /answer/9866151
- **Tablets and Chromebooks:** Optional for listing. If you add them: at least 4 shots, 1,080 to 7,680 px, 16:9 or 9:16. Recommended, because the app installs on tablets anyway. (/answer/9866151)
- **Promo video:** Optional. A single YouTube URL, public or unlisted, embeddable, monetization off, not age-restricted. Show the app within the first 10 seconds. (/answer/9866151)
- **Metadata rules:**
  - No keyword stuffing.
  - No anonymous or unattributed testimonials.
  - No "best", "#1", award or ranking claims, and no comparisons with other apps.
  - **No price or promo text** anywhere in the title, descriptions, icon or images. So do not put "$2.99/mo" or "Founders lifetime $39" in the listing.
  - Source: /answer/13393723

### 3. App content declarations (Policy > App content)

**Privacy policy**
- Required for every app, both on the store listing and inside the app.
- It must be a public HTTPS web page: no login, no geoblocking, no PDF, not editable.
- It must be specific to FormPilot.
- Source: /answer/9859455

**Ads: YES**
- Free users see an AdSense banner. Google defines ads by format (banner or display), so declare Yes even though it is web AdSense inside a TWA. Google does not say whether ads inside a TWA count; Yes is the safe answer.
- Ads must not be more mature than the app's rating.
- Source: /answer/9859455, /answer/9898843

**App access (sign-in details for reviewers)**
- Must be provided. Google's reviewers **cannot receive your email codes**.
- Give them a reviewer account that has a fixed code or a password path. Otherwise expect rejection.
- Source: /answer/9859455

**Content rating (IARC)**
- Category: utility / productivity / other.
- Answer **No** to violence, sexual content, bad language, controlled substances and gambling.
- Users interact with each other: **No** (the AI coach is not user-to-user).
- Shares location: **No**. Unrestricted internet: **No**, as long as the TWA stays on your own domain.
- **Digital purchases: Yes.**
- If the form asks about AI or generated content, answer Yes. I could not confirm whether such a question exists.
- Expected result: IARC 3+, PEGI 3, ESRB Everyone, with an "In-app purchases" label.
- Re-submit the questionnaire whenever you add features. An app with no rating gets removed.
- Source: /answer/9898843, /answer/188189 (the rating outcome is my inference)

**Target audience: 18 and over only**
- If you include 13-15 or 16-17, Google says those ages "may include children" in some places. That brings Families policy rules on ads and data, which do not sit well with a health-data app that has an AI chatbot and AdSense.
- Optionally turn on **Restrict Minor Access**: Google then blocks accounts it believes belong to minors.
- Keep the listing art adult. Cartoon or youthful styling can get the app treated as appealing to children.
- Separately, Texas SB 2420 (in force) brings app-store age checks and the Play Age Signals API. With 18+ only and minors blocked, the exposure is small. Utah and Louisiana dates conflict across sources and may slip to 2027.
- Source: /answer/9867159, /answer/16569691

**Health apps declaration: tick "Activity and Fitness"**
- Google's definition covers logging workouts plus "body composition and weight".
- Do **not** tick "Diseases and Conditions Management" or "Physical Therapy and Rehabilitation". Injury and limit notes that only adjust workouts are not condition management. If you ever sell rehab programmes, revisit this.
- Add "Nutrition and Weight Management" only if FormPilot has diet or weight-loss goal features.
- Do not tick "Medical Device".
- Source: /answer/14738291 (the form must be completed for closed, open and production tracks)

**Medical disclaimer (Health Content and Services policy)**
- The **store description** must say the app is "not a medical device and does not diagnose, treat, cure, or prevent any medical condition".
- Also remind users to consult a healthcare professional. Put the same text in the app, for example on onboarding and next to the injuries screen and the AI coach.
- No misleading health claims.
- Source: /answer/16679511

**Financial features: "My app doesn't provide any financial features"**
- Selling Pro does not count as a financial feature, but the form is still mandatory.
- Source: /answer/13849271

**Government apps, news, COVID / contact tracing: No / not applicable.**

**Data safety (suggested answers)**
- *Collected* means anything that leaves the device. *Shared* means sent to a third party that is not acting only on your behalf. Source: /answer/10787469
- **Personal info:**
  - Email address: collected, required. Purposes: account management, app functionality.
  - User IDs: collected, required.
- **Health and fitness:**
  - Health info (injuries, limits, body weight): collected, optional. Purposes: app functionality, personalization.
  - Fitness info (workouts): collected. Same purposes.
- **Financial info:** Purchase history: collected (Stripe or Play). Do not declare card details if Stripe's hosted page captures them.
- **App activity:**
  - Other user-generated content (AI coach messages, notes): collected.
  - App interactions: only if you run analytics.
- **Device or other IDs (and possibly approximate location):** declare as shared for Advertising, because AdSense uses identifiers and IP-based location. This is uncertain for web ads inside a TWA; declaring it is the safe side.
- **AI provider (DeepSeek):**
  - **Declare the health, fitness and chat data sent to DeepSeek as "Shared".**
  - Why: DeepSeek's privacy policy (updated 10 Feb 2026) stores data in China and lists "train and improve our technology" as a purpose. Its Open Platform terms (effective 29 Apr 2026) do not promise that API data stays out of training, and there is no data-processing agreement.
  - So you cannot honestly claim DeepSeek is a service provider acting only on your behalf. Sending the minimum data (strip email and name) reduces the risk.
- **Encrypted in transit: Yes.** Only if every call is HTTPS, including Stripe, AdSense and DeepSeek.
- **Deletion: Yes**, with the web link (see account deletion below).
- **Sold: No.**

**Account deletion (required because users create accounts)**
- In the app: a prominent "Delete account" option in Settings, or a link to the web page.
- A public web page, for example /delete-account, that:
  - names "FormPilot" or the developer name exactly as on the listing;
  - works without the app or a reinstall;
  - explains how to cancel the Pro subscription first.
- Delete data held by service providers too: ask Stripe, and DeepSeek if possible.
- State in the privacy policy what you keep and why, such as payment records for tax.
- Put the URL in the Data safety form. Wrong answers here block updates.
- Source: /answer/13327111

**AI-Generated Content policy**
- An AI coach chat is in scope.
- **Required:** an in-app way to report or flag offensive AI replies without leaving the app.
- Use those reports to improve your filtering.
- Block outputs that encourage dangerous activity or self-harm. Example: refuse to push training through a declared injury, and steer users to a professional.
- Keep a record of your safety testing (run it in closed testing). Google may ask to see it.
- Separately, DeepSeek's terms (s.8.1) require you to label outputs as AI-generated and possibly wrong.
- Source: /answer/13985936, /answer/14094294, android-developers.googleblog.com/2024/06/enabling-safe-ai-experiences.html, cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html

### 4. Privacy policy content for Play
The privacy policy must:
- be a public HTTPS page, linked both on the listing and inside the app (the general rule under item 3);
- describe what you collect, why, and who it goes to, by type of recipient: hosting (Vercel), Stripe, Google AdSense, DeepSeek (China, may use data for training);
- describe health and sensitive data handling, using the same wording as your in-app disclosures (Health apps policy);
- cover retention and deletion, with an anchor link to the deletion section;
- cover security (HTTPS) and give a contact.

DeepSeek's terms (s.3.3, s.5.5) also make **you** the data controller. You must tell users how their data is processed and get a legal basis (consent) before sending data to DeepSeek. A one-time consent screen before the first AI chat covers this.

Sources: /answer/9859455, /answer/16679511, /answer/13996367, DeepSeek privacy policy at cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html

### Out of scope, but it can block launch
Google Play Payments policy: selling Pro through Stripe inside the Play app.
- **US users:** allowed since 29 Oct 2025, but only if you enrol in Google's alternative billing or external content links programme. Service fees apply from 1 Oct 2026 (amounts not on the page).
- **Outside the US:** the US page does not cover other countries. Assume Play Billing is required for digital subscriptions; Bubblewrap supports it through the Digital Goods API.
- Source: support.google.com/googleplay/android-developer/answer/15582165 (latest notice dated 21 Oct 2026)

All "/answer/NNN" paths are under https://support.google.com/googleplay/android-developer/

--- RECOMMENDATION ---
Owner actions to start now, in this order:
1. Apply for a D-U-N-S number for the MetaSys company (free, up to 30 days). Then open an Organization Play developer account with the exact D&B name and address. This avoids the 12-tester, 14-day gate (inferred).
2. Before submission, confirm FormPilot has:
   - a privacy policy page;
   - a /delete-account page with an in-app Delete account option;
   - an AI consent screen and an in-app "report this reply" button on the AI coach;
   - the "not a medical device..." disclaimer in the store description and in the app;
   - a reviewer login that does not need an emailed code.
3. In App content, answer:
   - Ads: Yes.
   - Target audience: 18+ only, with Restrict Minor Access on.
   - Health: Activity and Fitness.
   - Financial features: none.
   - Content rating: everything No except digital purchases.
   - Data safety: email, user ID, health info, fitness info, purchase history, user-generated content. Mark DeepSeek data and AdSense identifiers as Shared. Encrypted in transit: Yes. Deletion URL provided.
4. Settle billing before building. Outside the US, selling Pro through Stripe inside the Play app is likely not allowed, so plan Play Billing via the Digital Goods API, or enrol in the US alternative billing programme for US-only Stripe.
5. Keep the listing free of prices and of "best" or "#1" claims.

--- FACT-CHECK CORRECTIONS ---
* [corrected] DeepSeek stores data in the PRC, lists training as a purpose, Open Platform terms (effective 29 Apr 2026) are silent on training on API data and make the developer the controller; so declare DeepSeek transfers as 'Shared'.
  -> The facts are right, but the reasoning needs a fix. The privacy policy (PRC storage, 'train and improve our technology') states that end users of apps built on the API 'are not covered by this privacy policy'. So that training purpose does not clearly apply to FormPilot users' data. Terms s.3.3 describes your 'delegation of personal information processing to us', which reads like a processor role. Even so, no clause limits DeepSeek's own use of inputs, the terms say nothing about data location, PRC law governs (s.10), and there is no DPA. You therefore cannot show it acts 'only on your instructions'. Declaring 'Shared' is still the safer answer, but because DeepSeek's role is unclear, not because its consumer policy shows training on API data. Confirmed: s.3.3 (tell end users, get consent or another legal basis, handle rights requests), s.5.5 (you are the controller) and s.8.1 (label outputs as AI-generated and as possibly containing errors). (https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html (Last Update 10 Feb 2026); https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html (released 22 Apr 2026, effective 29 Apr 2026))
* [corrected] Target audience 18+ only avoids Families triggers since 13-15 and 16-17 'may include children'; Restrict Minor Access blocks minors; Texas law in force; Utah and Louisiana uncertain.
  -> Google target audience and Restrict Minor Access: confirmed. Restrict Minor Access needs 18+ as the only age group plus a checkbox on the same screen. Texas SB 2420 is enforceable only because the Fifth Circuit stayed the Dec 23, 2025 district court injunction on June 4, 2026. The appeal was argued Aug 4, 2026 and may still be pending, so treat 'in force' as provisional. Utah (amended by HB 498) now takes effect in 2027 (May 6 or 7, sources differ). Louisiana was delayed to July 1, 2027 by HB 977, signed May 15, 2026. These are secondary sources, not primary statute pages. (https://support.google.com/googleplay/android-developer/answer/9867159 (live 2026-12-12); /answer/16569691 (live, Play Age Signals API in beta, no state dates shown); texasdatalaw.com/tracker/sb-2420; jdsupra.com 'Louisiana Delays App Store Accountability Effective Date to July 2027'; onlinesafety.orrick.com/utah)
* [unverified] Expected IARC result Everyone / PEGI 3 / IARC 3+ with in-app purchases notice; unsure whether there is a generative-AI question.
  -> Confirmed: apps without a content rating are removed, ads must not be 'significantly more mature' than the app, misrepresentation can lead to removal, and you must re-submit when changes affect your answers. Not on any Google page I could reach: the questionnaire's list of interactive elements, the expected rating, and whether a generative-AI question exists. Check this in Play Console. A free-text AI chat could change some answers. (https://support.google.com/googleplay/android-developer/answer/188189 and /answer/9898843 (live 2026-12-12))
* [corrected] US: since 29 Oct 2025 apps may use non-Play billing or link out if enrolled in alternative billing or external content links; fees from 1 Oct 2026; outside the US, Play Billing assumed required.
  -> US: from 29 Oct 2025 Google complied with the injunction. The enrolment programs (alternative billing, external content links) launched 9 Dec 2025. Reporting and service fees start 1 Oct 2026. External content links developers have until 1 Feb 2027 to report downloads and pay. A 4 Mar 2026 Epic settlement may still change these terms. Outside the US, the 'Play Billing required everywhere' assumption is wrong. An opt-in 'billing choice program' (alternative billing in the app and/or external web links) has been live in the UK and EEA since 30 Jun 2026 and in Australia and Japan since 30 Sep 2026. The EEA also keeps user choice billing and its existing programs, and user choice billing covers over 35 countries. Fees from those dates: 10% for auto-renewing subscriptions and the first US$1M in yearly earnings for both alternative billing and web links. Higher rates (20 to 25%) apply to other transactions. Other markets still need Play Billing for digital goods. (https://support.google.com/googleplay/android-developer/answer/15582165 (latest notice 21 Oct 2026); https://support.google.com/googleplay/android-developer/answer/17161464 (live 2026-12-12); /answer/13821247)
* [corrected] EU trader status: selling Pro makes you a trader in the EEA and UK; address and phone shown publicly.
  -> New accounts must declare trader or non-trader status right at account creation. Existing accounts must do so by 1 Feb 2027. From 1 Mar 2027, trader contact details, including the D-U-N-S number in 'App support' and a Terms of Service link if you add one, show worldwide, not only in the EEA and UK. In the EEA and UK the trader name also replaces 'Google' in 'Offered by'. Traders confirm status per app in App content. (https://support.google.com/googleplay/android-developer/answer/17594752 (live 2026-12-12))

--- CORRECTED RECOMMENDATION ---
Owner steps, in order:
1. Start the D-U-N-S request for the MetaSys legal entity today. It is free and can take up to 30 days. Then open an Organization Play developer account (US$25 one-time fee) using the exact D&B name and address. Have ready: a verified organization website (Google Search Console), a contact phone and a developer phone (both OTP-verified), and an official company phone. On creation, declare trader status. From 1 Mar 2027 your contact details and D-U-N-S number show worldwide. Google says the 12-tester, 14-day closed-test gate is personal-account-only (/answer/6112435). Still run a closed test, because it is where you record your AI safety testing.
2. Before submitting, the app and site must have:
   - a public HTTPS privacy policy linked inside the app, naming Vercel, Stripe, Google AdSense and DeepSeek, saying that DeepSeek is subject to PRC law and its data use is unclear, and covering retention, deletion and contact details;
   - an in-app Delete account option plus a public /delete-account page that explains cancelling Pro first and offers a support route;
   - a consent screen before the first AI chat, a label on every AI reply saying it is AI-generated and may contain errors, and an in-app 'report this reply' button;
   - the 'not a medical device and does not diagnose, treat, cure, or prevent any medical condition' line in the store description, plus a 'consult a healthcare professional' reminder in the app;
   - a reviewer demo account with a fixed code, explained under App access > 'Any other instructions'.
3. App content answers:
   - Ads: Yes. AdSense officially supports TWAs.
   - Target audience: 18+ only, with Restrict Minor Access on.
   - Health: Activity and Fitness only. Re-check if any rehab content is added.
   - Financial features: 'My app doesn't provide any financial features'.
   - Content rating: answer honestly in Play Console. Do not assume the result or whether an AI question exists.
   - Data safety: declare email, user IDs, health info (injuries), fitness info (workouts, weight), purchase history, user-generated content (AI chats), and device or other IDs for advertising. Mark DeepSeek and AdSense as Shared. DeepSeek is Shared because it has no DPA and its role is unclear, not because its consumer privacy policy shows training on API data. Encrypted in transit: Yes. Add the deletion URL.
4. Decide billing before building. US: Stripe is possible only through alternative billing or external content links enrolment, with service fees from 1 Oct 2026. UK and EEA (since 30 Jun 2026) and Australia and Japan (since 30 Sep 2026): the opt-in billing choice program allows alternative billing or web links, at about 10% on auto-renewing subscriptions. Everywhere else, use Play Billing through Bubblewrap's Digital Goods API. The simplest single setup is Play Billing everywhere. The $39 founders lifetime is a one-time purchase, so it pays the higher 20 to 25% rate under the alternative programs.
5. Keep the listing free of prices, 'Free', 'No Ads', 'best', '#1', 'Popular', comparisons and anonymous testimonials.
6. Re-check before launch: the status of the Texas SB 2420 appeal (currently enforceable under a Fifth Circuit stay), and Utah and Louisiana, both now 2027.

######## DEEPSEEK ########
## DeepSeek API for a small, cost-capped AI coach (checked 2026-12-12)

### 1. Models and API mechanics
- **Current models.** The official API now offers only two models. **`deepseek-flash`** runs DeepSeek-V4.1-Flash-1017. **`deepseek-v4-pro`** runs DeepSeek-V4-Pro-0813. Both have a 1M-token context and allow up to 384K output tokens. Both support JSON output, tool calls, streaming, the OpenAI Chat Completions format, the Responses API and an Anthropic-compatible API. Flash also handles images. Source: https://api-docs.deepseek.com/quick_start/pricing (live page, read 2026-12-12).
- **Retired names.** `deepseek-chat` and `deepseek-reasoner` were scheduled to switch off on 2026-07-24 (changelog entry 2026-04-24). The current docs no longer list them, so do not use them. `deepseek-v4-flash` still works but quietly routes to V4.1 Flash. Source: https://api-docs.deepseek.com/updates.
- **Pro was not retired.** One news site said V4-Pro was retired. DeepSeek's own pricing page and changelog still list it, so treat that report as wrong.
- **Which model to use.** Use `deepseek-flash` for both short coaching replies and JSON extraction. Pro costs about 4x more, and nothing here needs it.
- **Base URL and sign-in header.** The OpenAI-format base URL is `https://api.deepseek.com` (the Anthropic format uses `/anthropic`). The key goes in the header `Authorization: Bearer <key>`. Source: https://api-docs.deepseek.com/.
- **Thinking mode is ON by default (important).** Unless you turn it off, every call does hidden reasoning at "high" effort, and that reasoning makes replies slower and costlier.
  - Turn it off with `"thinking": {"type": "disabled"}`. With the OpenAI SDK, put it inside `extra_body`. `reasoning_effort: "none"` also works.
  - While thinking is on, `temperature` is ignored, and `tool_choice: required` returns an error.
  - Source: https://api-docs.deepseek.com/guides/thinking_mode and https://api-docs.deepseek.com/api/create-chat-completion.
- **max_tokens.** The default is 8K with thinking off, 64K with thinking on and 128K at max effort. The allowed range is 1 to 393,216. Always set it yourself, for example 400 for coach replies and 300 for parses.
- **JSON mode.** Send `response_format: {"type": "json_object"}`. The prompt must contain the word "json" and should include an example of the shape you want. Caveats (https://api-docs.deepseek.com/guides/json_mode):
  - If the model's output is not valid JSON, the API can return blank or whitespace-only content even when `finish_reason` is `stop`.
  - JSON mode does not enforce a schema, and the JSON can be cut off if max_tokens is too low.
  - So: validate on the server and retry once.
  - Option: function tools accept `strict: true` (Beta), which enforces a schema. That is a second route for parsing, but it is beta and less tested.
- **Other API details.** Tools can be your own functions or DeepSeek's built-in web search and URL reader. Streaming uses standard SSE ending in `data: [DONE]`, and `stream_options.include_usage` reports token use. An optional `user_id` field (letters, digits, `_` and `-` only) is used for safety review and cache isolation. Pass a random per-user ID there, never an email.
- **Timeouts.** While a request waits, the server keeps the connection open by sending blank lines (or `: keep-alive` comments when streaming). It closes the connection only if inference has not started after **10 minutes**. You must set your own shorter client timeout, for example 25 s for a coach reply, and keep it inside your Vercel function's maximum duration. Source: https://api-docs.deepseek.com/quick_start/rate_limit.

### 2. Pricing and cost estimates
**Live prices** in USD per 1M tokens, from https://api-docs.deepseek.com/quick_start/pricing:

| Model | Input (cache hit) | Input (cache miss) | Output |
|---|---|---|---|
| Flash, peak | 0.006 | 0.30 | 1.20 |
| Flash, off-peak | 0.003 | 0.15 | 0.60 |
| Pro, peak | 0.044 | 1.32 | 3.96 |

- **Peak hours** are 01:00 to 04:00 and 06:00 to 10:00 UTC, Monday to Friday. Every other hour, plus weekends and Chinese holidays, is billed at half price.
- **Recent price history.** Peak/off-peak pricing started 2026-08-16, alongside increases of up to roughly 10x (https://www.infoworld.com/article/4209439/, 2026-08-13). Prices were cut again on 2026-09-10 (changelog). Prices have moved twice in four months, so treat them as volatile.
- **Caching** happens automatically on the disk side, keyed on matching prompt beginnings. Cached copies are cleared within hours to days, with no guaranteed hit rate. The response's `usage` shows `prompt_cache_hit_tokens`. Source: https://api-docs.deepseek.com/guides/kv_cache.

**Per-call cost** on Flash with thinking off. "Worst case" means peak hours and no cache hits.

| Call | Worst case | Off-peak |
|---|---|---|
| Coach reply (2,500 in + 300 out) | $0.00111 | $0.00056 |
| Weekly review (4,000 in + 500 out) | $0.00180 | $0.00090 |
| Program parse (800 in + 200 out) | $0.00048 | $0.00024 |

With a stable system prompt and profile at the start of each request (about 2,000 cached tokens), a coach reply falls to about $0.00052 even at peak.

**Per active user per month** (30 days, worst case):

| Usage | Coach | Reviews (4) | Parses (2) | Total |
|---|---|---|---|---|
| Realistic, 3 coach messages/day | $0.100 | $0.007 | $0.001 | **about $0.11** (about $0.05 to $0.06 off-peak or with caching) |
| At the cap, 20/day | $0.666 | $0.007 | $0.001 | **about $0.67** |

- On Pro the same usage would cost about 4x more (about $0.45 realistic, $2.70 at the cap).
- **What could push costs up:**
  - Leaving thinking on. About 1,000 hidden reasoning tokens per reply would roughly double the cost.
  - Letting chat history grow without trimming.
  - `safety_check: high`, whose review tokens are billed as output. DeepSeek publishes no rate for it; measure it from `usage.completion_tokens_details.safety_tokens`.
- **Against revenue:** after Play's 15% subscription fee, $2.99/mo leaves about $2.54. Even a user at the cap costs about 26% of that, and a typical user about 4%.

### 3. Reliability
- **Limits are per account, not per key.** `deepseek-flash` allows 2,500 requests at once and `deepseek-v4-pro` allows 500. Going over returns **HTTP 429**. Higher limits are free on request. Source: https://api-docs.deepseek.com/quick_start/rate_limit. The old "we do not cap" wording is gone.
- **Error codes** (https://api-docs.deepseek.com/quick_start/error_codes):
  - **Retry with backoff:** 429 (too many requests), 500 (server error), 503 "Server Overloaded".
  - **Do not retry:** 400, 401, 422.
  - **402 "Insufficient Balance":** the prepaid account balance is empty.
- **Outages in 2026,** from the official status page and trackers:
  - About a 7-hour major outage on 2026-03-30 (TechRepublic citing Reuters).
  - A major API outage of about 1 hour on 2026-04-22.
  - Repeated "Web/API degraded performance" incidents (for example https://status.deepseek.com/incidents/6cqq25c3c5j9).
  - IsDown has logged 58 incidents since August 2024 (https://isdown.app/status/deepseek/outage-history).
  - I found no incident data after May 2026, so the current picture is uncertain.
  - The August price rise was linked to compute shortages (InfoWorld), so slowdowns at peak hours are plausible.
- **Recommended retry policy:**
  - At most 2 retries, with exponential backoff and jitter (about 1 s, then 3 s), and only on 429, 500 and 503 or a network timeout.
  - On 402, alert yourself and show a friendly "coach is resting" message.
  - Have a non-AI fallback ready, such as a templated weekly review and the manual program editor.

### 4. Data and privacy (the main risk)
- **Where data goes.** DeepSeek's privacy policy (last updated 2026-02-10) says it collects, processes and stores personal data in the People's Republic of China. It may share data with law enforcement and public authorities on government request. It names Prighter as its EU and UK representative. Source: https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html.
- **Who is responsible.** That policy does not cover end-user data inside apps built on the API. You are the controller and must give your own privacy notice.
- **Training (uncertain).** The policy says inputs are used "to train and improve our technology." It offers a training opt-out only by emailing privacy@deepseek.com. I found no API-specific promise of no training or no retention, and no published data processing agreement (DPA) or EU standard contractual clauses. Assume API inputs may be kept as long as the account exists and may be used for training.
- **Open Platform Terms** (effective 2026-04-29), https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html:
  - PRC law governs, and disputes go to Hangzhou courts.
  - The service is provided "as is", and DeepSeek's liability is capped at your fees over the last 12 months.
  - You must disclose your data processing to your users, get their consent, and label output as AI-generated (section 8.1).
  - Output on medical topics "does not constitute any advice."
- **Regulators:**
  - **Italy:** the Garante blocked DeepSeek's processing of Italian users' data on 2025-01-30, and the block was reported still in force in January 2026 (https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/docweb/10098477; https://ai-regulation.com/?p=7228).
  - **South Korea:** in April 2025 the PIPC found DeepSeek had transferred users' data overseas unlawfully and ordered corrections (https://rfa.org/english/china/2025/04/24/china-deep-seek-south-korea-user-data/). A follow-up corrective recommendation dated 2026-09-09 was reported but I have not verified it.
  - **Germany:** on 2025-06-27, Berlin's data protection commissioner reported the DeepSeek app to Apple and Google as illegal content. That was a request, not a ban.
  - **Elsewhere:** other EU investigations are reported, but the lists of countries do not agree. Many US states, the US federal government and Australian governments ban DeepSeek on government devices.
  - These actions target DeepSeek's own app. But if you send EU, UK or Korean users' fitness and injury data to DeepSeek in China, you take on the same transfer problem yourself as controller, with no DPA or contract terms from DeepSeek to rely on. This is my inference, not legal advice.
- **US rule on bulk sensitive data (28 CFR Part 202).**
  - "Personal health data" includes height, weight, symptoms and logs of exercise habits (https://www.law.cornell.edu/cfr/text/28/202.241).
  - Once you hold that data on more than 10,000 US users within 12 months, a vendor agreement with a covered person of a "country of concern" becomes a restricted transaction, with security and due-diligence duties in force since 2025-10-05 (https://www.justice.gov/nsd/data-security).
  - DeepSeek's contracting company is Hangzhou-based, so it very likely counts as a covered person. I have not confirmed that from a primary source. Get legal review before reaching that scale.
- **Google Play:**
  - No policy names China or specific AI providers.
  - On 2026-07-15 Google clarified that its User Data policy applies to third-party AI integrations: you are responsible for limited use, disclosure and consent (https://support.google.com/googleplay/android-developer/answer/17134731).
  - You must declare sharing of health and fitness data and in-app messages with a third party in the Data safety form.
  - Generative AI apps must include an in-app way to report or flag offensive AI output (https://support.google.com/googleplay/android-developer/answer/13985936).
  - They must also avoid harmful output such as self-harm encouragement (https://support.google.com/googleplay/android-developer/answer/14094294).

### 5. Safety
- **Built-in checks.** By default the API applies unspecified "default content checks". `safety_check: {"level": "high"}` adds a review of input, tool results and output. It is billed as output tokens, still bills tokens used before a refusal, and returns `finish_reason: content_filter` with empty content. Text that was already streamed cannot be pulled back, so you must hide it yourself. DeepSeek says this "does not replace your obligations" to moderate. Source: https://api-docs.deepseek.com/guides/safety.
- **Jailbreaks.** FAR.AI (2026-05-11) found V4-Pro blocked direct harmful requests, but attacks succeeded 98 to 100% of the time. A public V3.2 jailbreak worked unchanged. Source: https://www.far.ai/blog/security-stress-test-deepseek-v4-pros-safeguards. Flash is untested there; assume it is no better.
- **Guardrails you must add:**
  1. Call DeepSeek only from a Vercel server function, never from the app, so the key is never exposed.
  2. Enforce per-user daily caps on the server, plus a global daily spend cap. Keep only a small prepaid balance as a hard backstop.
  3. Use a fixed system prompt that limits the coach to training topics. It must refuse diagnosis, medication, extreme dieting or weight-loss targets, and anything about self-harm or eating disorders, and point the user to a professional.
  4. Run your own simple pre-check and post-check: a keyword list for self-harm and eating-disorder terms plus `safety_check: high`.
  5. Treat user text and parsed program text as data. Never let model output run actions. Validate JSON against a strict schema with value ranges, for example sets 1 to 10 and reps 1 to 50, before saving.
  6. Remove names, emails and free-text identifiers before sending. Send only the numbers and short injury tags the coach needs, plus the random `user_id`.
  7. Label replies as AI-generated, with a "not medical advice" line.
  8. Add an in-app "Report this reply" button that logs the exchange for review (required by Play).
  9. Show a time limit and a fallback message when the coach is unavailable.

--- RECOMMENDATION ---
On cost and engineering, DeepSeek works fine. On privacy and compliance, it is the weakest part of the Play launch.

1. **If you go ahead, set it up like this:**
   - Use `deepseek-flash` with thinking turned off and `max_tokens` set (400 for coach replies, 300 for parses).
   - Use JSON mode plus a strict schema check on the server, with one retry, for program parsing and weekly reviews.
   - Make all calls from a Vercel function, with per-user daily caps, a global daily spend cap and a small prepaid balance.
   - Retry only on 429, 500 and 503 or a timeout: at most 2 times, with backoff and a 25 s timeout. Otherwise fall back to a templated, non-AI answer.
   - Turn on `safety_check: high` and add your own self-harm and eating-disorder keyword filter.
   - Remove names and emails from everything you send, and pass a random `user_id`.
   - Label replies as AI-generated and not medical advice, and add an in-app "Report this reply" button.
   - Budget about $0.11 per active user per month, and at most about $0.70 at the 20/day cap.
2. **Before launching worldwide on Play:**
   - Make the coach opt-in, with a consent screen that says data goes to DeepSeek in China.
   - Disclose sharing of health and fitness data and messages in the Data safety form and your privacy policy.
   - Turn the coach off by default for users in the EEA, UK, Italy and South Korea, because there is no DPA or EU transfer terms from DeepSeek and regulators there have already acted.
   - Get legal review before you hold fitness data on more than 10,000 US users (the DOJ rule above).
3. **Lower-risk alternative:** run the same open-weight DeepSeek V4.x Flash model through a US or EU host that signs a DPA. Or route only users outside the EU, UK and Korea to DeepSeek directly.
4. **Watch out:** DeepSeek changed its model names and prices several times in 2026. Keep the model name and prices in config, and recheck the pricing page monthly.

--- FACT-CHECK CORRECTIONS ---
* [corrected] Price history: peak/off-peak started 2026-08-16 alongside increases of up to roughly 10x; prices cut again 2026-09-10.
  -> InfoWorld's headline says 'more than 10x' for some V4 rates; most reports put the typical rise at about 4x (V4-Flash output went from $0.28 to $1.32 peak; V4-Pro output from $0.87 to $3.96 peak). The 2026-09-10 cut brought Flash peak output to today's $1.20. Conclusion (prices volatile) stands. (https://www.infoworld.com/article/4209439/deepseek-raises-some-v4-prices-by-more-than-10x-as-ai-demand-strains-capacity.html (2026-08-13); https://fortune.com/2026/08/13/deepseek-increases-prices-for-ai-services-by-multiple-times/; https://api-docs.deepseek.com/updates (2026-09-10: 'Prices reduced'))
* [corrected] Worst-case Flash cost with thinking off: about $0.0011 per coach reply, $0.0018 per weekly review, $0.0005 per parse; about $0.11/user/month at 3 msgs/day and $0.67 at 20/day. Pro about 4x. With a cached 2,000-token prefix a coach reply falls to about $0.00052.
  -> Arithmetic is correct: 0.00111, 0.00180, 0.00048 per call; $0.108 and $0.674 per month; Pro about $0.44 and $2.73. But the caching estimate has a hidden conflict: DeepSeek says user_id is used to isolate KVCache per end user. If you pass a per-user user_id (as the brief recommends), the shared system prompt will likely NOT be a cache hit across users, only across the same user's calls within the cache lifetime (hours to days). So budget on the worst-case numbers, not the $0.00052 figure. Revenue comparison: Play's 2026 model in US/EEA/UK (by 2026-06-30) is a 10% subscription service fee plus a separate 5% Play Billing fee, so about 15% still, giving about $2.54 before taxes; other regions roll over later (Australia by 2026-09-30, Korea/Japan by 2026-12-31, rest by 2027-09-30). Source: https://android-developers.googleblog.com/2026/03/a-new-era-for-choice-and-openness.html. Whether the two fees stack on one transaction is not stated explicitly. (Recomputed from https://api-docs.deepseek.com/quick_start/pricing; cache isolation from https://api-docs.deepseek.com/quick_start/rate_limit and https://api-docs.deepseek.com/api/create-chat-completion (user_id field))
* [corrected] DeepSeek had multiple outages in 2026, including about 7 hours on 2026-03-30 and about 1 hour of API outage on 2026-04-22. No incident data after May 2026.
  -> The 2026-03-30 outage is confirmed at about 7h13m per Reuters reprints (Caixin says 10h counting from the evening before). The 2026-04-22 one-hour API outage was not verified. The 'no data after May' statement is wrong: on 2026-10-15 web, app, V4.1 Flash API and Pro API were down about 4h53m (08:11 to 13:04 Beijing time), and DeepSeek reportedly gave API users credits equal to their 8 to 14 October spend; on 2026-09-15 web and API were partly unavailable for about 3 hours; a 14-minute API incident on 2026-10-27 is reported by trackers. Yicai cites at least 10 status-page incidents in 2026. The status page history view itself did not render incident details for me. (https://www.yicaiglobal.com/news/deepseek-suffers-nearly-five-hour-ai-service-outage-one-of-its-worst-this-year (2026-10-15); https://magica.com/news/deepseek-api-credits-october-15-outage; https://www.bloomberg.com/news/articles/2026-03-30/deepseek-probes-hours-long-ai-outage-after-users-report-errors; https://status.deepseek.com)
* [corrected] The US DOJ rule counts exercise logs and weight as personal health data. Past 10,000 US users in 12 months, a vendor agreement with a China-based covered person becomes a restricted transaction, with security and due-diligence duties in force since 2025-10-05. DeepSeek's covered-person status is unconfirmed.
  -> Definition confirmed (height, weight, symptoms, 'logs of exercise habits'). Dates: the program and its security requirements took effect 2025-04-08; due-diligence, audit and reporting duties took effect 2025-10-05. Threshold wording: personal health data on more than 10,000 US persons 'at any point in the preceding 12 months', counted across transactions with the same foreign or covered person, so it is the data sent to or accessible by DeepSeek that counts, not your whole user base. Covered person: 202.211(a)(1) covers any entity organized under the laws of, or with its principal place of business in, a country of concern; the Terms name Hangzhou DeepSeek Artificial Intelligence Co., Ltd., so on the face of the rule it qualifies. Still get legal review (exemptions and the restricted vs prohibited line need a lawyer). (https://www.law.cornell.edu/cfr/text/28/202.241; https://www.law.cornell.edu/cfr/text/28/202.205; https://www.law.cornell.edu/cfr/text/28/202.211; https://www.justice.gov/nsd/data-security (page updated 2026-10-08))
* [corrected] safety_check high reviews input and output, is billed as output tokens, returns finish_reason content_filter with empty content, and does not replace the developer's own moderation duties.
  -> Mostly right, but incomplete: if the INPUT fails review the request returns HTTP 400 (input tokens still billed at the cache-hit price), not a content_filter response. So a 400 is not always a bug; parse it as a refusal. Output failures give finish_reason 'content_filter' with empty content in Chat Completions. Tokens used before a refusal are billed; already-streamed text cannot be withdrawn. 'low' is the default and equals omitting the field. DeepSeek also says public-facing services should turn it on and that you bear primary responsibility for content safety. (https://api-docs.deepseek.com/guides/safety; https://api-docs.deepseek.com/api/create-chat-completion (read 2026-12-12))

--- CORRECTED RECOMMENDATION ---
Overall verdict: the brief is accurate on API mechanics and prices (all re-read live on 2026-12-12). It is wrong or stale in four places that matter: reliability (there were big outages after May 2026), the caching saving (per-user user_id likely blocks cross-user cache hits), how safety refusals appear (a 400 on input), and the DOJ rule dates and covered-person status. Corrected plan:

1. Engineering setup (if you use DeepSeek)
- Model 'deepseek-flash', with thinking:{type:'disabled'} sent explicitly (in extra_body with the OpenAI SDK). Do not rely on reasoning_effort 'none'. Always set max_tokens (about 400 coach, 300 parse).
- JSON mode plus server-side schema validation with value ranges; retry once on blank or invalid output or finish_reason 'length'.
- All calls from a Vercel server function only. Per-user daily cap, a global daily spend cap, and a small prepaid balance as the hard stop (402 means empty balance: alert yourself, show 'coach is resting').
- Retry at most 2 times with jittered backoff (about 1 s, then 3 s) on 429, 500, 503, 504 or a network timeout. Client timeout about 25 s, inside the function's max duration. Treat 400 as non-retryable, but if safety_check is on, show a polite refusal instead of an error.
- Turn on safety_check high and add your own self-harm and eating-disorder keyword pre-check and post-check. Hide already-streamed text if a content_filter arrives (or do not stream coach replies).
- Send only numbers and short injury tags; strip names, emails and free text. Pass a random user_id.
- Label replies as AI-generated and not medical advice; add an in-app 'Report this reply' button (Play requires in-app reporting).
- Always ship a non-AI fallback (templated weekly review, manual program editor). DeepSeek had a roughly 7-hour outage on 2026-03-30, about 3 hours on 2026-09-15 and about 5 hours on 2026-10-15 that hit the Flash API.

2. Budget
- Plan on worst case: about $0.11 per active user per month at 3 messages a day, about $0.67 at 20 a day. Do not count on the cached $0.00052 figure, because per-user user_id isolates the cache. Pro would be about 4x.
- Against a $2.99 monthly plan, Play keeps about 15% (10% service plus 5% Play Billing in US/EEA/UK from mid-2026; 15% elsewhere until rollout), about $2.54 before tax. Even a capped user costs about 27% of that.
- Keep model name and prices in config. Prices changed in August and September 2026; recheck the pricing page monthly.

3. Privacy and legal (the real blocker)
- DeepSeek stores data in China, may share it on government request, may train on inputs, and offers no DPA, SCCs or zero-retention option. Its terms put consent and disclosure duties on you (section 3.3).
- Make the coach opt-in with a consent screen naming DeepSeek and China. Disclose health/fitness data and messages shared with a third party in the Play Data safety form and your privacy policy (Play's 2026-07-15 clarification puts AI integrations under the User Data policy).
- Keep the coach off for EEA, UK and South Korea users at minimum (Italy's block, Berlin's DSA notice, Korea's PIPC findings; Italy's status in December 2026 is unverified).
- DOJ rule: Hangzhou DeepSeek is organized under PRC law, so it meets the covered-person definition on its face. Sending exercise logs or weight on more than 10,000 US persons to it within any 12-month window makes the vendor agreement a restricted transaction with security, due-diligence and audit duties already in force. Get legal review well before that point, or avoid it entirely.

4. Better option
- Strongly consider running the open-weight DeepSeek Flash-class model (or another cheap model) through a US or EU host that signs a DPA. That removes the China transfer, the DOJ restricted-transaction issue and most of the EU/Korea risk, at similar cost, and gives you an outage fallback. If you still use DeepSeek directly, route only users outside the EEA, UK and Korea to it and keep a second provider ready.

Uncertain items: the 2026-04-22 one-hour API outage, the content of Korea's 2026-09-09 recommendation, whether Italy's block still stands, whether old model names still answer, and whether Play's 10% and 5% fees stack on one transaction.