# Train anywhere, any way: the contract (December 2026)

Why: setup forced ONE place (gym / dumbbells / home) and ONE goal (mostly muscle or fat). Real people mix.
Test cases that must work end to end: (1) at home with dumbbells, focus chest and belly; (2) calisthenics only,
no kit or a pull-up bar; (3) gym plus calisthenics; (4) cardio only; (5) gym on some days and home on others;
(6) 2 days a week, 20 minutes, "build a habit"; (7) mobility only.

## 1. Profile (profile.js owns it; all fields are ADDED, old ones stay valid and in step)
| field | values |
|---|---|
| goals | ordered, 1 to 3 of: muscle, strength, fat_loss, stamina, skill, mobility, posture, energy, stress, habit, general |
| skills | 0 to 2 of: push_up, pull_up, dip, one_leg_squat (used when goals has skill) |
| goalNote / goalDate | own words, max 80 characters / YYYY-MM-DD or null. Never sent to the AI. |
| styles | 1 to 4 of: weights, calisthenics, cardio, mobility |
| places | 1 to 3 of: home, gym, outdoors |
| kit | any of: dumbbells, bench, bands, pullup_bar, dip_bars, bike, treadmill, rower, rope (what they have at home or in the park) |
| trainDays | sorted Monday-first list of weekdays (0 = Sunday), 2 to 6 of them |
| gymDays | subset of trainDays; only used when places has gym AND home or outdoors |
| focus | as before (up to 3). Label for core is "Belly and core" |
| minutes | 20, 30, 45, 60, 75 |
| limits | adds wrists |

Old fields are derived from the new ones on every sanitize: goal (muscle + fat_loss = recomp, else the first of
muscle, strength, fat_loss, else general), daysPerWeek = trainDays.length, equipment = gym if places has gym, else
dumbbells if kit has dumbbells and bench, else home.
A profile WITHOUT the new fields is read as: gym -> places [gym], kit []; dumbbells -> places [home], kit
[dumbbells, bench]; home -> places [home], kit [dumbbells]; styles [weights]; goals from goal (recomp = muscle,
fat_loss); trainDays from daysPerWeek: 2 [1,4], 3 [1,3,5], 4 [1,2,4,5], 5 [1,2,3,5,6], 6 [1..6].
A patch to set() that names only an old field (goal, equipment, daysPerWeek) resets the matching new ones the same
way (goal keeps non-body goals such as stamina). The same reading is exported as FPProfile.normalize(p) and copied in
program.js norm(), because program.js must load alone in node.

## 2. Exercises
New files moves-strength.js, moves-upper.js, moves-lower.js, moves-cardio.js load after data.js, in that order, and add
to window.FP.exercises, FP.cues, FP.warmups, FP.cooldowns. tests/fixtures-moves.json is the agreed list: every id with
g, s, role, lvl, needs, style, type, lumbar, avoid, sides, iv. Data files carry those fields exactly.
- needs: a list of alternatives, each a list of tokens that must all be present; [] = anywhere. Tokens = kit values plus
  outdoors and gym. The gym place gives every kit token except outdoors, plus gym (machines, cables).
- avoid: body limits that remove the move. lumbar: true = loads the lower back (removed by the back limit).
- lvl: 1 anyone, 2 returning and up, 3 some experience. A lower-level person gets a higher one only if a slot is empty.
- iv (cardio): { work, rest, workLabel, restLabel, warm, cool } in seconds. minutes is the whole length.
- sides: true = a timed hold done on each side.

## 3. Program (program.js)
generate(profile, opts) keeps its output shape. Items may now contain cardio (minutes) and mobility moves. Each training day has
`place` ('gym' | 'home' | 'outdoors'); every move on that day must be possible there. FPProgram.session(profile, { places, kit,
styles, focus, minutes, variant, dow }) returns one Day for right now. Every goal must change the plan in a way
the "why" lines can state truthfully. Focus groups get clearly more weekly sets than the same plan without focus.
Core focus says plainly that core work builds the muscle, and that belly fat comes off the whole body through food, steps and time.

## 4. Plans (plans.js)
FPPlans.saveSetup(result) stores the plan made in setup as custom key `setup`, { setup: true, _u: 0, createdAt }, and makes it active.
It is free at any number of days and may be rebuilt from new answers in place; hand-built plans keep the 4-day free limit.

## 5. Today (app.js)
sessions[date].day (optional, a cleaned Day) replaces the plan's day for that date only: "Train something else today".
Interval cardio shows each work and easy phase on the timer with a sound at every change.

## Rules for everyone
Plain short words, no em dashes, no emoji, no medical claims, no promises of results. Titles of 6 words or fewer. Weights in kg in data.
Beginner safety first. Reuse existing classes and the round 2 look. No inline handlers. Existing users' data and active plan never change.
