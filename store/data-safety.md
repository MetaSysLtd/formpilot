# Data safety form answers

Where: Play Console > Policy and programs > App content > Data safety (also reachable from the left menu search box: type "Data safety").

These answers match `privacy.html` and what the code does on 23 December 2026. If you add analytics, a new provider or a new kind of data, update this file, the form and the privacy policy together. Wrong answers here can block app updates.

Two words Google uses:
- **Collected** means the data leaves the phone (to our server or to a third party, including ad code running in the app).
- **Shared** means it goes to a third party that is not just a service provider working for us. We count **DeepSeek** (the AI coach) and **Google AdSense** (ads) as sharing. Vercel, Neon, Stripe, Resend and Google Play act for us, so data they handle is collected, not shared.

## Section 1: Data collection and security

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (every connection is HTTPS: our server, Stripe, Google, DeepSeek) |
| Which of the following methods of account creation does your app support? | **Username and other authentication** (email address plus a one-time code sent by email; no password). Choose the closest option Play Console offers, such as "Username and other authentication" or "OAuth / other". |
| Do you provide a way for users to request that their data is deleted? | **Yes** |
| Delete account URL | `https://formpilot.metasysltd.com/delete-account` |
| Can users request that some or all of their data is deleted without deleting their account? | **Yes**: they can turn off the AI coach (clears consent), clear the AI chat (it only lives on the phone), and erase on-phone workouts in Settings. Answer No if the form wording does not fit; it is optional. |
| Has your app successfully completed an independent security review (MASA)? | **No** |
| Is your app designed for children / Families policy? | **No** (target audience is 18+) |

## Section 2: Data types

Tick exactly these. Everything not listed: not collected.

### Personal info

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Name** (display name, if the user sets one; it syncs with their backup) | Yes | No | Optional | No | App functionality, Account management |
| **Email address** (sign-in, account emails, support messages) | Yes | No | Optional (only with an account) | No | App functionality, Account management, Developer communications |
| **User IDs** (our account id; a one-way code made from it is sent to DeepSeek as `user_id` so it can spot abuse; Google Play purchase tokens and order numbers) | Yes | **Yes** (DeepSeek receives the one-way code) | Optional | No | App functionality, Account management, Fraud prevention, security and compliance |
| **Other info** (age and sex, if the user adds them to the profile; sent to DeepSeek with AI requests) | Yes | **Yes** (DeepSeek) | Optional | No | App functionality, Personalization |

### Financial info

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Purchase history** (which Pro plan, from Stripe or Google Play, its state and dates) | Yes | No | Optional | No | App functionality, Account management |

Do not tick "Credit card or bank account". Stripe's hosted checkout and Google Play take the card details; they never reach our server.

### Health and fitness

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Health info** (limits such as lower back, knees or wrists, "Something hurts" notes, synced with the backup; limit tags sent to DeepSeek with AI requests) | Yes | **Yes** (DeepSeek: limit tags only) | Optional | No | App functionality, Personalization |
| **Fitness info** (workouts, sets, reps, weights, sessions, energy, goals, focus areas, how, where and on which days the user trains, equipment, body weight, height and measurements; synced with the backup; workout numbers, these training answers, height and weight sent to DeepSeek with AI requests) | Yes | **Yes** (DeepSeek) | Optional | No | App functionality, Personalization |

### Messages

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Other in-app messages** (AI coach chat messages, sent to DeepSeek to get a reply) | Yes | **Yes** (DeepSeek) | Optional | No (DeepSeek may keep them; our server does not store the chat) | App functionality |

If you think the AI chat fits "Other user-generated content" better (some developers file it there), declare it there instead, with the same answers. Do not declare it in both.

### App activity

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **App interactions** (AI usage counts: which AI feature, when, how many tokens; used for daily limits and the spending cap) | Yes | No | Optional | No | App functionality, Fraud prevention, security and compliance |
| **Other user-generated content** (support messages; the optional goal note in the profile, synced with the backup and never sent to DeepSeek; reported AI replies with the user's note; the words typed to describe a program, sent to DeepSeek) | Yes | **Yes** (DeepSeek: the program description only) | Optional | No | App functionality, Developer communications |

### App info and performance

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Other app performance data** (app version, current screen, plan and browser type attached to a support message) | Yes | No | Optional | No | App functionality |

### Device or other IDs, and location (ads)

Free users see a Google AdSense banner inside the app. AdSense uses cookies, device identifiers and IP-based coarse location to show and measure ads.

| Data type | Collected | Shared | Optional? | Processed ephemerally? | Purposes |
|---|---|---|---|---|---|
| **Device or other IDs** | Yes | **Yes** (Google AdSense) | Required (users without Pro cannot switch it off in the app) | No | Advertising or marketing, Analytics |
| **Approximate location** (from the IP address, used by AdSense) | Yes | **Yes** (Google AdSense) | Required | No | Advertising or marketing |

Not collected: precise location, contacts, photos and videos, audio, files, calendar, web browsing history, installed apps, crash logs (we run no crash reporting), diagnostics, search history.

## Section 3: Preview

Check the preview shows: "Data shared: Personal info, Health and fitness, Messages, App activity, Device or other IDs, Location", "Data collected: ...", "Data is encrypted in transit", "You can request that data be deleted". Then **Save** and submit.

## Notes for later

- If you ever turn the AI coach off for good (no `DEEPSEEK_API_KEY`), remove the DeepSeek sharing answers and the "Other in-app messages" row.
- If you add analytics or crash reporting, add "App interactions" (Analytics), "Crash logs" and "Diagnostics".
- If Google AdSense is replaced or removed, update the ads rows and the "Ads" declaration (`store/ads.md`).
