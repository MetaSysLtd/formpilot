/* FormPilot ready-made plans. Sets window.FP_TEMPLATES (loaded after data.js, before plans.js).
   Each day uses the FP.days shape: { name, focus, mins, warm, cool, finisher, items: [{ ex, sets?, reps?, acc? }], cardio?, note? }
   or a rest day { name: 'Rest', focus, rest: true, items: [], cool, note }.
   The newer plans also carry styles, places and kit (what they need), and each of their days a place; their items may hold
   cardio ({ ex, minutes }) and mobility moves. A newer plan is left out when the exercise library lacks one of its moves.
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

  /* ---------- moves with minutes, and days with a place ---------- */
  function mins(ex, minutes) { return { ex: ex, minutes: minutes }; }
  function restEasy(dow) {
    return rest(dow, dow === 0 ? 'Rest day. A 20 to 30 minute easy walk is great. Drink water and aim for 7 to 8 hours of sleep.'
      : 'Rest day. An easy 20 to 30 minute walk and a few minutes of stretching help you recover faster.');
  }
  function week(place, days) {
    var o = {};
    for (var d = 0; d < 7; d++) {
      o[d] = days[d] || restEasy(d);
      if (days[d]) { o[d].finisher = false; if (!o[d].place) o[d].place = place; }
    }
    return o;
  }

  /* ---------- Calisthenics, 3 days (floor, chair, wall and table) ----------
     Every day: one push, one pull, one or two leg moves and core. Pulling without a bar is hard to find, so
     the towel row and floor moves for the upper back take turns. */
  var CALISTHENICS_3 = week('home', {
    1: { name: 'Bodyweight A', focus: 'Push, pull, legs and core', mins: 0, warm: 'home_full', cool: 'lower',
      items: [it('incline_push_up'), it('towel_row'), it('bodyweight_squat'), it('glute_bridge'), acc('reverse_snow_angel', 2), it('dead_bug', 2)],
      note: 'Hands on a sturdy table or counter for the push-ups. A lower surface makes them harder.' },
    3: { name: 'Bodyweight B', focus: 'Legs, shoulders and core', mins: 0, warm: 'home_full', cool: 'lower',
      items: [it('step_up'), it('knee_push_up'), it('prone_y_raise'), acc('wall_shoulder_tap', 2), acc('side_leg_raise'), it('plank', 2)],
      note: 'Use a low, solid step. Push-ups can be done with your knees down.' },
    5: { name: 'Bodyweight C', focus: 'Push, pull, legs and core', mins: 0, warm: 'home_full', cool: 'lower',
      items: [it('chair_squat'), it('incline_push_up'), it('towel_row'), it('hamstring_walkout'), acc('reverse_snow_angel', 2), it('side_plank', 2)] },
  });

  /* ---------- Gym and calisthenics, 4 days ----------
     Each day has a bodyweight skill or main first, while you are fresh, then weights for the same muscles. */
  var GYM_CALI_4 = week('gym', {
    1: { name: 'Upper A', focus: 'Pull-ups, chest and arms', mins: 0, warm: 'pull', cool: 'pull',
      items: [it('negative_pull_up'), it('db_bench_press'), it('inverted_row', 3), it('pike_push_up', 2), acc('face_pull', 2), acc('triceps_pushdown', 2)],
      note: 'Step up to the top of each pull-up and lower yourself slowly. Rest well between sets.' },
    2: { name: 'Lower A', focus: 'Legs, glutes and core', mins: 0, warm: 'lower', cool: 'lower',
      items: [it('reverse_lunge'), it('leg_press'), it('leg_curl'), it('single_leg_bridge', 2), acc('calf_raise'), it('dead_bug', 2)] },
    4: { name: 'Upper B', focus: 'Push-ups, back and shoulders', mins: 0, warm: 'upper', cool: 'upper',
      items: [it('push_up'), it('lat_pulldown'), it('db_shoulder_press', 2), it('single_arm_row'), acc('scap_pull_up', 2), acc('db_curl', 2)] },
    5: { name: 'Lower B', focus: 'Glutes, legs and core', mins: 0, warm: 'glute', cool: 'lower',
      items: [it('step_up'), it('db_hip_thrust'), it('leg_extension', 2), it('seated_leg_curl'), acc('side_leg_raise'), it('plank', 2)] },
  });

  /* ---------- Chest and belly at home, 4 days (dumbbells and floor) ----------
     Hard chest work on two days that are not in a row, each with rowing, legs on the days between, core on all 4. */
  var HOME_CHEST_CORE_4 = week('home', {
    1: { name: 'Chest and belly A', focus: 'Chest, back and core', mins: 0, warm: 'home_upper', cool: 'upper',
      items: [it('db_floor_press'), it('db_row'), acc('db_squeeze_press'), acc('db_curl', 2), it('dead_bug', 2), acc('crunch', 2)],
      note: 'Core work builds the muscle. Belly fat comes off the whole body, through food, steps and time.' },
    2: { name: 'Legs and belly A', focus: 'Legs, glutes and core', mins: 0, warm: 'home_full', cool: 'lower',
      items: [it('goblet_squat'), it('glute_bridge'), acc('side_leg_raise', 2), it('plank'), acc('reverse_crunch', 2)],
      cardio: { ex: 'indoor_march', minutes: 10, note: 'Easy pace: you can still talk. A walk outside is just as good.', optional: true } },
    4: { name: 'Chest and belly B', focus: 'Chest, back, shoulders and core', mins: 0, warm: 'home_upper', cool: 'upper',
      items: [it('db_floor_press'), it('db_row'), it('knee_push_up'), acc('db_lateral_raise', 2), acc('side_plank', 2), acc('mountain_climber', 2)] },
    5: { name: 'Legs and belly B', focus: 'Legs and core', mins: 0, warm: 'home_full', cool: 'lower',
      items: [it('step_up'), it('hamstring_walkout'), acc('wall_sit', 2), it('bird_dog'), acc('crunch', 2)],
      cardio: { ex: 'indoor_march', minutes: 10, note: 'Easy pace: you can still talk. A walk outside is just as good.', optional: true } },
  });

  /* ---------- Cardio, 3 days ----------
     One steady day, one day of short faster rounds, one longer easy day. Most of the time is easy on purpose. */
  var CARDIO_3 = week('outdoors', {
    1: { name: 'Steady walk', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('brisk_walk', 25)], note: 'Keep a pace where you can still talk in full sentences. Bad weather? March on the spot indoors.' },
    3: { name: 'Walk and jog', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('walk_run', 25)], note: 'Jog gently in the short rounds and walk until your breathing settles. Bad weather? Do the low-impact circuit indoors.' },
    6: { name: 'Longer easy walk', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('brisk_walk', 30)], note: 'Longer and easier than your other days. Add 5 minutes when it feels comfortable.' },
  });

  /* ---------- Cardio at home, 3 days ----------
     The same shape as the plan above for people who train indoors without a machine: everything is done on the spot. */
  var CARDIO_HOME_3 = week('home', {
    1: { name: 'Steady march', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('indoor_march', 15)], note: 'Keep a pace where you can still talk in full sentences. A walk outside is just as good.' },
    3: { name: 'Low-impact rounds', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('low_impact_circuit', 15)], note: 'Push a little in the work rounds and take the easy rounds truly easy. No jumping needed.' },
    6: { name: 'Longer easy mix', focus: 'Heart and lungs', mins: 0, warm: 'home_cardio', cool: 'cardio',
      items: [mins('indoor_march', 15), mins('low_impact_circuit', 10)], note: 'Longer and easier than your other days. Take the rounds gently and slow down any time.' },
  });

  /* ---------- Mobility, 3 days ----------
     Spine first, then hips, then shoulders, and a balance move to finish. Two rounds, never into pain. */
  var MOBILITY_3 = week('home', {
    1: { name: 'Hips and back', focus: 'Hips, back and balance', mins: 0, warm: 'mobility', cool: 'mobility',
      items: [it('cat_cow'), it('thoracic_rotation'), it('hip_flexor_stretch'), it('hip_switch'), it('hamstring_stretch'), it('single_leg_balance')],
      note: 'Move slowly and breathe out into each stretch. Stop before it hurts.' },
    3: { name: 'Shoulders and upper back', focus: 'Shoulders, upper back and ankles', mins: 0, warm: 'mobility', cool: 'mobility',
      items: [it('wall_angel'), it('thoracic_rotation'), it('doorway_stretch'), it('cat_cow'), it('ankle_rock'), it('childs_pose')],
      note: 'Keep your ribs down on the wall angels. A small range is fine.' },
    5: { name: 'Whole body mobility', focus: 'Hips, back, shoulders and ankles', mins: 0, warm: 'mobility', cool: 'mobility',
      items: [it('cat_cow'), it('hip_switch'), it('hip_flexor_stretch'), it('wall_angel'), it('ankle_rock'), it('hamstring_stretch'), it('single_leg_balance')] },
  });

  // minutes as the plan builder counts them (same formula as estimateMinutes in plans.js)
  function dayMins(day) {
    var m = (FP.warmups[day.warm].mins || 0) + (FP.cooldowns[day.cool].mins || 0);
    day.items.forEach(function (x) {
      var ex = FP.exercises[x.ex];
      if (ex.type === 'cardio') { m += x.minutes || ex.minutes || 10; return; }
      var top = (x.reps || ex.reps || [0, 10])[1] || 10;
      var work = ex.type === 'time' ? top : ex.amrap ? 40 : top * 4;
      if (ex.type === 'perSide' || (ex.type === 'time' && (ex.sides === true || /side plank/i.test(ex.name || '')))) work *= 2;
      m += ((x.sets || ex.sets || 3) * (work + (ex.rest || 75))) / 60 + 1;
    });
    if (day.cardio) m += day.cardio.minutes;
    return Math.max(5, Math.round(m / 5) * 5);
  }
  /** Only plans whose every move, warm-up and cool-down is in the library, with the minutes filled in. */
  function ready(t) {
    var keys = Object.keys(t.days), ok = keys.every(function (k) {
      var D = t.days[k];
      if (D.rest) return true;
      return !!FP.warmups[D.warm] && !!FP.cooldowns[D.cool] && (!D.cardio || !!FP.exercises[D.cardio.ex])
        && D.items.every(function (x) { return !!FP.exercises[x.ex]; });
    });
    if (ok) keys.forEach(function (k) { if (!t.days[k].rest) t.days[k].mins = dayMins(t.days[k]); });
    return ok;
  }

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
  ].concat([
    { id: 'calisthenics_3', name: 'Calisthenics, 3 days', level: 'new', daysPerWeek: 3, equipment: 'home', goal: 'general', backFriendly: false,
      styles: ['calisthenics'], places: ['home'], kit: [],
      blurb: 'Your own body weight, a sturdy table, a chair and a wall. Push, pull, legs and core in every session.',
      days: CALISTHENICS_3 },
    { id: 'gym_calisthenics_4', name: 'Gym and calisthenics, 4 days', level: 'returning', daysPerWeek: 4, equipment: 'gym', goal: 'strength', backFriendly: false,
      styles: ['weights', 'calisthenics'], places: ['gym'], kit: [],
      blurb: 'Bodyweight moves first while you are fresh, then weights for the same muscles. Builds towards pull-ups and strong push-ups.',
      days: GYM_CALI_4 },
    { id: 'home_chest_core_4', name: 'Dumbbell chest and core, 4 days', level: 'new', daysPerWeek: 4, equipment: 'home', goal: 'general', backFriendly: false,
      styles: ['weights', 'calisthenics'], places: ['home'], kit: ['dumbbells'],
      blurb: 'Dumbbells and the floor. Two chest days with rowing, two leg days, and belly work every time.',
      days: HOME_CHEST_CORE_4 },
    { id: 'cardio_3', name: 'Cardio, 3 days', level: 'new', daysPerWeek: 3, equipment: 'home', goal: 'general', backFriendly: false,
      styles: ['cardio'], places: ['outdoors'], kit: [],
      blurb: 'One steady walk, one day of walking and jogging, and one longer easy walk. All you need is shoes.',
      days: CARDIO_3 },
    { id: 'cardio_home_3', name: 'Cardio at home, 3 days', level: 'new', daysPerWeek: 3, equipment: 'home', goal: 'general', backFriendly: false,
      styles: ['cardio'], places: ['home'], kit: [],
      blurb: 'One steady march, one day of easy rounds and one longer mix. No machine and no jumping, just a little floor space.',
      days: CARDIO_HOME_3 },
    { id: 'mobility_3', name: 'Mobility, 3 days', level: 'new', daysPerWeek: 3, equipment: 'home', goal: 'general', backFriendly: false,
      styles: ['mobility'], places: ['home'], kit: [],
      blurb: 'Slow, calm sessions for hips, back and shoulders, plus balance. Good on its own or next to any sport.',
      days: MOBILITY_3 },
  ].filter(ready));
})();
