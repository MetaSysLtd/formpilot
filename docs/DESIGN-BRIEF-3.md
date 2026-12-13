# Design brief 3: finish everything

This replaces DESIGN-BRIEF-2.md. Round 2 (Flight F logo, Welcome, quiz, Today, During a set) is built and live, so those screens are not asked for again. Every screen below was checked against the real app code, so the designs match what the app actually does.

How to use this file:
1. Paste **Prompt A**, then **B**, then **C** into the SAME Claude Design project as round 2 ("FormPilot logo and first-run screens"), one at a time.
2. When all three are done, download the project zip.
3. Start a cloud Claude Code session on MetaSysLtd/formpilot, paste **Prompt D** and attach the zip.

Videos are not part of this. The 9 missing exercise videos get made slowly on ElevenLabs after the credits refresh (around 10 Jan 2027). Until then those exercises show the animated drawing.

---

## Prompt A: every remaining app screen

Continue FormPilot in this project. Use ONLY the round 2 look: the Flight F logo, lowercase "formpilot" wordmark, Manrope headings, Inter body, hairline dividers instead of boxes, pill buttons, the teal gradient primary button, the small red "Something hurts" pill, line icons. Do NOT use the round 1 logo (stick figure with arrow arms) or round 1 screens anywhere. Phone size 390 x 844, and also check each screen at 375 x 667 (small iPhone). Dark and light for every screen.

Rules for every screen:
- One main job and one primary button per screen. The primary button sits in the thumb zone at the bottom.
- Headline of 6 words or fewer, at most one short line under it.
- No paragraphs. Extra detail goes behind an "i", a "More" link or a bottom sheet.
- At most 3 items in a list unless the list is the content (exercises, history, settings).
- No stacked coloured boxes, no emoji, lots of empty space. Notes and warnings are one calm line with a thin coloured rule, not filled boxes.
- Tap targets at least 44 px. Text contrast at least 4.5:1 in both themes.
- The "Something hurts" pill only on workout screens, and never covering a button.
- Bottom tab bar on main screens: Today, Plan, Progress, Settings.
- Use real exercise names (Chest press machine, Goblet squat, Lat pulldown, Plank) and real numbers, not lorem ipsum.

Already built, match them, do not redesign: Welcome, the 6-step quiz, "Your plan is ready", the "Keep FormPilot handy" home-screen sheet, Today (training day), During a set.

Screens to design:

