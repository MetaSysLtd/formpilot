# Exercise demo clips

Each clip is AI-made with ElevenLabs (Seedance 2.5 Flash, 480p, 6 s). The same start image is used as the first and last frame, so the clip loops. A clip goes into `videos.js` only after two separate frame-by-frame checks pass: one for safe form, one for visual glitches. The app shows the drawn animation for any exercise without a clip.

## Status (2026-12-12)

32 of 41 exercises have a clip. The full list is in `videos.js`.

The 9 below still use the drawn animation. Each one failed 2 or 3 tries with different prompts, so more prompt changes on this model will not fix them.

| Exercise id | What kept going wrong |
|---|---|
| db_bench_press | elbows lock straight with a pause at the top |
| incline_db_press | elbows lock straight with a pause at the top |
| lat_pulldown | torso rocks back about 20 to 30 degrees during the pull |
| cable_crossover | elbows bend more at the bottom, so it becomes a press |
| leg_press_high | goes far too deep (thigh almost touching the belly) |
| face_pull | rope crosses the mouth at the hold (the brother has a neck limit) |
| cable_reverse_fly | cables are not crossed, so there is no resistance |
| rear_delt_fly | turns into a front raise instead of raising out to the sides |
| incline_curl | elbows drift forward, grip turns, head comes off the pad |

## Plan for these 9: wait for the credit refill around 10 Jan 2027 (owner's decision)

On 2026-12-12 the owner chose to spend nothing more on these until the ElevenLabs credits refill, around 10 Jan 2027. About 38,000 credits were left on 2026-12-12.

After the refill, try one of these instead of rewording the prompt again:
1. A different video model.
2. Separate start and end images, where the end image shows the exact stop position. For example: the press with soft elbows at the top, the leg press at a 90 degree knee bend, or the pulldown with the torso held at a fixed 10 degree lean.

Keep the two-reviewer check. Keep a reserve of 20,000 credits.

The ElevenLabs flows that hold the earlier start images:
- push group: `WTkF9TUXMpTCuyWdAoxs`
- pull group: `dRH2NJoe09bdXYvhpA2c`
- legs group: `RDW3KPFAY4x4S9YoLYXR`
- core group: `hpdSdBgyV0euU7jQR3lg`

## Check on 2026-12-21

- The app has 32 clips, and `videos.js` lists the same 32. Nothing downloaded is waiting to be added.
- The ElevenLabs flows still hold 18 more clips for the 9 exercises above (bench 2, incline press 3, crossover 2, pulldown 3, face pull 3, leg press feet-high 2, rear delt fly 1, reverse fly 1, incline curl 1). All 18 failed the safety check, which is why none are in the app.
- Credits left on 2026-12-21: about 2,800, down from about 38,000 on 12 Dec; FormPilot spent none of that. One clip costs about 5,100, so nothing more can be made until the reset on 10 Jan 2027. After the reset, make them slowly, one at a time, still with the two-reviewer check.
