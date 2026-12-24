# Phone screenshot plan (6 shots)

Google Play needs 2 to 8 phone screenshots. To be eligible for promotion, use at least 4 at 1080 x 1920 (9:16). This plan makes 6, all 1080 x 1920 PNG.

Rules (Google Play): real app screens, captions of 3 to 5 words, no prices or "sale" text anywhere in the image, no "free", "best" or "#1", nothing that looks made for children. Show what the app really does today.

## How to take them

`tools/store-shots.mjs` takes all six and the feature graphic into `store/images/`. The two commands are at the top of that file. Each picture is
a real app screen (free edition, dark theme, sample workouts) under a short caption. Change a caption in `CAPTIONS` in that file.

## The six shots

| # | Screen | Caption | Alt text (max 140 characters) |
|---|---|---|---|
| 1 | Today, on a training day | Today's workout, ready | Today in FormPilot: a 45 minute workout, a Start workout button and the list of exercises. |
| 2 | During a set, with the demo | A demo for every move | A set in FormPilot: the exercise demo on top, with reps and weight to log below. |
| 3 | Your plan is ready, at the end of setup | Built to protect your back | A 3 day plan made from the setup answers, careful with the lower back. |
| 4 | Something hurts | Pain button, clear next step | The Something hurts check: pick where it hurts and how it feels, then get advice. |
| 5 | Progress | See your progress | Progress: day streak, workouts, weight lifted this week and the last 4 weeks. |
| 6 | Setup question 3 | Home, gym or outdoors | Setup asks where you train, home, gym or outdoors, and what equipment you have. |

Order in Play Console: 1, 2, 3, 4, 5, 6. The first three matter most because they show in search results.

## Checks before upload

- Every file is exactly 1080 x 1920 and under 8 MB (`file *.png` shows the size).
- No price, no ad slot, no dev-only text and no AI coach in any picture.
- If you later change the theme or the main screens, run the tool again so the listing matches the app.

## Optional: tablet screenshots

Android 16 ignores the portrait lock on tablets, so the app runs in landscape there. Once the large-screen layout is done, you can add tablet shots (at least 4, 1920 x 1080 landscape): use a custom DevTools device of 960 x 540 at pixel ratio 2, and take shots 1, 2, 5 and 6.


## Ready-made files

`phone-1.png` to `phone-6.png` and `feature-graphic.png` in `store/images/`.
