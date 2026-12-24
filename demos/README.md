# Exercise demo clips

A clip goes into `videos.js` only after a frame-by-frame check for safe form and visual glitches. The app shows the drawn
animation for any exercise without a clip.

## Status (2026-12-24)

All 41 exercises of the first plan have a clip:

- **32 AI-made clips** (ElevenLabs, Seedance 2.5 Flash, 480p, 6 s), made 10 to 12 December 2026.
- **9 3D clips** (960 x 540 rendered, cropped to 16:10, 6.5 s), made 24 December 2026 without ElevenLabs: `db_bench_press`, `incline_db_press`,
  `lat_pulldown`, `cable_crossover`, `leg_press_high`, `face_pull`, `cable_reverse_fly`, `rear_delt_fly`, `incline_curl`.
  These are the 9 that failed the form check 18 times as AI video.

The 76 exercises added on 23 December use the drawn animation. The same 3D athlete can do them too.

## How the 3D clips work

`tools/demo3d/` poses a 3D athlete from the numbers in `data.js` (joint angles, stop points, tempo 2-1-3) and renders it with Blender, so the form
is set, not guessed. The working muscles glow and get brighter as the muscle works. `tools/demo3d/README.md` has the commands.
The body is the MakeHuman base mesh, which is CC0 (public domain, commercial use allowed).

| Exercise id | What went wrong as AI video | What the 3D clip does |
|---|---|---|
| db_bench_press, incline_db_press | elbows locked straight at the top | elbows stop at about 147 degrees |
| lat_pulldown | torso rocked back 20 to 30 degrees | torso fixed at a 10 degree lean |
| cable_crossover | elbows bent more at the bottom | elbows stay at 157 to 160 degrees |
| leg_press_high | went far too deep | knees stop at about 90 degrees |
| face_pull | rope crossed the mouth | rope finishes at the forehead, neck still |
| cable_reverse_fly | cables not crossed | cables crossed, arms open to a T |
| rear_delt_fly | turned into a front raise | arms open straight out to the sides |
| incline_curl | elbows drifted, head left the pad | upper arms and head do not move |
