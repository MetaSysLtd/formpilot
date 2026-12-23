# Phone screenshot plan (6 shots)

Google Play needs 2 to 8 phone screenshots. To be eligible for promotion, use at least 4 at 1080 x 1920 (9:16). This plan makes 6, all 1080 x 1920 PNG.

Rules (Google Play): real app screens only, no device frames or hands, no prices or "sale" text anywhere in the image, no "free", "best" or "#1", nothing that looks made for children. Show what the app really does today.

## Set up once

1. Start the dev server with the fake AI and a Pro test email (port 5193 so it does not clash with anything else):
   ```
   PORT=5193 AI_FAKE=1 COMP_EMAILS=shots@example.com node dev-server.mjs
   ```
2. Open Chrome at `http://localhost:5193/?source=twa` (the `source=twa` part makes it look exactly like the Android app: Google Play wording, no website checkout).
3. DevTools > device toolbar: set a custom device **360 x 640, device pixel ratio 3**, mobile. Every screenshot is then 1080 x 1920. Use DevTools "Capture screenshot" (not "full size").
4. Use the dark theme (the default). Turn off the Chrome "Show rulers" and similar overlays.
5. Onboarding answers (gives a realistic mixed plan): goals **Build muscle** and **More stamina**, experience **Some experience**, ways **Weights** and **Calisthenics**, places **Home** and **Gym**, equipment **Dumbbells** and **Bench**, **4 days** a week, **45 minutes**, focus **Chest** and **Belly and core**, limit **Lower back** ticked, name left empty.
6. Settings > Account: sign in as `shots@example.com` with the code the dev server prints. The comp email gives Pro, so no ad slot and no upgrade prompts show up in the shots.
7. Log some history so the screens are not empty: do the first workout and log every set with sensible weights. Chrome cannot fake the date, so for the Progress shot either log over a few real days, or prepare a backup file with 2 to 3 weeks of sessions and load it with Settings > Your data > Import. Aim for at least 3 sessions.
8. Before each shot, close toasts and make sure no "offline" or "sync" banner is showing.

## The six shots

| # | Route and state | What it shows | Alt text (max 140 characters) |
|---|---|---|---|
| 1 | `#/` on a training day, after the daily check-in, scrolled to the top so the workout list and the "Ask your coach" tile show | Today's workout ready to go | Today's workout in FormPilot: a quick check-in, an Ask your coach tile and your warm-up ready to go. |
| 2 | `#/ex/goblet_squat/v` with the demo playing (pause on a mid-rep frame where the joint-angle guide is visible) | Form demo for every exercise | Goblet squat form demo with joint-angle guides and the tempo for each rep. |
| 3 | From Today, open the first exercise, log 2 sets, so the rest timer is counting down and the logged sets show | Logging sets and the rest timer | Logging sets with weight and reps while the rest timer counts down to the next set. |
| 4 | On an exercise screen, tap **Something hurts**, pick **Lower back** and a feeling, and capture the advice step | Safety built in | The Something hurts check: pick where it hurts and how it feels, and get a clear next step. |
| 5 | `#/progress` with the logged history, scrolled so a chart and recent bests show | Progress over weeks | Progress charts showing weights and sessions over the last few weeks. |
| 6 | `#/coach`: agree to the consent sheet, then tap the starter chip "What should I focus on this week?" and wait for the reply (the fake AI answers with a tappable exercise link and the "AI reply" label) | The AI coach (Pro) | Ask your coach: a short AI reply about this week's training with a tappable exercise and an AI reply label. |

Order in Play Console: 1, 2, 3, 4, 5, 6. The first three matter most because they show in search results.

## Checks before upload

- Every file is exactly 1080 x 1920 and under 8 MB (`file *.png` shows the size).
- No price, no "Go Pro" price line, no ad slot, no dev-only text (like "Development code") in any shot.
- Shot 6 shows the "AI reply" label and the Report button, and the coach's reply has no medical claims.
- If you later change the theme or the main screens, redo the shots so the listing matches the app.

## Optional: tablet screenshots

Android 16 ignores the portrait lock on tablets, so the app runs in landscape there. Once the large-screen layout is done, you can add tablet shots (at least 4, 1920 x 1080 landscape): use a custom DevTools device of 960 x 540 at pixel ratio 2, and take shots 1, 2, 5 and 6.


## Ready-made files

The six shots are already captured in `store/images/` (`phone-1.png` to `phone-6.png`, 1080 x 1920), plus `phone-1-alt.png` (Today's exercise list without the coach tile) and `feature-graphic.png` (1024 x 500). They were taken before the app covered home, outdoor, calisthenics, cardio and mobility training, so redo them with the steps above before uploading. The feature graphic (`store/feature-graphic.html`) still says "at the gym": change that line and export it again.