**Workout flow**
1. **Check-in before a workout:** "How sore are you?" (None, A little, Moderate, Very sore, Hurts to walk), then "How is your energy?" (Low, Normal, High) with optional sleep hours, and a Skip link. Show the 3 results: "Very sore: go about 20% lighter", "Hurts to walk: switched to a recovery day", and after High energy the "Add one extra set" / "No thanks" offer.
2. **Warm-up:** a short checklist (tick circle, name, dose) with a small play button for timed items, "Start workout" and "Skip warm-up".
3. **Timer sheet:** a sheet over the set screen: big countdown ring, "Next: Set 3 of 3", the "Something hurts" pill inside the sheet above the buttons, and "-15 s", "+15 s", "Skip rest". Also the hold version ("Plank: hold", "Done"), the cardio version (minutes), and "Side 1 of 2".
4. **How hard was that set?:** Easy (4+ left), Just right (2-3 left), Hard (1 left), Failure (could not do another), one hint line. After Failure: a short "Failure flagged" sheet (drop about 10% next set, "Got it").
5. **Between exercises:** the rest sheet shows "Up next: Dumbbell bench press" with a small video thumbnail above the countdown. When rest ends or is skipped, the set screen opens (no extra "Start" screen).
6. **Workout complete:** a calm check mark, "Workout done", 3 stats (sets, total kg, day streak), an optional "Cardio and cool-down" row when those are not done yet, and one "Done" button. Also the "Finish for today?" version when exercises are left ("Finish workout" plus a "Keep training" link) and the "Day done" version for a cardio-only day. No rating faces.
7. **Something hurts:** one sheet with "Where?" (Lower back, A joint, Neck, The muscle I'm training) and "What does it feel like?" (Sharp, Numbness or tingling, Dull ache or tight, Muscle burn), then "Get advice". Three result sheets: "Stop the whole session" (lower back), "Stop this exercise" (sharp, numbness, joint or neck pain), and "That sounds like normal training" (go about 10 to 20% lighter). The stop results carry one calm "see a doctor or physio" line, plus a small "More" for the urgent-help line (numbness around the groin, or loss of bladder or bowel control). One "OK" button.
8. **Other versions of Today:** rest day (an optional stretch card, a "Tomorrow: Push" preview, a "Missed a day? Train today" link with its "Which workout today?" sheet), cardio day (cardio card: machine, minutes, easy pace), recovery day (easy bike card, 3 stretches, "Undo, train normally"), and session stopped ("Session stopped", one calm line, "When to see a doctor" behind More, "I was wrong, resume the session").
9. **Today extras ("Before and after"):** planned time, check-in summary with "Change", warm-up checklist, "Time for a change" swap card (Preview, Swap, Keep current), "2-week trial finished" card (Keep it, Drop it), cardio row with a timer button, optional finisher, cool-down checklist, Daily basics (water, steps, sleep as tick chips), one tip (for example "Training late"), the "Ask your coach" row, and the Pro daily targets card. Rest-day version: "Rest and stretch" with the stretch list and Daily basics.

**Plan and exercises**
10. **Plan:** this week as 7 day pills with training days marked, the selected day's exercises as rows, a "Change plan" link.
11. **Day detail:** day name, minutes, exercise rows with sets x reps, "Start this day".
12. **Exercise detail:** demo at the top with play/pause, 1x/0.5x speed, a voice-coach toggle (Pro) and Video / Side view / Front view tabs (the animated drawing is used when there is no video). Then 3 short form cues, one hint line ("Lower back: ...", "Ready to progress: try 25 kg", "Safety cap: 30 kg" or a Pro lock), sets with weight and reps steppers, a "Logged" list (tap a set to change it: "Save set 2", "Cancel change"), "More" (setup, movement, feel it in, cautions, rotation family, last 4 sessions with "See chart"), and a pinned "Log set". Also the hold version ("Start the 30 s timer"), the cardio version (minutes, "Start 20 min timer"), and the stopped version ("Stopped: sharp pain. Skip it for today", "Resume this exercise"). This replaces the round 1 Exercise screen.
13. **Swaps and additions:** "Suggested for today" (collapsed, a Pro tag for free users), rows "Swap Leg press for Goblet squat" / "Add after main lifts" with "if available" and "lower back" tags. Detail screen: demo, "Why it's suggested" (one line), sets x reps, then "Swap" (or "Add to this day"), "Trial for 2 weeks" and a "Not now" link. A free-user version with a Pro note.
14. **Plans:** the active plan at the top (name, week strip, days and minutes, "Edit"), then "Ready-made plans" as 3 to 5 cards (name, days a week, equipment, "Recommended" and "Back-friendly" tags, "Use this plan", a "Copy and edit" link, a Pro lock when free), then "My plans" (rows with Use, Edit, Delete; empty state "No plans of your own yet"), a "Build my program" card and a "Build your own" button. Also the "Unsaved changes: Keep editing / Discard" card and the "Switch to Upper and lower?" confirm sheet.
15. **Build your own plan (manual):** plan name, 7 day toggles (Train or Rest), day tabs, then per day: name, focus, warm-up and cool-down pickers, exercise rows with sets and reps steppers and up/down move buttons (no drag), a "Cardio finish" switch, an optional note, and a sticky "Save plan". The "Add exercise" sheet has search, muscle and equipment chips, and a "No exercises match / Clear filters" state. Confirm sheets: "Discard changes?", "Delete plan?", "Free plans have up to 4 training days".
16. **Build my program (from your profile):** a "Made from your profile" summary with "Edit profile", the "Describe your program in plain words" box (Pro) with its "Here is what we understood" result, one "Build my program" button, then the preview: week strip, day cards, "Why this plan" (3 lines), "Good to know", "Save this plan", and a "Try another version" link. Sheets: "Plan saved: start using it now?" and "Replace your plan?".
17. **Exercise library:** search, filter chips (body part, equipment), a list with thumbnails. An exercise without a video shows its animated drawing thumbnail with a small "Drawing" tag.

**Progress and you**
18. **Progress:** 3 tiles (day streak, this week 2 of 4, kg this week), the attendance grid for the last 4 weeks ("i" explains it), the weekly volume bar chart, "Exercise history" (an exercise picker, a line chart of top weight and reps, the last 6 sessions), 3 personal bests, the weekly review card (or its Pro lock), "Showing your last 4 weeks" for free users, and Body: the Pro measurements form (bodyweight, waist, chest, arm, "Save") with a small bodyweight trend, plus its locked version. Empty state: "Log a few sets and your charts appear here."
19. **Settings:** account card at the top (FormPilot Free or Pro, "Go Pro" and "Sign in", or "Account and billing"), then rows: Profile, Plans, Help and support. Then groups: Program (Week 1 started on, Rest between sets 60/75/90 s, Swap ideas every 4/5/6 weeks), Appearance (Auto, Light, Dark), Voice cues (On, Off), Leg weight caps (number fields, with an "i"), Your data (Export, Import, "Go back to earlier data", Move code field), a red "Erase all data on this phone" text button with its confirm sheet, "Install on iPhone" behind More, a small app version line, and a footer line: Not medical advice, Help, Privacy, Terms. Also the "FormPilot has a new home: Move my workouts" banner.
20. **Profile:** grouped like the quiz chips: About you (name, kg or lb), Training (experience, goal, days, minutes, where you train), Limitations (switches with one line each: lower back, knees, and so on), Body and goals (age, height, sex, weight, goal weight, optional), Focus areas (up to 3 chips), When you train (4 time chips, an optional exact time, "Add to my calendar"), Typical energy. Then the "Plan for these answers" card with "See plans", a "Build my program" card, and the Pro "Daily food and water targets" card (calories, protein, water, plus its locked version). Disclaimer behind an "i".
21. **Backup and moving:** Export backup and Import backup (plus "That file is not a FormPilot backup"), the "Go back to your earlier data?" confirm, and the "Bring your workouts over" screen that moves data from the old FormPilot address with a one-time move code: loading, "Ready to import" (days, sets, body entries, a "both will be combined" note, Import / Not now), the iPhone "Use this code in the app" version (code, Copy code), and "link expired" and offline states.

**Pro, account and support**
22. **AI coach chat (Pro):** "Ask your coach", a small "AI replies can be wrong. Not medical advice" line, 3 question chips, replies with a small "AI" tag and a "Report" link, a composer with "Send" and "4 messages left today". Sheets: one-time consent (data-sharing text behind "More", "Agree" / "Not now"), "Coach settings" (Clear chat, Turn off AI, Privacy), and "Report this reply" (5 reason chips, optional note, "Send report"). States: locked (Pro), not available, daily limit reached, offline. Also the weekly review card (3 suggestions, each "Apply" then "Undo"), its locked row, and the "Ask your coach" entry row.
23. **Go Pro:** 3 benefits with icons (unlimited plans, full voice coach and history, no ads; the AI coach only when it is on), a "Free vs Pro" table behind "Compare", 3 price cards (yearly highlighted, monthly, founders lifetime with "N left" and sold-out versions), the renewal line under the button ("Renews automatically until you cancel in Google Play"), one "Continue", small "Restore purchase" and "Terms" links. Leave space for real prices. States: loading prices, prices could not load + "Retry", "You have Pro" (plan, renew date, Manage), "Confirming your payment", "Welcome to Pro". Also the small per-feature Pro sheet (title, one line, 3 ticks, "Not now" / "See Pro") that opens from every Pro lock. Honest, not pushy.
24. **Sign in:** email, then "Check your email": a 6-digit code field (the email also has a link), "Send again in 30 s", "Use a different email", "Check your spam". One line on why (backup and Pro on every phone). Banners: "Link expired, enter your email again", "You are signed in".
25. **Account:** email with a Free/Pro tag, plan status (with trial, "ends on", payment-failed and "still being charged" versions), "Manage subscription" (or "Restore Google Play purchases"), Cloud backup (On, last synced, "Sync now"), the "Back up this phone's workouts? Yes, combine / No" card, "Export my data", "Sign out", and "Delete account" in red at the bottom. Delete is 2 sheets: what gets deleted, then "Type DELETE to confirm". Offline banner.
26. **Help and support:** "Common questions" (5 collapsed), then "Send us a message": topic picker, message box with a counter, email field when not signed in ("We will reply to you@example.com" when signed in), "Send", "We reply within 2 working days". States: sent, could not send, offline. Static version: the FAQ and "Email support@metasysltd.com" only, no form.
27. **Coming soon state:** for Sign in, Pro and AI coach while they are not switched on yet. One line, an icon, and "Email support" as the button.

**States and small parts**
28. **Empty and error states:** no internet, nothing logged yet (Progress and Plans), payment failed, plan not found, "this part did not load, reload the app", and a toast "The video did not load. Showing the drawing." Each is an icon, one line and one button.
29. **Small ad card** for free users: only between sections, quiet, clearly labelled "Ad", plus its fallback house card ("Go Pro: no ads, the full voice coach and cloud backup", chevron).
30. **Shared parts on the tokens board:** bottom sheet, confirm dialog (normal and red), toast, stepper, chips, segmented control, switch, text field, search field, list row, locked Pro row with Pro tag, small tags (lower back, if available, Recommended, Active), one calm note line and one warning line (instead of coloured boxes), section label with "i", "More" disclosure, back bar, top app bar with the theme button, tab bar.

Deliver every screen in dark and light with prototype links between them, and add every new component to the tokens board.

---

## Prompt B: the website and the web pages

Design the FormPilot website in the same round 2 look, at mobile (390 px) and desktop (1440 px).

Keep it short and visual: headlines of 6 words or fewer, one line under each, no walls of text.

1. **Home page (welcome):**
   - Top nav: How it works, Safety, Pricing, FAQ and "Open the app" (a menu button on mobile).
   - Hero: Flight F logo, "Train safely. Get stronger.", one line, an "Open the app" button, a "Get it on Google Play" badge slot (hidden until the store listing is live), and a phone showing the real Today screen.
   - 3 benefits, each with a real app screen: video for every move, a plan that protects your back, the Something hurts button.
   - AI coach (Pro): one phone and one line.
   - Pricing: Free vs Pro as 2 simple cards, with space for real prices. (This block is hidden inside the Android app.)
   - FAQ: 5 questions, collapsed.
   - Footer: Privacy, Terms, Delete account, support@metasysltd.com, "FormPilot by MetaSys".
2. **Legal page template** (used by Privacy and Terms): logo header, title, last-updated date, a short contents list and readable long text (good line length, clear headings).
3. **Delete account page:** uses the legal page template. A short 3-step summary at the top (1 Cancel Pro first, 2 Open FormPilot: Settings, Account, Delete account, 3 Can't open the app? Email support@metasysltd.com), then collapsible sections: Cancel Pro (Google Play steps, website steps), Delete in the app, Delete by email, What is deleted, What is kept. No email field and no delete button on this page: deleting happens inside the app.

Use the app's own screens in the mockups, no stock photos.

---

## Prompt C: Google Play store images

Make the Google Play graphics in the same round 2 look, dark theme:

1. **Feature graphic, 1024 x 500:** logo, "Train safely. Get stronger." and one phone showing Today. No prices, and no "best", "#1" or "free" (Google rules).
2. **Screenshot frame template, 1080 x 1920:** a simple frame with a 3 to 5 word caption above a phone screen. Show it filled with these 6 screens from this project (the real app captures replace them later, because Google wants real screens):
   - "Today's workout, ready" (Today)
   - "Real video for every move" (During a set)
   - "Built to protect your back" (Your plan is ready)
   - "Pain button, clear next step" (Something hurts result)
   - "See your progress" (Progress)
   - "Plans that fit your week" (Plans)
3. **App icon, 512 x 512:** the Flight F icon, full-bleed square (Google rounds the corners).

Export each image at the exact pixel size.

---

## Prompt D: the cloud coding session (builds all of it)

Paste this into a new Claude Code cloud session on MetaSysLtd/formpilot, and attach the Claude Design project zip.

```
Build the attached Claude Design export (round 3) into FormPilot. Match the designs exactly; do not invent your own visuals. Where a design and the app's real behaviour disagree, keep the behaviour and follow the design's look.

REPO AND BRANCHES
- Repo MetaSysLtd/formpilot. Start from branch phase1-launch and create branch redesign-round3 from it.
- Push only redesign-round3 and open a pull request into phase1-launch. NEVER push to main: main is the live app my brother uses on https://metasysltd.github.io/formpilot/ and I approve going live myself.
- Unzip the design export into a scratch folder outside the repo. Do not commit the zip. Its PNGs are the reference for every screen. If you have no zip, stop and ask me for it.
- Read docs/DESIGN-BRIEF-3.md (prompts A to C) to see what each design screen is for.

HOW THE APP WORKS (read before changing anything)
- Vanilla JS PWA, no build step, no framework. Each file is an IIFE that sets one window global, loaded in this order by index.html: config.js = FP_CONFIG, data.js = FP, templates.js = FP_TEMPLATES, videos.js = FP_VIDEOS, anim.js = FPAnim, profile.js = FPProfile (onboarding quiz), plans.js = FPPlans, program.js = FPProgram, personal.js = FPPersonal, support.js = FPSupport, play.js = FPPlay, ai.js = FPAI, account.js = FPAccount, ads.js = FPAds, app.js = FPApp (router and screens). twa-web-only.js is only for the four public pages. A new script goes into index.html and sw.js ASSETS.
- All user data is in localStorage key "formpilot.v1". NEVER change its shape. Logged sets are S.sessions[date].sets[exerciseId] = [{w, r, e, t}]. Existing users (like my brother) must keep every workout and must never see the onboarding quiz.
- Design tokens and the round 2 look are already in style.css (top section), onboard.css and workout.css. Reuse those tokens; add new ones there, not inline colours.
- Fonts are self-hosted in fonts/. No Google Fonts, no CDNs, no new third-party hosts (CSP font-src is 'self' data: only).
- CSP: no inline <script> blocks and no inline on*= handlers anywhere; put code in .js files. Do not edit the inline theme script at the top of index.html: vercel.json allows it only by its sha256 hash. If you really must change it, recompute the hash and update vercel.json in the same commit.
- "Static edition": FP_CONFIG.staticEdition() in config.js is true on the GitHub Pages address (and on localhost when localStorage "formpilot.forceStatic" is "1"). In it there are no /api calls, no prices, no "Go Pro" or "See Pro", no ads, no support form (FAQ and email only), no move banner, and no account buttons (sign in, sign out, sync, export to server, delete, checkout, portal). Sign in, Pro and AI coach show "coming soon". Build the paywall, sign-in, account and coach designs, but every new screen must ask FP_CONFIG.staticEdition() and respect this (tests/static-edition.test.mjs checks every route).
- Offline: sw.js has the CACHE name and the ASSETS precache list. Every new JS, CSS, font or icon file that index.html loads goes in ASSETS (a test checks every <script src> in index.html is listed and every listed file exists). Do NOT add .html pages (Vercel cleanUrls makes them redirects), store images or demo videos. Bump CACHE once (formpilot-v14 -> formpilot-v15).
- Videos: demos/*.mp4 and videos.js. 32 of 41 exercises have video; the other 9 use the animated drawing (anim.js). Keep the drawing fallback and the Video / Side / Front switcher working. Do not touch the videos and do not use ElevenLabs.
- Pages: welcome.html + landing.css (website), privacy.html, terms.html, delete-account.html. Restyle only: keep all legal wording, ids and links (tests in tests/store.test.mjs and tests/static-edition.test.mjs check exact strings). Keep <script src="config.js"></script> before <script src="twa-web-only.js"></script> on all four pages, keep every data-web-only / data-app-only block (they keep web prices out of the Android app), add no other scripts and no on*= handlers. Keep Settings > Account > Delete account working in the app, and keep /delete-account opening. No delete form on the web page.
- Store images: capture the phone shots from the real redesigned app, not from the design PNGs, following store/screenshot-plan.md exactly (PORT=5193 AI_FAKE=1 COMP_EMAILS=shots@example.com node dev-server.mjs, open /?source=twa, 360x640 at device pixel ratio 3), framed like the design's template. Save them as store/images/phone-1.png..phone-6.png (1080x1920) and phone-1-alt.png. Make the feature graphic by editing store/feature-graphic.html (keep width 1024px and height 500px, no scripts, no external links, no price, no "free"/"best"/"#1") and export it to store/images/feature-graphic.png (1024x500). The app icon stays the current Flight F icon unless the export changes it; if it does, replace icons/icon-512.png, icon-512-maskable.png, icon-192.png, apple-touch-icon.png, favicon-32.png and favicon.svg together and list under "Needs me" that the Android app must be rebuilt. Update store/screenshot-plan.md to match.

RULES FOR TEXT AND CODE
- No emoji anywhere in the UI. No em dashes anywhere: not in UI text, code comments, CSS or docs in store/ (tests scan whole files). Use a comma, colon or full stop instead.
- Short words, no paragraphs (follow the designs).
- Keep the existing class names, element ids and data-* attributes (data-act, data-q, data-fpa, data-fpa-pw, data-ai, data-v, data-k, data-check, data-gstep, data-mi, data-sore, data-cardio, data-daily, data-fpe-*, data-pw, data-web-only, data-app-only) that the code and tests rely on. grep tests/ before renaming anything; if you must rename, update the code and the tests in the same commit.
- Tap targets of at least 44 px. Contrast of at least 4.5:1 in dark and light.
- The app version line in Settings shows the CACHE value from sw.js (for example v15).

DO NOT
- Commit secrets or keys, change payment or Play billing logic beyond its visuals, or change config values like newHomeLive.
- Add npm dependencies to package.json. If you need a tool, fetch it into a scratch folder.
- Build features the app does not have just because a design shows them. If a design shows something new, list it under "Needs me" instead.

HOW TO WORK
1. List every screen in the export and map each one to its route, sheet or file (#/, #/extras, #/go flow, #/plan, #/day, #/ex, #/sug, #/plans, #/plans/new, #/program, #/lib, #/progress, #/settings, #/profile, #/account, #/pro, #/coach, #/support, #/import, the sheets and modals, welcome.html, the legal pages, the store images). Write the map into docs/ROUND3-MAP.md.
2. Run npm install once (Node 22.8 or newer). Build screen by screen. Run npm test after each group; it must stay green. Add tests for new behaviour.
3. Check it in headless Chrome with its own --user-data-dir in a temp folder (never a real profile). Run AI_FAKE=1 COMP_EMAILS=shots@example.com node dev-server.mjs (http://localhost:5174; sign-in codes print in the terminal) so the coach, account and Pro screens show. Take screenshots at 390x844 and 375x667, dark and light, and compare each with its design PNG.
4. Test three users:
   a) a new visitor: welcome, quiz, plan ready, Today
   b) an existing user with old data (onboarded true, sessions with logged sets): no quiz, history intact
   c) static edition (localStorage "formpilot.forceStatic" = "1" on localhost): zero /api requests, no prices, no account buttons
   Watch the console for errors.
5. Then run a separate review with three reviewers: visual match against the PNGs, regressions and data safety, and one-handed use at the gym. Fix everything they find.
6. Commit in small logical commits, push redesign-round3 and open the PR into phase1-launch.

REPORT BACK in plain, simple English:
- Done
- Gaps found and fixed
- Still pending
- Needs me
Include the PR link and before/after screenshots of the main screens.
```
