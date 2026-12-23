/* FormPilot program generator: builds a full custom plan from the profile (goals, places, kit, styles, days,
   minutes, experience, limits, focus areas and typical energy) using only the exercise library (data.js and
   the moves-*.js files). Sets window.FPProgram. generate(), session() and allowed() are pure and deterministic,
   and also load in node (module.exports) for tests. Touches FPApp, FPAccount, FPProfile and FPPlans only at
   call time. The output uses exactly the plan builder's Day shape, so a generated plan can be edited in
   #/plans/edit. The contract is docs/ANYWHERE-SPEC.md. */
(function () {
  'use strict';

  const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first, 0 = Sunday
  const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core'];
  const MAX_ITEMS = 12;
  const MIN_ITEMS = 3;
  const MAX_LUMBAR = 2;
  const FREE_DAYS = 4;
  const REST_NOTE = 'No lifting today. An easy 20 to 30 minute walk and a few minutes of stretching help you recover faster.';
  const FAT_REST_NOTE = 'No lifting today. A brisk 30 minute walk helps with fat loss and recovery. Drink water and get some sleep.';
  const PLAIN_REST_NOTE = 'Rest day. An easy walk or a few minutes of gentle stretching is plenty. Your body gets fitter while it rests.';
  const WALK_NOTE = 'Finish with 10 to 15 minutes of brisk walking or marching on the spot.';
  const SHORT_WALK_NOTE = 'Some time left later today? Add a 10 minute brisk walk.';
  const CARDIO_NOTE = 'Easy pace: you can still talk.';
  // the honest line about belly fat (docs/ANYWHERE-SPEC.md, section 3)
  const BELLY_LINE = 'Core work builds the muscle. Belly fat comes off the whole body, through food, steps and time.';

  const GOAL_LABEL = { muscle: 'Build muscle', fat_loss: 'Lose fat', recomp: 'Lose fat and build muscle', strength: 'Get stronger', general: 'General fitness' };
  const GOALS_LABEL = { muscle: 'Build muscle', strength: 'Get stronger', fat_loss: 'Lose fat', stamina: 'More stamina', skill: 'Learn a skill', mobility: 'Move freely', posture: 'Better posture', energy: 'More energy', stress: 'Less stress', habit: 'Build a habit', general: 'General fitness' };
  const GOAL_WHY = { muscle: 'build muscle', fat_loss: 'keep your muscle while you lose fat', recomp: 'build muscle while you lose fat', strength: 'build strength safely', general: 'keep you fit and strong' };
  const GROUP_LABEL = { chest: 'chest', back: 'back', shoulders: 'shoulders', arms: 'arms', legs: 'legs', glutes: 'glutes', core: 'core' };
  const LIMIT_LABEL = { back: 'lower-back', knees: 'knee', shoulders: 'shoulder', neck: 'neck', wrists: 'wrist' };
  const LIMIT_WHY = { back: 'moves that load the lower back', knees: 'deep squats and lunges', shoulders: 'overhead and heavy pressing', neck: 'moves that strain the neck', wrists: 'moves that lean on bent wrists' };
  const LEVEL_LABEL = { new: 'New to training', returning: 'Coming back', some: 'Some experience' };
  const STYLE_LABEL = { weights: 'Weights', calisthenics: 'Calisthenics', cardio: 'Cardio', mobility: 'Mobility' };
  const PLACE_LABEL = { home: 'Home', gym: 'Gym', outdoors: 'Outdoors' };
  const SKILL_LABEL = { push_up: 'push-ups', pull_up: 'pull-ups', dip: 'dips', one_leg_squat: 'one-leg squats' };
  const LEVEL_NUM = { new: 1, returning: 2, some: 3 };

  // ---------------- profile values (same lists as profile.js) ----------------
  const GOAL_KEYS = Object.keys(GOALS_LABEL);
  const BODY_GOALS = ['muscle', 'strength', 'fat_loss'];
  const GENTLE = ['energy', 'stress', 'habit'];
  const SKILL_KEYS = Object.keys(SKILL_LABEL);
  const STYLE_KEYS = Object.keys(STYLE_LABEL);
  const PLACE_KEYS = Object.keys(PLACE_LABEL);
  const KIT_KEYS = ['dumbbells', 'bench', 'bands', 'pullup_bar', 'dip_bars', 'bike', 'treadmill', 'rower', 'rope'];
  const KIT_LABEL = { dumbbells: 'dumbbells', bench: 'bench', bands: 'bands', pullup_bar: 'pull-up bar', dip_bars: 'dip bars', bike: 'bike', treadmill: 'treadmill', rower: 'rower', rope: 'skipping rope' };
  // what nobody carries to a park (the exercise bike, not a road bike)
  const INDOOR_KIT = ['bench', 'bike', 'treadmill', 'rower'];
  const LOAD_KIT = ['dumbbells', 'bands'];
  const DAYS_FOR = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };

  // ---------------- exercise tags (the 41 original moves; newer moves carry g, s, role, lvl, needs and style) ----------------
  const TAGS = {
    chest_press_machine: { g: 'chest', s: 'press', role: 'main' }, db_bench_press: { g: 'chest', s: 'press', role: 'main' },
    incline_db_press: { g: 'chest', s: 'press', role: 'main' }, push_up: { g: 'chest', s: 'press', role: 'main' },
    cable_crossover: { g: 'chest', s: 'fly', role: 'acc' },
    lat_pulldown: { g: 'back', s: 'vertical', role: 'main' }, neutral_pulldown: { g: 'back', s: 'vertical', role: 'main' },
    floor_cable_row: { g: 'back', s: 'horizontal', role: 'main' }, single_arm_row: { g: 'back', s: 'horizontal', role: 'main' },
    face_pull: { g: 'back', s: 'upper', role: 'acc' }, cable_reverse_fly: { g: 'back', s: 'upper', role: 'acc' },
    db_shoulder_press: { g: 'shoulders', s: 'press', role: 'main' },
    db_lateral_raise: { g: 'shoulders', s: 'lateral', role: 'acc' }, cable_lateral_raise: { g: 'shoulders', s: 'lateral', role: 'acc' },
    rear_delt_fly: { g: 'shoulders', s: 'rear', role: 'acc' },
    db_curl: { g: 'arms', s: 'biceps', role: 'acc' }, hammer_curl: { g: 'arms', s: 'biceps', role: 'acc' }, incline_curl: { g: 'arms', s: 'biceps', role: 'acc' },
    triceps_pushdown: { g: 'arms', s: 'triceps', role: 'acc' }, overhead_triceps_ext: { g: 'arms', s: 'triceps', role: 'acc' },
    leg_press: { g: 'legs', s: 'quad', role: 'main' }, goblet_squat: { g: 'legs', s: 'quad', role: 'main' },
    split_squat: { g: 'legs', s: 'quad', role: 'main' }, walking_lunge: { g: 'legs', s: 'quad', role: 'main' },
    leg_extension: { g: 'legs', s: 'quadiso', role: 'acc' }, leg_curl: { g: 'legs', s: 'ham', role: 'acc' },
    seated_leg_curl: { g: 'legs', s: 'ham', role: 'acc' }, calf_raise: { g: 'legs', s: 'calf', role: 'acc' },
    db_hip_thrust: { g: 'glutes', s: 'hinge', role: 'main' }, leg_press_high: { g: 'glutes', s: 'hinge', role: 'main' },
    glute_bridge: { g: 'glutes', s: 'hinge', role: 'acc' }, cable_hip_abduction: { g: 'glutes', s: 'abd', role: 'acc' },
    plank: { g: 'core', s: 'core', role: 'acc' }, side_plank: { g: 'core', s: 'core', role: 'acc' }, dead_bug: { g: 'core', s: 'core', role: 'acc' },
    bird_dog: { g: 'core', s: 'core', role: 'acc' }, pallof_press: { g: 'core', s: 'core', role: 'acc' }, farmers_walk: { g: 'core', s: 'carry', role: 'acc' },
    bike: { g: 'cardio', s: 'cardio', role: 'acc' }, easy_cardio: { g: 'cardio', s: 'cardio', role: 'acc' }, rowing_machine: { g: 'cardio', s: 'cardio', role: 'acc' },
  };
  // needs of the original cardio moves (the rest is worked out from their equipment)
  const NEEDS_OF = { bike: [['bike']], easy_cardio: [['bike'], ['treadmill'], ['outdoors'], ['gym']], rowing_machine: [['rower']] };

  // Candidate order per slot and level (base = new and returning, unless there is a list for new). pool() then puts moves of the wanted style
  // first and drops moves above the person's level while an easier one exists.
  const CANDS = {
    'chest/press': {
      new: ['chest_press_machine', 'db_bench_press', 'incline_db_press', 'db_floor_press', 'band_chest_press', 'incline_push_up', 'push_up', 'knee_push_up'],
      base: ['chest_press_machine', 'db_bench_press', 'incline_db_press', 'db_floor_press', 'band_chest_press', 'push_up', 'wide_push_up', 'incline_push_up', 'knee_push_up'],
      some: ['db_bench_press', 'incline_db_press', 'chest_press_machine', 'db_floor_press', 'band_chest_press', 'bar_dip', 'decline_push_up', 'push_up', 'wide_push_up', 'incline_push_up', 'knee_push_up'],
    },
    'chest/fly': ['cable_crossover', 'db_squeeze_press', 'db_floor_fly'],
    'back/vertical': {
      base: ['lat_pulldown', 'neutral_pulldown', 'band_pulldown', 'negative_pull_up', 'scap_pull_up', 'dead_hang'],
      some: ['lat_pulldown', 'neutral_pulldown', 'band_pulldown', 'pull_up', 'chin_up', 'negative_pull_up', 'scap_pull_up', 'dead_hang'],
    },
    'back/horizontal': ['single_arm_row', 'floor_cable_row', 'db_row', 'band_row', 'inverted_row', 'towel_row'],
    'back/upper': ['face_pull', 'cable_reverse_fly', 'band_pull_apart', 'reverse_snow_angel', 'prone_y_raise'],
    'shoulders/press': ['db_shoulder_press', 'db_kneeling_press', 'pike_push_up', 'wall_shoulder_tap'],
    'shoulders/lateral': ['db_lateral_raise', 'cable_lateral_raise'],
    'shoulders/rear': ['rear_delt_fly', 'db_reverse_fly'],
    'arms/biceps': ['db_curl', 'hammer_curl', 'incline_curl', 'band_curl'],
    'arms/triceps': ['triceps_pushdown', 'overhead_triceps_ext', 'db_floor_triceps', 'band_pressdown', 'diamond_push_up', 'dip_support'],
    'legs/quad': {
      base: ['leg_press', 'goblet_squat', 'db_split_squat', 'bodyweight_squat', 'step_up', 'split_squat', 'reverse_lunge', 'walking_lunge', 'chair_squat'],
      some: ['goblet_squat', 'leg_press', 'db_split_squat', 'bulgarian_split_squat', 'reverse_lunge', 'single_leg_chair_squat', 'split_squat', 'walking_lunge', 'step_up', 'bodyweight_squat', 'chair_squat'],
    },
    'legs/quadiso': ['leg_extension', 'wall_sit'],
    'legs/ham': ['seated_leg_curl', 'leg_curl', 'db_rdl', 'hamstring_walkout'],
    'legs/calf': ['calf_raise', 'single_leg_calf_raise'],
    'glutes/hinge': { base: ['leg_press_high', 'db_hip_thrust', 'single_leg_bridge', 'glute_bridge'], some: ['db_hip_thrust', 'leg_press_high', 'single_leg_bridge', 'glute_bridge'] },
    'glutes/abd': ['cable_hip_abduction', 'glute_bridge', 'band_side_step', 'side_leg_raise'],
    'core/core': {
      base: ['dead_bug', 'plank', 'reverse_crunch', 'bird_dog', 'crunch', 'leg_raise', 'bicycle_crunch', 'pallof_press', 'side_plank', 'mountain_climber', 'hanging_knee_raise', 'plank_shoulder_tap', 'hollow_hold', 'farmers_walk'],
      some: ['plank', 'leg_raise', 'hanging_knee_raise', 'dead_bug', 'bicycle_crunch', 'hollow_hold', 'reverse_crunch', 'side_plank', 'pallof_press', 'plank_shoulder_tap', 'bird_dog', 'crunch', 'mountain_climber', 'farmers_walk'],
    },
  };
  // fine for anyone in any style: no loaded version is needed
  const UNIVERSAL = { glute_bridge: 1, calf_raise: 1, side_leg_raise: 1 };
  // stand-ins for machines and benches: at the gym they come after the real thing
  const HOME_SUB = { db_floor_press: 1, db_squeeze_press: 1, db_floor_fly: 1, db_floor_triceps: 1, band_row: 1, band_pulldown: 1, band_pull_apart: 1, band_chest_press: 1, band_curl: 1, band_pressdown: 1, band_side_step: 1, towel_row: 1 };
  // too easy to come first for someone with experience
  const EASY = { incline_push_up: 1, knee_push_up: 1, bodyweight_squat: 1, chair_squat: 1, wall_shoulder_tap: 1, scap_pull_up: 1, dead_hang: 1, towel_row: 1, step_up: 1 };
  const STARTER = { knee_push_up: 1, chair_squat: 1, scap_pull_up: 1, dead_hang: 1, towel_row: 1 };
  // when a main slot is empty, the next allowed move in the group takes it (this order)
  const GROUP_SUBS = {
    chest: ['chest/press', 'chest/fly'],
    back: ['back/vertical', 'back/horizontal', 'back/upper'],
    shoulders: ['shoulders/press', 'shoulders/lateral', 'shoulders/rear'],
    arms: ['arms/biceps', 'arms/triceps'],
    legs: ['legs/quad', 'legs/quadiso', 'legs/ham', 'legs/calf'],
    glutes: ['glutes/hinge', 'glutes/abd'],
    core: ['core/core'],
  };
  // extra slot for a focus area: the first sub that gives a move not already in the day
  const FOCUS_SUBS = {
    chest: ['chest/fly', 'chest/press'],
    back: ['back/upper', 'back/horizontal', 'back/vertical'],
    shoulders: ['shoulders/lateral', 'shoulders/rear', 'shoulders/press'],
    arms: ['arms/biceps', 'arms/triceps'],
    legs: ['legs/quadiso', 'legs/ham', 'legs/calf', 'legs/quad'],
    glutes: ['glutes/abd', 'glutes/hinge'],
    core: ['core/core'],
  };

  // ---------------- safety rules ----------------
  const BLOCK = {
    knees: ['goblet_squat', 'split_squat', 'walking_lunge', 'bird_dog'],
    shoulders: ['db_shoulder_press', 'overhead_triceps_ext', 'incline_db_press', 'db_bench_press', 'cable_crossover', 'lat_pulldown', 'side_plank'],
    neck: ['db_shoulder_press', 'farmers_walk'],
    wrists: ['push_up', 'bird_dog'],
  };
  // a caution that says to stop or skip for this body part conflicts with that limit
  const CAUTION_CONFLICT = {
    back: /lumbar alert/i,
    knees: /knee pain/i,
    shoulders: /shoulder pain/i,
    neck: /neck pain/i,
    wrists: /wrist pain/i,
  };
  const LIMIT_KEYS = ['back', 'knees', 'shoulders', 'neck', 'wrists'];

  // copies of plans.js classification (kept here so node tests do not need plans.js; behaviour must match)
  const MUSCLE_OF = {
    chest_press_machine: 'chest', db_bench_press: 'chest', incline_db_press: 'chest', cable_crossover: 'chest', push_up: 'chest',
    db_shoulder_press: 'shoulders', db_lateral_raise: 'shoulders', cable_lateral_raise: 'shoulders', rear_delt_fly: 'shoulders', face_pull: 'shoulders',
    lat_pulldown: 'back', neutral_pulldown: 'back', floor_cable_row: 'back', single_arm_row: 'back', cable_reverse_fly: 'back', farmers_walk: 'back',
    triceps_pushdown: 'arms', overhead_triceps_ext: 'arms', db_curl: 'arms', hammer_curl: 'arms', incline_curl: 'arms',
    goblet_squat: 'legs', split_squat: 'legs', leg_press: 'legs', leg_extension: 'legs', leg_curl: 'legs', seated_leg_curl: 'legs', calf_raise: 'legs', walking_lunge: 'legs',
    leg_press_high: 'glutes', db_hip_thrust: 'glutes', glute_bridge: 'glutes', cable_hip_abduction: 'glutes',
    plank: 'core', bird_dog: 'core', dead_bug: 'core', pallof_press: 'core', side_plank: 'core',
    rowing_machine: 'cardio', bike: 'cardio', easy_cardio: 'cardio',
  };
  const EQUIP_OF = {
    chest_press_machine: 'machine', lat_pulldown: 'machine', neutral_pulldown: 'machine', leg_press: 'machine', leg_press_high: 'machine', leg_extension: 'machine', leg_curl: 'machine', seated_leg_curl: 'machine', rowing_machine: 'machine', bike: 'machine', easy_cardio: 'machine',
    cable_crossover: 'cable', triceps_pushdown: 'cable', overhead_triceps_ext: 'cable', floor_cable_row: 'cable', face_pull: 'cable', single_arm_row: 'cable', cable_reverse_fly: 'cable', pallof_press: 'cable', cable_lateral_raise: 'cable', cable_hip_abduction: 'cable',
    db_bench_press: 'dumbbells', incline_db_press: 'dumbbells', db_shoulder_press: 'dumbbells', db_curl: 'dumbbells', hammer_curl: 'dumbbells', incline_curl: 'dumbbells', goblet_squat: 'dumbbells', db_lateral_raise: 'dumbbells', db_hip_thrust: 'dumbbells', farmers_walk: 'dumbbells', rear_delt_fly: 'dumbbells',
    plank: 'bodyweight', bird_dog: 'bodyweight', split_squat: 'bodyweight', calf_raise: 'bodyweight', dead_bug: 'bodyweight', push_up: 'bodyweight', walking_lunge: 'bodyweight', glute_bridge: 'bodyweight', side_plank: 'bodyweight',
  };
  const NEEDS_BENCH = /bench/i;

  // ---------------- small helpers ----------------
  const has = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const inn = (list, v) => Array.isArray(list) && list.indexOf(v) >= 0;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const undash = (s) => String(s == null ? '' : s).replace(/\s*\u2014\s*/g, ': ');
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const W = () => (typeof window !== 'undefined' ? window : {});
  const defaultFp = () => W().FP || { exercises: {}, days: {}, warmups: {}, cooldowns: {} };
  const listText = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);
  const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // "Upper-back rotation" -> "upper-back rotation", without the bracket
  const shortName = (ex) => { const s = undash(ex && ex.name).replace(/\s*\(.*?\)/g, '').trim(); return s ? s[0].toLowerCase() + s.slice(1) : ''; };

  function muscleOf(id, fp) {
    const ex = (fp.exercises || {})[id];
    if (ex && typeof ex.g === 'string' && ex.g) return ex.g;
    if (has(MUSCLE_OF, id)) return MUSCLE_OF[id];
    if (!ex) return 'core';
    if (ex.type === 'cardio') return 'cardio';
    const m = fold(ex.muscle);
    if (/chest/.test(m)) return 'chest';
    if (/glute/.test(m)) return 'glutes';
    if (/quad|thigh|hamstring|calf|calves|leg/.test(m)) return 'legs';
    if (/lat|back|row/.test(m)) return 'back';
    if (/shoulder|delt/.test(m)) return 'shoulders';
    if (/bicep|tricep|arm|forearm/.test(m)) return 'arms';
    return 'core';
  }
  const KIT_CLASS = { gym: 'machine', bike: 'machine', treadmill: 'machine', rower: 'machine', dumbbells: 'dumbbells', bench: 'dumbbells', bands: 'bands', pullup_bar: 'pullup_bar', dip_bars: 'dip_bars', rope: 'rope', outdoors: 'bodyweight' };
  function equipOf(id, fp) {
    const ex = (fp.exercises || {})[id];
    if (ex && Array.isArray(ex.needs)) {
      const alt = ex.needs[0];
      return Array.isArray(alt) && alt.length ? KIT_CLASS[alt[0]] || 'bodyweight' : 'bodyweight';
    }
    if (has(EQUIP_OF, id)) return EQUIP_OF[id];
    if (!ex) return 'bodyweight';
    const e = fold(ex.equip);
    if (/cable|pulley/.test(e)) return 'cable';
    if (/machine|bike|treadmill|elliptical|rower|rowing/.test(e)) return 'machine';
    if (/dumbbell|kettlebell/.test(e)) return 'dumbbells';
    return 'bodyweight';
  }
  /** { g, s, role } from the exercise itself, else from the built-in table. */
  function tagOf(id, fp) {
    const ex = (fp.exercises || {})[id];
    if (ex && typeof ex.g === 'string' && ex.g) return { g: ex.g, s: ex.s || 'other', role: ex.role === 'main' ? 'main' : 'acc' };
    if (has(TAGS, id)) return TAGS[id];
    const g = ex && ex.type === 'cardio' ? 'cardio' : muscleOf(id, fp);
    return { g, s: 'other', role: 'acc' };
  }
  /** What the move needs: a list of alternatives, each a list of tokens; [] = anywhere. */
  function needsOf(id, fp) {
    const ex = (fp.exercises || {})[id];
    if (!ex) return [['nothing']];
    if (Array.isArray(ex.needs)) return ex.needs;
    if (has(NEEDS_OF, id)) return NEEDS_OF[id];
    const q = equipOf(id, fp);
    if (q === 'machine' || q === 'cable') return [['gym']];
    if (q === 'dumbbells') return [NEEDS_BENCH.test(ex.equip || '') ? ['dumbbells', 'bench'] : ['dumbbells']];
    return [];
  }
  function styleOf(id, fp) {
    const ex = (fp.exercises || {})[id];
    if (ex && inn(STYLE_KEYS, ex.style)) return ex.style;
    if (ex && ex.type === 'cardio') return 'cardio';
    return equipOf(id, fp) === 'bodyweight' ? 'calisthenics' : 'weights';
  }
  // a full push-up is the step after push-ups with raised hands and on the knees
  const LVL = { push_up: 2 };
  const lvlOf = (id, fp) => { const ex = (fp.exercises || {})[id]; return (ex && Number(ex.lvl)) || LVL[id] || 1; };
  const repsOf = (it, ex) => (Array.isArray(it.reps) && it.reps.length === 2 ? it.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12]);
  const bothSides = (ex) => ex.type === 'perSide' || (ex.type === 'time' && (ex.sides === true || /side plank/i.test(ex.name || '')));

  /** Same formula as FPPlans.estimateMinutes. */
  function estimateMinutes(day, fp) {
    fp = fp || defaultFp();
    if (!day || day.rest) return 0;
    return Math.max(5, Math.round(rawMinutes(day, fp) / 5) * 5);
  }
  function rawMinutes(day, fp) {
    const X = fp.exercises || {};
    let m = ((fp.warmups && fp.warmups[day.warm]) || {}).mins || 0;
    m += ((fp.cooldowns && fp.cooldowns[day.cool]) || {}).mins || 0;
    (day.items || []).forEach((it) => {
      const ex = X[it.ex]; if (!ex) return;
      if (ex.type === 'cardio') { m += it.minutes || ex.minutes || 10; return; }
      const sets = it.sets || ex.sets || 3;
      const top = repsOf(it, ex)[1] || 10;
      let work = ex.type === 'time' ? top : ex.amrap ? 40 : top * 4;
      if (bothSides(ex)) work *= 2;
      m += (sets * (work + (ex.rest || 75))) / 60 + 1;
    });
    if (day.cardio) m += day.cardio.minutes || 0;
    return m;
  }
  // same rules as plans.js guessWarm / coolFor / restDay
  function guessWarm(items, fp, place) {
    const c = { legs: 0, glutes: 0, back: 0, push: 0, cardio: 0, core: 0, mobility: 0 };
    items.forEach((it) => {
      const g = muscleOf(it.ex, fp);
      if (g === 'chest' || g === 'shoulders' || g === 'arms') c.push++; else if (has(c, g)) c[g]++;
    });
    const upper = c.back + c.push, lower = c.legs + c.glutes, away = place === 'home' || place === 'outdoors';
    // the first big move decides when a day trains both halves: nobody squats after warming up the arms only
    const first = items.map((it) => muscleOf(it.ex, fp)).find((g) => ['core', 'cardio', 'mobility'].indexOf(g) < 0);
    const legsFirst = first === 'legs' || first === 'glutes';
    let kind = 'upper';
    if (lower > 0 && (lower >= upper || legsFirst)) kind = c.glutes > c.legs ? 'glute' : 'lower';
    else if (c.back > c.push) kind = 'pull';
    else if (upper === 0) kind = c.mobility > c.core && !c.cardio && has(fp.warmups, 'mobility') ? 'mobility' : 'cardio';
    if (!away || kind === 'mobility') return kind;
    // away from the gym: no bike in the warm-up
    const home = lower > 0 && upper > 0 && (legsFirst || Math.min(lower, upper) * 2 >= Math.max(lower, upper)) ? 'home_full' : { glute: 'home_lower', lower: 'home_lower', pull: 'home_pull', cardio: 'home_cardio' }[kind] || 'home_upper';
    return has(fp.warmups, home) ? home : kind;
  }
  const coolFor = (warm) => ({ lower: 'lower', glute: 'lower', pull: 'pull', cardio: 'cardio', home_lower: 'lower', home_full: 'lower', home_pull: 'pull', home_cardio: 'cardio', short_lower: 'lower', mobility: 'mobility' }[warm] || 'upper');
  function restDay(d, note) {
    return { name: 'Rest', focus: d === 0 ? 'Recovery day' : 'Recovery between sessions', rest: true, items: [], cool: d === 0 ? 'sunday' : 'light', note: note || REST_NOTE };
  }

  // ---------------- profile ----------------
  // known values only, no doubles, in the order picked; null when the field is not a list
  function pickKnown(list, known, max) {
    if (!Array.isArray(list)) return null;
    const out = [];
    list.forEach((v) => { if (known.indexOf(v) >= 0 && out.indexOf(v) < 0) out.push(v); });
    return out.slice(0, max || known.length);
  }
  const inOrder = (list, order) => (list ? order.filter((v) => list.indexOf(v) >= 0) : null);
  function daysFor(n) {
    n = Math.round(Number(n));
    return DAYS_FOR[Number.isFinite(n) ? clamp(n, 2, 6) : 3].slice();
  }
  // with a gym and another place, both get at least one day; every other day is the starting point
  function gymDaysFor(places, days, picked) {
    if (!inn(places, 'gym') || places.length < 2) return [];
    const on = days.filter((d) => inn(picked, d));
    if (!on.length) return days.filter((d, i) => i % 2 === 0);
    return on.length === days.length && days.length > 1 ? on.slice(0, -1) : on;
  }
  /** Any profile, old or new, as the generator reads it (the same reading as FPProfile.normalize). */
  function norm(p) {
    p = p && typeof p === 'object' ? p : {};
    const lim = p.limits && typeof p.limits === 'object' ? p.limits : {};
    const mins = Number(p.minutes);
    const focus = Array.isArray(p.focus) ? GROUPS.filter((g) => p.focus.indexOf(g) >= 0).slice(0, 3) : [];
    const equip = inn(['gym', 'dumbbells', 'home'], p.equipment) ? p.equipment : 'gym';
    const goalsIn = pickKnown(p.goals, GOAL_KEYS, 3);
    const goals = goalsIn && goalsIn.length ? goalsIn : p.goal === 'recomp' ? ['muscle', 'fat_loss'] : inn(BODY_GOALS, p.goal) ? [p.goal] : ['general'];
    const styles = inOrder(pickKnown(p.styles, STYLE_KEYS), STYLE_KEYS);
    const places = inOrder(pickKnown(p.places, PLACE_KEYS), PLACE_KEYS);
    const kit = inOrder(pickKnown(p.kit, KIT_KEYS), KIT_KEYS);
    const days = inOrder(pickKnown(p.trainDays, WEEK), WEEK);
    const o = {
      level: inn(['new', 'returning', 'some'], p.level) ? p.level : 'new',
      goals,
      goal: inn(goals, 'muscle') && inn(goals, 'fat_loss') ? 'recomp' : BODY_GOALS.find((g) => inn(goals, g)) || 'general',
      skills: pickKnown(p.skills, SKILL_KEYS, 2) || [],
      styles: styles && styles.length ? styles : ['weights'],
      places: places && places.length ? places : equip === 'gym' ? ['gym'] : ['home'],
      kit: kit || (equip === 'dumbbells' ? ['dumbbells', 'bench'] : equip === 'home' ? ['dumbbells'] : []),
      trainDays: days && days.length >= 2 ? days.slice(0, 6) : daysFor(p.daysPerWeek),
      minutes: Number.isFinite(mins) && mins > 0 ? clamp(Math.round(mins), 20, 120) : 45,
      limits: LIMIT_KEYS.reduce((a, k) => { a[k] = lim[k] === true; return a; }, {}),
      focus,
      energy: p.energy === 'low' || p.energy === 'high' ? p.energy : 'medium',
    };
    o.gymDays = gymDaysFor(o.places, o.trainDays, p.gymDays);
    o.daysPerWeek = o.trainDays.length;
    o.equipment = inn(o.places, 'gym') ? 'gym' : inn(o.kit, 'dumbbells') && inn(o.kit, 'bench') ? 'dumbbells' : 'home';
    return o;
  }

  // ---------------- safety filter ----------------
  /** Tokens (docs/ANYWHERE-SPEC.md, section 2) this person has in one place. */
  function tokensAt(place, p) {
    const t = {};
    if (place === 'gym') { KIT_KEYS.forEach((k) => { t[k] = 1; }); t.gym = 1; return t; }
    p.kit.forEach((k) => { if (place !== 'outdoors' || !inn(INDOOR_KIT, k)) t[k] = 1; });
    if (place === 'outdoors') t.outdoors = 1;
    return t;
  }
  function possibleAt(id, place, p, fp) {
    const ex = (fp.exercises || {})[id];
    if (!ex || ex.ifAvailable) return false;
    const needs = needsOf(id, fp);
    if (!needs.length) return true;
    const t = tokensAt(place, p);
    return needs.some((alt) => Array.isArray(alt) && alt.every((k) => t[k]));
  }
  const equipOk = (id, p, fp) => p.places.some((pl) => possibleAt(id, pl, p, fp));
  function limitBlock(id, p, fp) {
    const ex = (fp.exercises || {})[id];
    if (!ex) return 'unknown';
    for (const k of LIMIT_KEYS) {
      if (!p.limits[k]) continue;
      if (k === 'back' && ex.lumbar) return k;
      if (inn(ex.avoid, k)) return k;
      if (BLOCK[k] && BLOCK[k].indexOf(id) >= 0) return k;
      if ((ex.cautions || []).some((c) => c && CAUTION_CONFLICT[k].test(String(c.t || '')))) return k;
    }
    return null;
  }
  /**
   * Can this person do this exercise in any of their places? { ok, reason } where reason names the rule that
   * removed it: unknown, if_available, no_cardio_machine, equipment, limit_<key>, or last_resort (ok, but last).
   */
  function allowed(exId, profile, fp) {
    fp = fp || defaultFp();
    const p = norm(profile);
    const ex = (fp.exercises || {})[exId];
    if (!ex) return { ok: false, reason: 'unknown' };
    if (ex.ifAvailable) return { ok: false, reason: 'if_available' };
    if (!equipOk(exId, p, fp)) return { ok: false, reason: ex.type === 'cardio' ? 'no_cardio_machine' : 'equipment' };
    const lim = limitBlock(exId, p, fp);
    if (lim) return { ok: false, reason: 'limit_' + lim };
    if (exId === 'push_up' && p.limits.shoulders) return { ok: true, reason: 'last_resort' };
    return { ok: true, reason: '' };
  }

  // ---------------- sets and reps ----------------
  // [sets, lo, hi] for main / accessory moves
  const SCHEME = {
    muscle: { base: [[3, 10, 12], [2, 12, 15]], some: [[4, 8, 12], [3, 10, 15]] },
    strength: { base: [[3, 8, 10], [2, 10, 12]], some: [[4, 6, 8], [3, 8, 10]] },
    fat_loss: { base: [[3, 12, 15], [2, 12, 15]], some: [[3, 12, 15], [3, 12, 15]] },
    recomp: { base: [[3, 10, 12], [2, 12, 15]], some: [[3, 8, 12], [3, 10, 12]] },
    general: { base: [[3, 10, 12], [2, 12, 15]], some: [[3, 10, 12], [2, 12, 15]] },
  };
  const tierOf = (p) => (p.level === 'some' ? 'some' : 'base');
  const maxSets = (p) => (p.level === 'some' ? 4 : 3);

  // one leg at a time takes twice as long and tires twice as much: 3 sets are plenty
  const oneLeg = (id, fp) => (fp.exercises[id] || {}).type === 'perSide' && inn(['legs', 'glutes'], tagOf(id, fp).g);

  function makeItem(id, role, p, fp) {
    const ex = fp.exercises[id];
    const sc = SCHEME[p.goal][tierOf(p)][role === 'main' ? 0 : 1];
    let sets = sc[0];
    const o = { ex: id };
    if (ex.fixedSets) {
      o.sets = ex.sets || 2;
      if (Array.isArray(ex.reps)) o.reps = ex.reps.slice();
    } else {
      o.sets = clamp(sets, 1, oneLeg(id, fp) ? Math.min(3, maxSets(p)) : maxSets(p));
      if (ex.amrap) { /* stop 2 short of max: no rep target */ }
      // timed, core and bodyweight moves keep the range written for them (a pull-up is not a set of 12);
      // moves with weights follow the goal, one side at a time or not
      else if (ex.type === 'time' || tagOf(id, fp).g === 'core' || (styleOf(id, fp) === 'calisthenics' && (ex.style || ex.type === 'perSide'))) { if (Array.isArray(ex.reps)) o.reps = ex.reps.slice(); }
      else {
        let lo = sc[1], hi = sc[2];
        if (ex.cap && lo < 10) { lo = 10; hi = Math.max(hi, 12); }
        if (p.level !== 'some' && lo < 8) lo = 8;
        o.reps = [lo, Math.max(lo, hi)];
      }
    }
    if (role !== 'main') o.acc = true;
    return o;
  }
  function mobItem(id, fp, sets) {
    const ex = fp.exercises[id], o = { ex: id, sets: clamp(sets || ex.sets || 2, 1, 3) };
    if (Array.isArray(ex.reps)) o.reps = ex.reps.slice();
    return o;
  }

  // ---------------- the week: which kind of day goes where ----------------
  const pos = (d) => WEEK.indexOf(d);
  const adjacent = (a, b) => { const x = Math.abs(pos(a) - pos(b)); return x === 1 || x === 6; };
  const isLifting = (p) => inn(p.styles, 'weights') || inn(p.styles, 'calisthenics');

  /** How many strength, cardio and mobility days the styles and goals ask for. */
  function countKinds(p) {
    const n = p.trainDays.length, C = inn(p.styles, 'cardio'), M = inn(p.styles, 'mobility');
    const stamina = inn(p.goals, 'stamina'), brief = p.minutes < 30;
    if (!isLifting(p)) {
      if (!C) return { lift: 0, cardio: 0, mobility: n };
      if (!M) return { lift: 0, cardio: n, mobility: 0 };
      if (n < 2) return { lift: 0, cardio: 1, mobility: 0 };
      const lead = inn(['mobility', 'posture', 'stress'], p.goals[0]);
      const mob = clamp(lead ? Math.ceil(n / 2) : Math.floor(n / 3), 1, n - 1);
      return { lift: 0, cardio: n - mob, mobility: mob };
    }
    if (n < 2) return { lift: 1, cardio: 0, mobility: 0 };
    let cardio = C ? (n >= 5 ? 2 : n === 4 ? 1 : 0) : 0;
    if (stamina && (C ? n >= 3 : n >= 5 || brief)) cardio += 1;
    if (C && brief) cardio = Math.max(1, cardio); // no room for cardio after a 20 minute session
    let mobility = M && (n >= 5 || (n === 4 && inn(p.goals, 'mobility'))) ? 1 : 0;
    const minLift = n === 2 ? 1 : Math.max(2, Math.ceil(n / 2));
    while (n - cardio - mobility < minLift) { if (cardio >= mobility) cardio -= 1; else mobility -= 1; }
    return { lift: n - cardio - mobility, cardio, mobility };
  }
  /** [{ dow, kind, place }] in week order: strength days apart where possible, and at the gym when there is one. */
  function layWeek(p) {
    const days = p.trainDays, count = countKinds(p);
    const mixedGym = p.gymDays.length > 0;
    let best = null;
    const walk = (i, left, acc) => {
      if (i === days.length) {
        let s = 0;
        for (let a = 0; a < days.length; a++) {
          const gym = inn(p.gymDays, days[a]);
          if (mixedGym && acc[a] === 'lift' && gym && inn(p.styles, 'weights')) s += 2;
          if (mixedGym && acc[a] !== 'lift' && !gym) s += 1;
          for (let b = a + 1; b < days.length; b++) {
            if (!adjacent(days[a], days[b])) continue;
            if (acc[a] === acc[b]) s -= acc[a] === 'lift' ? 3 : 1;
          }
        }
        if (acc[0] === 'lift') s += 0.5;
        if (!best || s > best.s) best = { s, acc: acc.slice() };
        return;
      }
      ['lift', 'cardio', 'mobility'].forEach((k) => {
        if (!left[k]) return;
        left[k] -= 1; acc.push(k);
        walk(i + 1, left, acc);
        acc.pop(); left[k] += 1;
      });
    };
    walk(0, Object.assign({}, count), []);
    const away = p.places.filter((x) => x !== 'gym');
    let turn = 0;
    return days.map((dow, i) => {
      const kind = best.acc[i];
      let place = p.places[0];
      if (p.places.length > 1) {
        if (inn(p.gymDays, dow)) place = 'gym';
        else if (away.length < 2) place = away[0] || 'gym';
        else if (kind === 'cardio') place = 'outdoors';
        else if (kind === 'mobility') place = 'home';
        // home and outdoors: cardio goes outside; without cardio days every other strength day does
        else place = count.cardio ? 'home' : turn++ % 2 ? 'outdoors' : 'home';
      }
      return { dow, kind, place };
    });
  }

  // ---------------- split of the strength days ----------------
  // [type, turn]: the turn (0, 1, 2) picks other moves the next time the same kind of day comes round
  const SPLITS = {
    1: [['full', 0]],
    2: [['full', 0], ['full', 1]],
    3: [['full', 0], ['full', 1], ['full', 0]],
    4: [['upper', 0], ['lower', 0], ['upper', 1], ['lower', 1]],
    5: [['push', 0], ['pull', 0], ['legs', 0], ['upper', 1], ['lower', 1]],
    6: [['push', 0], ['pull', 0], ['legs', 0], ['push', 1], ['pull', 1], ['legs', 1]],
  };
  // Push and pull days need enough rows and pulldowns. When few fit the place, the style and the limits, 5 and 6
  // days take turns between upper body and legs instead, so no muscle works hard two days in a row.
  function splitFor(dows, fewBack, vary) {
    const k = dows.length;
    const next = (d) => dows.some((x) => x !== d && adjacent(x, d));
    if (fewBack && k >= 5) {
      // start after a rest day, so the turns also hold from Sunday to Monday
      const start = Math.max(0, dows.findIndex((d) => !dows.some((x) => (pos(x) + 1) % 7 === pos(d))));
      const out = {};
      dows.slice(start).concat(dows.slice(0, start)).forEach((d, i) => { out[d] = [i % 2 ? 'lower' : 'upper', Math.floor(i / 2)]; });
      return dows.map((d) => out[d]);
    }
    if (k === 3 && vary && !dows.some(next)) return [['full', 0], ['full', 1], ['full', 2]];
    if (k >= 4 || k < 2 || !dows.some(next)) return SPLITS[k];
    // 2 or 3 days with some in a row: neighbours take turns between upper body and legs
    const out = {}, seen = {};
    const start = dows.findIndex((d) => next(d) && !dows.some((x) => (pos(x) + 1) % 7 === pos(d)));
    let turn = 0;
    dows.slice(Math.max(0, start)).concat(dows.slice(0, Math.max(0, start))).forEach((d) => {
      const type = next(d) ? (turn++ % 2 ? 'lower' : 'upper') : 'full';
      out[d] = [type, seen[type] || 0];
      seen[type] = (seen[type] || 0) + 1;
    });
    return dows.map((d) => out[d]);
  }
  // which kinds of day train a group anyway
  const NATURAL = {
    chest: ['full', 'upper', 'push'], back: ['full', 'upper', 'pull'], shoulders: ['full', 'upper', 'push'], arms: ['full', 'upper', 'push', 'pull'],
    legs: ['full', 'lower', 'legs'], glutes: ['full', 'lower', 'legs'], core: ['full', 'upper', 'push', 'pull', 'lower', 'legs'],
  };
  /** The most days out of this list with no two in a row (at most max), spread as evenly as they go. */
  function apart(list, max) {
    let best = { n: 0, s: -1, on: [] };
    for (let mask = 1; mask < 1 << list.length; mask++) {
      const on = list.filter((d, i) => mask & (1 << i));
      if (on.length > max || on.some((a) => on.some((b) => a !== b && adjacent(a, b)))) continue;
      const gap = on.length < 2 ? 0 : Math.min(...on.map((a) => Math.min(...on.filter((b) => b !== a).map((b) => { const x = Math.abs(pos(a) - pos(b)); return Math.min(x, 7 - x); }))));
      if (on.length > best.n || (on.length === best.n && gap > best.s)) best = { n: on.length, s: gap, on };
    }
    return best.on;
  }
  // slot = [sub, role, second?]
  function slotsFor(type, turn, focus) {
    if (type === 'focus') return focusSlots(focus || []);
    // a shoulder focus gets one real overhead press in the week, in place of a chest press
    const press = inn(focus, 'shoulders') && !inn(focus, 'chest') && turn % 2 ? 'shoulders/press' : 'chest/press';
    if (type === 'full') return [['legs/quad', 'main'], [press, 'main'], ['back/horizontal', 'main'], ['glutes/hinge', 'main'], ['back/vertical', 'main'], ['core/core', 'acc'], ['shoulders/lateral', 'acc'], [turn % 2 ? 'arms/triceps' : 'arms/biceps', 'acc']];
    // with a chest focus the shoulders already work in every press: side raises instead of one more press
    const sh = inn(focus, 'chest') && !inn(focus, 'shoulders') ? ['shoulders/lateral', 'acc'] : ['shoulders/press', 'main'];
    if (type === 'upper') return [['chest/press', 'main'], ['back/vertical', 'main'], sh, ['back/horizontal', 'main'], ['chest/fly', 'acc'], ['arms/biceps', 'acc'], ['arms/triceps', 'acc'], ['shoulders/rear', 'acc']];
    if (type === 'push') return [['chest/press', 'main'], ['shoulders/press', 'main'], ['chest/press', 'acc', true], ['shoulders/lateral', 'acc'], ['arms/triceps', 'acc'], ['core/core', 'acc']];
    if (type === 'pull') return [['back/vertical', 'main'], ['back/horizontal', 'main'], ['back/upper', 'acc'], ['shoulders/rear', 'acc'], ['arms/biceps', 'acc'], ['core/core', 'acc']];
    // lower and legs
    return [['legs/quad', 'main'], ['glutes/hinge', 'main'], ['legs/ham', 'acc'], ['core/core', 'acc'], ['legs/quadiso', 'acc'], ['glutes/abd', 'acc'], ['legs/calf', 'acc'], ['core/core', 'acc']];
  }
  // one session for the picked areas only (session(): "right now")
  const FOCUS_SLOTS = {
    chest: [['chest/press', 'main'], ['chest/fly', 'acc'], ['chest/press', 'acc', true], ['arms/triceps', 'acc']],
    back: [['back/horizontal', 'main'], ['back/vertical', 'main'], ['back/upper', 'acc'], ['arms/biceps', 'acc']],
    shoulders: [['shoulders/press', 'main'], ['shoulders/lateral', 'acc'], ['shoulders/rear', 'acc'], ['back/upper', 'acc']],
    arms: [['arms/biceps', 'main'], ['arms/triceps', 'main'], ['arms/biceps', 'acc', true], ['arms/triceps', 'acc', true]],
    legs: [['legs/quad', 'main'], ['legs/ham', 'acc'], ['legs/quadiso', 'acc'], ['legs/calf', 'acc']],
    glutes: [['glutes/hinge', 'main'], ['glutes/abd', 'acc'], ['glutes/hinge', 'acc', true], ['legs/ham', 'acc']],
    core: [['core/core', 'acc'], ['core/core', 'acc'], ['core/core', 'acc'], ['core/core', 'acc']],
  };
  function focusSlots(focus) {
    const out = [];
    for (let r = 0; r < 4; r++) focus.forEach((g) => { const s = FOCUS_SLOTS[g]; if (s && s[r]) out.push(s[r]); });
    return out;
  }
  // moves that would only tire the wrong day when there are minutes left to fill
  const NOT_ON = { push: ['shoulders/rear', 'arms/biceps'], pull: ['shoulders/press', 'arms/triceps'] };
  // pulls that are close to a person's best on every set: one a day, two days a week, never two days in a row
  const HARD_PULL = { pull_up: 1, chin_up: 1, negative_pull_up: 1 };
  // skill steps that need an easier day in between
  const HARD_STEP = Object.assign({ bar_dip: 1, bulgarian_split_squat: 1, single_leg_chair_squat: 1 }, HARD_PULL);
  const SKILL_GROUP = { push_up: 'chest', pull_up: 'back', dip: 'chest', one_leg_squat: 'legs' };
  // core moves that fold (the others hold still): a good belly day has one of each
  const FOLD = { crunch: 1, reverse_crunch: 1, leg_raise: 1, bicycle_crunch: 1, hanging_knee_raise: 1, mountain_climber: 1 };
  // direct sets a week for one muscle: [without a focus, with one]. More than this only makes it harder to recover.
  const WEEK_SETS = { new: [10, 15], returning: [14, 18], some: [17, 22] };
  // cardio that lands hard: never two days in a row, and the last choice for a sore lower back
  const IMPACT = { easy_run: 1, walk_run: 1, run_intervals: 1, jump_rope: 1, hiit_circuit: 1 };
  const SHORT_TYPE = { full: 'Full body', upper: 'Upper body', lower: 'Legs', push: 'Push', pull: 'Pull', legs: 'Legs' };
  const TYPE_NAME = { full: 'Full body', upper: 'Upper body', lower: 'Legs and glutes', push: 'Push', pull: 'Pull', legs: 'Legs' };

  // ---------------- skills, cardio and mobility ----------------
  // used only when the library has no FP.skills
  const LADDERS = {
    push_up: ['incline_push_up', 'knee_push_up', 'push_up'],
    pull_up: ['dead_hang', 'scap_pull_up', 'negative_pull_up', 'chin_up', 'pull_up'],
    dip: ['incline_push_up', 'push_up', 'dip_support', 'bar_dip'],
    one_leg_squat: ['chair_squat', 'reverse_lunge', 'bulgarian_split_squat', 'single_leg_chair_squat'],
  };
  // what builds the same strength when no step of the ladder can be done
  const SKILL_SUBS = { push_up: ['chest/press', 'chest/fly'], pull_up: ['back/vertical', 'back/horizontal', 'back/upper'], dip: ['chest/press', 'arms/triceps'], one_leg_squat: ['legs/quad', 'glutes/hinge', 'legs/ham'] };

  const STEADY = {
    new: ['brisk_walk', 'bike', 'easy_cardio', 'rowing_machine', 'indoor_march'],
    returning: ['brisk_walk', 'easy_run', 'bike', 'easy_cardio', 'rowing_machine', 'indoor_march'],
    some: ['easy_run', 'bike', 'rowing_machine', 'brisk_walk', 'easy_cardio', 'indoor_march'],
  };
  const LONG = ['brisk_walk', 'bike', 'easy_run', 'easy_cardio', 'indoor_march'];
  const INTERVALS = {
    new: ['walk_run', 'low_impact_circuit', 'shadow_boxing'],
    returning: ['bike_intervals', 'walk_run', 'row_intervals', 'jump_rope', 'shadow_boxing', 'low_impact_circuit'],
    some: ['run_intervals', 'bike_intervals', 'row_intervals', 'jump_rope', 'hiit_circuit', 'shadow_boxing', 'low_impact_circuit'],
  };
  // rounds on the spot: gentle enough to fill up an easy day where there is no machine and no road
  const SPOT = ['indoor_march', 'low_impact_circuit', 'shadow_boxing'];
  // the most minutes of cardio in one session, by kind of day and level
  const CARDIO_CAP = { steady: { new: 25, returning: 35, some: 45 }, intervals: { new: 20, returning: 25, some: 30 }, long: { new: 35, returning: 50, some: 60 } };
  const CARDIO_NAME = { steady: 'Steady cardio', intervals: 'Intervals', long: 'Longer easy cardio', easy: 'Easy cardio' };
  const CARDIO_DAY_NOTE = {
    steady: 'Keep a pace where you can still talk in full sentences.',
    intervals: 'Push a little in the work rounds and take the easy rounds truly easy. Slow down if you lose your breath.',
    long: 'Longer and easier than your other days. Slow down any time, the minutes are what counts.',
    easy: 'Go easier than on your other days. It should feel light from start to finish.',
  };

  const MOB_DAY = [
    ['cat_cow', 'hip_flexor_stretch', 'thoracic_rotation', 'hip_switch', 'hamstring_stretch', 'wall_angel', 'deep_squat_hold', 'ankle_rock', 'childs_pose', 'doorway_stretch', 'single_leg_balance', 'down_dog'],
    ['wall_angel', 'thoracic_rotation', 'doorway_stretch', 'ankle_rock', 'single_leg_balance', 'down_dog', 'hamstring_stretch', 'cat_cow', 'hip_flexor_stretch', 'childs_pose', 'hip_switch', 'deep_squat_hold'],
  ];
  const MOB_BLOCK = {
    mobility: [['hip_flexor_stretch', 'thoracic_rotation', 'hip_switch', 'hamstring_stretch', 'wall_angel', 'ankle_rock'], ['cat_cow', 'deep_squat_hold', 'hamstring_stretch', 'wall_angel', 'thoracic_rotation', 'ankle_rock']],
    posture: [['wall_angel', 'thoracic_rotation', 'doorway_stretch', 'cat_cow'], ['doorway_stretch', 'wall_angel', 'thoracic_rotation', 'cat_cow']],
    stress: [['childs_pose', 'cat_cow', 'hamstring_stretch', 'thoracic_rotation'], ['cat_cow', 'hamstring_stretch', 'childs_pose', 'thoracic_rotation']],
    general: [['single_leg_balance'], ['single_leg_balance']],
  };

  // ---------------- generator ----------------
  /** Everything below works on a profile from norm(). o: { fp, variant, week, one (a single session) }. */
  function compose(p, o) {
    const fp = o.fp, X = fp.exercises || {}, variant = o.variant;
    const n = p.trainDays.length, tier = tierOf(p), lvl = LEVEL_NUM[p.level];
    const G = (k) => inn(p.goals, k), S = (k) => inn(p.styles, k);
    const weights = S('weights'), cali = S('calisthenics'), lifting = weights || cali, both = weights && cali;
    const gentle = GENTLE.some(G);
    // gentle goals lead when nothing in the list asks for hard work before them
    const gentleLead = gentle && (inn(GENTLE, p.goals[0]) || !p.goals.some((g) => inn(BODY_GOALS, g) || g === 'stamina' || g === 'skill'));
    const brief = p.minutes < 30;
    const limit = gentleLead && p.minutes > 30 ? Math.max(30, Math.round((p.minutes * 0.75) / 5) * 5) : p.minutes;
    const setCap = gentleLead ? 2 : maxSets(p);
    const itemCap = gentleLead ? 7 : MAX_ITEMS;
    const focusList = lifting ? p.focus : [];
    const warnings = [];
    const week = o.one ? [{ dow: p.trainDays[0], kind: o.one.kind, place: o.one.place }] : layWeek(p);
    const lifts = week.filter((d) => d.kind === 'lift');
    const cardioDays = week.filter((d) => d.kind === 'cardio').length;

    // ---- what fits this person in one place ----
    const okCache = {};
    const okAt = (id, place) => {
      const k = place + ':' + id;
      if (!has(okCache, k)) okCache[k] = possibleAt(id, place, p, fp) && !limitBlock(id, p, fp);
      return okCache[k];
    };
    const styleCache = {};
    const sty = (id) => styleCache[id] || (styleCache[id] = styleOf(id, fp));
    const lumbar = (id) => !!(X[id] && X[id].lumbar);
    const groupOf = (id) => tagOf(id, fp).g;
    const subOf = (id) => { const t = tagOf(id, fp); return t.g + '/' + t.s; };
    const listCache = {};
    const listed = {};
    Object.keys(CANDS).forEach((s) => { const c = CANDS[s]; (Array.isArray(c) ? [c] : Object.keys(c).map((k) => c[k])).forEach((l) => l.forEach((id) => { listed[id] = 1; })); });
    const candList = (sub) => {
      if (listCache[sub]) return listCache[sub];
      const c = CANDS[sub];
      const list = (!c ? [] : Array.isArray(c) ? c : (p.level === 'new' && c.new) || c[tier] || c.base).filter((id) => has(X, id));
      // library moves nobody listed yet (future exercises) come last in their slot
      Object.keys(X).forEach((id) => { if (!listed[id] && subOf(id) === sub) list.push(id); });
      return (listCache[sub] = list);
    };
    const mayUse = (id, place) => okAt(id, place) && (weights || sty(id) !== 'weights');
    const groupCache = {};
    // moves of one group in one place: everything allowed, minus moves above the person's level while an easier one exists
    const groupMoves = (g, place) => {
      const k = place + ':' + g;
      if (groupCache[k]) return groupCache[k];
      const all = {};
      (GROUP_SUBS[g] || []).forEach((s) => candList(s).forEach((id) => { if (mayUse(id, place)) all[id] = 1; }));
      Object.keys(X).forEach((id) => { if (!listed[id] && !all[id] && groupOf(id) === g && mayUse(id, place)) all[id] = 1; });
      let ids = Object.keys(all);
      // at the gym the real machine or bench wins over its stand-in
      if (place === 'gym') ids = ids.filter((id) => !HOME_SUB[id] || !ids.some((x) => !HOME_SUB[x] && subOf(x) === subOf(id) && (!both || sty(x) === sty(id))));
      // push-ups only when no other chest move is left for a shoulder limit
      if (p.limits.shoulders && ids.length > 1) ids = ids.filter((id) => id !== 'push_up');
      const low = ids.length ? Math.min(...ids.map((id) => lvlOf(id, fp))) : 0;
      ids = ids.filter((id) => lvlOf(id, fp) <= Math.max(lvl, low));
      // without weights a beginner's arms work in push-ups and rows; the hard arm moves wait until asked for
      if (g === 'arms' && low > lvl && focusList.indexOf('arms') < 0) ids = [];
      // a sore lower back: moves that hold still, not crunches, while there is one
      if (g === 'core' && p.limits.back && ids.some((id) => !FOLD[id])) ids = ids.filter((id) => !FOLD[id]);
      return (groupCache[k] = ids);
    };
    const rank = (id, place, want) => {
      let r = 0;
      if (want && sty(id) !== want && !UNIVERSAL[id] && groupOf(id) !== 'core') r += 4;
      if (place === 'gym' && HOME_SUB[id]) r += 2;
      if (lvl === 3 && EASY[id]) r += 1;
      if (lvl === 2 && STARTER[id]) r += 1;
      // 20 minutes: a move for both sides at once leaves room for one more
      if (brief && X[id].type === 'perSide' && groupOf(id) !== 'core') r += both ? 5 : 1;
      return r;
    };
    const plainWant = weights && !cali ? 'weights' : null;
    const byRank = (ids, place, want) => ids.map((id, i) => ({ id, i, r: rank(id, place, want) })).sort((a, b) => a.r - b.r || a.i - b.i);
    const pool = (sub, place, want) => {
      const mine = groupMoves(sub.split('/')[0], place);
      return byRank(candList(sub).filter((id) => mine.indexOf(id) >= 0), place, want === undefined ? plainWant : want);
    };
    const HANG = { dead_hang: 1, scap_pull_up: 1 };
    const groupPool = (g, place) => {
      const mine = groupMoves(g, place), seen = {}, out = [];
      (GROUP_SUBS[g] || []).forEach((s) => candList(s).forEach((id) => { if (!seen[id] && mine.indexOf(id) >= 0) { seen[id] = 1; out.push(id); } }));
      mine.forEach((id) => { if (!seen[id]) out.push(id); });
      const list = byRank(out, place, plainWant);
      if (g !== 'back') return list;
      // hanging comes after every real row and pull, and a gym has plenty of those
      const real = list.filter((c) => !HANG[c.id]);
      return place === 'gym' && real.length ? real : real.concat(list.filter((c) => HANG[c.id]));
    };
    const lumbarCount = (day) => day.items.filter((it) => lumbar(it.ex)).length + (day.cardio && lumbar(day.cardio.ex) ? 1 : 0);
    // the strength days being built now: what the rest of the week already holds
    let cur = {};
    const others = (day) => Object.keys(cur).map((k) => cur[k]).filter((d) => d !== day);
    const pullsHard = (d) => d.items.some((it) => HARD_PULL[it.ex]);
    const hardPullOk = (day) => {
      if (pullsHard(day)) return false;
      const on = others(day).filter(pullsHard);
      return on.length < 2 && !on.some((d) => adjacent(d.dow, day.dow));
    };
    const fits = (day, id) => !day.items.some((it) => it.ex === id) && !(lumbar(id) && lumbarCount(day) >= MAX_LUMBAR) && !(HARD_PULL[id] && !hardPullOk(day))
      && !(subOf(id) === 'shoulders/lateral' && day.items.some((it) => subOf(it.ex) === 'shoulders/lateral')); // one kind of side raise a day
    // ---- weekly sets for one muscle (the thigh, the back of the thigh, biceps and triceps each count on their own) ----
    // (hanging from a bar is grip and practice, not a hard back set)
    const muscleKey = (id) => { const k = subOf(id), g = groupOf(id); return HANG[id] ? 'hang' : k === 'legs/quadiso' ? 'legs/quad' : g === 'arms' || g === 'legs' ? k : g; };
    const weekOf = (day) => others(day).concat([day]);
    const muscleSets = (days, key) => days.reduce((a, d) => a + d.items.reduce((x, it) => x + (muscleKey(it.ex) === key ? it.sets || 0 : 0), 0), 0);
    // the core recovers fast and may do half as much again
    const ceiling = (id) => HANG[id] ? 6 : Math.round(WEEK_SETS[p.level][inn(focusList, groupOf(id)) ? 1 : 0] * (groupOf(id) === 'core' ? 1.5 : 1));
    /** How many more sets this muscle may get this week. */
    const spare = (day, id) => (o.one ? 99 : ceiling(id) - muscleSets(weekOf(day), muscleKey(id)));    // best rank first, then what the other kinds of day use least; for the core one move that folds and one that holds
    const fresh = (list, day) => {
      const used = (id) => others(day).filter((d) => !(d.type === day.type && d.turn === day.turn) && d.items.some((it) => it.ex === id)).length;
      const folds = day.items.filter((it) => it._g === 'core').map((it) => !!FOLD[it.ex]);
      const same = (id) => (folds.length && groupOf(id) === 'core' && folds[folds.length - 1] === !!FOLD[id] ? 1 : 0);
      // an arm focus fills up the half with fewer sets first
      const half = (id) => (groupOf(id) === 'arms' ? muscleSets(weekOf(day), subOf(id)) * 10 : 0);
      return list.map((c, i) => ({ c, i, u: same(c.id) * 10 + used(c.id) + half(c.id) })).sort((a, b) => a.c.r - b.c.r || a.u - b.u || a.i - b.i).map((x) => x.c);
    };
    // the only thing to row with is a towel
    const onlyTowel = (place) => { const rows = pool('back/horizontal', place); return rows.length > 0 && rows.every((c) => c.id === 'towel_row'); };
    // the first move that fits, best rank first; variants and later turns start further along within a rank
    function pickFrom(list, day, offset) {
      let at = 0;
      while (at < list.length) {
        let end = at;
        while (end < list.length && list[end].r === list[at].r) end++;
        const m = end - at, start = (variant + offset) % m;
        for (let i = 0; i < m; i++) { const id = list[at + ((start + i) % m)].id; if (fits(day, id)) return id; }
        at = end;
      }
      return null;
    }
    const make = (id, role) => { const it = makeItem(id, role, p, fp); if (!X[id].fixedSets) it.sets = Math.min(it.sets, setCap); return it; };
    // the most sets a move may grow to
    const setMax = (it) => (X[it.ex].fixedSets ? 0 : Math.min(setCap, it._cap || 9, oneLeg(it.ex, fp) ? 3 : 9));
    const internal = (it, extra) => Object.assign(it, extra);
    const isMob = (it) => it._g === 'mobility';
    const liftCount = (day) => day.items.filter((it) => !isMob(it)).length;

    // ---- warm-up, cool-down and time ----
    const minsOf = (map, k) => ((map && map[k]) || {}).mins || 0;
    // strength moves in the order they are done: skill, main moves, extras, core, mobility
    const orderOf = (it) => {
      if (it._skill) return 0;
      if (isMob(it)) return 6;
      if (it._g === 'cardio') return 1;
      const f = focusList.indexOf(it._g) >= 0;
      if (it._g === 'core') return f ? 4 : 5;
      return it._main || !it.acc ? (focusList.length && !f ? 2 : 1) : f ? 3 : 4;
    };
    const ordered = (items, type) => items.map((it, i) => ({ it, i, o: inn(['lower', 'legs'], type) && !it._skill && inn(UPPER_G, it._g) ? 3 : orderOf(it) })).sort((x, y) => x.o - y.o || x.i - y.i).map((x) => x.it);
    const shape = (day) => {
      let warm = guessWarm(day.kind === 'lift' ? ordered(day.items, day.type) : day.items, fp, day.place);
      let cool = coolFor(warm);
      const big = day.items.filter((it) => inn(['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes'], groupOf(it.ex)));
      if (day._quick && day.kind === 'lift' && big.length) {
        // three minutes, but for the joints that do the work: legs always get hip hinges and half squats
        warm = big.some((it) => inn(['legs', 'glutes'], groupOf(it.ex))) ? 'short_lower' : 'short_upper';
        if (!has(fp.warmups, warm)) warm = 'mobility';
      } else if (day._quick) {
        [day.place === 'gym' ? 'cardio' : 'home_cardio', 'mobility'].forEach((k) => { if (has(fp.warmups, k) && minsOf(fp.warmups, k) < minsOf(fp.warmups, warm)) warm = k; });
      }
      if (day._quick) {
        ['cardio', 'mobility'].forEach((k) => { if (has(fp.cooldowns, k) && minsOf(fp.cooldowns, k) < minsOf(fp.cooldowns, cool)) cool = k; });
      }
      day.warm = has(fp.warmups, warm) ? warm : Object.keys(fp.warmups || {})[0];
      day.cool = has(fp.cooldowns, cool) ? cool : has(fp.cooldowns, 'cardio') ? 'cardio' : Object.keys(fp.cooldowns || {})[0];
    };
    // a hair is added so the sum rounds the same way whatever order the moves are in
    const est = (day) => { shape(day); return Math.max(5, Math.round((rawMinutes(day, fp) + 0.01) / 5) * 5); };
    const blankDay = (d, type, turn) => ({ items: [], dow: d.dow, place: d.place, kind: d.kind, type, turn: turn || 0 });

    // ---- skill steps ----
    const skills = G('skill') ? (p.skills.length ? p.skills : ['push_up']) : [];
    const skillMissing = {};
    function skillStep(key, day, light) {
      const F = fp.skills && fp.skills[key];
      const ladder = (F && Array.isArray(F.ladder) ? F.ladder.map((s) => (typeof s === 'string' ? s : s && s.ex)) : LADDERS[key]).filter((id) => has(X, id));
      // new: the first step; coming back and some experience: the last step of their level that is not yet the skill itself
      let at = 0;
      ladder.forEach((id, i) => { const l = lvlOf(id, fp), last = i === ladder.length - 1; if (lvl > 1 && l <= lvl && (!last || (lvl === 3 && l < 3))) at = i; });
      const can = (id) => okAt(id, day.place) && !(id === 'push_up' && p.limits.shoulders) && fits(day, id);
      if (light && HARD_STEP[ladder[at]]) for (let i = at - 1; i >= 0; i--) if (!HARD_STEP[ladder[i]] && can(ladder[i])) return ladder[i];
      for (let i = at; i >= 0; i--) if (ladder[i] && can(ladder[i])) return ladder[i];
      skillMissing[key] = ladder.some((id) => limitBlock(id, p, fp)) && !ladder.some((id) => !limitBlock(id, p, fp)) ? 'limit' : 'kit';
      // no bar and only a towel to row with: every other day the floor moves for the upper back do the job, in their own slot
      if (key === 'pull_up' && onlyTowel(day.place) && day.turn % 2) return null;
      for (const s of SKILL_SUBS[key]) { const id = pickFrom(pool(s, day.place), day, 0); if (id) return id; }
      return null;
    }
    // the split of the strength days (needed here: a skill goes on the days that train its muscles anyway)
    const realPulls = (place) => ['back/vertical', 'back/horizontal'].reduce((a, x) => a + pool(x, place).filter((c) => tagOf(c.id, fp).role === 'main').length, 0);
    const fewBack = lifts.some((d) => realPulls(d.place) < 3 || groupPool('back', d.place).length < 3);
    const split = lifts.length ? (o.one ? [[o.one.type, o.one.turn]] : splitFor(lifts.map((d) => d.dow), fewBack, !weights)) : [];
    const typeOn = {};
    lifts.forEach((d, i) => { typeOn[d.dow] = split[i][0]; });
    const naturalDays = (g) => lifts.map((d) => d.dow).filter((k) => inn(NATURAL[g], typeOn[k]));

    // the skill comes first, on up to 3 days with a day off in between; the middle one of 3 is an easier day
    const skillDays = {}, skillLight = {};
    skills.forEach((key, i) => {
      const g = SKILL_GROUP[key], twin = skills.some((k, j) => j !== i && SKILL_GROUP[k] === g);
      const any = lifts.length ? lifts.map((d) => d.dow) : week.map((d) => d.dow);
      let on = lifts.length ? apart(naturalDays(g), 3) : apart(any, 3);
      if (on.length < 2) any.forEach((k) => { if (on.length < 2 && on.indexOf(k) < 0 && !on.some((x) => adjacent(x, k))) on = on.concat([k]); });
      on = any.filter((k) => on.indexOf(k) >= 0);
      // two skills for the same muscles, or 20 minute sessions: they take turns
      if (skills.length > 1 && (twin || brief) && on.length > 1) on = on.filter((k, x) => x % 2 === i);
      on.forEach((k, x) => { (skillDays[k] = skillDays[k] || []).push(key); if (on.length === 3 && x === 1) skillLight[key + k] = true; });
    });
    const addSkill = (day) => (skillDays[day.dow] || []).forEach((key) => {
      const id = skillStep(key, day, skillLight[key + day.dow]); if (!id) return;
      const it = make(id, 'main'); delete it.acc;
      day.items.push(internal(it, { _g: groupOf(id), _main: true, _lock: true, _skill: key }));
    });

    // ---- mobility ----
    const mobOk = (id, place) => has(X, id) && okAt(id, place) && lvlOf(id, fp) <= lvl;
    const wantsMob = S('mobility') || G('mobility');
    let blockTurn = 0;
    // a few mobility moves at the end of a strength or cardio day, when a style or goal asks for them
    function addBlock(day) {
      let kinds = [], count = 0;
      if (wantsMob) { kinds.push('mobility'); count = limit < 30 ? 1 : limit <= 45 ? 2 : 3; }
      if (G('posture')) { kinds.unshift('posture'); count = Math.max(count, limit <= 35 ? 1 : 2); }
      if (G('stress')) { kinds.push('stress'); count = Math.max(count, limit < 30 ? 0 : 1); }
      if (!o.one && G('general') && limit >= 45 && !count && blockTurn < 2 && day.kind === 'lift' && inn(['full', 'lower', 'legs'], day.type)) { kinds = ['general']; count = 1; }
      if (!count) return;
      const turn = blockTurn++;
      const lists = kinds.map((k) => MOB_BLOCK[k][(turn + variant) % 2]);
      let put = 0;
      for (let i = 0; i < 6 && put < count; i++) lists.forEach((l) => {
        const id = l[i];
        if (put >= count || !id || !mobOk(id, day.place) || day.items.some((it) => it.ex === id)) return;
        if (day.items.length >= MAX_ITEMS) { let k = day.items.length - 1; while (k > 0 && (day.items[k]._lock || day.items[k]._main)) k--; day.items.splice(k, 1); }
        day.items.push(internal(mobItem(id, fp, 2), { _g: 'mobility', _lock: true }));
        put++;
      });
    }
    // one set fewer on a mobility move when time is short
    const lowerMob = (day) => { const it = day.items.filter((x) => isMob(x) && x.sets > 1).pop(); if (!it) return false; it.sets -= 1; return true; };

    // ---- cardio ----
    const cardioOk = (id, place, minutes) => {
      const ex = X[id];
      if (!ex || !okAt(id, place) || lvlOf(id, fp) > lvl) return false;
      // rowing takes practice: a beginner gets it only with a rower of their own
      if (id === 'rowing_machine' && lvl === 1 && !inn(p.kit, 'rower')) return false;
      // intervals need room for their own easy start and end, plus 8 minutes of rounds
      return !ex.iv || minutes * 60 - (ex.iv.warm || 0) - (ex.iv.cool || 0) >= 480;
    };
    // the longest one move should last: rounds and marching on the spot keep the length written for them
    const cardioMax = (id, kind) => {
      const ex = X[id];
      if (!ex) return 0;
      const mx = Math.floor((ex.minutesMax || 20) / 5) * 5;
      if (ex.iv || SPOT.indexOf(id) >= 0) return Math.max(10, mx);
      if (id === 'easy_run') return lvl === 3 ? (kind === 'long' ? 45 : 35) : 25;
      if (id === 'rowing_machine') return 20;
      return 60;
    };
    // no road and no machine: marching and easy rounds together, so the time asked for is really there
    function spotMix(place, minutes) {
      const ok = (id, m) => m === 0 || cardioOk(id, place, m);
      let best = null;
      [15, 10].forEach((a) => [0, 15].forEach((b) => [0, 15, 20].forEach((c) => {
        const sum = a + b + c;
        if (sum > minutes || (c && !b && cardioOk(SPOT[1], place, 15)) || !ok(SPOT[0], a) || !ok(SPOT[1], b) || !ok(SPOT[2], c)) return;
        const n = (b ? 1 : 0) + (c ? 1 : 0);
        if (!best || sum > best.sum || (sum === best.sum && n < best.n)) best = { sum, n, set: [a, b, c] };
      })));
      return best ? SPOT.map((id, i) => ({ id, m: best.set[i] })).filter((x) => x.m).map((x) => internal({ ex: x.id, minutes: x.m }, { _g: 'cardio' })) : [];
    }
    // calm: nothing that lands hard, when there is a choice. lead: the move to start with (a single session)
    function cardioMoves(kind, place, minutes, turn, calm, lead) {
      const out = [];
      if (!(lead && SPOT.indexOf(lead) < 0) && kind !== 'intervals' && minutes >= 10 && !STEADY[p.level].concat(LONG).some((id) => SPOT.indexOf(id) < 0 && cardioOk(id, place, minutes))) {
        const mix2 = spotMix(place, minutes);
        if (mix2.length) return mix2;
      }
      let left = minutes;
      const take = (list, rotate) => {
        let fit = list.filter((id) => cardioOk(id, place, Math.min(left, cardioMax(id, kind))) && !out.some((x) => x.ex === id));
        if (calm && fit.some((id) => !IMPACT[id])) fit = fit.filter((id) => !IMPACT[id]);
        // walking or a machine before moves on the spot
        const real = fit.filter((id) => SPOT.indexOf(id) < 0), use = real.length ? real : fit;
        if (!use.length) return false;
        const id = use[rotate % use.length], m = Math.floor(Math.min(left, cardioMax(id, kind)) / 5) * 5;
        if (m < 5) return false;
        out.push(internal({ ex: id, minutes: m }, { _g: 'cardio' }));
        left -= m;
        return true;
      };
      const first = kind === 'intervals' ? INTERVALS[p.level] : kind === 'long' ? LONG : STEADY[p.level];
      if (!(lead && take([lead], 0)) && !take(first, turn + variant) && kind === 'intervals') take(STEADY[p.level], turn + variant);
      while (left >= 10 && out.length < 4) if (!take(STEADY[p.level], turn + variant + 1) && !take(SPOT, turn + variant)) break;
      return out;
    }
    const cardioKind = (i) => {
      const order = cardioDays >= 3 ? ['steady', 'intervals', 'long', 'steady', 'intervals', 'long'] : cardioDays === 2 ? ['steady', 'intervals'] : [G('stamina') && lvl > 1 ? 'intervals' : 'steady'];
      const kind = order[i % order.length];
      return gentleLead && kind === 'intervals' ? 'steady' : kind;
    };
    /** Every cardio move that can lead a single session, the person's own kit first, then steady and faster ones in turn. */
    function cardioLeads(place, minutes) {
      const ok = (list) => list.filter((id, i) => list.indexOf(id) === i && cardioOk(id, place, Math.min(minutes, cardioMax(id, 'steady'))));
      const steady = ok(STEADY[p.level].concat(LONG)), fast = gentleLead ? [] : ok(INTERVALS[p.level]), all = [];
      for (let i = 0; i < Math.max(steady.length, fast.length); i++) [steady[i], fast[i]].forEach((id) => { if (id) all.push(id); });
      const mine = (id) => place !== 'gym' && needsOf(id, fp).some((alt) => alt.length && alt.every((k) => inn(p.kit, k)));
      const calm = (id) => !(p.limits.back && IMPACT[id]);
      return all.filter((id) => mine(id) && calm(id)).concat(all.filter((id) => !mine(id) && calm(id)), all.filter((id) => !calm(id)));
    }
    const cardioSum = (day) => day.items.reduce((a, it) => a + (it._g === 'cardio' ? it.minutes : 0), 0);
    /** All cardio days. The longer day is built first and stays at least 5 minutes longer than the others, or it is not called longer. */
    function cardioWeek() {
      const list = week.filter((d) => d.kind === 'cardio').map((d, i) => ({ d, i, kind: cardioKind(i) })), out = {};
      const longs = list.filter((x) => x.kind === 'long'), rest = list.filter((x) => x.kind !== 'long');
      // legs get a day without running or jumping in between
      const landed = (d) => Object.keys(out).some((k) => adjacent(Number(k), d.dow) && out[k].items.some((it) => IMPACT[it.ex]));
      longs.forEach((x) => { out[x.d.dow] = cardioDay(x.d, x.i, x.kind, 99, landed(x.d)); });
      const top = longs.length ? Math.min(...longs.map((x) => cardioSum(out[x.d.dow]))) : 0;
      const cap = top >= 20 ? top - 5 : 99;
      rest.forEach((x) => { out[x.d.dow] = cardioDay(x.d, x.i, x.kind, cap, landed(x.d)); });
      if (longs.length && rest.some((x) => cardioSum(out[x.d.dow]) >= top)) longs.forEach((x) => {
        const day = out[x.d.dow];
        day.cardioKind = 'easy'; day.name = CARDIO_NAME.easy; day.note = CARDIO_DAY_NOTE.easy;
      });
      return out;
    }
    function cardioDay(d, i, kind, most, landed) {
      const calm = landed || p.limits.back;
      const leads = o.one ? cardioLeads(d.place, Math.min(limit, 20)) : [], lead = leads[variant % (leads.length || 1)];
      if (lead) kind = X[lead].iv ? 'intervals' : 'steady';
      const day = blankDay(d, 'cardio');
      day.kind = 'cardio';
      addSkill(day);
      // a belly and core focus gets two core moves here too, so it is trained on most days
      if (inn(focusList, 'core') && !brief) for (let k = 0; k < 2; k++) { const id = pickFrom(pool('core/core', d.place), day, i * 2 + k); if (id) day.items.push(internal(make(id, 'acc'), { _g: 'core', _lock: true })); }
      if (S('mobility') || G('mobility') || G('posture') || G('stress')) addBlock(day);
      day._quick = limit <= 35;
      const cap = Math.min(CARDIO_CAP[lead && kind === 'steady' ? 'long' : kind][p.level], gentleLead ? 30 : 99, most);
      const rest = day.items;
      // the longest cardio that still fits next to the other moves
      for (let round = 0; round < 6; round++) {
        day.items = [{ ex: '_none' }].concat(rest);
        shape(day);
        const room = limit + 2.4 - rawMinutes(day, fp);
        const mins = Math.min(cap, Math.floor(room / 5) * 5);
        if (mins >= 10 || (!lowerMob(day) && !rest.length)) {
          const moves = cardioMoves(kind, d.place, Math.max(10, mins), i, calm, lead);
          day.items = rest.filter((it) => it._skill).concat(moves, rest.filter((it) => !it._skill));
          break;
        }
        if (mins < 10 && rest.length && !rest.some((it) => isMob(it) && it.sets > 1)) rest.pop();
        day.items = rest;
      }
      day.items = day.items.filter((it) => it.ex !== '_none');
      if (!day.items.some((it) => it._g === 'cardio')) { const moves = cardioMoves(kind, d.place, 10, i, calm, lead); day.items = day.items.concat(moves); }
      const real = day.items.filter((it) => it._g === 'cardio');
      while (est(day) > limit) {
        const it = real.filter((x) => x.minutes > 10 || (real.length > 1 && x.minutes > 5)).pop();
        if (it) it.minutes -= 5; else if (!lowerMob(day)) break;
      }
      if (kind === 'intervals' && !real.some((it) => X[it.ex].iv)) kind = 'steady';
      day.cardioKind = kind;
      day.name = CARDIO_NAME[kind];
      day.note = CARDIO_DAY_NOTE[kind];
      if (o.one && lvl === 1 && inn(p.kit, 'rope') && d.place !== 'gym') day.note += ' Rope skipping is hard on new legs, so it waits until you have a few weeks behind you.';
      if (!day.items.length) fallback(day);
      return day;
    }
    let mobTurn = 0;
    function mobilityDay(d) {
      const i = mobTurn++;
      const day = blankDay(d, 'mobility');
      day.kind = 'mobility';
      day._quick = limit < 30;
      addSkill(day);
      const target = Math.min(limit, 45);
      if (limit >= 30 && (G('stamina') || G('fat_loss') || gentle)) cardioMoves('steady', d.place, 10, i, true).forEach((it) => day.items.push(it));
      const list = MOB_DAY[(i + variant) % 2].filter((id) => mobOk(id, d.place));
      const back = G('posture') ? pool('back/upper', d.place).map((x) => x.id) : [];
      const at = day.items.length;
      list.forEach((id, k) => {
        if (day.items.length >= MAX_ITEMS - 1) return;
        const it = internal(mobItem(id, fp, 2), { _g: 'mobility' });
        day.items.push(it);
        if (est(day) <= target) return;
        if (day.items.length - at <= 3) { while (est(day) > target && lowerMob(day)) { /* one set each keeps three moves in a short session */ } if (est(day) <= target) return; }
        if (k > 0) day.items.pop();
      });
      if (back.length && fits(day, back[0])) { const it = internal(make(back[0], 'acc'), { _g: 'back' }); it.sets = 2; delete it.acc; day.items.push(it); if (est(day) > target) day.items.pop(); }
      // time left over: a third round of the first moves
      day.items.forEach((it) => { if (!isMob(it) || est(day) > target - 5) return; it.sets = 3; if (est(day) > target) it.sets = 2; });
      day.name = 'Mobility';
      day.note = 'Move slowly and breathe out into each stretch. A gentle pull is enough, never pain.';
      if (!day.items.length) fallback(day);
      return day;
    }
    // no cardio or mobility move in the library fits: easy core and glute work, so a day is never empty
    function fallback(day) {
      const ids = groupPool('core', day.place).map((x) => x.id).concat(groupPool('glutes', day.place).map((x) => x.id));
      ids.forEach((id) => { if (day.items.length < 5 && fits(day, id)) { const it = make(id, 'acc'); delete it.acc; it.sets = 2; day.items.push(internal(it, { _g: groupOf(id) })); } });
      day.items.forEach(() => { if (est(day) > limit && day.items.length > MIN_ITEMS) day.items.pop(); });
      day.note = WALK_NOTE;
    }

    // ---- cardio after a strength day ----
    let finMins = 0, finOptional = false;
    if (!brief) {
      if (G('fat_loss')) finMins = G('muscle') || p.minutes <= 45 ? 10 : 15;
      if (G('stamina')) finMins = Math.max(finMins, limit <= 30 || (limit <= 45 && cardioDays) ? 10 : limit < 60 ? 15 : 20);
      if (S('cardio') && !cardioDays) finMins = Math.max(finMins, limit < 60 ? 10 : 15);
      if (!o.one && gentle) finMins = Math.max(finMins, 10);
      if (!o.one && !finMins && G('general') && !cardioDays) { finMins = 10; finOptional = true; }
      if (o.one && !S('cardio')) finMins = 0;
    } else if (o.one && S('cardio')) finMins = 5; // cardio was asked for: a short block, next to two or three moves
    // the fewest moves a day keeps when time is short
    const keepItems = brief && finMins ? 2 : MIN_ITEMS;
    const wantsWalk = G('fat_loss') || G('stamina') || gentle || S('cardio');
    function addFinisher(day, focus) {
      // short sessions with a focus area: its hard days keep all their minutes for strength, the other days get the cardio
      if (finMins && p.goal === 'recomp' && !G('stamina') && !S('cardio') && limit <= 45 && focus.some((g) => g !== 'core' && mayHit(day, g)) && lifts.filter((d) => !focus.some((g) => g !== 'core' && mayHit(d, g))).length > 1) return;
      // whole-body weeks train the focus area every time: one day keeps the cardio,
      // the others keep their minutes for the focus area and move the walk to later in the day
      if (finMins && p.goal === 'recomp' && !G('stamina') && !S('cardio') && !gentle && !o.one && limit > 30 && limit <= 45 && lifts.length > 1 && focus.length && day.type === 'full') {
        if (lifts.findIndex((d) => d.dow === day.dow) !== Math.floor(lifts.length / 2)) { day.note = SHORT_WALK_NOTE; return; }
      }
      // half an hour is too short for a focus area and cardio: the walk moves to later in the day
      if (finMins && p.goal === 'recomp' && !G('stamina') && !S('cardio') && limit <= 30 && focus.some((g) => mayHit(day, g))) { day.note = SHORT_WALK_NOTE; return; }
      if (!finMins) { if (brief && wantsWalk && !o.one) day.note = SHORT_WALK_NOTE; return; }
      const prefs = day.place === 'gym'
        ? (day.turn % 2 ? ['easy_cardio', 'bike'] : (lvl === 3 && !p.limits.back ? ['rowing_machine', 'bike'] : ['bike']))
        : (day.turn % 2 ? ['bike', 'brisk_walk', 'easy_cardio', 'indoor_march'] : ['brisk_walk', 'bike', 'easy_cardio', 'indoor_march']);
      const id = prefs.find((c) => has(X, c) && okAt(c, day.place) && !(lumbar(c) && lumbarCount(day) >= MAX_LUMBAR));
      if (!id) { day.note = WALK_NOTE; return; }
      day.cardio = { ex: id, minutes: finMins, note: CARDIO_NOTE };
      if (finOptional) day.cardio.optional = true;
    }

    // ---- strength days ----
    // Hard work for a focus area goes on the days that train it anyway: 2 or 3 days, not in a row. The core recovers
    // fast and is trained every time. (Arms take turns: triceps on push days, biceps on pull days.)
    const hitDays = {};
    focusList.forEach((g) => {
      let on = g === 'core' || o.one ? lifts.map((d) => d.dow) : naturalDays(g);
      if (on.length < 2) lifts.forEach((d) => { if (on.length < 2 && on.indexOf(d.dow) < 0 && !on.some((x) => adjacent(x, d.dow))) on = on.concat([d.dow]); });
      hitDays[g] = on;
    });
    const mayHit = (day, g) => !hitDays[g] || hitDays[g].indexOf(day.dow) >= 0 || (g === 'shoulders' && day.type === 'pull' && !naturalDays(g).some((k) => adjacent(k, day.dow)));
    const wrongDay = (day, id) => inn(NOT_ON[day.type], subOf(id));
    const armSets = (day, id) => (groupOf(id) === 'arms' ? muscleSets(weekOf(day), subOf(id)) : 0);
    const subsUsed = {};
    function dropLast(day, pred) {
      if (day.items.length <= keepItems || liftCount(day) <= 2) return false;
      for (let i = day.items.length - 1; i >= 0; i--) {
        if (!day.items[i]._lock && pred(day.items[i])) { day.items.splice(i, 1); return true; }
      }
      return false;
    }
    // one set fewer on the last of the moves with the most sets (never below 2, or 1 as the very last step)
    const lowerSets = (day, pred, floor) => {
      const list = day.items.filter((it) => !isMob(it) && pred(it) && it.sets > (floor || 2) && !X[it.ex].fixedSets);
      if (!list.length) return false;
      const top = Math.max(...list.map((it) => it.sets));
      list.filter((it) => it.sets === top).pop().sets -= 1;
      return true;
    };
    const UPPER_G = ['chest', 'back', 'shoulders'], LOWER_G = ['legs', 'glutes'];
    // a real press or row, not just a side raise or a curl, and something for the legs
    const bothHalves = (day) => day.items.some((it) => it._g === 'chest' || it._g === 'back' || subOf(it.ex) === 'shoulders/press') && day.items.some((it) => LOWER_G.indexOf(it._g) >= 0);
    const weekCount = (built, g) => Object.keys(built).reduce((a, k) => a + built[k].items.filter((it) => it._g === g).length, 0);
    const weekSets = (built, g) => Object.keys(built).reduce((a, k) => a + built[k].items.filter((it) => it._g === g).reduce((x, it) => x + (it.sets || 0), 0), 0);
    const byTime = (built) => { const t = {}; Object.keys(built).forEach((k) => { t[k] = est(built[k]); }); return Object.keys(built).sort((x, y) => t[x] - t[y] || pos(Number(x)) - pos(Number(y))); };
    // a main move added for coverage is a main move (no "extra" chip), just with 2 sets to save time
    const coverItem = (id, g) => {
      const role = tagOf(id, fp).role === 'main' ? 'main' : 'acc';
      const it = internal(make(id, role), { _g: g, _main: role === 'main' });
      if (!X[id].fixedSets) it.sets = Math.min(it.sets, 2);
      return it;
    };
    // a day whose moves are all "extra" gets its first main-slot move promoted to main sets and reps
    // (for example leg extensions on a legs day when squats and leg press are out for the lower back)
    const promoteMain = (day) => {
      const own = day.items.filter((it) => !isMob(it));
      if (own.some((it) => !it.acc)) return;
      const it = own.find((x) => tagOf(x.ex, fp).role === 'main' && !X[x.ex].fixedSets) || own.find((x) => x._main && !X[x.ex].fixedSets) || own.find((x) => !X[x.ex].fixedSets && X[x.ex].type !== 'time') || own[0];
      if (!it) return;
      const m = make(it.ex, 'main'), was = it.sets, before = est(day);
      it.sets = m.sets; delete it.acc;
      // main sets, but never past the session length
      while (it.sets > was && est(day) > Math.max(limit, before)) it.sets -= 1;
      if (m.reps) it.reps = m.reps; else delete it.reps;
      it._main = true;
    };
    // enough of one group in one session: 4 moves (3 for the core, 2 when it is not a focus)
    // without weights, three upper days a week need no third push-up or row on each of them
    const plenty = (day, g, focus) => !weights && !inn(focus, g) && inn(['chest', 'back'], g) && day.type !== 'full' && naturalDays(g).length > 2 && day.items.filter((it) => it._g === g).length > 1;
    const roomFor = (day, g, focus) => !plenty(day, g, focus) && day.items.filter((it) => it._g === g).length < (g === 'core' ? (inn(focus, 'core') && limit >= 60 ? 3 : 2) : inn(focus, g) && limit <= 45 ? 3 : g === 'legs' && !inn(focus, g) && day.type !== 'full' ? 5 : 4);

    // a move just added never takes its muscle past the week's most
    const trimTo = (day, id) => { const it = day.items.find((x) => x.ex === id), over = -spare(day, id); if (it && over > 0 && !X[id].fixedSets) it.sets = Math.max(1, it.sets - over); };
    /**
     * Use the free minutes: when a day ends well short of the session length, add more allowed moves from the
     * day's own groups (focus areas first), then a set more on moves below the set cap, while it still fits.
     */
    function fill(day, focus) {
      const isFocusG = (it) => focus.indexOf(it._g) >= 0;
      const groups = [];
      focus.forEach((g) => { if (mayHit(day, g) && day.items.some((it) => it._g === g)) groups.push(g); });
      slotsFor(day.type, day.turn, focus).forEach(([sub]) => { const g = sub.split('/')[0]; if (groups.indexOf(g) < 0 && mayHit(day, g)) groups.push(g); });
      let guard = 0, grew = true;
      while (grew && est(day) < limit - 5 && guard++ < 40) {
        grew = false;
        if (day.items.length < itemCap) {
          for (const g of groups) {
            if (!roomFor(day, g, focus)) continue;
            for (const c of fresh(groupPool(g, day.place), day)) {
              if (!fits(day, c.id) || spare(day, c.id) < 2 || ((!inn(focus, g) || g === 'arms') && wrongDay(day, c.id))) continue;
              day.items.push(internal(make(c.id, 'acc'), { _g: g, _main: false, _fill: true, _focus: focus.indexOf(g) >= 0 || undefined }));
              trimTo(day, c.id);
              if (est(day) <= limit) { grew = true; break; }
              day.items.pop();
            }
            if (grew) break;
          }
        }
        if (grew) continue;
        const up = day.items
          .filter((it) => !isMob(it) && it.sets < setMax(it) && spare(day, it.ex) > 0)
          .sort((a, b) => (isFocusG(b) - isFocusG(a)) || (armSets(day, a.ex) - armSets(day, b.ex)) * (a._g === 'arms' && b._g === 'arms' ? 1 : 0) || ((b._main ? 1 : 0) - (a._main ? 1 : 0)) || (a.sets - b.sets));
        for (const it of up) {
          it.sets += 1;
          if (est(day) <= limit) { grew = true; break; }
          it.sets -= 1;
        }
      }
    }

    /** One full pass: slots, focus extras, cardio, fitting the minutes and weekly coverage. */
    function build(focus) {
      const warn = [];
      blockTurn = 0;
      const isFocusG = (it) => focus.indexOf(it._g) >= 0;
      const built = {};
      cur = built;
      lifts.forEach((d, dayIdx) => {
        const type = split[dayIdx][0], turn = split[dayIdx][1];
        const day = blankDay(d, type, turn);
        const place = d.place;
        day._quick = limit < 30;
        addSkill(day);
        let mains = 0;
        slotsFor(type, turn, focus).forEach(([sub, role, second]) => {
          const g = sub.split('/')[0];
          subsUsed[sub] = 1;
          // weights and calisthenics take turns on the main moves of every day
          // a real pull on the bar beats a towel row on a whole-body day, when that row is the only one there is
          // (and with no bar either, the towel row and the floor moves for the upper back take turns)
          if (type === 'full' && sub === 'back/horizontal' && onlyTowel(place)) {
            const bar = pool('back/vertical', place).some((c) => tagOf(c.id, fp).role === 'main');
            // (a beginner's hang is no row: with a bar the towel row stays in on every day)
            if (bar ? turn % 2 === 0 : turn % 2 && pool('back/upper', place).length && !pool('back/vertical', place).length) sub = bar ? 'back/vertical' : 'back/upper';
          }
          // the skill of the day already is this slot's move
          const mine = day.items.find((it) => it._skill && !it._slot && (subOf(it.ex) === sub || (sub === 'back/vertical' && subOf(it.ex) === 'back/upper')));
          if (mine) { mine._slot = true; if (role === 'main') mains++; return; }
          const want = both ? (role === 'main' ? (mains + turn) % 2 ? 'calisthenics' : 'weights' : null) : undefined;
          if (role === 'main') mains++;
          const offset = g === 'core' ? turn * 2 + ({ lower: 3, legs: 3, pull: 3 }[type] || 0) : turn + (second ? 1 : 0);
          let id = pickFrom(pool(sub, place, want), day, offset), scheme = role;
          // hanging from a bar does not build a back on its own: the first back move of a day is a real row or pull
          const real = (x) => tagOf(x, fp).role === 'main';
          const hang = sub === 'back/vertical' && !!id && !real(id);
          if (hang && !day.items.some((it) => it._g === 'back' && real(it.ex))) id = pickFrom(groupPool('back', place).filter((c) => real(c.id)), day, turn) || id;
          // an empty main slot goes to the next allowed move in that group; so does an empty extra slot of a
          // group the day would otherwise miss
          if (!id && (role === 'main' || !day.items.some((it) => it._g === g))) id = pickFrom(groupPool(g, place).filter((c) => role === 'main' || !inn(NOT_ON[type], subOf(c.id))), day, turn);
          if (!id || day.items.length >= MAX_ITEMS) return;
          if (tagOf(id, fp).role !== 'main') scheme = 'acc';
          day.items.push(internal(make(id, scheme), { _g: groupOf(id), _main: role === 'main' && !(hang && !real(id) && day.items.some((it) => it._g === 'back')), _focus: type === 'focus' || undefined }));
        });
        // posture: an upper-back move that is kept when time is short
        if (G('posture')) {
          let it = day.items.find((x) => subOf(x.ex) === 'back/upper');
          if (!it) {
            const id = pickFrom(pool('back/upper', place), day, turn);
            if (id) { it = internal(make(id, 'acc'), { _g: 'back', _main: false }); day.items.push(it); }
          }
          if (it) { it._keep = true; if (!inn(NATURAL.back, type)) { it._cap = 2; it.sets = Math.min(it.sets, 2); } }
        }
        // focus areas: extra moves on every strength day, right after that group's last move (max 3 per day)
        if (focus.length && type !== 'focus') {
          let extras = 0;
          const order = focus.slice(dayIdx % focus.length).concat(focus.slice(0, dayIdx % focus.length));
          for (let round = 0; round < 2; round++) order.forEach((g) => {
            if (!mayHit(day, g)) return;
            const there = day.items.some((it) => it._g === g);
            if (!round && p.level === 'some') {
              day.items.forEach((it) => { if (it._g === g && it._main && !X[it.ex].fixedSets && spare(day, it.ex) > 0) it.sets = Math.min(setMax(it), it.sets + 1); });
            }
            // a second extra only for one or two areas, in sessions with the time for it
            // (up to 45 minutes only the core gets it: 3 good sets of two chest moves beat 2 sets of three)
            if (round && (focus.length > 2 || limit < 45 || (g !== 'core' && limit <= 45))) return;
            if (extras >= 3 || day.items.length >= MAX_ITEMS || !roomFor(day, g, focus)) return;
            const present = {};
            day.items.forEach((it) => { present[subOf(it.ex)] = 1; });
            // on a day that does not train the group, start with its main kind of move
            const subs = there ? FOCUS_SUBS[g].slice().sort((a, b) => (present[a] ? 1 : 0) - (present[b] ? 1 : 0)) : GROUP_SUBS[g];
            if (g === 'arms') subs.sort((a, b) => muscleSets(weekOf(day), a) - muscleSets(weekOf(day), b));
            let id = null;
            for (const s of subs) { if ((day.type === 'pull' || g === 'arms') && inn(NOT_ON[day.type], s)) continue; id = g === 'core' ? (fresh(pool(s, place), day).find((c) => fits(day, c.id)) || {}).id : pickFrom(pool(s, place), day, turn); if (id) break; }
            if (!id) id = pickFrom(groupPool(g, place).filter((c) => g !== 'arms' || !wrongDay(day, c.id)), day, 0);
            if (id && spare(day, id) < 2) return;
            let at = day.items.length - 1;
            if (there) day.items.forEach((it, i) => { if (it._g === g) at = i; });
            if (id) {
              day.items.splice(at + 1, 0, internal(make(id, 'acc'), { _g: g, _main: false, _focus: true }));
              trimTo(day, id);
              extras++;
            } else {
              // nothing new fits: one more set on an accessory of that group instead
              const cand = day.items.slice().reverse().filter((x) => x._g === g && x.sets < setMax(x) && spare(day, x.ex) > 0);
              const it = cand.find((x) => !x._main) || cand[0];
              if (it) { it.sets += 1; it._focus = true; }
            }
          });
        }
        // very small pools: top up to 3 moves from the day's groups, then core, then anything allowed
        if (day.items.length < MIN_ITEMS) {
          const groups = [];
          slotsFor(type, turn, focus).forEach(([sub]) => { const g = sub.split('/')[0]; if (groups.indexOf(g) < 0) groups.push(g); });
          ['chest', 'back', 'shoulders', 'core', 'glutes', 'legs', 'arms'].forEach((g) => { if (groups.indexOf(g) < 0) groups.push(g); });
          for (const g of groups) {
            for (const c of groupPool(g, place)) {
              if (day.items.length >= MIN_ITEMS) break;
              if (fits(day, c.id)) day.items.push(internal(make(c.id, 'acc'), { _g: g, _main: false }));
            }
            if (day.items.length >= MIN_ITEMS) break;
          }
        }
        promoteMain(day);
        addBlock(day);
        addFinisher(day, focus);
        built[d.dow] = day;
      });

      function fit(day) {
        const prot = (it) => !!it._focus || !!it._keep || isFocusG(it);
        day.items.forEach((it) => { it._s0 = it.sets; });
        let guard = 0;
        while (est(day) > limit && guard++ < 100) {
          if (limit <= 35 && !day._quick) { day._quick = true; continue; }
          if (dropLast(day, (it) => !it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => !it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => !it._main && prot(it))) continue;
          if (dropLast(day, (it) => !it._main && isFocusG(it) && it._g !== 'core' && day.items.filter((x) => x._g === it._g).length > 2)) continue;
          if (lowerSets(day, (it) => it._main)) continue;
          if (day.cardio && day.cardio.optional && limit <= 30) { delete day.cardio; day.note = SHORT_WALK_NOTE; continue; }
          // a focus move is worth 5 minutes of cardio (never below 10 here)
          if (day.cardio && day.cardio.minutes > 10 && day.items.some((it) => !it._main && prot(it))) { day.cardio.minutes -= 5; continue; }
          // every focus area keeps a move here, and so does the rest of the body
          if (focus.length) {
            const others = day.items.filter((it) => !isMob(it) && !prot(it)).length;
            if (others > 1 && dropLast(day, (it) => !prot(it))) continue;
            if (dropLast(day, (it) => !it._main && isFocusG(it) && day.items.filter((x) => x._g === it._g).length > 1)) continue;
          }
          if (dropLast(day, (it) => !it._main && !it._keep && !(isFocusG(it) && day.items.length <= 4 && day.items.filter((x) => x._g === it._g).length < 2))) continue;
          if (lowerMob(day)) continue;
          if (dropLast(day, (it) => !prot(it))) continue;
          if (dropLast(day, () => true)) continue;
          if (!day._quick) { day._quick = true; continue; }
          if (day.cardio && day.cardio.minutes > 10) { day.cardio.minutes -= 5; continue; }
          if (day.cardio && limit <= 30 && day.cardio.minutes > 5) { day.cardio.minutes = 5; continue; }
          if (brief && lowerSets(day, () => true, 1)) continue;
          // three moves are the least a session has: a warning explains the time
          break;
        }
        // dropping a move can free time: give sets back (focus areas first, then main moves) while it still fits
        const order = day.items.filter((it) => !isMob(it)).sort((a, b) => ((prot(b) ? 1 : 0) - (prot(a) ? 1 : 0)) || ((b._main ? 1 : 0) - (a._main ? 1 : 0)));
        let more = true;
        while (more) {
          more = false;
          for (const it of order) {
            if (day.items.indexOf(it) < 0 || !(it.sets < it._s0)) continue;
            it.sets += 1;
            if (est(day) <= limit) { more = true; break; }
            it.sets -= 1;
          }
        }
      }
      Object.keys(built).forEach((k) => fit(built[k]));

      // weekly coverage: every muscle group with an allowed move gets at least one
      if (!o.one) GROUPS.forEach((g) => {
        if (weekCount(built, g)) return;
        const pools = {};
        // with a chest focus the shoulders get side raises, not one more press
        const late = (c) => (g === 'shoulders' && inn(focus, 'chest') && !inn(focus, 'shoulders') && subOf(c.id) === 'shoulders/press' ? 1 : 0);
        Object.keys(built).forEach((k) => { const l = groupPool(g, built[k].place); const own = l.filter((c) => c.r < 4); pools[k] = (own.length ? own : l).filter((c) => !late(c)).concat(l.filter(late)); });
        if (!Object.keys(pools).some((k) => pools[k].length)) {
          if (g === 'arms' && !weights) warn.push('Your arms work in every push-up and row, so this plan has no separate arm moves.');
          else warn.push(g === 'back'
            ? 'No back exercises fit your kit, style and limits, so there are no rows or pulldowns in this plan.'
            : `No ${{ shoulders: 'shoulder', arms: 'arm', legs: 'leg', glutes: 'glute' }[g] || GROUP_LABEL[g]} exercises fit your kit, style and limits, so this plan leaves ${GROUP_LABEL[g]} out.`);
          return;
        }
        let done = false;
        const small = g === 'arms' || g === 'shoulders' || (brief && (g === 'glutes' || g === 'core'));
        const natural = (k) => inn(NATURAL[g], built[k].type);
        const noExtraArms = g === 'arms' && !weights && !isFocusG({ _g: g });
        const byDay = () => { const ks = byTime(built); return ks.filter(natural).concat(noExtraArms ? [] : ks.filter((k) => !natural(k))); };
        // 1. add it to the day with the most spare time, first the days that train these muscles anyway
        for (const k of byDay()) {
          if (done) break;
          const day = built[k];
          if (day.items.length >= itemCap) continue;
          for (const c of pools[k]) {
            if (!fits(day, c.id) || wrongDay(day, c.id)) continue;
            day.items.push(coverItem(c.id, g));
            if (est(day) <= limit) { done = true; break; }
            day.items.pop();
          }
        }
        // 2. swap out a move whose group is trained more than once that week (outside the focus areas first)
        if (noExtraArms && !done) { warn.push('Your arms work in every push-up and row, so this plan has no separate arm moves.'); return; }
        // a day's only press, row or squat stays (pass 0 and 1), or goes only when that is trained on two other days too
        // (pass 2). The last pass, for sessions with the time for it, may take any move that is trained twice.
        for (const pass of [0, 1, 2, 3]) {
          // a 20 minute session keeps its big moves
          if (brief && small && !isFocusG({ _g: g })) break;
          for (const k of byDay()) {
            if (done) break;
            const day = built[k];
            // so does a day that shares its time with mobility and has only three strength moves
            if (small && !isFocusG({ _g: g }) && day.items.some(isMob) && liftCount(day) <= 3) continue;
            // a second move for the same muscles goes first
            const twice = (it) => (day.items.filter((x) => x._g === it._g && (x === it || !HANG[x.ex])).length > 1 ? 0 : 1);
            const turnOut = day.items.map((it, i) => i).sort((a, b) => twice(day.items[a]) - twice(day.items[b]) || b - a);
            for (const i of turnOut) {
              if (done) break;
              const old = day.items[i];
              if (old._lock || weekCount(built, old._g) < 2 || (pass === 0 && (old._focus || old._keep || isFocusG(old)))) continue;
              if (pass < 3 && old._main && inn(['chest', 'back', 'legs'], old._g) && twice(old) && (pass < 2 || weekCount(built, old._g) < 3)) continue;
              if (pass === 3 && (limit < 45 || day.items.some(isMob))) continue;
              // a focus area never loses its only move of the day
              if (isFocusG(old) && day.items.filter((x) => x._g === old._g).length < 2) continue;
              if (old._main && day.items.filter((x) => x._main).length <= 1) continue;
              const before = est(day);
              const keepsBoth = !bothHalves(day);
              day.items.splice(i, 1);
              for (const c of pools[k]) {
                if (!fits(day, c.id) || wrongDay(day, c.id)) continue;
                day.items.splice(i, 0, coverItem(c.id, g));
                // a swap may not make the session longer than the minutes, or than it already was,
                // and a full-body day always keeps at least one upper-body and one lower-body move
                if (est(day) <= Math.max(limit, before) && (keepsBoth || day.type !== 'full' || bothHalves(day))) { done = true; break; }
                day.items.splice(i, 1);
              }
              if (!done) day.items.splice(i, 0, old);
            }
          }
        }
      });

      Object.keys(built).forEach((k) => { fill(built[k], focus); if (both) mix(built[k], focus); promoteMain(built[k]); });
      return { built, warn };
    }

    // weights and calisthenics: every day keeps at least one real move of each (core work does not count)
    function mix(day, focus) {
      const real = (it) => !isMob(it) && it._g !== 'core';
      ['weights', 'calisthenics'].forEach((want) => {
        const other = want === 'weights' ? 'calisthenics' : 'weights';
        if (day.items.some((it) => real(it) && sty(it.ex) === want)) return;
        if (day.items.filter((it) => real(it) && sty(it.ex) === other).length < 2) return;
        const before = est(day);
        // the last main move first, so the day still opens with its first choice
        const order = day.items.filter((it) => real(it) && !it._lock && !X[it.ex].fixedSets).sort((a, b) => ((b._main ? 1 : 0) - (a._main ? 1 : 0)) || (day.items.indexOf(b) - day.items.indexOf(a)));
        for (const old of order) {
          const i = day.items.indexOf(old);
          const list = groupPool(old._g, day.place).filter((c) => sty(c.id) === want).sort((a, b) => (tagOf(b.id, fp).role === 'main' ? 1 : 0) - (tagOf(a.id, fp).role === 'main' ? 1 : 0));
          for (const c of list) {
            day.items.splice(i, 1);
            if (fits(day, c.id)) {
              const it = internal(make(c.id, old.acc || tagOf(c.id, fp).role !== 'main' ? 'acc' : 'main'), { _g: old._g, _main: old._main, _focus: old._focus });
              if (!X[c.id].fixedSets) it.sets = old.sets;
              day.items.splice(i, 0, it);
              if (est(day) <= Math.max(limit, before)) return;
              day.items.splice(i, 1);
            }
            day.items.splice(i, 0, old);
          }
        }
      });
    }

    // extra volume for focus areas, without breaking the minutes, the safety limits or the weekly coverage
    function boost(plan, target) {
      const built = cur = plan.built;
      focusList.forEach((g) => {
        // swap out a move from a group trained more than once that week (accessories first, then main moves)
        const trySwap = (day, mains) => {
          if (!mayHit(day, g) || !roomFor(day, g, focusList)) return false;
          for (let i = day.items.length - 1; i >= 0; i--) {
            const old = day.items[i];
            if (old._lock || old._keep || !!old._main !== mains || focusList.indexOf(old._g) >= 0 || weekCount(built, old._g) < 2) continue;
            if (old._main && day.items.filter((x) => x._main).length <= 1) continue;
            const before = est(day);
            const keepsBoth = !bothHalves(day);
            day.items.splice(i, 1);
            for (const c of fresh(groupPool(g, day.place), day)) {
              if (!fits(day, c.id) || wrongDay(day, c.id) || spare(day, c.id) < 2) continue;
              day.items.splice(i, 0, coverItem(c.id, g));
              if (est(day) <= Math.max(limit, before) && (keepsBoth || day.type !== 'full' || bothHalves(day))) return true;
              day.items.splice(i, 1);
            }
            day.items.splice(i, 0, old);
          }
          return false;
        };
        const step = (day) => {
          if (!mayHit(day, g)) return false;
          const up = day.items.filter((x) => x._g === g && x.sets < setMax(x) && spare(day, x.ex) > 0).sort((x, y) => armSets(day, x.ex) - armSets(day, y.ex) || x.sets - y.sets)[0];
          if (up) { up.sets += 1; if (est(day) <= limit) return true; up.sets -= 1; }
          if (day.items.length < itemCap && roomFor(day, g, focusList)) {
            for (const c of fresh(groupPool(g, day.place), day)) {
              if (!fits(day, c.id) || wrongDay(day, c.id) || spare(day, c.id) < 2) continue;
              day.items.push(coverItem(c.id, g));
              if (est(day) <= limit) return true;
              day.items.pop();
            }
          }
          return trySwap(day, false);
        };
        // enough moves for the area already: a small extra makes way for one more set on each of them
        const tradeSets = (day) => {
          if (!mayHit(day, g)) return false;
          const own = () => day.items.filter((x) => x._g === g && x.sets < setMax(x) && spare(day, x.ex) > 0);
          if (!own().length) return false;
          for (let i = day.items.length - 1; i >= 0; i--) {
            const old = day.items[i];
            if (old._lock || old._keep || old._main || isMob(old) || inn(focusList, old._g) || weekCount(built, old._g) < 2 || day.items.length <= MIN_ITEMS) continue;
            day.items.splice(i, 1);
            let n = 0;
            for (const x of own()) { x.sets += 1; if (est(day) <= limit) n++; else x.sets -= 1; }
            if (n) return true;
            day.items.splice(i, 0, old);
          }
          return false;
        };
        let guard = 0;
        while (weekSets(built, g) < target[g] && guard++ < 24) {
          const ks = byTime(built);
          if (!ks.some((k) => step(built[k])) && !ks.some((k) => tradeSets(built[k])) && !ks.some((k) => trySwap(built[k], true))) break;
        }
      });
      Object.keys(built).forEach((k) => { if (both) mix(built[k], focusList); promoteMain(built[k]); });
      return plan;
    }
    // ---- pulling next to pressing, legs and back twice a week, and easier second bar days ----
    const isPress = (it) => it._g === 'chest' || (it._g === 'shoulders' && subOf(it.ex) === 'shoulders/press');
    const isPull = (it) => it._g === 'back';
    const sumSets = (days, pred) => days.reduce((a, d) => a + d.items.filter((it) => !isMob(it) && pred(it)).reduce((x, it) => x + (it.sets || 0), 0), 0);
    /**
     * Rows and pulldowns: at least half as many sets as the presses, on 2 or more days when there are 3 or more
     * strength days. The same for legs on 2 days. Uses free minutes first, then small extras, then a press set.
     */
    function balance(built) {
      cur = built;
      const list = Object.keys(built).map((k) => built[k]).sort((a, b) => pos(a.dow) - pos(b.dow));
      const isFocus = (it) => inn(focusList, it._g);
      const add = (day, g, room) => {
        if (day.items.length >= itemCap) return false;
        const real = (x) => tagOf(x.id, fp).role === 'main' && (x.id !== 'towel_row' || onlyTowel(day.place));
        const pool2 = fresh(groupPool(g, day.place), day);
        for (const c of pool2.filter(real).concat(pool2.filter((x) => !real(x) && x.id !== 'towel_row'), pool2.filter((x) => !real(x) && x.id === 'towel_row'))) {
          if (!fits(day, c.id)) continue;
          const it = coverItem(c.id, g);
          day.items.push(it);
          if (est(day) <= room) return true;
          day.items.pop();
        }
        return false;
      };
      const more = (day, g) => {
        const it = day.items.filter((x) => x._g === g && x.sets < setMax(x)).sort((a, b) => ((b._main ? 1 : 0) - (a._main ? 1 : 0)) || a.sets - b.sets)[0];
        if (!it) return false;
        it.sets += 1;
        if (est(day) <= limit) return true;
        it.sets -= 1;
        return false;
      };
      // make room. hard 0: an extra outside the focus areas; 1: one of two presses; 2: anything trained on another day too;
      // 3: short sessions only have three moves, so one of the days with squats (or a third day of pressing) gives its place
      const swap = (day, g, hard) => {
        for (let i = day.items.length - 1; i >= 0; i--) {
          const old = day.items[i];
          if (old._lock || old._keep || isMob(old) || old._g === g) continue;
          const count = day.items.filter((x) => x._g === old._g).length;
          if (old._g === 'back' && !(g === 'core' && count > 2)) continue;
          if (hard === 0 && (isFocus(old) || (old._main && (g === 'core' || !isPress(old))))) continue;
          if (hard === 1 && (!isPress(old) || day.items.filter(isPress).length < 2 || (isFocus(old) && count < 2))) continue;
          if (hard === 2 && count < 2 && inn(['chest', 'legs', 'core'], old._g) && inn(NATURAL[old._g], day.type) && (old._g !== 'core' || isFocus(old))) continue;
          if (hard === 3 && isFocus(old) && weekCount(built, old._g) < 3) continue;
          if (weekCount(built, old._g) < (old._g === 'legs' && hard < 3 ? 3 : 2)) continue;
          if (old._main && day.items.filter((x) => x._main).length <= 1) continue;
          const before = est(day), keepsBoth = !bothHalves(day);
          day.items.splice(i, 1);
          if (add(day, g, Math.max(limit, before))) { if (keepsBoth || hard === 3 || day.type !== 'full' || bothHalves(day)) return true; day.items.pop(); }
          day.items.splice(i, 0, old);
        }
        return false;
      };
      // two sets of everything, when that makes room for one more move
      const squeeze = (day, g) => {
        const was = day.items.map((it) => it.sets);
        day.items.forEach((it) => { if (it.sets && !X[it.ex].fixedSets) it.sets = isMob(it) ? 1 : Math.min(it.sets, 2); });
        if (add(day, g, limit)) return true;
        day.items.forEach((it, i) => { if (was[i]) it.sets = was[i]; });
        return false;
      };
      const daysWith = (g) => list.filter((d) => d.items.some((it) => it._g === g));
      // 1. back and legs on two days
      ['back', 'legs'].forEach((g) => {
        const can = list.filter((d) => groupPool(g, d.place).length);
        const want = list.length >= 3 ? Math.min(2, can.length) : Math.min(1, can.length);
        for (let guard = 0; daysWith(g).length < want && guard < 3; guard++) {
          const on = daysWith(g);
          const bad = (d) => (on.some((x) => adjacent(x.dow, d.dow)) ? 2 : 0) + (inn(NATURAL[g], d.type) ? 0 : 1);
          const next = can.filter((d) => on.indexOf(d) < 0).sort((a, b) => bad(a) - bad(b) || est(a) - est(b));
          if (![0, 1, 2, 3].some((x) => next.some((d) => bad(d) === x && (add(d, g, limit) || swap(d, g, 0) || squeeze(d, g) || swap(d, g, 1) || swap(d, g, 2))))) break;
        }
      });
      // a set less here and there makes the room
      const trim = (day, g) => {
        const was = day.items.map((it) => it.sets);
        for (let i = 0; i < 3; i++) {
          if (add(day, g, limit)) return true;
          if (!lowerSets(day, (it) => !isFocus(it) && it._g !== 'back')) break;
        }
        if (add(day, g, limit)) return true;
        day.items.forEach((it, i) => { if (was[i]) it.sets = was[i]; });
        return false;
      };
      // the optional cardio of a day moves to later, when that makes the room
      const walkLater = (day, g) => {
        const c = day.cardio;
        if (!c || !c.optional) return false;
        delete day.cardio;
        if (add(day, g, limit)) { day.note = day.note || SHORT_WALK_NOTE; return true; }
        day.cardio = c;
        return false;
      };
      // a belly focus means every time
      if (inn(focusList, 'core')) list.forEach((d) => { if (!d.items.some((it) => it._g === 'core') && !add(d, 'core', limit) && !swap(d, 'core', 0) && !walkLater(d, 'core') && !trim(d, 'core') && !squeeze(d, 'core')) swap(d, 'core', 2); });
      // and without that focus on 2 days of 3 or more
      for (let guard = 0; list.length >= 3 && limit >= 45 && daysWith('core').length < 2 && guard < 2; guard++) {
        if (!list.some((d) => !d.items.some((it) => it._g === 'core') && (add(d, 'core', limit) || trim(d, 'core') || swap(d, 'core', 0)))) break;
      }
      // 2. pulling at least half of pressing
      if (!list.some((d) => groupPool('back', d.place).length)) return;
      for (let guard = 0; guard < 24; guard++) {
        const press = sumSets(list, isPress), pull = sumSets(list, isPull);
        if (pull * 2 >= press) break;
        const nat = (d) => inn(NATURAL.back, d.type);
        const on = daysWith('back').filter(nat).sort((a, b) => sumSets([a], isPull) - sumSets([b], isPull)), free = list.filter((d) => on.indexOf(d) < 0 && nat(d));
        if (on.some((d) => more(d, 'back'))) continue;
        if (on.concat(free).some((d) => add(d, 'back', limit))) continue;
        if (on.concat(free).some((d) => swap(d, 'back', 0))) continue;
        // one set less on the last press, one more on a row
        const trade = on.concat(list.filter((d) => on.indexOf(d) < 0)).some((d) => {
          const it = d.items.filter((x) => isPress(x) && x.sets > 2 && !X[x.ex].fixedSets).sort((a, b) => (isFocus(a) - isFocus(b)) || ((a._main ? 1 : 0) - (b._main ? 1 : 0)) || b.sets - a.sets)[0];
          if (!it) return false;
          it.sets -= 1;
          more(d, 'back');
          return true;
        });
        if (trade) continue;
        if (free.concat(on).some((d) => squeeze(d, 'back'))) continue;
        if (on.concat(free).some((d) => swap(d, 'back', 1))) continue;
        if (on.concat(free).some((d) => swap(d, 'back', 2))) continue;
        if (list.filter((d) => !nat(d)).some((d) => add(d, 'back', limit))) continue;
        if (liftCount(list[0]) <= 4 && free.concat(on).some((d) => swap(d, 'back', 3))) continue;
        // hardly any rows to choose from: a third set of the row, then no third press on the same day
        const row = on.map((d) => d.items.find((x) => isPull(x) && x.sets === 2 && x._cap !== 2 && !X[x.ex].fixedSets && !HARD_PULL[x.ex])).find(Boolean);
        if (row) { row.sets = 3; if (on.every((d) => est(d) <= limit)) continue; row.sets = 2; }
        const heavy = list.slice().sort((a, b) => sumSets([b], isPress) - sumSets([a], isPress))[0];
        if (heavy.items.filter(isPress).length > 2 && dropLast(heavy, (it) => isPress(it) && !it._main && !it._keep)) continue;
        break;
      }
    }
    // the second bar day of the week: fewer sets and reps, well short of the best
    function easeBar(built) {
      let n = 0;
      Object.keys(built).map((k) => built[k]).sort((a, b) => pos(a.dow) - pos(b.dow)).forEach((day) => {
        const it = day.items.find((x) => HARD_PULL[x.ex]); if (!it) return;
        if (n++ && Array.isArray(X[it.ex].reps)) { const lo = X[it.ex].reps[0]; it._cap = 3; it.sets = Math.min(it.sets, 3); it.reps = [lo, Math.min(X[it.ex].reps[1], lo + 2)]; it._easy = X[it.ex].reps[1] > lo + 2; }
      });
    }
    // three moves of 2 sets for the same muscles: two moves of 3 sets do more, and cost less time
    function tidy(built) {
      Object.keys(built).forEach((k) => {
        const day = built[k];
        ['chest', 'back', 'legs', 'glutes', 'shoulders'].forEach((g) => {
          const own = day.items.filter((it) => it._g === g);
          if (own.length < 3 || day.items.length <= 4 || own[0].sets >= 3 || setMax(own[0]) < 3) return;
          const out = own.slice().reverse().find((it) => !it._lock && !it._keep && !it._main); if (!out) return;
          const want = own.reduce((a, it) => a + it.sets, 0), at = day.items.indexOf(out), rest = own.filter((it) => it !== out), was = rest.map((it) => it.sets);
          day.items.splice(at, 1);
          let sum = want - out.sets, grew = true;
          while (sum < want && grew) { grew = false; for (const it of rest) if (sum < want && it.sets < setMax(it)) { it.sets += 1; sum += 1; grew = true; break; } }
          if (sum < want || est(day) > limit) { rest.forEach((it, i) => { it.sets = was[i]; }); day.items.splice(at, 0, out); }
        });
      });
    }
    /** Nothing goes past the week's most: sets come off the days with the most of that muscle, small extras first. */
    function capWeek(built) {
      cur = built;
      const list = Object.keys(built).map((k) => built[k]), keys = {};
      list.forEach((d) => d.items.forEach((it) => { if (!isMob(it)) keys[muscleKey(it.ex)] = it.ex; }));
      Object.keys(keys).forEach((key) => {
        const mine = (it) => !isMob(it) && muscleKey(it.ex) === key, most = ceiling(keys[key]);
        for (let guard = 0; guard < 60 && muscleSets(list, key) > most; guard++) {
          const days = list.filter((d) => d.items.some(mine)).sort((a, b) => muscleSets([b], key) - muscleSets([a], key));
          if (days.some((d) => lowerSets(d, (it) => mine(it) && !it._main))) continue;
          if (days.some((d) => d.items.filter(mine).length > 1 && dropLast(d, (it) => mine(it) && !it._main && !it._keep))) continue;
          if (!days.some((d) => lowerSets(d, mine))) break;
        }
      });
    }
    /** Biceps and triceps share an arm focus fairly: neither gets more than half as much again as the other. */
    function evenArms(built) {
      if (!inn(focusList, 'arms')) return;
      cur = built;
      const list = Object.keys(built).map((k) => built[k]), A = 'arms/biceps', B = 'arms/triceps';
      if (![A, B].every((s) => list.some((d) => pool(s, d.place).length))) return;
      for (let guard = 0; guard < 30; guard++) {
        const a = muscleSets(list, A), b = muscleSets(list, B), low = a < b ? A : B, high = a < b ? B : A;
        if (Math.max(a, b) <= Math.min(a, b) * 1.5) return;
        const isLow = (it) => subOf(it.ex) === low, isHigh = (it) => subOf(it.ex) === high;
        const right = list.filter((d) => !inn(NOT_ON[d.type], low)).sort((x, y) => muscleSets([x], low) - muscleSets([y], low));
        const more = right.some((d) => {
          const it = d.items.find((x) => isLow(x) && x.sets < setMax(x)); if (!it) return false;
          it.sets += 1; if (est(d) <= limit) return true; it.sets -= 1; return false;
        });
        if (more) continue;
        const add = right.some((d) => {
          const c = pool(low, d.place).find((x) => fits(d, x.id)); if (!c) return false;
          const it = coverItem(c.id, 'arms'), at = d.items.findIndex((x) => isHigh(x) && !x._lock);
          if (at >= 0) { d.items.splice(at, 1, it); return true; }
          if (d.items.length >= itemCap) return false;
          d.items.push(it); if (est(d) <= limit) return true; d.items.pop(); return false;
        });
        if (add) continue;
        const less = list.slice().sort((x, y) => muscleSets([y], high) - muscleSets([x], high));
        if (less.some((d) => lowerSets(d, isHigh)) || less.some((d) => d.items.filter(isHigh).length > 1 && dropLast(d, isHigh))) continue;
        return;
      }
    }
    /** Low typical energy: about one set in eight less on every day, small extras first. True when something came off. */
    function easeLow(built) {
      cur = built;
      const list = Object.keys(built).map((k) => built[k]);
      // rows still keep up with presses, and nothing leaves the week
      const fair = () => sumSets(list, isPull) * 2 >= sumSets(list, isPress);
      const total = (d) => sumSets([d], () => true);
      let cut = false;
      list.forEach((day) => {
        const goal = total(day) - Math.max(1, Math.round(total(day) / 8)), was = fair();
        const less = (test) => {
          const it = day.items.filter((x) => !isMob(x) && x.sets > 2 && !X[x.ex].fixedSets && test(x)).sort((a, b) => b.sets - a.sets || day.items.indexOf(b) - day.items.indexOf(a))
            .find((x) => { x.sets -= 1; if (fair() || !was) return true; x.sets += 1; return false; });
          return !!it;
        };
        const drop = () => {
          if (day.items.length <= MIN_ITEMS + 1) return false;
          for (let i = day.items.length - 1; i >= 0; i--) {
            const it = day.items[i];
            if (it._lock || it._main || it._keep || isMob(it) || inn(focusList, it._g) || list.filter((d) => d.items.some((x) => x._g === it._g)).length < 3) continue;
            day.items.splice(i, 1);
            if (fair() || !was) return true;
            day.items.splice(i, 0, it);
          }
          return false;
        };
        const mine = (x) => inn(focusList, x._g);
        for (let guard = 0; guard < 12 && total(day) > goal; guard++) {
          if (!less((x) => !x._main && !mine(x)) && !drop() && !less((x) => !mine(x)) && !less(() => true)) break;
          cut = true;
        }
      });
      return cut;
    }
    const copy = (plan) => JSON.parse(JSON.stringify(plan));
    let chosen = { built: {}, warn: [] }, lighter = false;
    // the same answers without the focus areas: what "extra" is measured against
    const flat = lifts.length && focusList.length && !o.one ? compose(Object.assign({}, p, { focus: [], energy: 'medium' }), o).days : null;
    const flatSets = (g) => lifts.reduce((a, d) => a + flat[d.dow].items.reduce((x, it) => x + (groupOf(it.ex) === g ? it.sets || 0 : 0), 0), 0);
    if (lifts.length) {
      const settle = (plan) => { if (!o.one) { easeBar(plan.built); tidy(plan.built); balance(plan.built); tidy(plan.built); balance(plan.built); easeBar(plan.built); } return plan; };
      const finish = (plan) => {
        const days = () => Object.keys(plan.built).map((k) => plan.built[k]);
        cur = plan.built;
        // swaps above may cost a minute or two: take the time back from extra moves first
        const trim = () => days().forEach((day) => { while (est(day) > limit && (lowerSets(day, (it) => !it._main) || lowerSets(day, () => true) || dropLast(day, (it) => !it._main && !isMob(it)))) { /* one set at a time, then an extra move */ } });
        trim();
        if (o.one) return plan;
        balance(plan.built);
        capWeek(plan.built);
        days().forEach((day) => fill(day, focusList));
        balance(plan.built);
        evenArms(plan.built);
        easeBar(plan.built);
        trim();
        return plan;
      };
      if (!flat) chosen = finish(settle(build(focusList)));
      else {
        const base = settle(build([]));
        const had = {}, target = {};
        focusList.forEach((g) => {
          had[g] = flatSets(g);
          const most = { arms: 2, legs: 2.5, core: 1.5 }[g] || 1;
          target[g] = Math.min(Math.max(had[g] + 2, Math.ceil(had[g] * 1.4)), Math.max(had[g] + 1, Math.round(WEEK_SETS[p.level][1] * most)));
        });
        const able = focusList.filter((g) => lifts.some((d) => groupPool(g, d.place).length));
        // clearly more beats a little more, a little more for every area beats a lot for one, and less than before is never fine
        const score = (plan) => able.reduce((a, g) => {
          const s = weekSets(plan.built, g);
          return a + (s >= target[g] ? 100 : s > had[g] ? 60 + s : s === had[g] ? 0 : -1000);
        }, 0);
        const foc = settle(build(focusList));
        const tries = [() => copy(foc), () => settle(boost(copy(foc), target)), () => settle(boost(copy(base), target)), () => copy(base)];
        for (let i = 0; i < tries.length; i++) {
          if (i === 2 && score(chosen) >= able.length * 60) break;
          if (i === 3 && score(chosen) >= 0) break;
          const plan = finish(tries[i]());
          if (!i || score(plan) > score(chosen)) chosen = plan;
          if (score(chosen) >= able.length * 100) break;
        }
      }
      if (p.energy === 'low' && !o.one) lighter = easeLow(chosen.built);
    }
    cur = chosen.built;
    chosen.warn.forEach((w) => warnings.push(w));
    // ---- the other days ----
    const all = {};
    const cardioOf = cardioWeek();
    week.forEach((d) => { all[d.dow] = d.kind === 'lift' ? chosen.built[d.dow] : d.kind === 'cardio' ? cardioOf[d.dow] : mobilityDay(d); });

    // groups the finished week has no move for, although one was possible
    if (lifts.length && !o.one) {
      const tight = limit < 45 || lifts.some((d) => chosen.built[d.dow].items.some(isMob));
      const out = GROUPS.filter((g) => !Object.keys(all).some((k) => all[k].items.some((it) => groupOf(it.ex) === g)) && !(g === 'arms' && !weights && !inn(focusList, g)) && lifts.some((d) => groupPool(g, d.place).length));
      const small = (g) => tight && inn(['arms', 'shoulders', 'glutes', 'core'], g);
      const carried = out.filter(small).map((g) => GROUP_LABEL[g]), noRoom = out.filter((g) => !small(g)).map((g) => GROUP_LABEL[g]);
      if (carried.length) warnings.push(`There is only room for the big moves. Your ${listText(carried)} still ${carried.length === 1 && carried[0] === 'core' ? 'works' : 'work'} in those.`);
      if (noRoom.length) warnings.push(`No room for ${listText(noRoom)} work in ${p.minutes}-minute sessions. Longer sessions would add it.`);
    }

    // ---- strength next to another goal: fewer reps where it counts ----
    const heavy = [], light = [];
    let shortSets = false;
    if (G('strength')) lifts.forEach((d) => {
      const list = ordered(chosen.built[d.dow].items, chosen.built[d.dow].type).filter((it) => !it.acc && !it._skill && it.reps && X[it.ex].type !== 'time' && !X[it.ex].fixedSets && inn(UPPER_G.concat(LOWER_G), it._g));
      const first = p.goal !== 'strength' && list.find((it) => sty(it.ex) === 'weights' && !X[it.ex].cap);
      if (first) first.reps = tier === 'some' ? [5, 8] : [8, 10];
      list.forEach((it) => {
        if (it === first) heavy.push(it.reps);
        else if (sty(it.ex) === 'weights') light.push(it.reps);
        else if (X[it.ex].type !== 'perSide' && !HARD_PULL[it.ex] && it.reps[1] - it.reps[0] > 1) { it.reps = [it.reps[0], it.reps[0] + Math.ceil((it.reps[1] - it.reps[0]) / 2)]; shortSets = true; }
      });
    });

    // ---- final days in the plan builder's shape ----
    const focusLabel = (gs) => cap1(listText(gs.map((g) => (g === 'core' ? 'belly' : GROUP_LABEL[g]))));
    const days = {};
    const tmins = [];
    let pushUpOnly = false;
    const training = week.map((d) => d.dow);
    for (let d = 0; d < 7; d++) {
      const b = all[d];
      if (!b) {
        days[d] = restDay(d, weights ? (G('fat_loss') ? FAT_REST_NOTE : '') : G('fat_loss') ? FAT_REST_NOTE.replace('No lifting today.', 'Rest day.') : PLAIN_REST_NOTE);
        continue;
      }
      if (b.kind === 'lift') b.items = ordered(b.items, b.type);
      shape(b);
      const items = b.items.map((it) => {
        const c = { ex: it.ex };
        if (it.minutes) { c.minutes = it.minutes; return c; }
        if (it.sets) c.sets = clamp(it.sets, 1, 10);
        if (it.reps) c.reps = it.reps.slice();
        if (it.acc && b.kind === 'lift') c.acc = true;
        return c;
      });
      if (items.some((it) => it.ex === 'push_up') && p.limits.shoulders) pushUpOnly = true;
      // the focus line names the groups actually trained that day, not the day type
      const groups = GROUPS.filter((g) => b.items.some((it) => it._g === g));
      const upper = groups.some((g) => g === 'chest' || g === 'back' || g === 'shoulders');
      const lower = groups.some((g) => g === 'legs' || g === 'glutes');
      let line;
      if (b.kind === 'cardio') line = groups.length ? `Heart, lungs and ${groups.indexOf('core') >= 0 ? 'core' : GROUP_LABEL[groups[0]]}` : 'Heart and lungs';
      else if (b.kind === 'mobility') line = 'Hips, back and shoulders';
      else {
        line = groups.length >= 6 && upper && lower ? 'Whole body' : cap1(listText(groups.map((g) => GROUP_LABEL[g])));
        if (line.length > 40) line = upper && lower ? 'Whole body' : upper ? 'Upper body' : 'Legs and glutes';
      }
      let name = b.name || TYPE_NAME[b.type] || 'Workout';
      // limits or kit left no press at all: the day is called what it is
      if (b.type === 'upper' && !inn(groups, 'chest') && !inn(groups, 'shoulders') && groups.length <= 3) name = cap1(listText(groups.map((g) => GROUP_LABEL[g])));
      if (b.kind === 'lift' && focusList.length) {
        // a day that is mostly focus work says so
        const sets = (list) => list.reduce((a, it) => a + (it.sets || 0), 0);
        const work = b.items.filter((it) => !isMob(it)), mine = work.filter((it) => focusList.indexOf(it._g) >= 0);
        // (but not when it opens with a skill for other muscles)
        const other = work.some((it) => it._skill && !inn(focusList, SKILL_GROUP[it._skill]));
        if (b.type === 'focus' || (!other && mine.length >= 2 && sets(mine) * 2 >= sets(work) && focusList.filter((g) => mine.some((it) => it._g === g)).length >= Math.min(2, focusList.length))) name = focusLabel(focusList.filter((g) => mine.some((it) => it._g === g)));
      }
      // a whole-body day with extra focus work: "Chest, belly and legs" says more than "Full body B"
      if (b.kind === 'lift' && b.type === 'full' && name === TYPE_NAME.full && focusList.length && focusList.length < 3) {
        const setsOf = (g) => b.items.filter((it) => it._g === g).reduce((x, it) => x + (it.sets || 0), 0);
        const rest = GROUPS.filter((g) => !inn(focusList, g) && setsOf(g)).sort((x, y) => setsOf(y) - setsOf(x))[0];
        const total = GROUPS.reduce((x, g) => x + setsOf(g), 0), own = focusList.reduce((x, g) => x + setsOf(g), 0);
        if (rest && !b.items.some((it) => it._skill) && focusList.every((g) => setsOf(g) >= 2) && own * 5 >= total * 2) name = cap1(listText(focusList.map((g) => (g === 'core' ? 'belly' : GROUP_LABEL[g])).concat(GROUP_LABEL[rest])));
      }
      if (b.kind === 'lift' && b.type !== 'focus') {
        // a skill on a day that does not train its muscles, or belly work next to something else: the name says so
        const away = b.items.find((it) => it._skill && !inn(NATURAL[SKILL_GROUP[it._skill]], b.type));
        const belly = inn(focusList, 'core') && b.items.filter((it) => it._g === 'core').length > 1 && !/elly/.test(name);
        if (away) name = `${b.type === 'upper' ? 'Upper' : SHORT_TYPE[b.type]} and ${SKILL_LABEL[away._skill]}`;
        else if (belly) name = `${SHORT_TYPE[b.type]} and belly`;
      }
      const day = { name: name || 'Workout', focus: line, mins: 0, warm: b.warm, cool: b.cool, finisher: false, items, place: b.place };
      if (b.cardio) day.cardio = Object.assign({}, b.cardio);
      if (b.note) day.note = b.note;
      day.mins = estimateMinutes(day, fp);
      tmins.push(day.mins);
      days[d] = day;
    }
    // two days with the same name must be the same workout: different ones get their own letter
    const byName = {};
    WEEK.filter((k) => !days[k].rest).forEach((k) => {
      const m = byName[days[k].name] = byName[days[k].name] || { sigs: [], keys: [] };
      const sig = JSON.stringify(days[k].items);
      const short = days[k].items.map((it) => it.ex).join(',');
      let at = m.sigs.indexOf(short);
      if (at < 0) at = m.sigs.push(short) - 1;
      m.keys.push([k, at, sig]);
    });
    Object.keys(byName).forEach((nm) => { const m = byName[nm]; if (m.sigs.length > 1) m.keys.forEach(([k, at]) => { days[k].name = `${nm} ${'ABCDEF'[at]}`; }); });

    // ---- warnings ----
    const liftDays = lifts.map((d) => days[d.dow]);
    const KEY_SUBS = [['chest/press', 'chest press'], ['back/vertical', 'pulldowns'], ['back/horizontal', 'rows'], ['shoulders/press', 'shoulder press'], ['legs/quad', 'squats, lunges or leg press'], ['glutes/hinge', 'hip thrusts or leg press for glutes']];
    KEY_SUBS.forEach(([sub, label]) => {
      if (!subsUsed[sub] || warnings.some((w) => new RegExp(`^No (${sub.split('/')[0].replace(/s$/, '')}) exercises`).test(w))) return;
      const eq = candList(sub).filter((id) => equipOk(id, p, fp) && !(!weights && sty(id) === 'weights'));
      if (!eq.length || lifts.some((d) => pool(sub, d.place).length)) return;
      // the limit that takes away most of these moves
      const only = (k) => Object.assign({}, p, { limits: { [k]: true } });
      const lim = LIMIT_KEYS.filter((k) => p.limits[k]).map((k) => ({ k, n: eq.filter((id) => limitBlock(id, only(k), fp)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.k)[0];
      if (lim) warnings.push(`No ${label}, because of your ${LIMIT_LABEL[lim]} limit.`);
    });
    if (weights && lifts.length) {
      const bare = lifts.filter((d) => d.place !== 'gym' && !LOAD_KIT.some((k) => inn(p.kit, k)));
      if (bare.length === lifts.length) warnings.push('You have no weights yet, so this plan uses your own body weight. Add dumbbells or bands to your kit when you get some.');
      else if (bare.length) warnings.push('Days away from the gym use your own body weight, because you have no dumbbells or bands there.');
    }
    // strength was asked for, but no way of training that builds it
    const noLift = lifting ? [] : p.goals.filter((g) => g === 'muscle' || g === 'strength');
    if (noLift.length) warnings.push(`${noLift.length > 1 ? 'Building muscle and strength' : noLift[0] === 'muscle' ? 'Building muscle' : 'Getting stronger'} needs strength work. Add weights or calisthenics to your answers to train for it.`);
    if (p.focus.length && !lifting) warnings.push('Your focus areas need strength work. Add weights or calisthenics to train them more.');
    Object.keys(skillMissing).forEach((k) => {
      const why = skillMissing[k] === 'limit' ? `your limits rule out the steps towards ${SKILL_LABEL[k]}` : k === 'pull_up' ? 'you need a pull-up bar to practise pull-ups' : `you need more kit to practise ${SKILL_LABEL[k]}`;
      warnings.push(`${cap1(why)}. Until that changes, similar moves build the strength.`);
    });
    const longest = tmins.length ? Math.max(...tmins) : 0;
    if (longest > p.minutes) {
      const withCardio = training.some((k) => days[k].cardio && days[k].mins > p.minutes);
      warnings.push(withCardio
        ? `${p.minutes} minutes is tight with cardio after strength work, so some sessions take about ${longest} minutes. On a busy day, cut the cardio short.`
        : `Some sessions take about ${longest} minutes, a little more than your ${p.minutes}.`);
    }
    if (pushUpOnly) warnings.push('Push-ups are the only chest move left with your shoulder limit. Do them on your knees or against a table, and stop if anything pinches.');
    const active = week.filter((d) => d.kind !== 'mobility').length;
    if (p.level === 'new' && (lifts.length >= 5 || active >= 6)) warnings.push('That is a lot of training when you are new. Rest days are when you get stronger.');

    // ---- why this plan: short lines, each one read from the finished days ----
    const lines = []; // [text, priority]: the 8 that matter most are kept, in this order
    const say = (t, pr) => { if (t) lines.push([t, pr]); };
    const itemsOf = (k) => days[k].items;
    const cardioMinsOf = (k) => itemsOf(k).reduce((a, it) => a + (it.minutes || 0), 0) + (days[k].cardio && !days[k].cardio.optional ? days[k].cardio.minutes : 0);
    const mobDays = training.filter((k) => itemsOf(k).some((it) => groupOf(it.ex) === 'mobility'));
    const cardioOn = training.filter((k) => cardioMinsOf(k) > 0);
    const avg = tmins.length ? Math.round(tmins.reduce((a, b) => a + b, 0) / tmins.length / 5) * 5 : p.minutes;
    const shortest = tmins.length ? Math.min(...tmins) : 0;
    const types = split.map((s) => s[0]);
    if (lifts.length === n) {
      const a = `${plural(n, 'day')} a week: `;
      const inRow = (test) => lifts.some((x, i) => lifts.some((y, j) => i !== j && adjacent(x.dow, y.dow) && test(types[i]) && test(types[j])));
      const LOWER = ['lower', 'legs'], off = inn(training, 0) ? '' : ', with Sunday off';
      if (types.every((t) => t === 'full')) say(`${a}your whole body each time${inRow(() => true) ? '' : ', with at least a day off in between'}.`, 1);
      else if (types.indexOf('full') >= 0) say(`${a}upper body and legs on the days in a row, your whole body on the other day.`, 1);
      else if (types.indexOf('push') >= 0) say(n === 5 ? `${a}push, pull and legs, then upper body and legs again.` : `${a}push, pull and legs, twice through${off}.`, 1);
      else say(`${a}upper body and legs take turns${inRow((t) => inn(LOWER, t)) || inRow((t) => !inn(LOWER, t)) ? '' : ', so neither works hard two days in a row'}.`, 1);
    } else {
      const parts = [[lifts.length, 'strength day'], [cardioDays, 'cardio day'], [n - lifts.length - cardioDays, 'mobility day']].filter((x) => x[0]).map((x) => plural(x[0], x[1]));
      say(`${cap1(listText(parts))} a week.`, 1);
    }
    if (cardioDays > 1) {
      const kinds = ['steady', 'intervals', 'long', 'easy'].filter((k) => week.some((d) => d.kind === 'cardio' && all[d.dow].cardioKind === k));
      if (kinds.length > 1) say(`Cardio days take turns: ${kinds.map((k) => ({ steady: 'steady', intervals: 'faster rounds', long: 'a longer easy day', easy: 'an easy day' }[k])).join(', ')}.`, 4);
    }
    if (p.gymDays.length) say(`At the gym on ${listText(p.gymDays.map((k) => DAYF[k]))}. The other days need no gym.`, 2);
    if (both && liftDays.length && liftDays.every((D) => ['weights', 'calisthenics'].every((s) => D.items.some((it) => sty(it.ex) === s && groupOf(it.ex) !== 'core')))) say('Every strength day mixes weights with bodyweight moves.', 3);
    const main = [];
    liftDays.forEach((D) => D.items.forEach((it) => { if (!it.acc && it.reps && sty(it.ex) === 'weights' && X[it.ex].type !== 'time' && groupOf(it.ex) !== 'core') main.push(it.reps); }));
    const span = (list) => `${Math.min(...list.map((x) => x[0]))} to ${Math.max(...list.map((x) => x[1]))}`;
    if (heavy.length && light.length) say(`For strength, the first weight move of each day uses ${span(heavy)} reps. The other main weight moves use ${span(light)} reps to ${GOAL_WHY[p.goal]}. You always stop with 2 reps left.`, 3);
    else if (main.length) say(`Sets of ${Math.min(...main.map((r) => r[0]))} to ${Math.max(...main.map((r) => r[1]))} reps on the main weight moves ${GOAL_WHY[p.goal]}. You always stop with 2 reps left.`, 5);
    else if (liftDays.length) say('Your own body weight is the load. Stop each set with 2 good reps left.', 5);
    if (shortSets) say('For strength, the big bodyweight moves use short sets. When the top number feels easy, step up to the harder version.', 3);
    skills.forEach((k) => {
      const by = {}, order = [];
      training.forEach((d) => { const it = all[d].items.find((x) => x._skill === k); if (!it) return; if (!by[it.ex]) order.push(it.ex); by[it.ex] = (by[it.ex] || 0) + 1; });
      if (!order.length) return;
      // the step being learned is the one done most often; the other one is the easier day
      const lead = order.slice().sort((a, b) => by[b] - by[a])[0], rest = order.filter((id) => id !== lead);
      const where = skills.length > 1 ? 'comes early' : 'comes first';
      const text = `${cap1(shortName(X[lead]))} ${where} on ${plural(by[lead], 'day')}`;
      if (skillMissing[k]) say(`${text}${rest.length ? `, and ${listText(rest.map((id) => shortName(X[id])))} on ${rest.reduce((a, id) => a + by[id], 0)}` : ''}, to build strength for ${SKILL_LABEL[k]}.`, 2);
      else say(`${text}: your next step towards ${SKILL_LABEL[k]}.${rest.length ? ` The day in between is easier: ${listText(rest.map((id) => shortName(X[id])))}.` : ''}`, 2);
    });
    // the areas with direct work in the finished week, and those with more of it than the same plan without a focus
    const direct = (list, g) => training.reduce((a, k) => a + list[k].items.reduce((x, it) => x + (groupOf(it.ex) === g ? it.sets || 0 : 0), 0), 0);
    const trained = focusList.filter((g) => direct(days, g) > 0);
    const extra = flat ? trained.filter((g) => direct(days, g) > direct(flat, g)) : [];
    if (flat) {
      // on which days each focus area is trained, read from the finished week
      const when = (g) => { const on = training.filter((k) => itemsOf(k).some((it) => groupOf(it.ex) === g)); return on.length === n ? 'every time' : `on ${listText(on.map((k) => DAYF[k]))}`; };
      const said = extra.map(when), word = (g) => (g === 'core' ? 'belly' : GROUP_LABEL[g]);
      if (extra.length) say(said.every((t) => t === said[0]) ? `Extra work for ${listText(extra.map(word))} ${said[0]}.` : `Extra work for ${extra.map((g, i) => `${word(g)} ${said[i]}`).join(', and for ')}.`, 1);
      const rest = trained.filter((g) => !inn(extra, g));
      if (rest.length) warnings.push(limit < 45
        ? `There was no room for extra ${listText(rest.map(word))} work in ${p.minutes} minutes. Longer sessions or fewer focus areas would help.`
        : `No extra ${listText(rest.map(word))} work fits this plan. It gets the same as a balanced plan with your days, kit and limits.`);
    }
    if (inn(focusList, 'core')) say(BELLY_LINE, 1);
    if (G('stamina') || (!lifts.length && cardioDays)) {
      const total = cardioOn.reduce((a, k) => a + cardioMinsOf(k), 0);
      if (total) say(`${G('stamina') ? 'For stamina: about' : 'About'} ${total} minutes of cardio a week, over ${plural(cardioOn.length, 'day')}.`, 2);
      else say('For stamina: walk briskly on your rest days, 20 to 30 minutes at a time.', 2);
    }
    if (G('fat_loss') && !lifts.length && cardioOn.length) say('Cardio helps with fat loss. What you eat matters even more.', 3);
    if (G('mobility') || S('mobility')) { if (mobDays.length) say(`Mobility moves ${mobDays.length === n ? 'every time you train' : `on ${mobDays.length} of your ${n} days`}, for hips, back and shoulders.`, 2); }
    if (G('posture')) {
      const upper = training.filter((k) => itemsOf(k).some((it) => subOf(it.ex) === 'back/upper'));
      const open = mobDays.length;
      const bits = [];
      if (upper.length) bits.push(`upper-back work on ${plural(upper.length, 'day')}`);
      if (open) bits.push(`chest and upper-back openers on ${plural(open, 'day')}`);
      if (bits.length) say(`For posture: ${listText(bits)}.`, 2);
    }
    if (gentle) {
      const what = listText(p.goals.filter((g) => inn(GENTLE, g)).map((g) => ({ energy: 'more energy', stress: 'less stress', habit: 'a habit that lasts' }[g])));
      const easy = cardioOn.length > 0;
      say(gentleLead ? `For ${what}: gentle sessions of ${shortest === longest ? `about ${avg}` : `${shortest} to ${longest}`} minutes with warm-up and cool-down${easy ? ', and easy cardio' : ''}.` : cardioOn.length ? `For ${what}: easy cardio on ${plural(cardioOn.length, 'day')}, at a pace where you can talk.` : `For ${what}: short sessions, with a 10 minute walk when you have time.`, 2);
    }
    if (G('general') && mobDays.length && training.some((k) => itemsOf(k).some((it) => it.ex === 'single_leg_balance'))) say('A bit of everything, plus a balance move to keep you steady on your feet.', 3);
    const lims = LIMIT_KEYS.filter((k) => p.limits[k]);
    // the one squat that stays in with a knee limit
    const sitSquat = p.limits.knees && training.some((k) => itemsOf(k).some((it) => it.ex === 'chair_squat')) ? ' The chair squat stays in: sit only as low as feels fine.' : '';
    if (lims.length === 1) say(`Leaves out ${LIMIT_WHY[lims[0]]}, because of your ${LIMIT_LABEL[lims[0]]} limit.${sitSquat}`, 1);
    else if (lims.length > 1) say(`Leaves out ${listText(lims.map((k) => LIMIT_WHY[k]))}, because of your limits.${sitSquat}`, 1);
    // clearly shorter than the minutes asked for: say why
    const short = training.filter((k) => days[k].mins <= p.minutes - 15), easyDay = (k) => !lifts.some((d) => d.dow === k);
    const under = longest <= p.minutes - 10
      ? (lifts.length === n ? ' That is shorter than you asked for, because fewer moves fit your kit and limits.'
        : ` That is shorter than your ${p.minutes} on purpose${{ new: ': easier to keep up while you are new', returning: ': easier to keep up while you are coming back' }[p.level] || ', so you recover in time for the next one'}.`)
      : short.length && short.every(easyDay) ? ` The ${short.every((k) => all[k].kind === 'cardio') ? 'cardio' : short.every((k) => all[k].kind === 'mobility') ? 'mobility' : 'easier'} ${short.length > 1 ? 'days are' : 'day is'} shorter on purpose, so you recover.` : '';
    if (!gentleLead) say((shortest === longest ? `Each session takes about ${avg} minutes, including warm-up and cool-down.` : `Sessions take ${shortest} to ${longest} minutes, including warm-up and cool-down.`) + under, 4);
    const cms = liftDays.filter((D) => D.cardio).map((D) => D.cardio.minutes);
    if (cms.length && !G('stamina')) {
      const lo = Math.min(...cms), hi = Math.max(...cms), cmText = lo === hi ? `${lo} minutes` : `${lo} to ${hi} minutes`;
      const onDays = cms.length < liftDays.length ? ` on ${plural(cms.length, 'day')}` : '';
      if (G('fat_loss')) say(p.goal === 'recomp' ? `${cmText} of easy cardio after your strength work${onDays} helps you lose fat while you build muscle.` : `${cmText} of easy cardio after your strength work${onDays} helps with fat loss.`, 3);
      else if (finOptional) say(`An optional ${cmText} of easy cardio keeps your heart and lungs fit.`, 6);
      else if (S('cardio')) say(`${cmText} of cardio after each strength session, so every day trains your heart too.`, 3);
    } else if (G('fat_loss') && !cardioOn.length) say('A brisk walk on most days adds easy cardio and helps with fat loss.', 3);
    if (lighter) say('A little less volume, because your energy is often low. Check in each day to adjust.', 3);
    // FormPilot eases in by its own week counter (from the start date), not from when a plan was made,
    // so this line only shows while that counter is still in weeks 1 and 2 (opts.week, when known).
    if (p.level !== 'some' && lifts.length && !(Number(o.week) > 2)) say('Your first 2 weeks use 2 sets, even where 3 is shown, so your body can get used to it.', 7);
    if (lines.length < 3) say('Miss a day? Just do the next session. Steady weeks matter more than perfect ones.', 8);
    const keep = lines.map((l, i) => [l[1], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 8).map((x) => x[1]);

    return {
      name: planName(p, trained.length ? trained : focusList),
      days,
      why: lines.filter((l, i) => keep.indexOf(i) >= 0).map((l) => l[0]),
      warnings,
      // focus: the areas that really get extra work
      meta: { v: 1, variant, goal: p.goal, daysPerWeek: n, focus: extra },
    };
  }

  /** "Chest and belly at home, 4 days": at most 40 characters. */
  function planName(p, focusList) {
    const n = p.trainDays.length, S = (k) => inn(p.styles, k), tail = `, ${plural(n, 'day')}`;
    const weights = S('weights'), cali = S('calisthenics');
    const where = p.places.length === 1 ? { home: ' at home', outdoors: ' outdoors', gym: '' }[p.places[0]] : '';
    const pick = (list) => list.find((s) => s.length <= 40) || `My plan${tail}`;
    if (!weights && !cali) return `${S('cardio') ? (S('mobility') ? 'Cardio and mobility' : 'Cardio') : 'Mobility'}${tail}`;
    if (focusList.length) {
      const f = cap1(listText(focusList.map((g) => (g === 'core' ? 'belly' : GROUP_LABEL[g]))));
      return pick([f + where + tail, f + tail]);
    }
    const more = [S('cardio') ? 'cardio' : '', S('mobility') ? 'mobility' : ''].filter(Boolean);
    if (cali || more.length) {
      const lift = weights && cali ? [inn(p.places, 'gym') ? 'gym' : 'weights', 'calisthenics'] : [cali ? 'calisthenics' : 'weights'];
      if (lift.length + more.length > 3) return `A bit of everything${tail}`;
      const base = cap1(listText(lift.concat(more)));
      return pick([base + tail, `${cap1(listText(lift))}${tail}`]);
    }
    const lead = p.goals[0];
    const label = p.goal === 'recomp' && inn(BODY_GOALS, lead) ? GOAL_LABEL.recomp : lead === 'skill' ? cap1(listText((p.skills.length ? p.skills : ['push_up']).map((k) => SKILL_LABEL[k]))) : GOALS_LABEL[lead];
    return pick([label + where + tail, label + tail]);
  }

  /** n of the person's own days, as far apart as they allow (the free 4-day version of a longer week). */
  function pickDays(days, n) {
    if (n >= days.length) return n === days.length ? days.slice() : DAYS_FOR[n].slice();
    if (DAYS_FOR[n].every((d) => days.indexOf(d) >= 0)) return DAYS_FOR[n].slice();
    let best = null;
    const walk = (i, acc) => {
      if (acc.length === n) {
        let s = 0;
        acc.forEach((a, x) => acc.forEach((b, y) => { if (y > x && adjacent(a, b)) s -= 1; }));
        if (!best || s > best.s) best = { s, acc };
        return;
      }
      for (let k = i; k < days.length; k++) walk(k + 1, acc.concat([days[k]]));
    };
    walk(0, []);
    return best.acc;
  }

  /**
   * Build a full plan from a profile. Pure and deterministic.
   * opts: { fp = window.FP, variant = 0, daysPerWeek (override, e.g. the free 4-day version),
   *         week (the app's current training week, so the easing-in line only shows in weeks 1 and 2) }
   * Returns { name, days: {0..6: Day}, why: [string], warnings: [string], meta: { v: 1, variant, goal, daysPerWeek, focus } }.
   * A training Day also has place ('gym' | 'home' | 'outdoors'); its items may hold cardio ({ ex, minutes }).
   */
  function generate(profile, opts) {
    opts = opts || {};
    const p = norm(profile);
    if (opts.daysPerWeek !== undefined && opts.daysPerWeek !== null) {
      const o = Math.round(Number(opts.daysPerWeek));
      if (Number.isFinite(o)) {
        p.trainDays = pickDays(p.trainDays, clamp(o, 2, 6));
        p.gymDays = gymDaysFor(p.places, p.trainDays, p.gymDays);
        p.daysPerWeek = p.trainDays.length;
      }
    }
    return compose(p, { fp: opts.fp || defaultFp(), variant: Math.max(0, Math.round(Number(opts.variant) || 0)), week: opts.week });
  }

  /**
   * One Day for right now: "train something else today". o: { places, kit, styles, focus, minutes, variant, dow, fp },
   * each one optional and read from the profile when missing. Limits and level always come from the profile.
   */
  function session(profile, o) {
    o = o || {};
    const base = norm(profile), raw = Object.assign({}, base);
    ['places', 'kit', 'styles', 'focus', 'minutes'].forEach((k) => { if (o[k] !== undefined && o[k] !== null) raw[k] = o[k]; });
    const asked = pickKnown(o.places, PLACE_KEYS);
    const p = norm(raw);
    const dow = o.dow !== undefined && o.dow !== null && inn(WEEK, Number(o.dow)) ? Number(o.dow) : new Date().getDay();
    const variant = Math.max(0, Math.round(Number(o.variant) || 0));
    const kind = isLifting(p) ? 'lift' : inn(p.styles, 'cardio') ? 'cardio' : 'mobility';
    let place;
    if ((!asked || !asked.length) && base.gymDays.length) {
      const away = p.places.filter((x) => x !== 'gym');
      place = inn(base.gymDays, dow) || !away.length ? 'gym' : kind === 'cardio' && inn(away, 'outdoors') ? 'outdoors' : away[0];
    } else place = (kind === 'cardio' ? ['outdoors', 'gym', 'home'] : kind === 'mobility' ? ['home', 'gym', 'outdoors'] : ['gym', 'home', 'outdoors']).find((x) => inn(p.places, x));
    p.places = [place];
    p.trainDays = [dow];
    p.gymDays = [];
    p.daysPerWeek = 1;
    p.skills = [];
    p.goals = p.goals.filter((g) => inn(BODY_GOALS, g));
    if (!p.goals.length) p.goals = ['general'];
    const day = compose(p, { fp: o.fp || defaultFp(), variant, week: 3, one: { kind, place, type: p.focus.length ? 'focus' : 'full', turn: pos(dow) % 2 } }).days[dow];
    // clearly shorter than the minutes asked for: one line says why
    if (day.mins <= p.minutes - 15) {
      const mins = day.items.reduce((a, it) => a + (it.minutes || 0), 0);
      const why = kind === 'lift' ? 'This is shorter than you asked for, because only a few moves fit.'
        : kind === 'mobility' ? 'This much stretching is plenty for one day.'
          : `${mins} minutes ${{ new: 'is enough while you are new to cardio', returning: 'is enough while you are coming back' }[p.level] || 'of this is plenty for one day'}.`;
      day.note = [why, day.note].filter(Boolean).join(' ');
    }
    return day;
  }

  // ---------------- #/program screen ----------------
  // sig = the profile (as the generator reads it) that ui.result was built from
  const ui = { variant: 0, days: null, result: null, stage: 'summary', sig: '' };
  const profileSig = (p) => JSON.stringify(norm(p));
  function resetUi() { ui.stage = 'summary'; ui.result = null; ui.days = null; ui.sig = ''; }
  function appWeek() { const a = APP(); try { return a && typeof a.week === 'function' ? a.week() : undefined; } catch (e) { return undefined; } }
  const APP = () => W().FPApp || null;
  function isPro() { try { return !!(W().FPAccount && typeof W().FPAccount.isPro === 'function' && W().FPAccount.isPro()); } catch (e) { return false; } }
  /** Static edition (config.js, no server yet): Pro is coming soon, so no "See Pro" button. */
  function staticEdition() { try { const c = W().FP_CONFIG; return !!c && typeof c.staticEdition === 'function' && c.staticEdition() === true; } catch (e) { return false; } }
  function profileNow() {
    try { if (W().FPProfile && typeof W().FPProfile.get === 'function') return W().FPProfile.get() || {}; } catch (e) { /* fall through */ }
    const a = APP(); try { return (a && a.S && a.S().profile) || {}; } catch (e) { return {}; }
  }
  function toast(t) { const a = APP(); if (a && typeof a.toast === 'function') a.toast(t); }
  function modal(html, onMount) {
    const a = APP();
    if (a && typeof a.modal === 'function') return a.modal(html, onMount);
    const m = document.getElementById('modal'); if (!m) return;
    m.innerHTML = `<div class="box fade-in">${html}</div>`; m.hidden = false;
    m.onclick = (e) => { if (e.target === m && !m.dataset.sticky) closeModal(); };
    if (onMount) onMount(m);
  }
  function closeModal() {
    const a = APP();
    if (a && typeof a.closeModal === 'function') return a.closeModal();
    const m = document.getElementById('modal'); if (!m) return;
    m.hidden = true; m.innerHTML = ''; delete m.dataset.sticky;
  }
  // o: { title, body (trusted HTML), ok, cancel, onOk, onCancel, extra (trusted HTML) }
  function confirmBox(o) {
    modal(`<h2>${esc(o.title)}</h2>${o.body ? `<p>${o.body}</p>` : ''}${o.extra || ''}<div class="grid2" style="margin-top:12px"><button type="button" class="btn" data-x="no">${esc(o.cancel || 'Cancel')}</button><button type="button" class="btn pri" data-x="yes">${esc(o.ok)}</button></div>`, (m) => {
      const no = m.querySelector('[data-x=no]'), yes = m.querySelector('[data-x=yes]');
      const cancel = () => { closeModal(); if (o.onCancel) o.onCancel(); };
      m.fpBack = cancel; if (no) no.onclick = cancel;
      if (yes) yes.onclick = () => { closeModal(); if (o.onOk) o.onOk(); };
      m.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => closeModal()));
    });
  }
  const plansMod = () => W().FPPlans || null;
  function trainingKeys(days) { return WEEK.filter((k) => days && days[k] && !days[k].rest && Array.isArray(days[k].items) && days[k].items.length); }
  function setsText(it, ex) {
    if (ex.type === 'cardio') return `${it.minutes || ex.minutes || 10} min`;
    const sets = it.sets || ex.sets || 3;
    if (ex.amrap) return `${sets} × as many as you can, stop 2 early`;
    const r = repsOf(it, ex);
    const range = r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`;
    if (ex.type === 'time') return `${sets} × ${range} s${ex.sides === true ? ' each side' : ''}`;
    if (ex.type === 'perSide') return `${sets} × ${range} per side`;
    return `${sets} × ${range}`;
  }

  /** Editable answers from profile.js ('' when that module cannot draw them). */
  function answersCard(p) {
    const P = W().FPProfile;
    if (!P || typeof P.answersHtml !== 'function' || typeof P.mountAnswers !== 'function') return '';
    try { const h = P.answersHtml(p, { compact: true }); return typeof h === 'string' && h ? `<div id="fpg-answers" style="margin:14px 0 20px">${h}</div>` : ''; } catch (e) { return ''; }
  }
  /** Read-only summary: only when the editable answers are not available. */
  function summaryCard(p) {
    const n = norm(p);
    const lims = LIMIT_KEYS.filter((k) => n.limits[k]).map((k) => cap1(LIMIT_LABEL[k]));
    const ENERGY_LABEL = { low: 'Often low', medium: 'Normal', high: 'Usually high' };
    const names = (list, map) => cap1(listText(list.map((k) => { const t = map[k]; return t[0].toLowerCase() + t.slice(1); })));
    const rows = [
      ['Goals', names(n.goals, GOALS_LABEL)],
      ['Ways to train', names(n.styles, STYLE_LABEL)],
      ['Where', names(n.places, PLACE_LABEL)],
      ['Your kit', n.kit.length ? names(n.kit, KIT_LABEL) : inn(n.places, 'gym') ? 'What the gym has' : 'None, just body weight'],
      ['Experience', LEVEL_LABEL[n.level]],
      ['Days', n.trainDays.map((k) => DAYN[k]).join(', ')],
      ['Minutes a session', String(n.minutes)],
      ['Limits', lims.length ? lims.join(', ') : 'None'],
      ['Focus', n.focus.length ? cap1(listText(n.focus.map((g) => (g === 'core' ? 'belly and core' : GROUP_LABEL[g])))) : 'Balanced'],
      ['Typical energy', ENERGY_LABEL[n.energy]],
    ];
    return `<div class="card fpg-sum"><div class="row between"><h3 style="margin:0">Made from your profile</h3><a class="btn sm ghost" href="#/profile">Edit profile</a></div>
      <dl class="fpg-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
  }

  // ---------------- plain words (FPAI, optional: Pro and AI configured) ----------------
  const aiMod = () => W().FPAI || null;
  /** The "describe your program" card from ai.js; '' when that module is missing or AI is off. */
  function aiWordsCard() {
    const A = aiMod();
    try { return A && typeof A.wordsCard === 'function' ? A.wordsCard() || '' : ''; } catch (e) { return ''; }
  }
  /** The plain-words box understood some builder fields: merge them into the profile (limits only added), then build. */
  function applyWords(patch) {
    const P = W().FPProfile;
    if (!P || typeof P.set !== 'function' || !patch || typeof patch !== 'object') { toast('Your profile is not available right now. Please reload the app.'); return false; }
    const cur = profileNow();
    const curLim = cur.limits && typeof cur.limits === 'object' ? cur.limits : {};
    const next = Object.assign({}, patch);
    if (patch.limits) next.limits = LIMIT_KEYS.reduce((o, k) => { o[k] = curLim[k] === true || patch.limits[k] === true; return o; }, {});
    try { P.set(next); } catch (e) { toast('Could not update your profile. Please try again.'); return false; }
    build({ variant: 0, days: null });
    return true;
  }

  function viewBuild() {
    const p = profileNow();
    const top = `<div class="top"><a class="back" href="#/plans">Plans</a></div>`;
    // a preview built from an older profile is dropped, so it can never be saved by mistake
    if (ui.result && ui.sig !== profileSig(p)) resetUi();
    if (ui.stage === 'preview' && ui.result) return `<div class="fpg" id="fpg">${top}${previewHtml(ui.result)}</div>`;
    // the first run saves its answers without an edit time (_u 0), so look at onboarded too
    const a = APP(), S = a && typeof a.S === 'function' ? a.S() : null;
    const fresh = !p || (!p._u && !(S && S.onboarded && S.grandfathered === false));
    return `<div class="fpg" id="fpg">${top}<h1>Build my program</h1>
      <div class="mute">A full plan made for you: your goals, where and how you like to train, your days, time, limits and focus areas. You can edit it afterwards.</div>
      ${fresh ? '<div class="infocard small">Check your profile first, so the plan matches your goals and the days you can train. You can still build one now.</div>' : ''}
      ${aiWordsCard()}
      ${answersCard(p) || summaryCard(p)}
      <button type="button" class="btn pri block" data-g="build">Build my program</button>
      <p class="small mute fpg-foot">Not medical advice. Stop any exercise that causes sharp pain.</p></div>`;
  }

  function previewHtml(r) {
    const fp = defaultFp(), X = fp.exercises || {};
    const t = trainingKeys(r.days);
    const today = new Date().getDay();
    const strip = `<div class="fpp-strip" aria-label="Training days: ${esc(t.map((k) => DAYF[k]).join(', '))}">${WEEK.map((k) => `<span class="${t.indexOf(k) >= 0 ? 'on' : ''}${k === today ? ' today' : ''}" aria-hidden="true">${DAYN[k][0]}</span>`).join('')}</div>`;
    // the place is only worth a word when it changes from day to day
    const mixed = t.some((k) => r.days[k].place !== r.days[t[0]].place);
    const where = (D) => (mixed && D.place ? ` · ${{ gym: 'at the gym', home: 'at home', outdoors: 'outdoors' }[D.place] || ''}` : '');
    let h = `<h1>${esc(r.name)}</h1><p class="fpg-lead">Not saved yet. Look through it, then save it to use it.</p>${strip}<div class="small mute">${t.length} training days a week</div>`;
    h += `<div class="card fpg-why"><h3>Why this plan</h3><ul>${r.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
    h += '<div class="fpg-days">';
    t.forEach((k, n) => {
      const D = r.days[k];
      const cnt = D.items.filter((it) => X[it.ex]).length;
      h += `<details class="fpg-day"${n === 0 ? ' open' : ''}><summary><span class="grow"><b>${DAYF[k]}: ${esc(D.name)}</b><span>${D.focus ? `${esc(D.focus)}${where(D)} · ` : ''}${cnt} exercise${cnt === 1 ? '' : 's'}, about ${esc(D.mins)} min</span></span></summary><div class="fpg-dayin">
        ${D.items.map((it) => {
          const ex = X[it.ex]; if (!ex) return '';
          return `<div class="fpg-ex"><div class="thumb" data-thumb="${esc(it.ex)}"></div><div class="grow"><div class="nm">${esc(undash(ex.name))}</div><div class="small mute">${esc(setsText(it, ex))}</div></div>${ex.lumbar ? '<span class="chip back">lower back</span>' : ''}</div>`;
        }).join('')}
        ${D.cardio && X[D.cardio.ex] ? `<div class="small fpg-cardio"><b>Cardio:</b> ${esc(undash(X[D.cardio.ex].name))}, ${esc(D.cardio.minutes)} min${D.cardio.optional ? ' (optional)' : ''}. ${esc(D.cardio.note)}</div>` : ''}
        ${D.note ? `<div class="small mute fpg-note">${esc(D.note)}</div>` : ''}</div></details>`;
    });
    h += '</div>';
    if (r.warnings.length) h += `<div class="yellowcard small fpg-warn"><b>Good to know</b><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
    h += `<button type="button" class="fp-textbtn fp-mid" data-g="back">Change answers</button>
      <div class="fpp-savebar"><button type="button" class="btn" data-g="again">Show another</button><button type="button" class="btn pri grow" data-g="save">Save this plan</button></div>`;
    return h;
  }

  function rerender() {
    const root = document.getElementById('fpg');
    if (!root) { const a = APP(); if (a && typeof a.route === 'function') a.route(); return; }
    const html = viewBuild();
    root.outerHTML = html;
    // the preview has its own save bar instead of the tabs, like the plan builder (app.js route does the same)
    if (document.body && document.body.classList) document.body.classList.toggle('fp-build', html.indexOf('fpp-savebar') >= 0);
    mountBuild();
    window.scrollTo(0, 0);
  }
  function build(opts) {
    opts = opts || {};
    if (opts.variant !== undefined) ui.variant = opts.variant;
    if (opts.days !== undefined) ui.days = opts.days;
    const o = { variant: ui.variant, week: appWeek() };
    if (ui.days) o.daysPerWeek = ui.days;
    const prof = profileNow();
    try { ui.result = generate(prof, o); ui.sig = profileSig(prof); } catch (e) { if (window.console) console.error('FPProgram generate failed', e); toast('Could not build a plan. Please try again.'); return; }
    ui.stage = 'preview';
    rerender();
  }
  function afterSave(res, name, wasActive) {
    const P = plansMod();
    resetUi();
    location.hash = '#/plans';
    if (wasActive) { toast('Plan saved'); return; } // else the dialog says it
    confirmBox({
      title: 'Plan saved',
      body: `Start using <b>${esc(name)}</b> now? Your logged workouts stay either way.`,
      extra: `<p class="small"><a href="#/plans/edit/${encodeURIComponent(res.key)}">Edit it first</a></p>`,
      ok: 'Start using it', cancel: 'Not now',
      onOk: () => {
        if (P && typeof P.activate === 'function' && P.activate(res.id)) {
          toast(`Now using ${name}`);
          const a = APP(); if (a && typeof a.route === 'function') a.route();
        }
      },
    });
  }
  // to: { replaceKey } takes the place of that plan, { setup: true } makes it the plan from the person's answers
  function doSave(r, to) {
    const P = plansMod();
    if (!P || typeof P.saveGenerated !== 'function') { toast('Plans are not available right now. Please reload the app.'); return; }
    const S = (() => { const a = APP(); try { return a && a.S ? a.S() : null; } catch (e) { return null; } })();
    const activeId = S && S.plans ? S.plans.active : '';
    const res = P.saveGenerated(r, to || {});
    if (!res || !res.ok) {
      if (res && res.reason === 'free_days') return askFreeDays();
      if (res && res.reason === 'free_limit') { if (W().FPAccount && W().FPAccount.paywall) W().FPAccount.paywall('builder'); return; }
      toast('Could not save the plan. Please try again.');
      return;
    }
    afterSave(res, r.name, activeId === res.id);
  }
  function askFreeDays() {
    const soon = staticEdition();
    modal(`<h2>Free plans have up to ${FREE_DAYS} training days.</h2><p>${soon ? `Make a ${FREE_DAYS}-day version of this plan. Training up to 6 days a week is coming soon with Pro.` : `Make a ${FREE_DAYS}-day version of this plan, or go Pro to train up to 6 days a week.`}</p>
      <div class="grid2" style="margin-top:12px"><button type="button" class="btn pri" data-x="four">Make a ${FREE_DAYS}-day version</button>${soon ? '' : '<button type="button" class="btn" data-x="pro">See Pro</button>'}</div>`, (m) => {
      const four = m.querySelector('[data-x=four]'), pro = m.querySelector('[data-x=pro]');
      if (four) four.onclick = () => { closeModal(); build({ days: FREE_DAYS }); };
      if (pro) pro.onclick = () => { closeModal(); const A = W().FPAccount; if (A && typeof A.paywall === 'function') A.paywall('builder'); else location.hash = '#/pro'; };
    });
  }
  function activePlanId() { const a = APP(); try { return (a && a.S && (a.S().plans || {}).active) || ''; } catch (e) { return ''; } }
  /** { id, key, name } of the plan made in setup, or null. */
  function setupPlan() {
    const P = plansMod();
    try { return (P && typeof P.custom === 'function' && P.custom().find((c) => c.setup === true)) || null; } catch (e) { return null; }
  }
  /** True when every move in the plan is still allowed for the profile as it is now. */
  function stillAllowed(r, prof) {
    return trainingKeys(r.days).every((k) => {
      const D = r.days[k];
      return D.items.every((it) => allowed(it.ex, prof).ok) && (!D.cardio || allowed(D.cardio.ex, prof).ok);
    });
  }
  function save() {
    const r = ui.result; if (!r) return;
    // backstop: the profile changed since this preview was built (or a move no longer fits it)
    const prof = profileNow();
    if (ui.sig !== profileSig(prof) || !stillAllowed(r, prof)) {
      ui.days = null;
      build({});
      toast('Your profile changed, so the plan was rebuilt. Check it, then save.');
      return;
    }
    const pro = isPro();
    // the plan made in setup is rebuilt in place, free at any number of days
    const setup = setupPlan();
    if (setup) {
      const isNow = activePlanId() === setup.id;
      confirmBox({
        title: 'Replace your plan?',
        body: `This takes the place of <b>${esc(setup.name)}</b>, the plan from your setup. Your logged workouts stay.${isNow ? ' It is your current plan, so today\'s workout will change.' : ''}`,
        ok: 'Replace it', cancel: pro ? 'Save as a new plan' : 'Keep mine',
        onOk: () => doSave(r, { replaceKey: setup.key }),
        onCancel: pro ? () => doSave(r) : null,
      });
      return;
    }
    // no plan from the answers yet: this one becomes it, free at any number of days, next to a plan built by hand
    doSave(r, pro ? {} : { setup: true });
  }
  function mountBuild() {
    const root = document.getElementById('fpg');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';
    const a = APP();
    if (a && typeof a.mountThumbs === 'function') { try { a.mountThumbs(root); } catch (e) { /* thumbnails are optional */ } }
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]'); if (!b || !root.contains(b)) return;
      const g = b.dataset.g;
      if (g === 'build') build({ variant: 0, days: null });
      else if (g === 'again') build({ variant: ui.variant + 1 });
      else if (g === 'back') { resetUi(); rerender(); }
      else if (g === 'save') save();
    });
    const P = W().FPProfile, box = document.getElementById('fpg-answers');
    // the answers save themselves; a plan built from the older ones must not be saved
    if (box && P && typeof P.mountAnswers === 'function') { try { P.mountAnswers(box, () => { ui.result = null; ui.days = null; ui.sig = ''; ui.stage = 'summary'; }); } catch (e) { /* the button below still works */ } }
    const A = aiMod();
    if (A && typeof A.mountWords === 'function') { try { A.mountWords(root, { onFields: (patch) => applyWords(patch) }); } catch (e) { /* the plain-words box is optional */ } }
  }

  const api = {
    generate, session, allowed, TAGS, tagOf: (id, fp) => tagOf(id, fp || defaultFp()), estimateMinutes, viewBuild, mountBuild,
    /** Can this move be done in one place ("gym", "home", "outdoors") with this profile's kit? Limits are not checked. */
    possibleAt: (id, place, profile, fp) => possibleAt(id, place, norm(profile), fp || defaultFp()),
    _internal: { norm, guessWarm, coolFor, restDay, equipOk, limitBlock, CANDS, GROUP_SUBS, styleOf, needsOf, lvlOf, layWeek },
  };
  if (typeof window !== 'undefined') window.FPProgram = api;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
})();
