/* FormPilot program generator: builds a full custom plan from the profile (goal, experience, days, minutes,
   equipment, limits, focus areas and typical energy) using only the exercise library in data.js.
   Sets window.FPProgram. generate() and allowed() are pure and deterministic, and also load in node
   (module.exports) for tests. Touches FPApp, FPAccount, FPProfile and FPPlans only at call time.
   The output uses exactly the plan builder's Day shape, so a generated plan can be edited in #/plans/edit. */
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
  const WALK_NOTE = 'Finish with 10 to 15 minutes of brisk walking or marching on the spot.';
  const CARDIO_NOTE = 'Easy pace: you can still talk.';

  const GOAL_LABEL = { muscle: 'Build muscle', fat_loss: 'Lose fat', recomp: 'Lose fat and build muscle', strength: 'Get stronger', general: 'General fitness' };
  const GOAL_WHY = { muscle: 'build muscle', fat_loss: 'keep your muscle while you lose fat', recomp: 'build muscle while you lose fat', strength: 'build strength safely', general: 'keep you fit and strong' };
  const GROUP_LABEL = { chest: 'chest', back: 'back', shoulders: 'shoulders', arms: 'arms', legs: 'legs', glutes: 'glutes', core: 'core' };
  const LIMIT_LABEL = { back: 'lower-back', knees: 'knee', shoulders: 'shoulder', neck: 'neck' };
  const LIMIT_WHY = { back: 'moves that load the lower back', knees: 'squats and lunges', shoulders: 'overhead and heavy pressing', neck: 'moves that strain the neck' };
  const EQUIP_LABEL = { gym: 'Full gym', dumbbells: 'Dumbbells', home: 'At home' };
  const LEVEL_LABEL = { new: 'New to the gym', returning: 'Coming back', some: 'Some experience' };

  // ---------------- exercise tags ----------------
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

  // Candidate order per slot. "base" is for new and returning lifters (machines and supported moves first).
  const CANDS = {
    'chest/press': { base: ['chest_press_machine', 'db_bench_press', 'incline_db_press', 'push_up'], some: ['db_bench_press', 'incline_db_press', 'chest_press_machine', 'push_up'] },
    'chest/fly': ['cable_crossover'],
    'back/vertical': ['lat_pulldown', 'neutral_pulldown'],
    'back/horizontal': ['single_arm_row', 'floor_cable_row'],
    'back/upper': ['face_pull', 'cable_reverse_fly'],
    'shoulders/press': ['db_shoulder_press'],
    'shoulders/lateral': ['db_lateral_raise', 'cable_lateral_raise'],
    'shoulders/rear': ['rear_delt_fly'],
    'arms/biceps': ['db_curl', 'hammer_curl', 'incline_curl'],
    'arms/triceps': ['triceps_pushdown', 'overhead_triceps_ext'],
    'legs/quad': { base: ['leg_press', 'goblet_squat', 'split_squat', 'walking_lunge'], some: ['goblet_squat', 'leg_press', 'split_squat', 'walking_lunge'] },
    'legs/quadiso': ['leg_extension'],
    'legs/ham': ['seated_leg_curl', 'leg_curl'],
    'legs/calf': ['calf_raise'],
    'glutes/hinge': { base: ['leg_press_high', 'db_hip_thrust'], some: ['db_hip_thrust', 'leg_press_high'] },
    'glutes/abd': ['cable_hip_abduction', 'glute_bridge'],
    'core/core': ['dead_bug', 'plank', 'bird_dog', 'pallof_press', 'side_plank', 'farmers_walk'],
  };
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
    knees: ['goblet_squat', 'split_squat', 'walking_lunge'],
    shoulders: ['db_shoulder_press', 'overhead_triceps_ext', 'incline_db_press', 'db_bench_press', 'cable_crossover', 'lat_pulldown', 'side_plank'],
    neck: ['db_shoulder_press', 'farmers_walk'],
  };
  // a caution that says to stop or skip for this body part conflicts with that limit
  const CAUTION_CONFLICT = {
    back: /lumbar alert/i,
    knees: /knee pain/i,
    shoulders: /shoulder pain/i,
    neck: /neck pain/i,
  };
  const LIMIT_KEYS = ['back', 'knees', 'shoulders', 'neck'];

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
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const undash = (s) => String(s == null ? '' : s).replace(/\s*\u2014\s*/g, ': ');
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const W = () => (typeof window !== 'undefined' ? window : {});
  const defaultFp = () => W().FP || { exercises: {}, days: {}, warmups: {}, cooldowns: {} };
  const listText = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);
  const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

  function muscleOf(id, fp) {
    if (has(MUSCLE_OF, id)) return MUSCLE_OF[id];
    const ex = (fp.exercises || {})[id]; if (!ex) return 'core';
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
  function equipOf(id, fp) {
    if (has(EQUIP_OF, id)) return EQUIP_OF[id];
    const ex = (fp.exercises || {})[id]; if (!ex) return 'bodyweight';
    const e = fold(ex.equip);
    if (/cable|pulley/.test(e)) return 'cable';
    if (/machine|bike|treadmill|elliptical|rower|rowing/.test(e)) return 'machine';
    if (/dumbbell|kettlebell/.test(e)) return 'dumbbells';
    return 'bodyweight';
  }
  function homeFriendly(id, fp) {
    const q = equipOf(id, fp), ex = (fp.exercises || {})[id];
    return q === 'bodyweight' || (q === 'dumbbells' && !!ex && !NEEDS_BENCH.test(ex.equip || ''));
  }
  function tagOf(id, fp) {
    if (has(TAGS, id)) return TAGS[id];
    const ex = (fp.exercises || {})[id];
    const g = ex && ex.type === 'cardio' ? 'cardio' : muscleOf(id, fp);
    return { g, s: 'other', role: 'acc' };
  }
  const repsOf = (it, ex) => (Array.isArray(it.reps) && it.reps.length === 2 ? it.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12]);

  /** Same formula as FPPlans.estimateMinutes. */
  function estimateMinutes(day, fp) {
    fp = fp || defaultFp();
    const X = fp.exercises || {};
    if (!day || day.rest) return 0;
    let m = ((fp.warmups && fp.warmups[day.warm]) || {}).mins || 0;
    m += ((fp.cooldowns && fp.cooldowns[day.cool]) || {}).mins || 0;
    (day.items || []).forEach((it) => {
      const ex = X[it.ex]; if (!ex) return;
      if (ex.type === 'cardio') { m += it.minutes || ex.minutes || 10; return; }
      const sets = it.sets || ex.sets || 3;
      const top = repsOf(it, ex)[1] || 10;
      let work = ex.type === 'time' ? top : ex.amrap ? 40 : top * 4;
      if (ex.type === 'perSide' || (ex.type === 'time' && /side plank/i.test(ex.name || ''))) work *= 2;
      m += (sets * (work + (ex.rest || 75))) / 60 + 1;
    });
    if (day.cardio) m += day.cardio.minutes || 0;
    return Math.max(5, Math.round(m / 5) * 5);
  }
  // same rules as plans.js guessWarm / coolFor / restDay
  function guessWarm(items, fp) {
    const c = { legs: 0, glutes: 0, back: 0, push: 0, cardio: 0, core: 0 };
    items.forEach((it) => {
      const g = muscleOf(it.ex, fp);
      if (g === 'chest' || g === 'shoulders' || g === 'arms') c.push++; else if (has(c, g)) c[g]++;
    });
    if (c.legs + c.glutes > 0 && c.legs + c.glutes >= c.back + c.push) return c.glutes > c.legs ? 'glute' : 'lower';
    if (c.back > c.push) return 'pull';
    if (c.back + c.push === 0) return 'cardio';
    return 'upper';
  }
  const coolFor = (warm) => ({ lower: 'lower', glute: 'lower', pull: 'pull', cardio: 'cardio' }[warm] || 'upper');
  function restDay(d, note) {
    return { name: 'Rest', focus: d === 0 ? 'Recovery day' : 'Recovery between sessions', rest: true, items: [], cool: d === 0 ? 'sunday' : 'light', note: note || REST_NOTE };
  }

  // ---------------- profile ----------------
  function norm(p) {
    p = p && typeof p === 'object' ? p : {};
    const lim = p.limits && typeof p.limits === 'object' ? p.limits : {};
    const days = Math.round(Number(p.daysPerWeek));
    const mins = Number(p.minutes);
    const focus = Array.isArray(p.focus) ? GROUPS.filter((g) => p.focus.indexOf(g) >= 0).slice(0, 3) : [];
    return {
      level: ['new', 'returning', 'some'].indexOf(p.level) >= 0 ? p.level : 'new',
      goal: has(GOAL_LABEL, p.goal) ? p.goal : 'general',
      daysPerWeek: Number.isFinite(days) ? clamp(days, 3, 6) : 3,
      minutes: Number.isFinite(mins) && mins > 0 ? clamp(Math.round(mins), 20, 120) : 45,
      equipment: ['gym', 'dumbbells', 'home'].indexOf(p.equipment) >= 0 ? p.equipment : 'gym',
      limits: LIMIT_KEYS.reduce((o, k) => { o[k] = lim[k] === true; return o; }, {}),
      focus,
      energy: p.energy === 'low' || p.energy === 'high' ? p.energy : 'medium',
    };
  }

  // ---------------- safety filter ----------------
  function equipOk(id, p, fp) {
    const ex = (fp.exercises || {})[id];
    if (!ex) return false;
    if (ex.ifAvailable) return false;
    if (p.equipment === 'gym') return true;
    if (ex.type === 'cardio') return false; // no cardio machines away from the gym
    if (p.equipment === 'dumbbells') { const q = equipOf(id, fp); return q === 'dumbbells' || q === 'bodyweight'; }
    return homeFriendly(id, fp);
  }
  function limitBlock(id, p, fp) {
    const ex = (fp.exercises || {})[id];
    if (!ex) return 'unknown';
    for (const k of LIMIT_KEYS) {
      if (!p.limits[k]) continue;
      if (k === 'back' && ex.lumbar) return k;
      if (BLOCK[k] && BLOCK[k].indexOf(id) >= 0) return k;
      if ((ex.cautions || []).some((c) => c && CAUTION_CONFLICT[k].test(String(c.t || '')))) return k;
    }
    return null;
  }
  /** Can this person do this exercise? { ok, reason } where reason names the rule that removed it. */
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

  function makeItem(id, role, p, fp) {
    const ex = fp.exercises[id];
    const sc = SCHEME[p.goal][tierOf(p)][role === 'main' ? 0 : 1];
    let sets = sc[0];
    if (role !== 'main' && p.energy === 'low') sets = Math.max(2, sets - 1);
    const o = { ex: id };
    if (ex.fixedSets) {
      o.sets = ex.sets || 2;
      if (Array.isArray(ex.reps)) o.reps = ex.reps.slice();
    } else {
      o.sets = clamp(sets, 1, maxSets(p));
      if (ex.amrap) { /* stop 2 short of max: no rep target */ }
      else if (ex.type === 'time' || ex.type === 'perSide') { if (Array.isArray(ex.reps)) o.reps = ex.reps.slice(); }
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

  // ---------------- split ----------------
  const SPLITS = {
    3: [[1, 'full', false], [3, 'full', true], [5, 'full', false]],
    4: [[1, 'upper', false], [2, 'lower', false], [4, 'upper', true], [5, 'lower', true]],
    5: [[1, 'push', false], [2, 'pull', false], [3, 'legs', false], [5, 'upper', true], [6, 'lower', true]],
    6: [[1, 'push', false], [2, 'pull', false], [3, 'legs', false], [4, 'push', true], [5, 'pull', true], [6, 'legs', true]],
  };
  // Push and pull days need back moves. When none fit the equipment and limits (dumbbells, home,
  // some limit mixes), 5 and 6 days use upper body, legs and full-body days instead.
  const SPLITS_NO_BACK = {
    5: [[1, 'upper', false], [2, 'lower', false], [3, 'full', false], [5, 'upper', true], [6, 'lower', true]],
    6: [[1, 'upper', false], [2, 'lower', false], [3, 'full', false], [4, 'upper', true], [5, 'lower', true], [6, 'full', true]],
  };
  const SPLIT_WHY = {
    3: '3 days a week: your whole body each time, with a rest day in between.',
    4: '4 days a week: upper body and legs on alternate days, with rest in between.',
    5: '5 days a week: push, pull and legs, then upper body and legs again.',
    6: '6 days a week: push, pull and legs, twice through, with Sunday off.',
  };
  const SPLIT_WHY_NO_BACK = {
    5: '5 days a week: upper body, legs and a full-body day, then upper body and legs again.',
    6: '6 days a week: upper body, legs and a full-body day, twice through, with Sunday off.',
  };
  // slot = [sub, role, second?]
  function slotsFor(type, B) {
    if (type === 'full') return [['legs/quad', 'main'], ['chest/press', 'main'], ['back/horizontal', 'main'], ['glutes/hinge', 'main'], ['back/vertical', 'main'], ['shoulders/lateral', 'acc'], [B ? 'arms/triceps' : 'arms/biceps', 'acc'], ['core/core', 'acc']];
    if (type === 'upper') return [['chest/press', 'main'], ['back/vertical', 'main'], ['shoulders/press', 'main'], ['back/horizontal', 'main'], ['chest/fly', 'acc'], ['arms/biceps', 'acc'], ['arms/triceps', 'acc'], ['shoulders/rear', 'acc']];
    if (type === 'push') return [['chest/press', 'main'], ['shoulders/press', 'main'], ['chest/press', 'acc', true], ['shoulders/lateral', 'acc'], ['arms/triceps', 'acc'], ['core/core', 'acc']];
    if (type === 'pull') return [['back/vertical', 'main'], ['back/horizontal', 'main'], ['back/upper', 'acc'], ['shoulders/rear', 'acc'], ['arms/biceps', 'acc'], ['core/core', 'acc']];
    // lower and legs
    return [['legs/quad', 'main'], ['glutes/hinge', 'main'], ['legs/ham', 'acc'], ['legs/quadiso', 'acc'], ['glutes/abd', 'acc'], ['legs/calf', 'acc'], ['core/core', 'acc'], ['core/core', 'acc']];
  }
  function dayName(type, B, n, noBack) {
    const ab = B ? 'B' : 'A';
    if (type === 'full') return noBack && n === 5 ? 'Full body' : 'Full body ' + ab;
    if (type === 'upper') return n === 5 && !noBack ? 'Upper body' : 'Upper body ' + ab;
    if (type === 'lower') return n === 5 && !noBack ? 'Legs and glutes' : 'Legs and glutes ' + ab;
    const base = { push: 'Push', pull: 'Pull', legs: 'Legs' }[type];
    return n === 6 ? `${base} ${ab}` : base;
  }

  // ---------------- generator ----------------
  /**
   * Build a full plan from a profile. Pure and deterministic.
   * opts: { fp = window.FP, variant = 0, daysPerWeek (override, e.g. the free 4-day version),
   *         week (the app's current training week, so the easing-in line only shows in weeks 1 and 2) }
   * Returns { name, days: {0..6: Day}, why: [string], warnings: [string], meta: { v: 1, variant, goal, daysPerWeek } }.
   */
  function generate(profile, opts) {
    opts = opts || {};
    const fp = opts.fp || defaultFp();
    const X = fp.exercises || {};
    const p = norm(profile);
    if (opts.daysPerWeek !== undefined && opts.daysPerWeek !== null) {
      const o = Math.round(Number(opts.daysPerWeek));
      if (Number.isFinite(o)) p.daysPerWeek = clamp(o, 3, 6);
    }
    const variant = Math.max(0, Math.round(Number(opts.variant) || 0));
    const n = p.daysPerWeek;
    const tier = tierOf(p);
    const warnings = [];
    const okCache = {};
    const ok = (id) => { if (!has(okCache, id)) okCache[id] = allowed(id, p, fp).ok; return okCache[id]; };
    const lumbar = (id) => !!(X[id] && X[id].lumbar);
    const candList = (sub) => {
      const c = CANDS[sub];
      const list = !c ? [] : Array.isArray(c) ? c : c[tier] || c.base;
      return list.filter((id) => has(X, id));
    };
    // push-ups only when no other chest move is left for a shoulder limit
    const otherChest = Object.keys(X).some((id) => id !== 'push_up' && tagOf(id, fp).g === 'chest' && ok(id));
    const pool = (sub) => candList(sub).filter((id) => ok(id) && !(id === 'push_up' && p.limits.shoulders && otherChest));
    const groupPool = (g) => {
      const seen = {}, out = [];
      (GROUP_SUBS[g] || []).forEach((s) => pool(s).forEach((id) => { if (!seen[id]) { seen[id] = 1; out.push(id); } }));
      // library moves without a slot (future exercises) come last
      Object.keys(X).forEach((id) => { if (!seen[id] && !has(TAGS, id) && tagOf(id, fp).g === g && ok(id)) { seen[id] = 1; out.push(id); } });
      return out;
    };
    const lumbarCount = (day) => day.items.filter((it) => lumbar(it.ex)).length + (day.cardio && lumbar(day.cardio.ex) ? 1 : 0);
    const fits = (day, id) => !day.items.some((it) => it.ex === id) && !(lumbar(id) && lumbarCount(day) >= MAX_LUMBAR);
    function pickFrom(list, day, offset) {
      if (!list.length) return null;
      const start = (variant + offset) % list.length;
      for (let i = 0; i < list.length; i++) { const id = list[(start + i) % list.length]; if (fits(day, id)) return id; }
      return null;
    }
    const groupOf = (id) => tagOf(id, fp).g;
    const subOf = (id) => { const t = tagOf(id, fp); return t.g + '/' + t.s; };
    const internal = (it, extra) => Object.assign(it, extra);

    const noBack = !groupPool('back').length;
    const split = noBack && SPLITS_NO_BACK[n] ? SPLITS_NO_BACK[n] : SPLITS[n];
    const subsUsed = {};
    function dropLast(day, pred) {
      if (day.items.length <= MIN_ITEMS) return false;
      for (let i = day.items.length - 1; i >= 0; i--) {
        if (pred(day.items[i])) { day.items.splice(i, 1); return true; }
      }
      return false;
    }
    const cardioMins = p.goal === 'fat_loss' ? (p.minutes <= 30 ? 10 : 15) : p.goal === 'recomp' || p.goal === 'general' ? 10 : 0;
    // warm-up and cool-down follow the moves, like the plan builder
    const shape = (day) => {
      const warm = guessWarm(day.items, fp);
      day.warm = has(fp.warmups, warm) ? warm : Object.keys(fp.warmups || {})[0];
      day.cool = coolFor(day.warm);
    };
    const est = (day) => { shape(day); return estimateMinutes(day, fp); };
    // one set fewer on the last of the moves with the most sets (never below 2)
    const lowerSets = (day, pred) => {
      const list = day.items.filter((it) => pred(it) && it.sets > 2 && !X[it.ex].fixedSets);
      if (!list.length) return false;
      const top = Math.max(...list.map((it) => it.sets));
      list.filter((it) => it.sets === top).pop().sets -= 1;
      return true;
    };
    const UPPER_G = ['chest', 'back', 'shoulders'], LOWER_G = ['legs', 'glutes'];
    const bothHalves = (day) => day.items.some((it) => UPPER_G.indexOf(it._g) >= 0) && day.items.some((it) => LOWER_G.indexOf(it._g) >= 0);
    const weekCount = (built, g) => Object.keys(built).reduce((a, k) => a + built[k].items.filter((it) => it._g === g).length, 0);
    const weekSets = (built, g) => Object.keys(built).reduce((a, k) => a + built[k].items.filter((it) => it._g === g).reduce((x, it) => x + (it.sets || 0), 0), 0);
    const byTime = (built) => Object.keys(built).sort((x, y) => est(built[x]) - est(built[y]) || x - y);
    // a main move added for coverage is a main move (no "extra" chip), just with 2 sets to save time
    const coverItem = (id, g) => {
      const role = tagOf(id, fp).role === 'main' ? 'main' : 'acc';
      const it = internal(makeItem(id, role, p, fp), { _g: g, _main: role === 'main' });
      if (!fp.exercises[id].fixedSets) it.sets = Math.min(it.sets, 2);
      return it;
    };
    // a day whose moves are all "extra" gets its first main-slot move promoted to main sets and reps
    // (for example leg extensions on a legs day when squats and leg press are out for the lower back)
    const promoteMain = (day) => {
      if (day.items.some((it) => !it.acc)) return;
      const it = day.items.find((x) => x._main && !X[x.ex].fixedSets) || day.items.find((x) => !X[x.ex].fixedSets && X[x.ex].type !== 'time');
      if (!it) return;
      const m = makeItem(it.ex, 'main', p, fp);
      it.sets = m.sets; delete it.acc;
      if (m.reps) it.reps = m.reps; else delete it.reps;
      it._main = true;
    };

    /**
     * Use the free minutes: when a day ends well short of the session length (small pools such as
     * dumbbells or home), add more allowed moves from the day's own groups (focus areas first),
     * then a set more on moves below the set cap, while the day still fits the minutes.
     */
    function fill(day, focus) {
      const limit = p.minutes;
      const isFocusG = (it) => focus.indexOf(it._g) >= 0;
      const groups = [];
      focus.forEach((g) => { if (day.items.some((it) => it._g === g)) groups.push(g); });
      slotsFor(day.type, day.B).forEach(([sub]) => { const g = sub.split('/')[0]; if (groups.indexOf(g) < 0) groups.push(g); });
      let guard = 0, grew = true;
      while (grew && est(day) < limit - 5 && guard++ < 40) {
        grew = false;
        if (day.items.length < MAX_ITEMS) {
          for (const g of groups) {
            if (g === 'core' && day.items.filter((it) => it._g === 'core').length >= 2) continue;
            for (const id of groupPool(g)) {
              if (!fits(day, id)) continue;
              day.items.push(internal(makeItem(id, 'acc', p, fp), { _g: g, _main: false, _fill: true, _focus: isFocusG({ _g: g }) || undefined }));
              if (est(day) <= limit) { grew = true; break; }
              day.items.pop();
            }
            if (grew) break;
          }
        }
        if (grew) continue;
        const up = day.items
          .filter((it) => !X[it.ex].fixedSets && it.sets < maxSets(p))
          .sort((a, b) => (isFocusG(b) - isFocusG(a)) || (b._main - a._main) || (a.sets - b.sets));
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
      const isFocusG = (it) => focus.indexOf(it._g) >= 0;
      const built = {};
      split.forEach(([dow, type, B], dayIdx) => {
        const day = { items: [], type, B };
        slotsFor(type, B).forEach(([sub, role, second]) => {
          subsUsed[sub] = 1;
          const offset = (B ? 1 : 0) + (second ? 1 : 0);
          let id = pickFrom(pool(sub), day, offset), scheme = role;
          if (!id && role === 'main') {
            // an empty main slot goes to the next allowed move in that group; isolation moves keep accessory sets and reps
            id = pickFrom(groupPool(sub.split('/')[0]), day, 0);
            if (id && tagOf(id, fp).role !== 'main') scheme = 'acc';
          }
          if (!id || day.items.length >= MAX_ITEMS) return;
          day.items.push(internal(makeItem(id, scheme, p, fp), { _g: groupOf(id), _main: role === 'main' }));
        });
        // focus areas: one extra accessory right after that group's last move (max 2 per day)
        if (focus.length) {
          let extras = 0;
          const order = focus.slice(dayIdx % focus.length).concat(focus.slice(0, dayIdx % focus.length));
          order.forEach((g) => {
            if (!day.items.some((it) => it._g === g)) return;
            if (p.level === 'some') {
              day.items.forEach((it) => { if (it._g === g && it._main && !X[it.ex].fixedSets) it.sets = Math.min(4, it.sets + 1); });
            }
            if (extras >= 2 || day.items.length >= MAX_ITEMS) return;
            const present = {};
            day.items.forEach((it) => { present[subOf(it.ex)] = 1; });
            const subs = FOCUS_SUBS[g].slice().sort((a, b) => (present[a] ? 1 : 0) - (present[b] ? 1 : 0));
            let id = null;
            for (const s of subs) { id = pickFrom(pool(s), day, B ? 1 : 0); if (id) break; }
            if (!id) id = pickFrom(groupPool(g), day, 0);
            let at = -1;
            day.items.forEach((it, i) => { if (it._g === g) at = i; });
            if (id) {
              day.items.splice(at + 1, 0, internal(makeItem(id, 'acc', p, fp), { _g: g, _main: false, _focus: true }));
              extras++;
            } else {
              // nothing new fits: one more set on an accessory of that group instead
              const cand = day.items.slice().reverse().filter((x) => x._g === g && !X[x.ex].fixedSets && x.sets < maxSets(p));
              const it = cand.find((x) => !x._main) || cand[0];
              if (it) { it.sets += 1; it._focus = true; }
            }
          });
        }
        // low typical energy: one accessory fewer per day
        if (p.energy === 'low') dropLast(day, (it) => !it._main && !it._focus && focus.indexOf(it._g) < 0);
        // very small pools: top up to 3 moves from the day's groups, then core, then anything allowed
        if (day.items.length < MIN_ITEMS) {
          const groups = [];
          slotsFor(type, B).forEach(([sub]) => { const g = sub.split('/')[0]; if (groups.indexOf(g) < 0) groups.push(g); });
          GROUPS.forEach((g) => { if (groups.indexOf(g) < 0) groups.push(g); });
          for (const g of groups) {
            for (const id of groupPool(g)) {
              if (day.items.length >= MIN_ITEMS) break;
              if (fits(day, id)) day.items.push(internal(makeItem(id, 'acc', p, fp), { _g: g, _main: false }));
            }
            if (day.items.length >= MIN_ITEMS) break;
          }
        }
        promoteMain(day);
        built[dow] = day;
      });

      // cardio
      Object.keys(built).forEach((k) => {
        const day = built[k];
        if (!cardioMins) return;
        if (p.equipment !== 'gym') { day.note = WALK_NOTE; return; }
        const prefs = day.B ? ['easy_cardio', 'bike'] : (p.level === 'some' && !p.limits.back ? ['rowing_machine', 'bike'] : ['bike']);
        const id = prefs.find((c) => has(X, c) && ok(c) && !(lumbar(c) && lumbarCount(day) >= MAX_LUMBAR));
        if (!id) { day.note = WALK_NOTE; return; }
        day.cardio = { ex: id, minutes: cardioMins, note: CARDIO_NOTE };
        if (p.goal === 'general') day.cardio.optional = true;
      });

      function fit(day) {
        const limit = p.minutes;
        const prot = (it) => !!it._focus || isFocusG(it);
        day.items.forEach((it) => { it._s0 = it.sets; });
        let guard = 0;
        while (est(day) > limit && guard++ < 80) {
          if (dropLast(day, (it) => !it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => !it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => it._main && !prot(it))) continue;
          if (lowerSets(day, (it) => !it._main && prot(it))) continue;
          if (lowerSets(day, (it) => it._main)) continue;
          // a focus move is worth 5 minutes of cardio (never below 10 here)
          if (day.cardio && day.cardio.minutes > 10 && day.items.some((it) => !it._main && prot(it))) { day.cardio.minutes -= 5; continue; }
          if (dropLast(day, (it) => !it._main)) continue;
          if (dropLast(day, (it) => !prot(it))) continue;
          if (dropLast(day, () => true)) continue;
          // cardio was reserved first and is never cut below its amount: a warning explains the time
          break;
        }
        // dropping a move can free time: give sets back (focus areas first, then main moves) while it still fits
        const order = day.items.slice().sort((a, b) => (prot(b) - prot(a)) || (b._main - a._main));
        let more = true;
        while (more) {
          more = false;
          for (const it of order) {
            if (!(it.sets < it._s0)) continue;
            it.sets += 1;
            if (est(day) <= limit) { more = true; break; }
            it.sets -= 1;
          }
        }
      }
      Object.keys(built).forEach((k) => fit(built[k]));

      // weekly coverage: every muscle group with an allowed move gets at least one
      GROUPS.forEach((g) => {
        if (weekCount(built, g)) return;
        const gp = groupPool(g);
        if (!gp.length) {
          warn.push(g === 'back'
            ? 'No back exercises fit your equipment and limits, so there are no rows or pulldowns in this plan.'
            : `No ${GROUP_LABEL[g]} exercises fit your equipment and limits, so this plan leaves ${GROUP_LABEL[g]} out.`);
          return;
        }
        let done = false;
        // 1. add it to the day with the most spare time
        for (const k of byTime(built)) {
          if (done) break;
          const day = built[k];
          if (day.items.length >= MAX_ITEMS) continue;
          for (const id of gp) {
            if (!fits(day, id)) continue;
            day.items.push(coverItem(id, g));
            if (est(day) <= p.minutes) { done = true; break; }
            day.items.pop();
          }
        }
        // 2. swap out a move whose group is trained more than once that week (outside the focus areas first)
        for (const pass of [0, 1]) {
          for (const k of byTime(built)) {
            if (done) break;
            const day = built[k];
            for (let i = day.items.length - 1; i >= 0 && !done; i--) {
              const old = day.items[i];
              if (weekCount(built, old._g) < 2 || (pass === 0 && (old._focus || isFocusG(old)))) continue;
              if (old._main && day.items.filter((x) => x._main).length <= 1) continue;
              const before = est(day);
              const keepsBoth = !bothHalves(day);
              day.items.splice(i, 1);
              for (const id of gp) {
                if (!fits(day, id)) continue;
                day.items.splice(i, 0, coverItem(id, g));
                // a swap may not make the session longer than the minutes, or than it already was,
                // and a full-body day always keeps at least one upper-body and one lower-body move
                if (est(day) <= Math.max(p.minutes, before) && (keepsBoth || day.type !== 'full' || bothHalves(day))) { done = true; break; }
                day.items.splice(i, 1);
              }
              if (!done) day.items.splice(i, 0, old);
            }
          }
        }
        if (!done) warn.push(`No room for ${GROUP_LABEL[g]} work in ${p.minutes}-minute sessions. Longer sessions would add it.`);
      });

      Object.keys(built).forEach((k) => { fill(built[k], focus); promoteMain(built[k]); });
      return { built, warn };
    }

    // extra volume for focus areas, without breaking the minutes, the safety limits or the weekly coverage
    function boost(plan, target) {
      const built = plan.built;
      focusList.forEach((g) => {
        const gp = groupPool(g);
        if (!gp.length) return;
        // swap out a move from a group trained more than once that week (accessories first, then main moves)
        const trySwap = (day, mains) => {
          for (let i = day.items.length - 1; i >= 0; i--) {
            const old = day.items[i];
            if (!!old._main !== mains || focusList.indexOf(old._g) >= 0 || weekCount(built, old._g) < 2) continue;
            if (old._main && day.items.filter((x) => x._main).length <= 1) continue;
            const before = est(day);
            const keepsBoth = !bothHalves(day);
            day.items.splice(i, 1);
            for (const id of gp) {
              if (!fits(day, id)) continue;
              day.items.splice(i, 0, coverItem(id, g));
              if (est(day) <= Math.max(p.minutes, before) && (keepsBoth || day.type !== 'full' || bothHalves(day))) return true;
              day.items.splice(i, 1);
            }
            day.items.splice(i, 0, old);
          }
          return false;
        };
        const step = (day) => {
          const up = day.items.filter((x) => x._g === g && !X[x.ex].fixedSets && x.sets < maxSets(p)).sort((x, y) => x.sets - y.sets)[0];
          if (up) { up.sets += 1; if (est(day) <= p.minutes) return true; up.sets -= 1; }
          if (day.items.length < MAX_ITEMS) {
            for (const id of gp) {
              if (!fits(day, id)) continue;
              day.items.push(coverItem(id, g));
              if (est(day) <= p.minutes) return true;
              day.items.pop();
            }
          }
          return trySwap(day, false);
        };
        let guard = 0;
        while (weekSets(built, g) <= target[g] && guard++ < 24) {
          const ks = byTime(built);
          if (!ks.some((k) => step(built[k])) && !ks.some((k) => trySwap(built[k], true))) break;
        }
      });
      return plan;
    }
    const focusList = p.focus;
    const copy = (plan) => JSON.parse(JSON.stringify(plan));
    let chosen;
    if (!focusList.length) chosen = build([]);
    else {
      const base = build([]);
      const target = {};
      focusList.forEach((g) => { target[g] = weekSets(base.built, g); });
      const gains = (plan) => focusList.every((g) => !groupPool(g).length || weekSets(plan.built, g) > target[g]);
      const notLess = (plan) => focusList.every((g) => weekSets(plan.built, g) >= target[g]);
      const foc = build(focusList);
      if (gains(foc)) chosen = foc;
      else {
        const fb = boost(copy(foc), target);
        if (gains(fb)) chosen = fb;
        else {
          const bb = boost(copy(base), target);
          chosen = gains(bb) || !notLess(fb) ? bb : fb;
        }
      }
    }
    const built = chosen.built;
    chosen.warn.forEach((w) => warnings.push(w));

    // final days in the plan builder's shape
    const days = {};
    const tmins = [];
    let pushUpOnly = false;
    for (let d = 0; d < 7; d++) {
      const b = built[d];
      if (!b) { days[d] = restDay(d, p.goal === 'fat_loss' ? FAT_REST_NOTE : ''); continue; }
      shape(b);
      const items = b.items.map((it) => {
        const o = { ex: it.ex };
        if (it.sets) o.sets = clamp(it.sets, 1, 10);
        if (it.reps) o.reps = it.reps.slice();
        if (it.acc) o.acc = true;
        return o;
      });
      if (items.some((it) => it.ex === 'push_up') && p.limits.shoulders) pushUpOnly = true;
      // the focus line names the groups actually trained that day, not the day type
      const groups = [];
      GROUPS.forEach((g) => { if (b.items.some((it) => it._g === g)) groups.push(g); });
      const upper = groups.some((g) => g === 'chest' || g === 'back' || g === 'shoulders');
      const lower = groups.some((g) => g === 'legs' || g === 'glutes');
      let focusLine = groups.length >= 6 && upper && lower ? 'Whole body' : cap1(listText(groups.map((g) => GROUP_LABEL[g])));
      if (focusLine.length > 40) focusLine = upper && lower ? 'Whole body' : upper ? 'Upper body' : 'Legs and glutes';
      let name = dayName(b.type, b.B, n, noBack);
      // two days with the same name must be the same workout; a changed copy gets its own letter
      const sig = items.map((it) => it.ex).join(',');
      const twin = Object.keys(days).find((k) => !days[k].rest && days[k].name === name);
      if (twin !== undefined && days[twin].items.map((it) => it.ex).join(',') !== sig) name = name.replace(/ A$/, ' C');
      const day = { name, focus: focusLine, mins: 0, warm: b.warm, cool: b.cool, finisher: false, items };
      if (b.cardio) day.cardio = Object.assign({}, b.cardio);
      if (b.note) day.note = b.note;
      day.mins = estimateMinutes(day, fp);
      tmins.push(day.mins);
      days[d] = day;
    }

    // warnings for removed key moves
    const KEY_SUBS = [['chest/press', 'chest press'], ['back/vertical', 'pulldowns'], ['back/horizontal', 'rows'], ['shoulders/press', 'shoulder press'], ['legs/quad', 'squats, lunges or leg press'], ['glutes/hinge', 'hip thrusts or leg press for glutes']];
    KEY_SUBS.forEach(([sub, label]) => {
      if (!subsUsed[sub]) return;
      const eq = candList(sub).filter((id) => equipOk(id, p, fp));
      if (!eq.length || pool(sub).length) return;
      const lim = LIMIT_KEYS.find((k) => p.limits[k] && eq.some((id) => limitBlock(id, p, fp) === k));
      if (lim) warnings.push(`No ${label}, because of your ${LIMIT_LABEL[lim]} limit.`);
    });
    const longest = tmins.length ? Math.max(...tmins) : 0;
    if (longest > p.minutes) {
      const withCardio = Object.keys(days).some((k) => days[k].cardio && days[k].mins > p.minutes);
      warnings.push(withCardio
        ? `${p.minutes} minutes is tight with cardio after lifting, so some sessions take about ${longest} minutes. On a busy day, cut the cardio short.`
        : `Some sessions take about ${longest} minutes, a little more than your ${p.minutes}.`);
    }
    if (pushUpOnly) warnings.push('Push-ups are the only chest move left with your shoulder limit. Do them on your knees or against a table, and stop if anything pinches.');
    if (p.level === 'new' && n >= 5) warnings.push('That is a lot of training when you are new. Rest days are when you get stronger.');

    // why this plan (3 to 6 short lines)
    const why = [noBack && SPLIT_WHY_NO_BACK[n] ? SPLIT_WHY_NO_BACK[n] : SPLIT_WHY[n]];
    const mainRange = SCHEME[p.goal][tier][0];
    why.push(`Sets of ${mainRange[1]} to ${mainRange[2]} reps ${GOAL_WHY[p.goal]}. You always stop with 2 reps left.`);
    if (p.focus.length) why.push(`Extra work for ${listText(p.focus.map((g) => GROUP_LABEL[g]))}, your focus ${p.focus.length === 1 ? 'area' : 'areas'}.`);
    const lims = LIMIT_KEYS.filter((k) => p.limits[k]);
    if (lims.length === 1) why.push(`Leaves out ${LIMIT_WHY[lims[0]]}, because of your ${LIMIT_LABEL[lims[0]]} limit.`);
    else if (lims.length > 1) why.push(`Leaves out ${listText(lims.map((k) => LIMIT_WHY[k]))}, because of your limits.`);
    const avg = tmins.length ? Math.round(tmins.reduce((a, b) => a + b, 0) / tmins.length / 5) * 5 : p.minutes;
    why.push(`Each session takes about ${avg} minutes, including warm-up and cool-down.`);
    const cms = Object.keys(days).filter((k) => days[k].cardio).map((k) => days[k].cardio.minutes);
    const cLo = cms.length ? Math.min(...cms) : cardioMins, cHi = cms.length ? Math.max(...cms) : cardioMins;
    const cmText = cLo === cHi ? `${cLo} minutes` : `${cLo} to ${cHi} minutes`;
    if (cardioMins && why.length < 6) {
      if (p.equipment !== 'gym') why.push('A brisk walk after lifting adds easy cardio without a machine.');
      else if (p.goal === 'fat_loss') why.push(`${cmText} of easy cardio after lifting helps with fat loss.`);
      else if (p.goal === 'recomp') why.push(`${cmText} of easy cardio after lifting helps you lose fat while you build muscle.`);
      else why.push(`An optional ${cmText} of easy cardio keeps your heart and lungs fit.`);
    }
    if (p.energy === 'low' && why.length < 6) why.push('A little less volume, because your energy is often low. Check in each day to adjust.');
    // FormPilot eases in by its own week counter (from the start date), not from when a plan was made,
    // so this line only shows while that counter is still in weeks 1 and 2 (opts.week, when known).
    const appWeek = Number(opts.week);
    if (p.level !== 'some' && why.length < 6 && !(appWeek > 2)) why.push('Your first 2 weeks use 2 sets, even where 3 is shown, so your body can get used to it.');

    return {
      name: `${GOAL_LABEL[p.goal]}, ${n} days`,
      days,
      why: why.slice(0, 6),
      warnings,
      meta: { v: 1, variant, goal: p.goal, daysPerWeek: n },
    };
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
    const sets = it.sets || ex.sets || 3;
    if (ex.amrap) return `${sets} × as many as you can, stop 2 short`;
    const r = repsOf(it, ex);
    const range = r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`;
    if (ex.type === 'time') return `${sets} × ${range} s`;
    if (ex.type === 'perSide') return `${sets} × ${range} per side`;
    return `${sets} × ${range}`;
  }

  function summaryCard(p) {
    const n = norm(p);
    const lims = LIMIT_KEYS.filter((k) => n.limits[k]).map((k) => cap1(LIMIT_LABEL[k]));
    const ENERGY_LABEL = { low: 'Often low (a little less volume)', medium: 'Normal', high: 'Usually high' };
    const rows = [
      ['Goal', GOAL_LABEL[n.goal]],
      ['Experience', LEVEL_LABEL[n.level]],
      ['Days a week', String(n.daysPerWeek)],
      ['Minutes a session', String(n.minutes)],
      ['Where', EQUIP_LABEL[n.equipment]],
      ['Limits', lims.length ? lims.join(', ') : 'None'],
      ['Focus', n.focus.length ? cap1(listText(n.focus.map((g) => GROUP_LABEL[g]))) : 'Balanced'],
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
      <div class="mute">A full plan made for you: your goal, days, time, equipment, limits, focus areas and typical energy. You can edit it afterwards.</div>
      ${fresh ? '<div class="infocard small">Check your profile first, so the plan matches your goal and the days you can train. You can still build one now.</div>' : ''}
      ${aiWordsCard()}
      ${summaryCard(p)}
      <button type="button" class="btn pri block" data-g="build">Build my program</button>
      <p class="small mute fpg-foot">Not medical advice. Stop any exercise that causes sharp pain.</p></div>`;
  }

  function previewHtml(r) {
    const fp = defaultFp(), X = fp.exercises || {};
    const t = trainingKeys(r.days);
    const today = new Date().getDay();
    const strip = `<div class="fpp-strip" aria-label="Training days: ${esc(t.map((k) => DAYF[k]).join(', '))}">${WEEK.map((k) => `<span class="${t.indexOf(k) >= 0 ? 'on' : ''}${k === today ? ' today' : ''}" aria-hidden="true">${DAYN[k][0]}</span>`).join('')}</div>`;
    let h = `<h1>${esc(r.name)}</h1><p class="fpg-lead">Not saved yet. Look through it, then save it to use it.</p>${strip}<div class="small mute">${t.length} training days a week</div>`;
    h += `<div class="card fpg-why"><h3>Why this plan</h3><ul>${r.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
    h += '<div class="fpg-days">';
    t.forEach((k, n) => {
      const D = r.days[k];
      const cnt = D.items.filter((it) => X[it.ex]).length;
      h += `<details class="fpg-day"${n === 0 ? ' open' : ''}><summary><span class="grow"><b>${DAYF[k]}: ${esc(D.name)}</b><span>${D.focus ? `${esc(D.focus)} · ` : ''}${cnt} exercise${cnt === 1 ? '' : 's'}, about ${esc(D.mins)} min</span></span></summary><div class="fpg-dayin">
        ${D.items.map((it) => {
          const ex = X[it.ex]; if (!ex) return '';
          return `<div class="fpg-ex"><div class="thumb" data-thumb="${esc(it.ex)}"></div><div class="grow"><div class="nm">${esc(undash(ex.name))}</div><div class="small mute">${esc(setsText(it, ex))}</div></div>${ex.lumbar ? '<span class="chip back">lower back</span>' : ''}</div>`;
        }).join('')}
        ${D.cardio && X[D.cardio.ex] ? `<div class="small fpg-cardio"><b>Cardio:</b> ${esc(undash(X[D.cardio.ex].name))}, ${esc(D.cardio.minutes)} min${D.cardio.optional ? ' (optional)' : ''}. ${esc(D.cardio.note)}</div>` : ''}
        ${D.note ? `<div class="small mute fpg-note">${esc(D.note)}</div>` : ''}</div></details>`;
    });
    h += '</div>';
    if (r.warnings.length) h += `<div class="yellowcard small fpg-warn"><b>Good to know</b><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
    h += `<button type="button" class="fp-textbtn fp-mid" data-g="back">Start again</button>
      <div class="fpp-savebar"><button type="button" class="btn" data-g="again">Try another</button><button type="button" class="btn pri grow" data-g="save">Save this plan</button></div>`;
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
  function doSave(r, replaceKey) {
    const P = plansMod();
    if (!P || typeof P.saveGenerated !== 'function') { toast('Plans are not available right now. Please reload the app.'); return; }
    const S = (() => { const a = APP(); try { return a && a.S ? a.S() : null; } catch (e) { return null; } })();
    const activeId = S && S.plans ? S.plans.active : '';
    const res = P.saveGenerated(r, replaceKey ? { replaceKey } : {});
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
    const P = plansMod();
    const pro = isPro();
    if (!pro && trainingKeys(r.days).length > FREE_DAYS) { askFreeDays(); return; }
    if (!pro) {
      const mine = P && typeof P.custom === 'function' ? P.custom() : [];
      if (mine.length) {
        const first = mine[0];
        const a = APP(); let activeId = '';
        try { activeId = a && a.S ? (a.S().plans || {}).active : ''; } catch (e) { activeId = ''; }
        const isAct = activeId === first.id;
        confirmBox({
          title: 'Replace your plan?',
          body: `Free includes one plan of your own. Replace <b>${esc(first.name)}</b> with this one? Your logged workouts stay.${isAct ? ' It is your current plan, so today\'s workout will change.' : ''}`,
          ok: 'Replace it', cancel: 'Keep mine',
          onOk: () => doSave(r, first.key),
        });
        return;
      }
    }
    doSave(r);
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
    const A = aiMod();
    if (A && typeof A.mountWords === 'function') { try { A.mountWords(root, { onFields: (patch) => applyWords(patch) }); } catch (e) { /* the plain-words box is optional */ } }
  }

  const api = { generate, allowed, TAGS, estimateMinutes, viewBuild, mountBuild, _internal: { norm, guessWarm, coolFor, restDay, equipOk, limitBlock, CANDS, GROUP_SUBS } };
  if (typeof window !== 'undefined') window.FPProgram = api;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
})();
