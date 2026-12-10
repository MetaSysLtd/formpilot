/* FormPilot ready-made plans. Sets window.FP_TEMPLATES (loaded after data.js, before plans.js).
   Each day uses the FP.days shape: { name, focus, mins, warm, cool, finisher, items: [{ ex, sets?, reps?, acc? }], cardio?, note? }
   or a rest day { name: 'Rest', focus, rest: true, items: [], cool, note }.
   Every ex id must exist in FP.exercises, every warm in FP.warmups, every cool in FP.cooldowns.
   Programming notes (beginner coach rules):
   - 2 to 3 sets per exercise (the app already drops to 2 sets in weeks 1 and 2), reps 10 to 15, 2 reps left in the tank.
   - Pulling volume equal to or a little above pushing volume, for posture and shoulder health.
   - At most two exercises a day that load the lower back, machine or supported versions first.
   - mins = warm-up + cool-down + work and rest at full volume (week 3 on) + cardio, rounded to 5. */
(function () {
  'use strict';
  var FP = window.FP;
  if (!FP || !FP.days) { window.FP_TEMPLATES = []; return; }

  function it(ex, sets, reps) {
    var o = { ex: ex };
    if (sets) o.sets = sets;
    if (reps) o.reps = reps;
    return o;
  }
  // accessory: may be skipped on a low-energy day (isolation arm, lateral raise, crossover, rear delt, calf, abduction)
  function acc(ex, sets, reps) {
    var o = it(ex, sets, reps);
    o.acc = true;
    return o;
  }
  function rest(dow, note) {
    return {
      name: 'Rest', focus: dow === 0 ? 'Recovery day' : 'Recovery between sessions', rest: true, items: [],
      cool: dow === 0 ? 'sunday' : 'light',
      note: note || 'No lifting today. An easy 20 to 30 minute walk and a few minutes of stretching help you recover faster.',
    };
  }
  var WALK = 'No lifting today. A 20 to 30 minute easy walk is great. Drink water, eat some protein and aim for 7 to 8 hours of sleep.';

  /* ---------- Full body, 3 days (gym) ----------
     Mon A: machine squat pattern, machine press, vertical pull.
     Wed B: goblet squat, incline press, one-arm row, glutes and side shoulders.
     Fri C: no heavy leg compound (gives the back a break), bench, neutral pulldown, legs on machines, arms. */
  var FULL_BODY_3 = {
    1: { name: 'Full body A', focus: 'Legs, chest and back', mins: 60, warm: 'lower', cool: 'lower', finisher: false,
      items: [it('leg_press'), it('chest_press_machine'), it('lat_pulldown'), it('leg_curl'), it('face_pull', 2), it('dead_bug', 2)],
      cardio: { ex: 'bike', minutes: 10, note: 'Easy pace, level 4 to 5. You should still be able to talk.' },
      note: 'Start light on every machine. The first two weeks are about learning the moves, not lifting heavy.' },
    2: rest(2),
    3: { name: 'Full body B', focus: 'Glutes, shoulders and upper back', mins: 60, warm: 'glute', cool: 'lower', finisher: false,
      items: [it('goblet_squat'), it('incline_db_press'), it('single_arm_row'), it('glute_bridge'), acc('db_lateral_raise', 2), it('plank', 2)],
      cardio: { ex: 'bike', minutes: 10, note: 'Easy pace, level 4 to 5.', optional: true } },
    4: rest(4),
    5: { name: 'Full body C', focus: 'Chest, back and arms', mins: 55, warm: 'upper', cool: 'lower', finisher: false,
      items: [it('db_bench_press'), it('neutral_pulldown'), it('seated_leg_curl'), it('leg_extension', 2), acc('hammer_curl', 2), acc('triceps_pushdown', 2), it('bird_dog', 2)],
      note: 'No heavy leg move today, so your lower back gets a lighter day.' },
    6: rest(6),
    0: rest(0, WALK),
  };

  /* ---------- Upper / lower, 4 days (gym) ----------
     Upper days pull slightly more than they push. Lower days: one back-loading move on Tuesday, two on Friday. */
  var UPPER_LOWER_4 = {
    1: { name: 'Upper A', focus: 'Chest, back and arms', mins: 55, warm: 'upper', cool: 'upper', finisher: false,
      items: [it('chest_press_machine'), it('lat_pulldown'), it('single_arm_row'), it('db_shoulder_press', 2), it('face_pull', 2), acc('triceps_pushdown', 2), acc('db_curl', 2)] },
    2: { name: 'Lower A', focus: 'Quads and hamstrings', mins: 55, warm: 'lower', cool: 'lower', finisher: false,
      items: [it('leg_press'), it('leg_curl'), it('leg_extension', 2), it('glute_bridge'), acc('calf_raise'), it('dead_bug', 2)],
      cardio: { ex: 'bike', minutes: 10, note: 'Easy pace, level 4 to 5.' } },
    3: rest(3),
    4: { name: 'Upper B', focus: 'Upper chest, back and shoulders', mins: 50, warm: 'pull', cool: 'pull', finisher: false,
      items: [it('incline_db_press'), it('neutral_pulldown'), it('face_pull', 2), acc('rear_delt_fly', 2), acc('db_lateral_raise', 2), acc('overhead_triceps_ext', 2), acc('hammer_curl', 2)] },
    5: { name: 'Lower B', focus: 'Glutes and hamstrings', mins: 55, warm: 'glute', cool: 'lower', finisher: false,
      items: [it('goblet_squat'), it('db_hip_thrust'), it('seated_leg_curl'), acc('calf_raise'), it('pallof_press', 2)],
      cardio: { ex: 'bike', minutes: 10, note: 'Easy pace, level 4 to 5.', optional: true },
      note: 'Goblet squat and hip thrust both load the lower back a little. Keep the weights light and the back neutral.' },
    6: rest(6),
    0: rest(0, WALK),
  };

  /* ---------- Dumbbells at home, 3 days ----------
     Only dumbbell, bodyweight and mat exercises (no bench, no machines, no cables).
     The library has no dumbbell row yet, so pulling work comes from curls, the farmer's walk and bird dogs,
     and pushing volume is kept modest to stay balanced. */
  var HOME_WARM = 'Before the warm-up, march on the spot or walk briskly for 3 minutes until you feel warm.';
  var DB_HOME_3 = {
    1: { name: 'Home A', focus: 'Squat, push and core', mins: 40, warm: 'cardio', cool: 'lower', finisher: false,
      items: [it('goblet_squat'), it('push_up'), acc('hammer_curl'), it('glute_bridge'), it('dead_bug', 2)],
      note: HOME_WARM + ' Push-ups can be done with your knees down or hands on a sturdy table.' },
    2: rest(2),
    3: { name: 'Home B', focus: 'Legs, shoulders and carry', mins: 40, warm: 'cardio', cool: 'lower', finisher: false,
      items: [it('split_squat', 2), acc('db_lateral_raise', 2), it('farmers_walk'), acc('calf_raise'), it('bird_dog', 2), it('side_plank', 2)],
      note: HOME_WARM + ' For the farmer\'s walk, walk up and down a hallway or around the room.' },
    4: rest(4),
    5: { name: 'Home C', focus: 'Glutes, push and arms', mins: 50, warm: 'cardio', cool: 'upper', finisher: false,
      items: [it('walking_lunge'), it('glute_bridge', 3), it('push_up'), acc('db_curl'), it('plank', 2)],
      cardio: { ex: 'easy_cardio', minutes: 15, note: 'A brisk walk outside, or march on the spot. Optional.', optional: true },
      note: HOME_WARM + ' Short on space for lunges? Do split squats beside a wall instead.' },
    6: rest(6),
    0: rest(0, WALK),
  };

  window.FP_TEMPLATES = [
    { id: 'back_friendly_6', name: 'Back-friendly beginner, 6 days', level: 'new', daysPerWeek: 6, equipment: 'gym', goal: 'general', backFriendly: true,
      blurb: 'A gentle 6-day gym split with lower-back safety built in: machines first, weight caps on leg machines and an easier cardio and core day mid-week.',
      days: FP.days },
    { id: 'full_body_3', name: 'Full body, 3 days', level: 'new', daysPerWeek: 3, equipment: 'gym', goal: 'general', backFriendly: false,
      blurb: 'Monday, Wednesday and Friday at the gym. Every session works legs, chest and back, so missing one day is no big deal.',
      days: FULL_BODY_3 },
    { id: 'upper_lower_4', name: 'Upper/lower, 4 days', level: 'some', daysPerWeek: 4, equipment: 'gym', goal: 'strength', backFriendly: false,
      blurb: 'Two upper-body and two lower-body days. More time per muscle, good once you know your way around the gym.',
      days: UPPER_LOWER_4 },
    { id: 'db_home_3', name: 'Dumbbells at home, 3 days', level: 'new', daysPerWeek: 3, equipment: 'dumbbells', goal: 'general', backFriendly: false,
      blurb: 'Train at home with a pair of dumbbells and a mat. No bench or machines needed. About 40 to 50 minutes, three times a week.',
      days: DB_HOME_3 },
  ];
})();
