# Design brief 3: finish everything

> **Status, 24 December 2026: done.** Prompt A (screens) and Prompt B (website) are built in the app itself, so no Claude Design zip is needed. Prompt C (Google Play pictures) is made by `tools/store-shots.mjs`. The 9 missing exercise clips are made as 3D demos (`demos/README.md`). Do not paste these prompts again.

This replaces DESIGN-BRIEF-2.md. Round 2 (Flight F logo, Welcome, quiz, Today, During a set) is built and live, so those screens are not asked for again. Every screen below was checked against the real app code, so the designs match what the app actually does.

**Updated 23 December 2026:** FormPilot is no longer only for the gym. Setup now asks for several goals, training styles, places, equipment, focus areas and weekdays, and there is a "Train something else today" sheet. Changed below: the already-built list, screens 2, 3, 6, 8, 12, 14, 16, 17 and 20 in Prompt A, three new screens (31 to 33), and the website and store lines in Prompts B and C.

How to use this file:
1. Paste **Prompt A**, then **B**, then **C** into the SAME Claude Design project as round 2 ("FormPilot logo and first-run screens"), one at a time.
2. When all three are done, download the project zip.
3. Send the zip to Claude in the FormPilot session. Claude builds it into the app, tests it and shows you screenshots before anything goes live.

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

FormPilot is for home, gym and outdoors: weights, calisthenics, cardio and mobility, alone or mixed. Never design it as a gym-only app.

Already built, match them, do not redesign: Welcome, "Your plan is ready", the "Keep FormPilot handy" home-screen sheet, Today (training day), During a set.

Screens to design:

**Workout flow**
1. **Check-in before a workout:** "How sore are you?" (None, A little, Moderate, Very sore, Hurts to walk), then "How is your energy?" (Low, Normal, High) with optional sleep hours, and a Skip link. Show the 3 results: "Very sore: go about 20% lighter", "Hurts to walk: switched to a recovery day", and after High energy the "Add one extra set" / "No thanks" offer.
2. **Warm-up:** a short checklist (tick circle, name, dose) with a small play button for timed items, "Start workout" and "Skip warm-up". Show the home version too (marching on the spot, arm swings, no bike).
3. **Timer sheet:** a sheet over the set screen: big countdown ring, "Next: Set 3 of 3", the "Something hurts" pill inside the sheet above the buttons, and "-15 s", "+15 s", "Skip rest". Also the hold version ("Plank: hold", "Done"), the cardio version (minutes), "Side 1 of 2", and the interval version: phase name ("Run" / "Walk", or the move name), time left in the phase, "Round 3 of 8" and total time left, with the work and easy phases clearly different without relying on colour alone.
4. **How hard was that set?:** Easy (4+ left), Just right (2-3 left), Hard (1 left), Failure (could not do another), one hint line. After Failure: a short "Failure flagged" sheet (drop about 10% next set, "Got it").
5. **Between exercises:** the rest sheet shows "Up next: Dumbbell bench press" with a small video thumbnail above the countdown. When rest ends or is skipped, the set screen opens (no extra "Start" screen).
6. **Workout complete:** a calm check mark, "Workout done", 3 stats (sets, total kg, day streak; without weights: sets, minutes, day streak), an optional "Cardio and cool-down" row when those are not done yet, and one "Done" button. Also the "Finish for today?" version when exercises are left ("Finish workout" plus a "Keep training" link) and the "Day done" version for a cardio-only day. No rating faces.
7. **Something hurts:** one sheet with "Where?" (Lower back, A joint, Neck, The muscle I'm training) and "What does it feel like?" (Sharp, Numbness or tingling, Dull ache or tight, Muscle burn), then "Get advice". Three result sheets: "Stop the whole session" (lower back), "Stop this exercise" (sharp, numbness, joint or neck pain), and "That sounds like normal training" (go about 10 to 20% lighter). The stop results carry one calm "see a doctor or physio" line, plus a small "More" for the urgent-help line (numbness around the groin, or loss of bladder or bowel control). One "OK" button.
8. **Other versions of Today:** rest day (an optional stretch card, a "Tomorrow: Push" preview, a "Missed a day? Train today" link with its "Which workout today?" sheet), cardio day (cardio card: machine, minutes, easy pace), recovery day (an easy walk, march or bike card, 3 stretches, "Undo, train normally"), and session stopped ("Session stopped", one calm line, "When to see a doctor" behind More, "I was wrong, resume the session").
9. **Today extras ("Before and after"):** planned time, check-in summary with "Change", warm-up checklist, "Time for a change" swap card (Preview, Swap, Keep current), "2-week trial finished" card (Keep it, Drop it), cardio row with a timer button, optional finisher, cool-down checklist, Daily basics (water, steps, sleep as tick chips), one tip (for example "Training late"), the "Ask your coach" row, and the Pro daily targets card. Rest-day version: "Rest and stretch" with the stretch list and Daily basics.

**Plan and exercises**
10. **Plan:** this week as 7 day pills with training days marked, the selected day's exercises as rows, a "Change plan" link.
11. **Day detail:** day name, minutes, exercise rows with sets x reps, "Start this day".
12. **Exercise detail:** demo at the top with play/pause, 1x/0.5x speed, a voice-coach toggle (Pro) and Video / Side view / Front view tabs (the animated drawing is used when there is no video). Then 3 short form cues, one hint line ("Lower back: ...", "Ready to progress: try 25 kg", "Safety cap: 30 kg" or a Pro lock), sets with weight and reps steppers, a "Logged" list (tap a set to change it: "Save set 2", "Cancel change"), "More" (setup, movement, feel it in, cautions, rotation family, last 4 sessions with "See chart"), and a pinned "Log set". Also the bodyweight version (reps only, no weight stepper, with a "Ready for a harder move: Decline push-up" tip: Today, In my plan, Not now), the hold version ("Start the 30 s timer"), the cardio version (minutes, "Start 20 min timer"), and the stopped version ("Stopped: sharp pain. Skip it for today", "Resume this exercise"). This replaces the round 1 Exercise screen.
13. **Swaps and additions:** "Suggested for today" (collapsed, a Pro tag for free users), rows "Swap Leg press for Goblet squat" / "Add after main lifts" with "if available" and "lower back" tags. Detail screen: demo, "Why it's suggested" (one line), sets x reps, then "Swap" (or "Add to this day"), "Trial for 2 weeks" and a "Not now" link. A free-user version with a Pro note.
14. **Plans:** the active plan at the top (name, week strip, days and minutes, "Edit"), then "Ready-made plans" as 3 to 5 cards (name, days a week, style and place, for example "Calisthenics, 3 days", "Gym and calisthenics, 4 days", "Chest and belly at home, 4 days", "Recommended" and "Back-friendly" tags, "Use this plan", a "Copy and edit" link, a Pro lock when free), then "My plans" (rows with Use, Edit, Delete; empty state "No plans of your own yet"), a "Build my program" card and a "Build your own" button. Also the "Unsaved changes: Keep editing / Discard" card and the "Switch to Upper and lower?" confirm sheet.
15. **Build your own plan (manual):** plan name, 7 day toggles (Train or Rest), day tabs, then per day: name, focus, warm-up and cool-down pickers, exercise rows with sets and reps steppers and up/down move buttons (no drag), a "Cardio finish" switch, an optional note, and a sticky "Save plan". The "Add exercise" sheet has search, muscle and equipment chips, and a "No exercises match / Clear filters" state. Confirm sheets: "Discard changes?", "Delete plan?", "Free plans have up to 4 training days".
16. **Build my program (from your profile):** the same editable answers as setup (goals, styles, places and kit, focus, days, minutes) in one compact list, the "Describe your program in plain words" box (Pro) with its "Here is what we understood" result, one "Build my program" button, then the preview: week strip, day cards, "Why this plan" (3 lines), "Good to know", "Save this plan", and a "Try another version" link. Sheets: "Plan saved: start using it now?" and "Replace your plan?".
17. **Exercise library:** search, filter chips (body part including mobility and cardio, equipment including none, bands and pull-up bar), a list of 117 exercises with thumbnails. An exercise without a video shows its animated drawing thumbnail with a small "Drawing" tag.

**Progress and you**
18. **Progress:** 3 tiles (day streak, this week 2 of 4, kg this week), the attendance grid for the last 4 weeks ("i" explains it), the weekly volume bar chart, "Exercise history" (an exercise picker, a line chart of top weight and reps, the last 6 sessions), 3 personal bests, the weekly review card (or its Pro lock), "Showing your last 4 weeks" for free users, and Body: the Pro measurements form (bodyweight, waist, chest, arm, "Save") with a small bodyweight trend, plus its locked version. Empty state: "Log a few sets and your charts appear here."
19. **Settings:** account card at the top (FormPilot Free or Pro, "Go Pro" and "Sign in", or "Account and billing"), then rows: Profile, Plans, Help and support. Then groups: Program (Week 1 started on, Rest between sets 60/75/90 s, Swap ideas every 4/5/6 weeks), Appearance (Auto, Light, Dark), Voice cues (On, Off), Leg weight caps (number fields, with an "i"), Your data (Export, Import, "Go back to earlier data", Move code field), a red "Erase all data on this phone" text button with its confirm sheet, "Install on iPhone" behind More, a small app version line, and a footer line: Not medical advice, Help, Privacy, Terms. Also the "FormPilot has a new home: Move my workouts" banner.
20. **Profile:** grouped like the quiz chips: About you (name, kg or lb), Training (goals up to 3, a goal in your own words with an optional date, styles, places, equipment, focus areas up to 3, experience, weekdays, gym days, minutes), "Update my plan" when an answer changed, Limitations (switches with one line each: lower back, knees, shoulders, neck, wrists), Body and goals (age, height, sex, weight, goal weight, optional), When you train (4 time chips, an optional exact time, "Add to my calendar"), Typical energy. Then the "Plan for these answers" card with "See plans", a "Build my program" card, and the Pro "Daily food and water targets" card (calories, protein, water, plus its locked version). Disclaimer behind an "i".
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

**New: setup and mixed training**
31. **Setup, 7 questions, one per screen, big tap cards, almost no text:** (1) "What do you want?" up to 3 of: build muscle, get stronger, lose fat, more stamina, learn a skill, move without stiffness, better posture, more energy, less stress, build a habit, all-round fitness, plus "Something else" (own words, optional date). "Learn a skill" opens 4 small chips: push-up, pull-up, dip, one-leg squat. (2) "How do you like to train?" any of weights, calisthenics, cardio, mobility. (3) "Where will you train?" any of home, gym, outdoors, then "What do you have?" chips: nothing, dumbbells, bench, bands, pull-up bar, dip bars, bike, treadmill, rower, jump rope. (4) "Focus on anything?" up to 3 body parts or "Whole body". (5) "How experienced are you?" (6) "Which days can you train?" 7 weekday buttons, minutes 20 to 75, and "Which are gym days?" when both gym and another place are picked. (7) "Anything to protect?" Question 4 is skipped for people who only pick cardio or mobility, and equipment is optional when they only train outdoors. It must be obvious that several answers can be picked. A simple body picture for question 4 would help.
32. **"Train something else today" sheet** (from Today, also on rest days): focus, where, what you have, style, minutes, already filled in from the profile, and one "Start this workout" button. Plus the Today screen while it is on, with "Go back to today's own plan".
33. **Today for other kinds of training:** a calisthenics day (skill step first, for example "Next step to your first pull-up"), a cardio day with intervals, a mobility day, and the quiet line with the person's own goal and days left.

Deliver every screen in dark and light with prototype links between them, and add every new component to the tokens board.

---

## Prompt B: the website and the web pages

Design the FormPilot website in the same round 2 look, at mobile (390 px) and desktop (1440 px).

Keep it short and visual: headlines of 6 words or fewer, one line under each, no walls of text.

1. **Home page (welcome):**
   - Top nav: How it works, Safety, Pricing, FAQ and "Open the app" (a menu button on mobile).
   - Hero: Flight F logo, "Train safely. Get stronger.", one line, an "Open the app" button, a "Get it on Google Play" badge slot (hidden until the store listing is live), and a phone showing the real Today screen.
   - 3 benefits, each with a real app screen: a demo for every move, a plan that protects your back, the Something hurts button.
   - "Ways to train": weights, calisthenics, cardio, mobility, at home, at the gym or outdoors, alone or mixed.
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
   - "A demo for every move" (During a set)
   - "Built to protect your back" (Your plan is ready)
   - "Pain button, clear next step" (Something hurts result)
   - "See your progress" (Progress)
   - "Home, gym or outdoors" (setup question 3)
3. **App icon, 512 x 512:** the Flight F icon, full-bleed square (Google rounds the corners).

Export each image at the exact pixel size.

