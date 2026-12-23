/* FormPilot profile: who you are, weight units, limitations, the onboarding quiz and the #/profile screen.
   Sets window.FPProfile. Touches window.FPApp only at call time, never at load time.
   Weights are always stored in kg; units only change how they are shown and typed. */
(function () {
  'use strict';

  const LB_PER_KG = 2.20462;
  const LEGACY_PLAN = 'tpl:back_friendly_6';
  const NAME_MAX = 40;

  const LEVELS = [
    ['new', 'New to training', 'New', 'First time, or a very long time ago.'],
    ['returning', 'Coming back', 'Coming back', 'Trained before, then had a break or an injury.'],
    ['some', 'Some experience', 'Some', 'You train now and then and know the basics.'],
  ];
  // goals people can pick, 1 to 3 of them: [key, label, short, info]
  const GOALS = [
    ['muscle', 'Build muscle', 'Muscle', 'More muscle and shape, with extra work for your focus areas.'],
    ['strength', 'Get stronger', 'Strength', 'Lift or hold a bit more, week by week.'],
    ['fat_loss', 'Lose fat', 'Fat loss', 'Strength work plus more cardio.'],
    ['stamina', 'More stamina', 'Stamina', 'Regular cardio, so stairs and long days feel easier.'],
    ['skill', 'Learn a skill', 'Skill', 'Push-ups, pull-ups, dips or one-leg squats, one step at a time.'],
    ['mobility', 'Move freely', 'Mobility', 'Gentle moves for hips, back and shoulders.'],
    ['posture', 'Better posture', 'Posture', 'More upper back and core work.'],
    ['energy', 'More energy', 'Energy', 'Steady sessions that do not wear you out.'],
    ['stress', 'Less stress', 'Stress', 'Easy cardio and calm stretching.'],
    ['habit', 'Build a habit', 'Habit', 'Short, simple sessions you can keep up.'],
    ['general', 'General fitness', 'General', 'A bit of everything, kept steady.'],
  ];
  // the older single goal is still kept in step for modules that read it
  const OLD_GOALS = ['muscle', 'fat_loss', 'recomp', 'strength', 'general'];
  const BODY_GOALS = ['muscle', 'strength', 'fat_loss'];
  const GOALS_MAX = 3;
  const GOAL_NOTE_MAX = 80;
  const SKILLS = [['push_up', 'Push-ups'], ['pull_up', 'Pull-ups'], ['dip', 'Dips'], ['one_leg_squat', 'One-leg squat']];
  const SKILLS_MAX = 2;
  const STYLES = [
    ['weights', 'Weights', 'Dumbbells or machines'],
    ['calisthenics', 'Calisthenics', 'Your own body weight'],
    ['cardio', 'Cardio', 'Walk, run, ride or skip'],
    ['mobility', 'Mobility', 'Stretch and loosen up'],
  ];
  const PLACES = [['home', 'Home'], ['gym', 'Gym'], ['outdoors', 'Outdoors']];
  const KIT = [['dumbbells', 'Dumbbells'], ['bench', 'Bench'], ['bands', 'Bands'], ['pullup_bar', 'Pull-up bar'], ['dip_bars', 'Dip bars'],
    ['bike', 'Bike'], ['treadmill', 'Treadmill'], ['rower', 'Rower'], ['rope', 'Skipping rope']];
  const EQUIP_KEYS = ['gym', 'dumbbells', 'home'];
  const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first, 0 = Sunday
  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAYS_MIN = 2, DAYS_MAX = 6;
  const DAYS_FOR = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
  const MINUTES = [20, 30, 45, 60, 75];
  const LIMITS = [
    ['back', 'Lower back', 'Shows the full lower-back alert before any exercise that loads your spine, and turns on the leg weight caps.'],
    ['knees', 'Knees', 'Turns on the leg weight caps, so leg press, extension and curl stay light until you raise the caps in Settings.'],
    ['shoulders', 'Shoulders', 'New plans leave out the moves that ask most of your shoulders. Keep pressing light, and stop if anything pinches.'],
    ['neck', 'Neck', 'Keep your chin tucked and your head on the pad. Neck cues show on every exercise.'],
    ['wrists', 'Wrists', 'New plans leave out moves that put your weight on bent wrists.'],
  ];
  const LIMIT_KEYS = LIMITS.map((l) => l[0]);
  const FOCUS = [['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['glutes', 'Glutes'], ['legs', 'Legs'], ['core', 'Belly and core']];
  // stored order of focus areas (spec order), so the same picks always look the same
  const FOCUS_ORDER = ['chest', 'back', 'shoulders', 'arms', 'glutes', 'legs', 'core'];
  const FOCUS_MAX = 3;
  // time slots: [id, label, default time]
  const TIMES = [
    ['early', 'Early morning', '06:00'], ['morning', 'Morning', '08:00'], ['midday', 'Midday', '12:00'],
    ['afternoon', 'Afternoon', '15:00'], ['evening', 'Evening', '18:00'], ['late', 'Late evening', '20:30'],
  ];
  const ENERGY = [['low', 'Low', 'Often tired. Plans start a little lighter.'], ['medium', 'Medium', 'Some good days, some slow ones.'], ['high', 'High', 'Usually full of energy.']];
  const SEXES = [['male', 'Male'], ['female', 'Female'], ['', 'Prefer not to say']];
  const CM_PER_IN = 2.54;
  const BODY_DEFAULTS = { age: null, sex: null, heightCm: null, weightKg: null, weightAt: null, goalWeightKg: null, focus: [], trainTime: null, trainAt: null, energy: 'medium' };

  // The new fields (goals, places and so on) are filled in by normalize() whenever one of these is read.
  const DEFAULT_PROFILE = Object.assign({
    name: '', units: 'kg', level: 'new', goal: 'general', daysPerWeek: 3, minutes: 45, equipment: 'gym',
    limits: { back: false, knees: false, shoulders: false, neck: false, wrists: false }, _u: 0,
  }, BODY_DEFAULTS, { focus: [] });
  // The original user's profile: his plan was built around his lower back (and neck), 6 days, full gym.
  const LEGACY_PROFILE = Object.assign({
    name: '', units: 'kg', level: 'returning', goal: 'general', daysPerWeek: 6, minutes: 60, equipment: 'gym',
    limits: { back: true, knees: false, shoulders: false, neck: true, wrists: false }, _u: 0,
  }, BODY_DEFAULTS, { focus: [] });

  // Used for names and blurbs when templates.js has not loaded.
  const FALLBACK_TEMPLATES = [
    { id: 'back_friendly_6', name: 'Back-friendly beginner, 6 days', blurb: 'A gentle plan built around protecting your lower back and neck.', daysPerWeek: 6, equipment: 'gym', backFriendly: true },
    { id: 'full_body_3', name: 'Full body, 3 days', blurb: 'Monday, Wednesday and Friday. Every session works your whole body.', daysPerWeek: 3, equipment: 'gym', backFriendly: false },
    { id: 'upper_lower_4', name: 'Upper/lower, 4 days', blurb: 'Upper body and legs on alternate days, with time to recover.', daysPerWeek: 4, equipment: 'gym', backFriendly: false },
    { id: 'db_home_3', name: 'Dumbbells only, at home, 3 days', blurb: 'Dumbbells and floor work only. No machines needed.', daysPerWeek: 3, equipment: 'dumbbells', backFriendly: false },
  ];

  // ---------------- small helpers ----------------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = (list, v) => list.some((x) => x[0] === v);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const app = () => window.FPApp || null;
  function state() {
    const A = app();
    try { return A && typeof A.S === 'function' ? A.S() || null : null; } catch (e) { return null; }
  }
  function persist() {
    const A = app();
    if (A && typeof A.save === 'function') A.save();
  }
  function toast(t) {
    const A = app();
    if (A && typeof A.toast === 'function') A.toast(t);
  }
  function rerouteApp() {
    const A = app();
    if (A && typeof A.route === 'function') A.route();
  }

  // dates (same rules as app.js: local dates as YYYY-MM-DD, weeks start on Monday)
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => keyOf(new Date());
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const mondayOf = (k) => { const d = fromKey(k); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return keyOf(d); };
  const niceDate = (k) => fromKey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  function isStandalone() {
    try { return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)); } catch (e) { return false; }
  }
  function isIOS() {
    const n = window.navigator || {};
    const ua = String(n.userAgent || '');
    if (/Android/.test(ua)) return false;
    return /iPad|iPhone|iPod/.test(ua) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
  }

  // ---------------- profile data ----------------
  // a number in [lo, hi] rounded to dp decimals; null when empty or not a number
  function numIn(v, lo, hi, dp) {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    const f = Math.pow(10, dp || 0);
    return Math.round(Math.min(hi, Math.max(lo, n)) * f) / f;
  }
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  function sanitizeFocus(f) {
    if (!Array.isArray(f)) return [];
    const picked = FOCUS_ORDER.filter((g) => f.indexOf(g) >= 0);
    return picked.slice(0, FOCUS_MAX);
  }
  // ---- the many-choice answers (docs/ANYWHERE-SPEC.md, section 1) ----
  // known values only, no doubles, in the order picked; null when the field is not a list
  function pickKnown(list, known, max) {
    if (!Array.isArray(list)) return null;
    const out = [];
    list.forEach((v) => { if (known.indexOf(v) >= 0 && out.indexOf(v) < 0) out.push(v); });
    return out.slice(0, max || known.length);
  }
  const keysOf = (list) => list.map((x) => x[0]);
  const inOrder = (list, order) => (list ? order.filter((v) => list.indexOf(v) >= 0) : null);
  const goalsFor = (goal) => (goal === 'recomp' ? ['muscle', 'fat_loss'] : BODY_GOALS.indexOf(goal) >= 0 ? [goal] : ['general']);
  const placesFor = (equip) => (equip === 'home' || equip === 'dumbbells' ? ['home'] : ['gym']);
  const kitFor = (equip) => (equip === 'dumbbells' ? ['dumbbells', 'bench'] : equip === 'home' ? ['dumbbells'] : []);
  function daysFor(n) {
    n = Math.round(Number(n));
    return DAYS_FOR[Number.isFinite(n) ? Math.min(DAYS_MAX, Math.max(DAYS_MIN, n)) : 3].slice();
  }
  const mixedPlaces = (places) => places.indexOf('gym') >= 0 && places.length > 1;
  // with a gym and another place, both get at least one day; every other day is the starting point
  function gymDaysFor(places, days, picked) {
    if (!mixedPlaces(places)) return [];
    const on = days.filter((d) => Array.isArray(picked) && picked.indexOf(d) >= 0);
    if (!on.length) return days.filter((d, i) => i % 2 === 0);
    return on.length === days.length ? on.slice(0, -1) : on;
  }
  function cleanDate(v) {
    if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
    return keyOf(fromKey(v)) === v ? v : null;
  }
  /**
   * The many-choice answers of any profile, old or new: returns a copy with goals, skills, goalNote, goalDate,
   * styles, places, kit, trainDays and gymDays filled in, and the older goal, daysPerWeek and equipment worked
   * out from them. A profile from before these fields is read from its older single answers.
   */
  function normalize(p) {
    p = p && typeof p === 'object' ? p : {};
    const goals = pickKnown(p.goals, keysOf(GOALS), GOALS_MAX);
    const styles = inOrder(p.styles && pickKnown(p.styles, keysOf(STYLES)), keysOf(STYLES));
    const placesIn = inOrder(p.places && pickKnown(p.places, keysOf(PLACES)), keysOf(PLACES));
    const kitIn = inOrder(p.kit && pickKnown(p.kit, keysOf(KIT)), keysOf(KIT));
    const daysIn = inOrder(p.trainDays && pickKnown(p.trainDays, WEEK), WEEK);
    const o = Object.assign({}, p);
    o.goals = goals && goals.length ? goals : goalsFor(p.goal);
    o.skills = pickKnown(p.skills, keysOf(SKILLS), SKILLS_MAX) || [];
    // eslint-disable-next-line no-control-regex
    o.goalNote = typeof p.goalNote === 'string' ? p.goalNote.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, GOAL_NOTE_MAX).trim() : '';
    o.goalDate = cleanDate(p.goalDate);
    o.styles = styles && styles.length ? styles : ['weights'];
    o.places = placesIn && placesIn.length ? placesIn : placesFor(p.equipment);
    o.kit = kitIn || kitFor(p.equipment);
    o.trainDays = daysIn && daysIn.length >= DAYS_MIN ? daysIn.slice(0, DAYS_MAX) : daysFor(p.daysPerWeek);
    o.gymDays = gymDaysFor(o.places, o.trainDays, p.gymDays);
    const g = (k) => o.goals.indexOf(k) >= 0;
    o.goal = g('muscle') && g('fat_loss') ? 'recomp' : BODY_GOALS.find(g) || 'general';
    o.daysPerWeek = o.trainDays.length;
    o.equipment = o.places.indexOf('gym') >= 0 ? 'gym' : o.kit.indexOf('dumbbells') >= 0 && o.kit.indexOf('bench') >= 0 ? 'dumbbells' : 'home';
    return o;
  }
  // A patch that names only an older single answer (the AI box, older code) also resets the matching new ones.
  // An older answer that is already true changes nothing, so a mix is never lost by accident.
  function widenPatch(base, patch) {
    const own = (k) => Object.prototype.hasOwnProperty.call(patch, k);
    const out = {};
    if (own('goal') && !own('goals') && patch.goal !== base.goal && OLD_GOALS.indexOf(patch.goal) >= 0) {
      const rest = base.goals.filter((k) => k !== 'general' && BODY_GOALS.indexOf(k) < 0);
      out.goals = goalsFor(patch.goal).concat(rest).slice(0, GOALS_MAX);
    }
    if (own('equipment') && !own('places') && !own('kit') && patch.equipment !== base.equipment && EQUIP_KEYS.indexOf(patch.equipment) >= 0) {
      out.places = placesFor(patch.equipment);
      out.kit = kitFor(patch.equipment);
    }
    const n = Math.round(Number(patch.daysPerWeek));
    if (own('daysPerWeek') && !own('trainDays') && Number.isFinite(n) && n !== base.daysPerWeek) out.trainDays = daysFor(n);
    return out;
  }

  /**
   * One tap on a many-choice answer. Returns { patch } to apply, or { error } with a short reason when the tap
   * would leave something impossible (no place, one training day). loose: setup may be empty while it is open.
   */
  function pickAnswer(p, field, v, loose) {
    const flip = (list, x) => (list.indexOf(x) >= 0 ? list.filter((y) => y !== x) : list.concat([x]));
    const cur = Array.isArray(p[field]) ? p[field] : [];
    if (field === 'level') return has(LEVELS, v) ? { patch: { level: v } } : { error: '' };
    if (field === 'minutes') return MINUTES.indexOf(Number(v)) >= 0 ? { patch: { minutes: Number(v) } } : { error: '' };
    if (field === 'goals' || field === 'styles' || field === 'places') {
      const next = flip(cur, v);
      if (!next.length && !loose) return { error: { goals: 'Keep at least one goal', styles: 'Keep at least one way to train', places: 'Keep at least one place' }[field] };
      if (field === 'goals' && next.length > GOALS_MAX) return { error: 'Pick up to 3' };
      return { patch: { [field]: next } };
    }
    if (field === 'skills') { const next = flip(cur, v); return next.length > SKILLS_MAX ? { error: 'Pick up to 2' } : { patch: { skills: next } }; }
    if (field === 'kit') return { patch: { kit: v === 'none' ? [] : flip(cur, v) } };
    if (field === 'focus') {
      const next = v === 'all' ? [] : flip(cur, v);
      return next.length > FOCUS_MAX ? { error: 'Pick up to 3' } : { patch: { focus: next } };
    }
    if (field === 'trainDays') {
      const next = inOrder(flip(cur, Number(v)), WEEK);
      if (next.length < DAYS_MIN) return { error: 'Keep at least 2 days' };
      if (next.length > DAYS_MAX) return { error: 'Keep one rest day' };
      return { patch: { trainDays: next } };
    }
    if (field === 'gymDays') {
      const next = inOrder(flip(cur, Number(v)), WEEK);
      if (!next.length) return { error: 'Keep one gym day' };
      if (next.length >= p.trainDays.length) return { error: 'Keep one day away from the gym' };
      return { patch: { gymDays: next } };
    }
    return { error: '' };
  }

  function sanitize(p) {
    p = normalize(p);
    const d = DEFAULT_PROFILE;
    const lim = p.limits && typeof p.limits === 'object' ? p.limits : {};
    const mins = Number(p.minutes);
    return {
      name: typeof p.name === 'string' ? p.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '',
      units: p.units === 'lb' ? 'lb' : 'kg',
      level: has(LEVELS, p.level) ? p.level : d.level,
      goals: p.goals,
      skills: p.skills,
      goalNote: p.goalNote,
      goalDate: p.goalDate,
      styles: p.styles,
      places: p.places,
      kit: p.kit,
      trainDays: p.trainDays,
      gymDays: p.gymDays,
      goal: p.goal,
      daysPerWeek: p.daysPerWeek,
      minutes: Number.isFinite(mins) ? MINUTES.reduce((best, m) => (Math.abs(m - mins) < Math.abs(best - mins) ? m : best), MINUTES[0]) : d.minutes,
      equipment: p.equipment,
      limits: LIMIT_KEYS.reduce((o, k) => { o[k] = lim[k] === true; return o; }, {}),
      age: numIn(p.age, 13, 90, 0), // the form takes 18 and over; a younger age saved by an older version stays, for the safety notes
      sex: p.sex === 'male' || p.sex === 'female' ? p.sex : null,
      heightCm: numIn(p.heightCm, 120, 230, 1),
      weightKg: numIn(p.weightKg, 30, 300, 1),
      weightAt: typeof p.weightAt === 'string' && DATE_RE.test(p.weightAt) ? p.weightAt : null,
      goalWeightKg: numIn(p.goalWeightKg, 30, 300, 1),
      focus: sanitizeFocus(p.focus),
      trainTime: TIMES.some((t) => t[0] === p.trainTime) ? p.trainTime : null,
      trainAt: typeof p.trainAt === 'string' && TIME_RE.test(p.trainAt) ? p.trainAt : null,
      energy: p.energy === 'low' || p.energy === 'high' ? p.energy : 'medium',
      _u: Number.isFinite(Number(p._u)) ? Number(p._u) : 0,
    };
  }

  /** A copy of the current profile (never the live object). Safe before setup and without the app. */
  function get() {
    const S = state();
    if (S && S.profile && typeof S.profile === 'object') return sanitize(S.profile);
    // An existing user who has not been migrated yet keeps his protective defaults.
    if (S && S.onboarded) return sanitize(LEGACY_PROFILE);
    return sanitize(DEFAULT_PROFILE);
  }

  /** Merge a patch into the profile, stamp _u and save. Returns the new profile copy, or null without app state. */
  function set(patch) {
    const S = state();
    if (!S) return null;
    patch = patch && typeof patch === 'object' ? patch : {};
    const base = get();
    planChanged(base); // notes the answers the current plan belongs to, before they change
    const next = sanitize(Object.assign({}, base, patch, widenPatch(base, patch), { limits: Object.assign({}, base.limits, patch.limits || {}) }));
    // a new weight is dated, so the newest of the profile weight and the body log can be used for estimates
    if (Object.prototype.hasOwnProperty.call(patch, 'weightKg') && next.weightKg !== base.weightKg) next.weightAt = next.weightKg === null ? null : todayKey();
    next._u = Date.now();
    S.profile = next;
    persist();
    return clone(next);
  }

  const limits = () => get().limits;
  const units = () => get().units;
  const capsActive = () => { const l = limits(); return !!(l.back || l.knees); };

  function trimNum(v) {
    const s = (Math.round(v * 10) / 10).toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
  }
  /** kg as a number in the display unit: kg to 0.1, lb to the nearest 0.5. null when empty or invalid. */
  function fromKg(kg) {
    if (kg === null || kg === undefined || kg === '') return null;
    const n = Number(kg);
    if (!Number.isFinite(n)) return null;
    if (units() === 'lb') return Math.round((n * LB_PER_KG) / 0.5) * 0.5;
    return Math.round(n * 10) / 10;
  }
  /** "22.5 kg" or "50 lb". Pass { unit: false } for the number only. Empty string for empty input. */
  function fmtW(kg, opts) {
    const v = fromKg(kg);
    if (v === null) return '';
    const s = trimNum(v);
    return opts && opts.unit === false ? s : `${s} ${units()}`;
  }
  /** A value typed in the display unit, converted to kg (3 decimals so it shows back the same). null when invalid. */
  function toKg(v) {
    if (v === null || v === undefined) return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    const kg = units() === 'lb' ? n / LB_PER_KG : n;
    return Math.round(kg * 1000) / 1000;
  }

  /** Height for display: "178 cm", or "5 ft 10 in" when weights show in lb. Empty string when unknown. */
  function fmtHeight(cm, unitsOverride) {
    const n = numIn(cm, 0, 400, 1);
    if (n === null || n <= 0) return '';
    if ((unitsOverride || units()) === 'lb') {
      const ft = feetInches(n);
      return `${ft.ft} ft ${ft.in} in`;
    }
    return `${trimNum(n)} cm`;
  }
  function feetInches(cm) {
    let totalIn = Math.round(cm / CM_PER_IN);
    const ft = Math.floor(totalIn / 12);
    return { ft, in: totalIn - ft * 12 };
  }
  /** Height typed as cm (number or text) or { ft, in }, as cm with 1 decimal in 120..230. null when invalid. */
  function toCm(input) {
    if (input && typeof input === 'object') {
      const ft = Number(String(input.ft == null ? '' : input.ft).replace(',', '.'));
      const inch = input.in === undefined || input.in === null || input.in === '' ? 0 : Number(String(input.in).replace(',', '.'));
      if (!Number.isFinite(ft) || !Number.isFinite(inch) || ft < 0 || inch < 0 || (ft === 0 && inch === 0)) return null;
      const cm = (ft * 12 + inch) * CM_PER_IN;
      if (cm < 120 || cm > 230) return null;
      return Math.round(cm * 10) / 10;
    }
    if (input === null || input === undefined || input === '') return null;
    const n = typeof input === 'number' ? input : parseFloat(String(input).replace(',', '.'));
    if (!Number.isFinite(n) || n < 120 || n > 230) return null;
    return Math.round(n * 10) / 10;
  }

  // ---------------- templates and recommendation ----------------
  function templates() {
    const T = window.FP_TEMPLATES;
    if (!Array.isArray(T) || !T.length) return FALLBACK_TEMPLATES;
    return T.filter((t) => t && t.id);
  }
  function templateInfo(id) {
    return templates().find((t) => t.id === id) || FALLBACK_TEMPLATES.find((t) => t.id === id) || null;
  }

  // What each ready-made plan needs. any = works in every place with nothing; walk = room to walk or a treadmill.
  const PLAN_FIT = {
    back_friendly_6: { needs: 'gym', styles: ['weights'] },
    full_body_3: { needs: 'gym', styles: ['weights'] },
    upper_lower_4: { needs: 'gym', styles: ['weights'] },
    gym_calisthenics_4: { needs: 'gym', styles: ['weights', 'calisthenics'] },
    db_home_3: { needs: 'dumbbells', styles: ['weights'] },
    home_chest_core_4: { needs: 'dumbbells', styles: ['weights', 'calisthenics'] },
    calisthenics_3: { needs: 'any', styles: ['calisthenics'] },
    cardio_3: { needs: 'walk', styles: ['cardio'] },
    cardio_home_3: { needs: 'any', styles: ['cardio'] },
    mobility_3: { needs: 'any', styles: ['mobility'] },
  };
  const fitOf = (t) => PLAN_FIT[t.id] || { needs: t.equipment === 'gym' ? 'gym' : t.equipment === 'dumbbells' ? 'dumbbells' : 'any', styles: ['weights'] };
  const WALK_NEEDS = 'Outdoors or treadmill';
  // '' when the person has what the plan needs, else what is missing
  function missingFor(p, t) {
    const need = fitOf(t).needs, gym = p.places.indexOf('gym') >= 0;
    if (need === 'gym' && !gym) return 'Needs a gym';
    if (need === 'dumbbells' && !gym && p.kit.indexOf('dumbbells') < 0) return 'Needs dumbbells';
    if (need === 'walk' && !gym && p.places.indexOf('outdoors') < 0 && p.kit.indexOf('treadmill') < 0) return WALK_NEEDS;
    return '';
  }

  /** Bare template id (no "tpl:" prefix) that suits a profile best. */
  function recommend(profile) {
    const p = sanitize(profile || get());
    const style = (k) => p.styles.indexOf(k) >= 0;
    const gym = p.places.indexOf('gym') >= 0, dumbbells = p.kit.indexOf('dumbbells') >= 0;
    const calm = ['mobility', 'posture', 'stress'].indexOf(p.goals[0]) >= 0;
    // no road, gym or treadmill: the cardio plan that is done on the spot
    const indoors = !gym && p.places.indexOf('outdoors') < 0 && p.kit.indexOf('treadmill') < 0;
    const want = [];
    if (!style('weights') && !style('calisthenics')) {
      const cardio = indoors ? ['cardio_home_3', 'cardio_3'] : ['cardio_3'];
      if (style('cardio') && !(style('mobility') && calm)) want.push(...cardio);
      if (style('mobility')) want.push('mobility_3');
      want.push(...cardio);
    } else if (gym && style('weights')) {
      if (p.limits.back) want.push('back_friendly_6');
      if (style('calisthenics')) want.push('gym_calisthenics_4');
      if (p.level === 'new' && p.daysPerWeek === 6) want.push('back_friendly_6');
      want.push(p.daysPerWeek >= 4 ? 'upper_lower_4' : 'full_body_3');
    } else if (!gym && style('weights') && dumbbells) {
      if (p.focus.indexOf('chest') >= 0 || p.focus.indexOf('core') >= 0) want.push('home_chest_core_4');
      want.push('db_home_3');
    } else want.push('calisthenics_3');
    // when a plan above is not in this version of the app
    want.push(gym ? (p.limits.back ? 'back_friendly_6' : p.daysPerWeek >= 4 ? 'upper_lower_4' : 'full_body_3') : 'db_home_3', 'back_friendly_6');
    const list = templates();
    const id = want.find((x) => list.some((t) => t.id === x));
    return id || (list[0] ? list[0].id : 'back_friendly_6');
  }

  /** The recommended plan when it can carry the word "Recommended": no more days than the person trains, and in a place they have. '' otherwise. */
  function recommendTag(profile) {
    const p = sanitize(profile || get()), id = recommend(p), t = templateInfo(id);
    return t && (t.daysPerWeek || 0) <= p.daysPerWeek && !missingFor(p, t) ? id : '';
  }

  /** Ready-made plans, best fit first; plans that need something the person does not have come last. */
  function rankedTemplates(p, rec) {
    const score = (t) => {
      if (t.id === rec) return -100;
      const f = fitOf(t);
      let n = Math.abs((t.daysPerWeek || 3) - p.daysPerWeek);
      n += f.styles.filter((k) => p.styles.indexOf(k) < 0).length * 4;
      return n + (missingFor(p, t) ? 50 : 0);
    };
    return templates().map((t, i) => ({ t, i, n: score(t) })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.t);
  }

  /** One plain line on why a template fits this profile. */
  function recommendWhy(profile, id) {
    const p = sanitize(profile || get());
    id = id || recommend(p);
    const t = templateInfo(id);
    const tDays = t && t.daysPerWeek;
    const alerts = p.limits.back ? ' Your lower-back alerts stay on.' : '';
    let why;
    if (id === 'back_friendly_6') {
      why = p.limits.back
        ? 'You asked us to protect your lower back, and this plan was built around exactly that.'
        : 'You are new and can train 6 days, so this plan spreads the work across the week with a gentle start.';
    } else if (id === 'db_home_3') {
      why = (p.kit.indexOf('dumbbells') >= 0 ? 'You have dumbbells, so this plan uses only dumbbells and floor work.' : 'This plan needs only dumbbells and floor space.') + alerts;
    } else if (id === 'home_chest_core_4') {
      why = 'Made for home with dumbbells, with extra chest and core work.' + alerts;
    } else if (id === 'calisthenics_3') {
      why = 'Your own body weight is enough for this plan, at home, outside or in a gym.' + alerts;
    } else if (id === 'gym_calisthenics_4') {
      why = 'You like weights and calisthenics, so this plan mixes both at the gym.' + alerts;
    } else if (id === 'cardio_3') {
      why = 'You want cardio, so every session is about your heart and lungs.';
    } else if (id === 'cardio_home_3') {
      why = 'You want cardio at home, so every session is done on the spot, with no machine.';
    } else if (id === 'mobility_3') {
      why = 'You want to move more freely, so every session is gentle mobility work.';
    } else if (id === 'upper_lower_4') {
      why = `You can train ${p.daysPerWeek} days a week, so splitting upper body and legs gives each one time to recover.`;
    } else if (id === 'full_body_3') {
      why = 'Three full-body sessions a week work every muscle often enough for steady progress.';
    } else {
      why = 'This plan is the closest match to your answers.';
    }
    if (tDays && p.daysPerWeek > tDays && id !== 'back_friendly_6') why += ' Use your spare days for a walk or rest.';
    return why;
  }

  // ---- answers in plain words ----
  const labelIn = (list, k) => { const x = list.find((y) => y[0] === k); return x ? x[1] : k; };
  const joinAnd = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const lower1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const PLACE_AT = { home: 'at home', gym: 'at the gym', outdoors: 'outdoors' };
  /** "Build muscle and lose fat, at home and at the gym." */
  function madeFor(p) {
    const own = p.goalNote && p.goals.length === 1 && p.goals[0] === 'general';
    // a chosen skill is named: "Learn pull-ups"
    const word = (k) => (k === 'skill' && p.skills.length ? `Learn ${joinAnd(p.skills.map((x) => labelIn(SKILLS, x).toLowerCase()))}` : labelIn(GOALS, k));
    const goals = own ? p.goalNote.replace(/[.!?]+$/, '') : joinAnd(p.goals.map((k, i) => (i ? lower1(word(k)) : word(k))));
    return `${goals}, ${joinAnd(p.places.map((k) => PLACE_AT[k]))}.`;
  }
  const equipLabel = (e) => (e === 'dumbbells' ? 'Dumbbells' : e === 'gym' ? 'Full gym' : 'No kit needed');
  const templateNeeds = (t) => { const n = fitOf(t).needs; return n === 'any' ? 'No kit needed' : n === 'walk' ? WALK_NEEDS : equipLabel(n); };

  function planChips(t) {
    if (!t) return '';
    return `<div class="row wrap" style="gap:4px;margin-top:6px">${t.daysPerWeek ? `<span class="chip">${t.daysPerWeek} days a week</span>` : ''}<span class="chip">${esc(templateNeeds(t).toLowerCase())}</span>${t.backFriendly ? '<span class="chip good">back-friendly</span>' : ''}</div>`;
  }

  // ---------------- modal (uses FPApp.modal when integration provides it) ----------------
  function openModal(html, onMount) {
    const A = app();
    if (A && typeof A.modal === 'function') return A.modal(html, onMount);
    const m = document.getElementById('modal');
    if (!m) return;
    m.innerHTML = `<div class="box fade-in">${html}</div>`;
    m.hidden = false;
    m.onclick = (e) => { if (e.target === m && !m.dataset.sticky) closeModal(); };
    if (onMount) onMount(m);
  }
  function closeModal() {
    const A = app();
    if (A && typeof A.closeModal === 'function') return A.closeModal();
    const m = document.getElementById('modal');
    if (!m) return;
    m.hidden = true; m.innerHTML = ''; delete m.dataset.sticky;
  }

  // ---------------- onboarding: welcome, quiz, plan ready, home screen sheet ----------------
  // Round 2 look (Claude Design, owner approved): one question per screen, big tappable cards with line
  // icons, progress dots, one Continue pill. Styles live in onboard.css (.fpo-*). Only new users see any
  // of this: app.js calls onboardingQuiz() only while S.onboarded is not true.
  const DISCLAIMER = 'FormPilot is a training guide, not medical advice. If you have an injury or a health condition, check with a doctor or physiotherapist before you start. Stop and get help if you feel sharp pain, numbness or tingling.';

  // line icons (24 x 24, stroke currentColor), from the design's icon set
  const ICON = {
    back: '<path d="m15 18-6-6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    pulse: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    muscle: '<path d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1"/><path d="M15 14a5 5 0 0 0-7.584 2"/><path d="M9.964 6.825C8.019 7.977 9.5 13 8 15"/>',
    bars1: '<path d="M12 20v-8M18 20V6" opacity="0.35"/><path d="M6 20v-4"/>',
    bars2: '<path d="M18 20V6" opacity="0.35"/><path d="M6 20v-4M12 20v-8"/>',
    bars3: '<path d="M6 20v-4M12 20v-8M18 20V6"/>',
    gym: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    calCheck: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    play: '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4z"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    plusSq: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12h8M12 8v8"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    stretch: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    stand: '<circle cx="12" cy="4.5" r="2.5"/><path d="M12 7v8M7 10h10M12 15l-3 7M12 15l3 7"/>',
    hang: '<path d="M3 3h18M7 3v5l5 3 5-3V3M12 11v5M12 16l-3 6M12 16l3 6"/><circle cx="12" cy="6.5" r="1.6"/>',
    wind: '<path d="M12.8 19.6A2 2 0 1 0 14 16H2M17.5 8a2.5 2.5 0 1 1 2 4H2M9.8 4.4A2 2 0 1 1 11 8H2"/>',
    tree: '<path d="M12 22V11M12 16l3-2.5M8.5 17.5h7a4.5 4.5 0 0 0 1.4-8.8 5 5 0 0 0-9.8 0 4.5 4.5 0 0 0 1.4 8.8z"/>',
    pencil: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    body: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  };
  const svg = (name, size, sw) => `<svg width="${size || 24}" height="${size || 24}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw || 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[name]}</svg>`;
  // the Flight F mark (round 2 logo); the gradient is the same in both themes
  const MARK = '<svg class="fpo-mark" width="27" height="27" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="fpo-mk" gradientUnits="userSpaceOnUse" x1="14" y1="56" x2="52" y2="8"><stop offset="0" stop-color="#17B4CC"/><stop offset="1" stop-color="#2DD4BF"/></linearGradient></defs><path d="M21 55V31C21 19.5 29 12 41 12h8" fill="none" stroke="url(#fpo-mk)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 35h13" fill="none" stroke="url(#fpo-mk)" stroke-width="9" stroke-linecap="round"/><circle cx="46" cy="35" r="5.2" fill="url(#fpo-mk)"/></svg>';
  // the thin squat motion path with joint dots (V2 welcome); colours come from onboard.css per theme
  const MOTION = `<svg class="fpo-motion" viewBox="0 0 240 230" aria-hidden="true" focusable="false">
    <defs><linearGradient id="fpo-mg" gradientUnits="userSpaceOnUse" x1="100" y1="200" x2="160" y2="30"><stop offset="0" class="fpo-g0"/><stop offset="1" class="fpo-g1"/></linearGradient>
    <radialGradient id="fpo-glow"><stop offset="0" class="fpo-gl0"/><stop offset="1" class="fpo-gl1"/></radialGradient></defs>
    <circle class="fpo-ring" cx="120" cy="115" r="104"/><circle class="fpo-ring" cx="120" cy="115" r="72"/>
    <path class="fpo-ring" d="M120 11v208M16 115h208" stroke-dasharray="2 6"/>
    <path class="fpo-shadow" d="M96 40C116 62 128 92 124 118S108 168 100 190"/>
    <path d="M96 40C116 62 128 92 124 118S108 168 100 190" fill="none" stroke="url(#fpo-mg)" stroke-width="3" stroke-linecap="round"/>
    <path class="fpo-arc" d="M124 118A40 40 0 0 1 160 96" stroke-dasharray="1 5"/>
    ${[[96, 40], [112, 78], [124, 118], [118, 158], [100, 190]].map(([x, y]) => `<circle class="fpo-joint" cx="${x}" cy="${y}" r="5"/>`).join('')}
    <circle cx="124" cy="118" r="22" fill="url(#fpo-glow)"/><circle class="fpo-hip" cx="124" cy="118" r="7"/>
    <text class="fpo-deg" x="166" y="94">85°</text></svg>`;

  // quiz content (labels are short on purpose: the full descriptions live in Profile)
  const GOAL_ICON = { muscle: 'muscle', strength: 'dumbbell', fat_loss: 'flame', stamina: 'pulse', skill: 'target', mobility: 'stretch', posture: 'stand', energy: 'bolt', stress: 'wind', habit: 'calCheck', general: 'heart' };
  const STYLE_ICON = { weights: 'dumbbell', calisthenics: 'hang', cardio: 'pulse', mobility: 'stretch' };
  const PLACE_ICON = { home: 'home', gym: 'gym', outdoors: 'tree' };
  const Q_LEVELS = [['new', 'New to it', 'bars1'], ['returning', 'Coming back', 'bars2'], ['some', 'Some experience', 'bars3']];
  const Q_LIMITS = [['back', 'Lower back'], ['neck', 'Neck'], ['shoulders', 'Shoulders'], ['wrists', 'Wrists'], ['knees', 'Knees']];
  // the order on screen (what people ask for most comes first); the stored order is FOCUS_ORDER
  const Q_FOCUS = ['chest', 'core', 'arms', 'back', 'shoulders', 'glutes', 'legs'];
  const QUESTIONS = 7; // goals, styles, places, focus, experience, days, protect
  const READY = QUESTIONS + 1;
  const HOME_SHEET_KEY = 'formpilot.homeSheet';
  const SETUP_KEY = 'formpilot.setup'; // the answers so far, for this browser tab only: a reload carries on where it was

  // kg unless this looks like a US phone (lb), so the first weights show in a familiar unit. Changeable in Profile.
  function guessUnits() {
    try {
      const n = window.navigator || {};
      const lang = String((n.languages && n.languages[0]) || n.language || '');
      if (/-(LR|MM)$/i.test(lang)) return 'lb';
      if (!/-US$/i.test(lang)) return 'kg';
      const tz = (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
      return /^(America\/|US\/|Pacific\/Honolulu)/.test(tz) ? 'lb' : 'kg';
    } catch (e) { return 'kg'; }
  }
  function isSafari() {
    const ua = String((window.navigator || {}).userAgent || '');
    return /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|YaBrowser/.test(ua);
  }
  /** The Android app: the public introduction shows web prices, so it is not linked there. */
  function inPlayApp() { try { return !!(window.FPPlay && window.FPPlay.isTwa()); } catch (e) { return false; } }
  function staticEd() {
    try { const c = window.FP_CONFIG; return !!(c && typeof c.staticEdition === 'function' && c.staticEdition() === true); } catch (e) { return false; }
  }
  function accountMod() { return window.FPAccount || null; }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  // sets and reps as week 1 shows them (2 sets in weeks 1 and 2), for the "plan is ready" preview
  function doseText(ex, it) {
    if (!ex) return '';
    if (ex.type === 'cardio') return `${(it && it.minutes) || ex.minutes || 10} min`;
    const base = (it && it.sets) || ex.sets || 3;
    const n = ex.fixedSets ? base : Math.min(2, base);
    if (ex.amrap) return `${n} set${n === 1 ? '' : 's'}, stop 2 reps early`;
    const r = it && Array.isArray(it.reps) && it.reps.length === 2 ? it.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12];
    const reps = r[0] === r[1] ? String(r[0]) : r.join('–');
    return `${n} × ${reps}${ex.type === 'time' ? ' s' : ''}${ex.type === 'perSide' || ex.sides === true ? ' each side' : ''}`;
  }
  /** The first training day of a week ({ 0..6: Day }): today's when today is a training day and fromToday is set,
   * else the first one from Monday. { dow, day, items: [{ name, dose }] } or null. */
  function firstWorkout(days, fromToday) {
    const X = (window.FP && window.FP.exercises) || {};
    if (!days) return null;
    const today = new Date().getDay();
    for (const dow of (fromToday ? [today] : []).concat([1, 2, 3, 4, 5, 6, 0])) {
      const d = days[dow];
      if (!d || d.rest || !Array.isArray(d.items) || !d.items.length) continue;
      const items = d.items.filter((it) => it && X[it.ex]).map((it) => ({ name: X[it.ex].name, dose: doseText(X[it.ex], it) }));
      if (items.length) return { dow, day: d, items };
    }
    return null;
  }

  /** The focus areas that get more sets a week in this made plan than they would without being picked. */
  function focusServed(days, p) {
    const G = window.FPProgram;
    if (!p.focus.length || !G || typeof G.tagOf !== 'function') return [];
    const week = (d, g) => WEEK.reduce((a, k) => a + ((d[k] && d[k].items) || []).reduce((t, it) => { const tag = G.tagOf(it.ex); return t + (tag && tag.g === g ? it.sets || 0 : 0); }, 0), 0);
    try {
      const plain = G.generate(Object.assign({}, p, { focus: [] }), { variant: 0, week: 1 }).days;
      return p.focus.filter((g) => week(days, g) > week(plain, g));
    } catch (e) { return []; }
  }
  /** "about 45 min" or "25 to 40 min", from the days of the plan itself. { text, longest } */
  function planMinutes(days) {
    const m = WEEK.map((k) => days[k]).filter((d) => d && !d.rest && d.mins > 0).map((d) => d.mins);
    if (!m.length) return { text: '', longest: 0 };
    const lo = Math.min(...m), hi = Math.max(...m);
    return { text: hi - lo < 5 ? `about ${hi} min` : `${lo} to ${hi} min`, longest: hi };
  }
  // focus areas need strength work: people who only want cardio or stretching are not asked
  const asksFocus = (p) => !p.styles.length || p.styles.indexOf('weights') >= 0 || p.styles.indexOf('calisthenics') >= 0;

  // home and outdoors ask what kit there is; a gym has everything
  // outdoors without home: nothing has to be picked, and a treadmill, rower or bench is not offered
  const atHome = (p) => p.places.indexOf('home') >= 0;
  const kitChoices = (p) => KIT.filter(([k]) => atHome(p) || p.kit.indexOf(k) >= 0 || ['treadmill', 'rower', 'bench'].indexOf(k) < 0);
  const needsKit = (p) => p.places.indexOf('home') >= 0 || p.places.indexOf('outdoors') >= 0;

  let lastOnDone = null;
  let returnWatch = null;

  /**
   * First run for new users, full screen inside #modal: welcome, seven one-question screens, then "Your plan is
   * ready". The plan is made from the answers (FPProgram.generate, stored with FPPlans.saveSetup); a ready-made
   * plan is used when that is not possible or when the person picks one. On "Start training" it sets S.profile, S.plans.active, S.plans.firstChoice, S.startDate,
   * S.onboarded and S.grandfathered (false), saves, closes the modal and calls onDone({ profile, planId,
   * startDate }) from inside that tap (so audio can be unlocked there). Without onDone it calls FPApp.route().
   * On iPhone Safari (not the home-screen app) a small "Keep FormPilot handy" sheet follows, once.
   * Returns false if the app state is not available.
   */
  function onboardingQuiz(onDone) {
    const S0 = state();
    if (!S0) return false;
    if (typeof onDone === 'function') lastOnDone = onDone;
    const known = !!S0.profile; // answers from before: show them; a new person starts with nothing picked
    const draft = sanitize(S0.profile || Object.assign({}, DEFAULT_PROFILE, { units: guessUnits() }));
    const OPEN = ['goals', 'styles', 'places', 'kit']; // may be empty while the questions are being answered
    if (!known) OPEN.forEach((k) => { draft[k] = []; });
    const q = {
      step: 0, // 0 welcome, 1..7 questions, 8 plan ready
      other: !!(draft.goalNote || draft.goalDate), // "Something else" is open
      kitPicked: known, // "Nothing" was tapped, or some kit
      limitsPicked: known,
      plan: null, // null = the plan made from the answers (or the recommendation when that fails)
      start: 'this',
      sheet: null, // 'info' (not medical advice), 'back' (I already use FormPilot), 'plans' (change plan), 'start' (week 1)
      code: false, // move code field open in the "back" sheet
    };
    const saved = (() => { try { const o = JSON.parse(window.sessionStorage.getItem(SETUP_KEY) || 'null'); return o && typeof o === 'object' && o.draft && typeof o.draft === 'object' && o.q && typeof o.q === 'object' ? o : null; } catch (e) { return null; } })();
    if (saved) {
      Object.assign(draft, sanitize(saved.draft));
      OPEN.forEach((k) => { if (Array.isArray(saved.draft[k]) && !saved.draft[k].length) draft[k] = []; });
      ['other', 'kitPicked', 'limitsPicked'].forEach((k) => { q[k] = saved.q[k] === true; });
      if (['this', 'next', 'last'].indexOf(saved.q.start) >= 0) q.start = saved.q.start;
      if (typeof saved.q.plan === 'string' && templateInfo(saved.q.plan)) q.plan = saved.q.plan;
    }
    const keepSetup = () => { try { window.sessionStorage.setItem(SETUP_KEY, JSON.stringify({ draft, q: { step: q.step, other: q.other, kitPicked: q.kitPicked, limitsPicked: q.limitsPicked, start: q.start, plan: q.plan } })); } catch (e) { /* private mode: only the reload is lost */ } };
    const forgetSetup = () => { try { window.sessionStorage.removeItem(SETUP_KEY); } catch (e) { /* ignore */ } };
    // the answers as a real profile; what is still empty falls back to something safe
    const answers = () => sanitize(Object.assign({}, draft, asksFocus(draft) ? {} : { focus: [] }, draft.goals.length ? {} : { goal: 'general' }, draft.places.length ? {} : { equipment: 'home' }));
    const mon = mondayOf(todayKey());
    const STARTS = [
      ['this', 'This week', mon],
      ['next', 'Next Monday', addDays(mon, 7)],
      ['last', 'Last week', addDays(mon, -7)],
    ];
    let made = { sig: '', result: null };
    // the plan made from the answers, or null (module missing, an error, or no training day in it)
    function madePlan() {
      const p = answers(), sig = JSON.stringify(p);
      if (made.sig === sig) return made.result;
      let r = null;
      try {
        const G = window.FPProgram, P = window.FPPlans;
        if (G && typeof G.generate === 'function' && P && typeof P.saveSetup === 'function') r = G.generate(p, { variant: 0, week: 1 });
        if (!r || !r.days || !firstWorkout(r.days)) r = null;
      } catch (e) { r = null; if (window.console) console.error('FPProfile: could not make a plan from the answers', e); }
      made = { sig, result: r };
      return r;
    }
    // { made: true, name, days, why } or { id, name, days, tpl }
    function chosenPlan() {
      const r = q.plan ? null : madePlan();
      if (r) {
        const p = answers(), min = planMinutes(r.days);
        if (!made.extra) made.extra = focusServed(r.days, p);
        // something the plan cannot do with these answers is said out loud, not only under "Why this plan"
        const warn = r.warnings || [], loud = warn.filter((w) => /\bneeds?\b/i.test(w)).slice(0, 2);
        const short = min.longest && min.longest <= p.minutes - 10 && !(r.why || []).some((w) => /shorter than/i.test(w)) ? [`Shorter than your ${p.minutes} minutes on purpose${p.level === 'new' ? ': easier to keep up while you are new' : ', so you can recover and come back for the next one'}.`] : [];
        return { made: true, name: r.name || 'My plan', days: r.days, extra: made.extra, mins: min.text || `about ${p.minutes} min`, loud, why: (r.why || []).concat(short, warn.filter((w) => loud.indexOf(w) < 0)) };
      }
      const id = q.plan || recommend(answers()), t = templateInfo(id);
      return { id, name: t ? t.name : id, days: t && t.days, tpl: t };
    }
    // a ready-made plan can have more days or longer sessions than the answers: say why in one short line
    const fitLine = (t, fw) => {
      if (!t) return '';
      const more = t.daysPerWeek && draft.daysPerWeek && t.daysPerWeek > draft.daysPerWeek;
      const fewer = t.daysPerWeek && draft.daysPerWeek && t.daysPerWeek < draft.daysPerWeek;
      const longer = fw && fw.day.mins && draft.minutes && fw.day.mins > draft.minutes + 5;
      if (!more && !fewer && !longer) return '';
      const why = t.backFriendly && draft.limits.back ? 'Built around your back.' : 'The closest match to your answers.';
      const how = more ? `Train the ${draft.daysPerWeek} days you can.` : fewer ? 'Walk or rest on spare days.' : 'Cut it short on busy days.';
      return `<div class="fpo-fit">${esc(why + ' ' + how)}</div>`;
    };
    let box = null;

    // ---- pieces ----
    const tick = (on, square) => (on
      ? `<span class="fpo-tick on" aria-hidden="true">${svg('check', 15, 3)}</span>`
      : `<span class="fpo-tick${square ? ' sq' : ''}" aria-hidden="true"></span>`);
    // aria-pressed: any number of these can be on
    const multi = (k, v, label, icon, on, cls, sub) => `<button type="button" class="fpo-card ${cls || ''}${on ? ' on' : ''}" aria-pressed="${!!on}" data-q="pick" data-k="${k}" data-v="${esc(v)}">${icon ? `<span class="fpo-ic">${svg(icon)}</span>` : ''}<span class="fpo-lb">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tick(on, true)}</button>`;
    const chip = (k, v, label, on) => `<button type="button" class="fpo-chip${on ? ' on' : ''}" aria-pressed="${!!on}" data-q="pick" data-k="${k}" data-v="${esc(v)}">${esc(label)}</button>`;
    const chips = (label, id, list) => `<div class="fpo-label" id="${id}">${esc(label)}</div><div class="fpo-chips" role="group" aria-labelledby="${id}">${list}</div>`;
    const card = (k, v, label, icon, on, cls) => `<button type="button" class="fpo-card ${cls || ''}${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-q="pick" data-k="${k}" data-v="${esc(v)}">${icon ? `<span class="fpo-ic">${svg(icon)}</span>` : ''}<span class="fpo-lb">${esc(label)}</span>${tick(on)}</button>`;
    const asked = () => Array.from({ length: QUESTIONS }, (_, i) => i + 1).filter((n) => n !== 4 || asksFocus(draft));
    const dots = () => { const l = asked(), at = l.indexOf(q.step); return `<div class="fpo-dots" role="img" aria-label="Step ${at + 1} of ${l.length}">${l.map((_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</div>`; };
    const top = (withDots) => `<div class="fpo-top"><button type="button" class="fpo-back" data-q="back" aria-label="Back">${svg('back', 26, 2)}</button>${withDots ? dots() : ''}<span class="fpo-sp" aria-hidden="true"></span></div>`;
    const head = (title, sub) => `<h1 class="fpo-h" id="fpq-title" tabindex="-1">${esc(title)}</h1>${sub ? `<p class="fpo-sub">${esc(sub)}</p>` : ''}`;
    const cta = (label, ok) => `<div class="fpo-foot"><button type="button" class="fpo-cta" data-q="next"${ok === false ? ' disabled' : ''}>${esc(label)}</button></div>`;
    const question = (title, sub, body, ok, cls) => `<div class="fpo-screen fpo-quiz ${cls || ''}">${top(true)}${head(title, sub)}<div class="fpo-body">${body}</div>${cta('Continue', ok)}</div>`;

    function welcome() {
      return `<div class="fpo-screen fpo-welcome">
        <div class="fpo-brand">${MARK}<span><b>form<i>pilot</i></b><small>by MetaSys</small></span></div>
        <div class="fpo-art">${MOTION}</div>
        <h1 class="fpo-hero" id="fpq-title" tabindex="-1">Train safely.<br><span>Get stronger.</span></h1>
        <p class="fpo-lead">Your trainer at home, outdoors or the gym.</p>
        <ul class="fpo-points">
          <li>${svg('calCheck', 20)}<span>Today's workout, ready</span></li>
          <li>${svg('play', 20)}<span>A demo for every move</span></li>
          <li>${svg('shield', 20)}<span>A pain button in every workout</span></li>
        </ul>
        <button type="button" class="fpo-cta" data-q="next">Get started</button>
        <button type="button" class="fpo-link" data-q="sheet" data-v="back">I already use FormPilot</button>
        <div class="fpo-quiets">${inPlayApp() ? '' : '<a class="fpo-quiet" href="welcome.html">See how it works</a>'}<button type="button" class="fpo-quiet" data-q="sheet" data-v="info">Not medical advice</button></div>
      </div>`;
    }

    const screens = {
      1: () => {
        const on = (k) => draft.goals.indexOf(k) >= 0;
        // the skills open right under the row that holds "Learn a skill"
        const at = GOALS.findIndex((g) => g[0] === 'skill') + 1;
        const cards = GOALS.map(([k, label]) => multi('goals', k, label, GOAL_ICON[k], on(k), 'mid'));
        if (on('skill')) cards.splice(at + (at % 2), 0, `<div class="fpo-wide" data-reveal="skills">${chips('Which skill?', 'fpo-skills', SKILLS.map(([k, label]) => chip('skills', k, label, draft.skills.indexOf(k) >= 0)).join(''))}</div>`);
        cards.push(multi('other', 'other', 'Something else', 'pencil', q.other, 'mid'));
        if (q.other) {
          cards.push(`<div class="fpo-wide fpo-own" data-reveal="other"><label class="fpo-label" for="fpo-note">In your own words</label>
            <input type="text" id="fpo-note" maxlength="${GOAL_NOTE_MAX}" autocomplete="off" enterkeyhint="done" placeholder="Play football with my kids" value="${esc(draft.goalNote)}">
            <label class="fpo-label" for="fpo-date">By when (optional)</label>
            <input type="date" id="fpo-date" value="${esc(draft.goalDate || '')}"></div>`);
        }
        return question('What do you want?', 'Pick up to 3.', `<div class="fpo-grid" role="group" aria-labelledby="fpq-title">${cards.join('')}</div>`, valid());
      },
      2: () => question('How do you like to train?', 'Pick any.', `<div class="fpo-list" role="group" aria-labelledby="fpq-title">${STYLES.map(([k, label, sub]) =>
        multi('styles', k, label, STYLE_ICON[k], draft.styles.indexOf(k) >= 0, 'row', sub)).join('')}</div>`, valid()),
      3: () => question('Where will you train?', 'Pick any.', `<div class="fpo-list" role="group" aria-labelledby="fpq-title">${PLACES.map(([k, label]) =>
        multi('places', k, label, PLACE_ICON[k], draft.places.indexOf(k) >= 0, 'row slim')).join('')}</div>${needsKit(draft) ? `<div data-reveal="kit">${
        chips(atHome(draft) ? 'What do you have? Pick at least one' : 'What do you have? (optional)', 'fpo-kit', kitChoices(draft).map(([k, label]) => chip('kit', k, label, draft.kit.indexOf(k) >= 0)).join('') + chip('kit', 'none', 'Nothing', q.kitPicked && !draft.kit.length))}</div>` : ''}`, valid()),
      4: () => question('Focus on anything?', 'Pick up to 3.', `<div class="fpo-grid" role="group" aria-labelledby="fpq-title">${multi('focus', 'all', 'Whole body', '', !draft.focus.length, 'chip')}${Q_FOCUS.map((k) =>
        multi('focus', k, labelIn(FOCUS, k), '', draft.focus.indexOf(k) >= 0, 'chip')).join('')}</div>`),
      5: () => question('How experienced are you?', '', `<div class="fpo-list" role="radiogroup" aria-labelledby="fpq-title">${Q_LEVELS.map(([v, label, icon]) =>
        card('level', v, label, icon, draft.level === v, 'row')).join('')}</div>`),
      6: () => {
        const p = answers();
        const day = (field, list) => (d) => `<button type="button" class="fpo-day${list.indexOf(d) >= 0 ? ' on' : ''}" aria-pressed="${list.indexOf(d) >= 0}" aria-label="${DAY_FULL[d]}" data-q="pick" data-k="${field}" data-v="${d}">${DAY_SHORT[d]}</button>`;
        return question('Which days can you train?', '', `<div class="fpo-days" role="group" aria-labelledby="fpq-title">${WEEK.map(day('trainDays', p.trainDays)).join('')}</div>
          ${mixedPlaces(p.places) ? `<div class="fpo-label" id="fpo-gymd">Which are gym days?</div><div class="fpo-days" role="group" aria-labelledby="fpo-gymd">${p.trainDays.map(day('gymDays', p.gymDays)).join('')}</div>` : ''}
          <div class="fpo-label" id="fpo-mins">Minutes each time</div>
          <div class="fpo-nums sm five" role="radiogroup" aria-labelledby="fpo-mins">${MINUTES.map((v) =>
            `<button type="button" class="fpo-num${draft.minutes === v ? ' on' : ''}" role="radio" aria-checked="${draft.minutes === v}" aria-label="${v} minutes" data-q="pick" data-k="minutes" data-v="${v}">${v}</button>`).join('')}</div>`);
      },
      7: () => {
        const none = q.limitsPicked && !LIMIT_KEYS.some((k) => draft.limits[k]);
        const lim = (k, label, on) => `<button type="button" class="fpo-card chip${on ? ' on' : ''}" aria-pressed="${on}" data-q="limit" data-v="${k}"><span class="fpo-lb">${esc(label)}</span>${tick(on, true)}</button>`;
        return question('Anything to protect?', 'Pick all that apply.', `<div class="fpo-grid" role="group" aria-labelledby="fpq-title">${Q_LIMITS.map(([k, label]) => lim(k, label, draft.limits[k])).join('')}${lim('none', 'None of these', none)}</div>`, valid());
      },
      8: () => {
        const p = answers(), plan = chosenPlan(), fw = firstWorkout(plan.days, q.start !== 'next');
        const care = Q_LIMITS.filter(([k]) => p.limits[k]).map(([, label]) => label.toLowerCase());
        const st = STARTS.find((x) => x[0] === q.start) || STARTS[0];
        const nDays = plan.made ? WEEK.filter((d) => plan.days[d] && !plan.days[d].rest).length : plan.tpl && plan.tpl.daysPerWeek;
        const meta = [nDays ? `${nDays} days a week` : '', plan.tpl ? templateNeeds(plan.tpl) : plan.mins || '', plan.tpl && plan.tpl.backFriendly ? 'Back-friendly' : ''].filter(Boolean).join(' · ');
        const extra = plan.made ? [plan.extra.length ? `Extra ${joinAnd(plan.extra.reduce((l, k) => l.concat(k === 'core' ? ['belly', 'core'] : [labelIn(FOCUS, k).toLowerCase()]), []))}.` : '', care.length ? `Careful with your ${joinAnd(care)}.` : ''].filter(Boolean).join(' ') : '';
        return `<div class="fpo-screen fpo-ready">${top(false)}${head('Your plan is ready', '')}
          <div class="fpo-plan">
            <div class="fpo-rowh"><span class="fpo-label">Your plan</span><button type="button" class="fpo-mini" data-q="sheet" data-v="plans" aria-label="Change plan">Change</button></div>
            <div class="fpo-pname">${esc(plan.name)}</div>
            ${plan.made ? `<div class="fpo-for">${esc(madeFor(p))}${extra ? ' ' + esc(extra) : ''}</div>` : ''}${meta ? `<div class="fpo-pmeta">${esc(meta)}</div>` : ''}
            ${plan.made ? plan.loud.map((w) => `<div class="fpo-fit">${esc(w)}</div>`).join('') : fitLine(plan.tpl, fw)}
            ${plan.made && plan.why.length ? `<details class="fpo-why"><summary>Why this plan</summary><ul>${plan.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
          </div>
          <div class="fpo-rowh fpo-start"><span><span class="fpo-label">Week 1</span> <b>${esc(st[1])}</b> <small>${esc(niceDate(st[2]))}</small></span><button type="button" class="fpo-mini" data-q="sheet" data-v="start" aria-label="Change when week 1 starts">Change</button></div>
          ${fw ? `<div class="fpo-first">
            <div class="fpo-rowh"><span class="fpo-label">First workout</span><span class="fpo-count">${fw.items.length} ${fw.items.length === 1 ? 'exercise' : 'exercises'}${fw.day.mins ? ` · ${fw.day.mins} min` : ''}</span></div>
            <ol class="fpo-exlist">${fw.items.slice(0, 3).map((x, i) => `<li><span class="n">${pad(i + 1)}</span><span class="nm">${esc(x.name)}</span><span class="ds">${esc(x.dose)}</span></li>`).join('')}</ol></div>` : ''}
          ${cta('Start training')}</div>`;
      },
    };

    function sheetHtml() {
      if (!q.sheet) return '';
      let inner = '';
      if (q.sheet === 'info') {
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">Not medical advice</h2><p class="fpo-sheet-p">${esc(DISCLAIMER)}</p>
          <button type="button" class="fpo-cta" data-q="close">Got it</button>`;
      } else if (q.sheet === 'back') {
        const st = staticEd();
        const row = (act, icon, label, sub) => `<button type="button" class="fpo-srow" data-q="${act}"><span class="fpo-sic">${svg(icon)}</span><span class="fpo-lb">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">Welcome back</h2>
          <div class="fpo-srows">${row('restore', 'file', 'Restore a backup', 'The file from Export backup')}
          ${st ? '' : row('signin', 'user', 'Sign in', 'Pro and cloud backup')}
          ${st ? '' : q.code
            ? `<div class="fpo-code"><input type="text" id="fpo-code" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="128" placeholder="Move code" aria-label="Move code"><button type="button" class="fpo-mini solid" data-q="code-go">Bring over</button></div>`
            : row('code', 'key', 'Use a move code', 'From the old FormPilot address')}</div>
          <button type="button" class="fpo-link" data-q="close">Back</button>`;
      } else if (q.sheet === 'plans') {
        const p = answers(), r = madePlan(), rec = recommend(p), tag = recommendTag(p), cur = q.plan || (r ? 'made' : rec);
        const row = (v, name, meta) => `<button type="button" class="fpo-card row slim${v === cur ? ' on' : ''}" role="radio" aria-checked="${v === cur}" data-q="plan" data-v="${esc(v)}"><span class="fpo-lb">${esc(name)}<small>${esc(meta)}</small></span>${tick(v === cur)}</button>`;
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">Pick a plan</h2><p class="fpo-sheet-p">${esc(r ? 'Yours was made from your answers. These ready-made plans are the closest, best fit first.' : recommendWhy(p, rec))}</p>
          <div class="fpo-list" role="radiogroup" aria-labelledby="fpo-sheet-t">${r ? row('made', r.name || 'My plan', 'Made from your answers') : ''}${rankedTemplates(p, rec).map((t) =>
            row(t.id, t.name, [t.daysPerWeek ? `${t.daysPerWeek} days` : '', missingFor(p, t) || templateNeeds(t), t.id === tag ? 'Recommended' : ''].filter(Boolean).join(' · '))).join('')}</div>
          <p class="fpo-fine">Free includes one ready-made plan. You can build your own later in Plans.</p>
          <div class="fpo-sfoot"><button type="button" class="fpo-cta" data-q="close">Done</button></div>`;
      } else if (q.sheet === 'start') {
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">When does week 1 start?</h2>
          <div class="fpo-list fpo-starts" role="radiogroup" aria-labelledby="fpo-sheet-t">${STARTS.map(([v, label, k]) =>
            `<button type="button" class="fpo-card row slim${q.start === v ? ' on' : ''}" role="radio" aria-checked="${q.start === v}" data-q="pick" data-k="start" data-v="${v}"><span class="fpo-ic">${svg('cal')}</span><span class="fpo-lb">${esc(label)}<small>${esc(niceDate(k))}</small></span>${tick(q.start === v)}</button>`).join('')}</div>
          <div class="fpo-sfoot"><button type="button" class="fpo-cta" data-q="close">Done</button></div>`;
      }
      return `<div class="fpo-scrim" data-q="close"></div><div class="fpo-sheet" role="dialog" aria-modal="true" aria-labelledby="fpo-sheet-t"><div class="fpo-grab" aria-hidden="true"></div>${inner}</div>`;
    }

    function render() {
      if (!box || box.isConnected === false) return false;
      const body = q.step === 0 ? welcome() : screens[q.step]();
      keepSetup();
      box.innerHTML = `<div class="fpq fpo${q.sheet ? ' has-sheet' : ''}">${body}${sheetHtml()}</div>`;
      return true;
    }
    function focusSel(sel) {
      const h = box && box.querySelector(sel);
      if (h && typeof h.focus === 'function') { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }
    // The phone's Back button goes to the question before: one history entry for each step forward.
    const H = window.history;
    let depth = Number(H && H.state && H.state.fpq) || 0, ignore = 0;
    function track(forward) {
      if (!H || typeof H.pushState !== 'function') return;
      try {
        if (forward) { H.pushState({ fpq: depth + 1 }, ''); depth++; }
        else if (depth > 0) { depth--; ignore++; H.back(); }
      } catch (e) { /* no history: the Back arrow on screen still works */ }
    }
    function onPop(e) {
      if (!box) return;
      if (ignore > 0) { ignore--; return; }
      const to = Number(e && e.state && e.state.fpq) || 0, back = to < depth;
      depth = to;
      if (back && q.sheet) { sheet(null); track(true); return; }
      if (back) go(q.step - 1, true); else if (valid() && q.step < READY) go(q.step + 1, true);
    }
    function go(step, popped) {
      const was = q.step;
      q.step = Math.max(0, Math.min(READY, step));
      if (q.step === 4 && !asksFocus(draft)) q.step += q.step > was ? 1 : -1;
      q.sheet = null;
      if (!popped && q.step !== was) track(q.step > was);
      if (!render()) return;
      if (box && typeof box.scrollTo === 'function') box.scrollTo(0, 0);
      focusSel('#fpq-title');
    }
    function sheet(name) {
      q.sheet = name || null;
      if (!name) q.code = false;
      render();
      focusSel(name ? '#fpo-sheet-t' : '#fpq-title');
    }
    // each question that starts empty waits for an answer
    function valid() {
      if (q.step === 1) return draft.goals.length > 0 || (q.other && draft.goalNote.trim() !== '');
      if (q.step === 2) return draft.styles.length > 0;
      if (q.step === 3) return draft.places.length > 0 && (!atHome(draft) || q.kitPicked);
      if (q.step === 7) return q.limitsPicked;
      return true;
    }
    // after a tap: same screen, same scroll, focus back on the tapped button, anything that just opened in view
    function redraw(t, reveal) {
      const top0 = (box && box.scrollTop) || 0;
      if (!render()) return;
      if (box && top0) box.scrollTop = top0;
      const d = t && t.dataset;
      if (d && d.q) focusSel(`[data-q="${d.q}"]${d.k ? `[data-k="${d.k}"]` : ''}${d.v ? `[data-v="${d.v}"]` : ''}`);
      const el = reveal && box.querySelector(`[data-reveal="${reveal}"]`);
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    }
    function onPick(t) {
      const k = t.dataset.k, v = t.dataset.v;
      if (k === 'start') { q.start = v; return redraw(t); }
      if (k === 'other') {
        q.other = !q.other;
        if (!q.other) { draft.goalNote = ''; draft.goalDate = null; }
        redraw(t, q.other ? 'other' : '');
        if (q.other) focusSel('#fpo-note');
        return;
      }
      const full = answers(), hadKit = needsKit(draft);
      const src = k === 'gymDays' || k === 'trainDays' ? full : draft;
      const r = pickAnswer(src, k, v, true);
      if (r.error !== undefined) { if (r.error) toast(r.error); return; }
      Object.assign(draft, r.patch);
      if (k === 'kit') q.kitPicked = true;
      if (k === 'trainDays') draft.gymDays = answers().gymDays;
      q.plan = null; // answers can change the plan
      redraw(t, k === 'places' && needsKit(draft) && !hadKit ? 'kit' : k === 'goals' && v === 'skill' && draft.goals.indexOf('skill') >= 0 ? 'skills' : '');
    }
    // Back from the welcome screen can land on a screen that opens before the first run: step aside for it
    function onLeave() {
      if (!box || !opensBeforeSetup(window.location.hash)) return;
      depth = 0; // already on another page: nothing of the first run is left to step back over
      closeFlow();
      watchReturn();
    }
    function next() {
      if (!valid()) return;
      if (q.step < READY) go(q.step + 1);
      else finish();
    }

    function onClick(e) {
      const t = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-q]') : null;
      if (!t || t.disabled) return;
      const a = t.dataset.q, v = t.dataset.v;
      if (a === 'next') return next();
      if (a === 'back') return go(q.step - 1);
      if (a === 'sheet') return sheet(v);
      if (a === 'close') return sheet(null);
      if (a === 'pick') return onPick(t);
      if (a === 'limit') {
        if (v === 'none') LIMIT_KEYS.forEach((x) => { draft.limits[x] = false; });
        else draft.limits[v] = !draft.limits[v];
        q.limitsPicked = true;
        q.plan = null;
        return redraw(t);
      }
      if (a === 'plan') { q.plan = v === 'made' || (!madePlan() && v === recommend(answers())) ? null : v; return redraw(t); }
      if (a === 'restore') return restoreBackup();
      if (a === 'signin') return leave('#/account');
      if (a === 'code') { q.code = true; render(); return focusSel('#fpo-code'); }
      if (a === 'code-go') {
        const inp = box.querySelector('#fpo-code');
        const code = String((inp && inp.value) || '').trim().replace(/^.*#\/import\//, '');
        if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) { toast('Paste the whole move code'); return; }
        return leave('#/import/' + encodeURIComponent(code));
      }
    }
    function onKey(e) {
      if (e && e.key === 'Escape' && q.sheet) { e.preventDefault && e.preventDefault(); sheet(null); }
      if (e && e.key === 'Enter' && e.target && e.target.id === 'fpo-note') { e.preventDefault && e.preventDefault(); if (e.target.blur) e.target.blur(); }
      if (e && e.key === 'Enter' && e.target && e.target.id === 'fpo-code') { e.preventDefault && e.preventDefault(); onClick({ target: { closest: () => ({ dataset: { q: 'code-go' } }) } }); }
    }

    // the two "Something else" fields: kept as typed, the screen is not drawn again under the keyboard
    function onInput(e) {
      const el = e && e.target;
      if (!el || (el.id !== 'fpo-note' && el.id !== 'fpo-date')) return;
      if (el.id === 'fpo-note') draft.goalNote = String(el.value || '').slice(0, GOAL_NOTE_MAX);
      else draft.goalDate = cleanDate(String(el.value || ''));
      q.plan = null;
      const b = box && box.querySelector('.fpo-cta');
      if (b) b.disabled = !valid();
    }

    // "I already use FormPilot": leave the first run for a screen of the app, and come back to it if this
    // phone is still not set up when the person moves on (a backup or the cloud copy usually sets it up).
    function closeFlow() {
      try { window.removeEventListener('fpaccount:merged', onMerged); window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onLeave); } catch (e) { /* no window events */ }
      closeModal(); box = null;
      forgetSetup();
      // the steps leave no dead taps on the phone's Back button behind
      if (depth > 0 && H && typeof H.go === 'function') { try { H.go(-depth); } catch (e) { /* ignore */ } }
    }
    // The phone's storage was cleared but the sign-in is still there (Safari does this after a week without a
    // visit): the first run opened before the cloud copy came back. Once it is here, step aside for it.
    function onMerged() {
      const S = state();
      if (!box || !S || S.onboarded !== true) return;
      closeFlow();
      rerouteApp();
      toast('Welcome back. Your workouts are here.');
    }
    function leave(hash) {
      closeFlow();
      watchReturn();
      window.location.hash = hash;
    }
    function restoreBackup() {
      closeFlow();
      watchReturn();
      // Settings has the Import button (app.js reads the file). Open it without a hashchange so the page is not
      // drawn twice, then open the file picker from inside this tap.
      try { window.history.pushState(null, '', '#/settings'); } catch (e) { window.location.hash = '#/settings'; }
      rerouteApp();
      const imp = window.document && window.document.getElementById('imp');
      if (imp && typeof imp.click === 'function') imp.click();
      toast('Choose your FormPilot backup file');
    }

    // Store the plan made from the answers and make it active. plans.js saves on its own there, which would stamp
    // these first answers as fresh edits, so the edit clocks are put back (see the _u 0 note in finish).
    function storeMade(S, result) {
      const clk = S._clk && typeof S._clk === 'object' ? clone(S._clk) : null;
      let ok = false;
      try {
        const r = window.FPPlans.saveSetup(result);
        const act = S.plans && S.plans.active;
        ok = r !== false && !(r && r.ok === false) && typeof act === 'string' && act.indexOf('custom:') === 0 && !!S.plans.custom[act.slice(7)];
      } catch (e) { ok = false; if (window.console) console.error('FPProfile: could not store the plan', e); }
      if (clk) S._clk = clk; else delete S._clk;
      return ok;
    }

    function finish() {
      const S = state();
      if (!S) { toast('Could not save your answers. Please reload and try again.'); return; }
      // First-run answers carry no edit time (_u 0): if this person already has an account with a
      // profile and plan from another phone, the next sync keeps those instead of these fresh answers.
      // Later edits on the profile screen stamp a real time.
      const now = 0;
      const profile = answers();
      profile._u = now;
      const startDate = (STARTS.find((s) => s[0] === q.start) || STARTS[0])[2];
      const plans = S.plans && typeof S.plans === 'object' ? S.plans : {};
      if (!plans.custom || typeof plans.custom !== 'object') plans.custom = {};
      let plan = chosenPlan();
      S.profile = profile;
      S.plans = plans;
      S.startDate = startDate;
      if (plan.made && !storeMade(S, made.result)) { q.plan = recommend(profile); plan = chosenPlan(); }
      if (!plan.made) {
        S.plans.active = 'tpl:' + plan.id;
        S.plans.firstChoice = S.plans.active;
      }
      // the same value the next start would fill in; set here, before the quiet stamp, so it never counts as a fresh
      // edit that would win over the account's own first choice
      if (plan.made && !S.plans.firstChoice) S.plans.firstChoice = S.plans.active;
      const planId = S.plans.active;
      S.plans._u = now;
      S.onboarded = true;
      // "Start training" opens on a workout: when today is a rest day in the new plan, today takes the first
      // workout (the one the ready screen showed), the same as "Missed a day? Train today". Not when week 1
      // starts next Monday.
      if (q.start !== 'next') {
        try {
          const days = plan.days, fw = firstWorkout(days, true), today = new Date().getDay();
          const App = window.FPApp;
          if (days && (!days[today] || days[today].rest) && fw && App && typeof App.session === 'function') {
            const sess = App.session();
            if (sess && !Object.keys(sess.sets || {}).length) sess.dow = fw.dow;
          }
        } catch (e) { /* the app module is not loaded: Today shows the plan's own day */ }
      }
      // Onboarded after Pro existed: not an early user. Written explicitly so ensureProfileForExisting()
      // can tell this phone apart from one that onboarded before this release.
      if (typeof S.grandfathered !== 'boolean') S.grandfathered = false;
      // record the answers as the starting point, so saving them does not stamp edit times either
      try { if (window.FPAccount && typeof window.FPAccount.stampEdits === 'function') window.FPAccount.stampEdits(S, true); } catch (e) { /* optional module */ }
      persist();
      stopWatch();
      closeFlow();
      const result = { profile: clone(profile), planId, startDate };
      if (typeof onDone === 'function') {
        try { onDone(result); } catch (e) { if (window.console) console.error('FPProfile onboarding onDone failed', e); rerouteApp(); }
      } else rerouteApp();
      // the iPhone "Add to Home Screen" tip, once Today is on screen
      if (typeof window.setTimeout === 'function') window.setTimeout(maybeHomeSheet, 700);
    }

    openModal('<div class="fpq fpo"></div>', (m) => {
      m.dataset.sticky = '1';
      m.dataset.ownback = '1'; // each question has its own history entry (track), so app.js adds none
      box = (m.querySelector && m.querySelector('.box')) || m;
      if (box.classList) box.classList.add('fpo-box');
      if (box.setAttribute) { box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'fpq-title'); }
      box.onclick = onClick;
      box.oninput = onInput;
      box.onchange = onInput;
      box.onkeydown = onKey;
      const at = saved ? Math.round(Number(saved.q.step)) || 0 : 0;
      go(Math.max(0, Math.min(READY, at)), true);
    });
    try { window.addEventListener('fpaccount:merged', onMerged); window.addEventListener('popstate', onPop); window.addEventListener('hashchange', onLeave); } catch (e) { /* no window events */ }
    return true;
  }

  /** Screens a person can open before the first run: help, prices, sign-in, import, settings, and the exercise
   * library with its previews. Everything else needs the plan the first run makes. */
  const opensBeforeSetup = (hash) => /^#\/((import|account|support|pro|settings|lib)\b|ex\/[^/]+\/v(\?|$))/.test(hash || '');

  // Back from "I already use FormPilot" without a backup or the cloud copy: show the first run again once the
  // person leaves the sign-in, import or settings screen.
  function stopWatch() {
    if (returnWatch) { try { window.removeEventListener('hashchange', returnWatch); } catch (e) { /* ignore */ } }
    returnWatch = null;
  }
  function watchReturn() {
    stopWatch();
    let waited = false;
    const check = () => {
      const S = state();
      if (!S || S.onboarded === true) { stopWatch(); return; }
      if (opensBeforeSetup(window.location.hash)) return;
      const A = accountMod();
      let signedIn = false;
      try { signedIn = !!(A && typeof A.user === 'function' && A.user()); } catch (e) { signedIn = false; }
      if (signedIn && !waited) {
        // signed in: fetch the cloud copy first, like app.js does on start
        waited = true;
        const wait = Promise.resolve().then(() => A.refresh && A.refresh()).then(() => (A.serverPro && A.serverPro() && A.syncNow ? A.syncNow() : null));
        Promise.race([wait, new Promise((r) => window.setTimeout(r, 8000))]).catch(() => { }).then(check);
        return;
      }
      stopWatch();
      const S2 = state();
      if (S2 && S2.onboarded !== true) onboardingQuiz(lastOnDone || undefined);
    };
    returnWatch = check;
    try { window.addEventListener('hashchange', returnWatch); } catch (e) { /* no window events */ }
  }

  /** iPhone Safari only (not the home-screen app), once per browser: how to add FormPilot to the home screen. */
  function maybeHomeSheet() {
    if (!isIOS() || isStandalone() || !isSafari()) return false;
    if (lsGet(HOME_SHEET_KEY)) return false;
    const m = window.document && window.document.getElementById('modal');
    if (m && m.hidden === false) return false; // something else is open: try again next time
    if (!lsSet(HOME_SHEET_KEY, '1')) return false;
    openModal(`<div class="fpo fpo-hs"><div class="fpo-grab" aria-hidden="true"></div><h2 id="fpo-hs-t">Keep FormPilot handy</h2>
      <div class="fpo-hs-steps"><div><span class="fpo-sic">${svg('share')}</span><span>Tap Share</span></div><div><span class="fpo-sic">${svg('plusSq')}</span><span>Add to Home Screen</span></div></div>
      <p class="fpo-hs-note">The home screen app keeps its own data. Add it before your first workout and set it up there. To move workouts later, use Export backup in Settings.</p>
      <button type="button" class="fpo-cta" data-hs="ok">Got it</button></div>`, (mm) => {
      const b = (mm.querySelector && mm.querySelector('.box')) || mm;
      if (b.classList) b.classList.add('fpo-hs-box');
      if (b.setAttribute) { b.setAttribute('role', 'dialog'); b.setAttribute('aria-labelledby', 'fpo-hs-t'); }
      const ok = mm.querySelector && mm.querySelector('[data-hs=ok]');
      if (ok) ok.onclick = () => closeModal();
    });
    return true;
  }

  // ---------------- existing users ----------------
  /**
   * For users who finished the old welcome screen before profiles existed: silently add a profile that
   * matches the plan they already follow, and pin that plan as their free first choice. Returns true if
   * anything was added. Does nothing for users who have not onboarded (the quiz handles them).
   * Also grandfathers early users: anyone onboarded before Pro existed has no `grandfathered` flag
   * (the quiz now writes false), so they get S.grandfathered = true and keep every Pro feature on this
   * phone. Cloud sync still needs server Pro (account.js checks serverPro(), not isPro()).
   */
  function ensureProfileForExisting() {
    const S = state();
    if (!S || S.onboarded !== true) return false;
    let changed = false;
    if (typeof S.grandfathered !== 'boolean') {
      S.grandfathered = true;
      // stamp it like other synced keys; account.js also merges this flag as sticky (true wins)
      if (!S._clk || typeof S._clk !== 'object' || Array.isArray(S._clk)) S._clk = {};
      S._clk.grandfathered = Date.now();
      changed = true;
    }
    if (!S.profile || typeof S.profile !== 'object') { S.profile = sanitize(LEGACY_PROFILE); changed = true; }
    if (!S.plans || typeof S.plans !== 'object') {
      S.plans = { active: LEGACY_PLAN, firstChoice: LEGACY_PLAN, custom: {}, _u: 0 };
      changed = true;
    } else {
      if (!S.plans.active) { S.plans.active = LEGACY_PLAN; changed = true; }
      if (!S.plans.firstChoice) { S.plans.firstChoice = S.plans.active; changed = true; }
      if (!S.plans.custom || typeof S.plans.custom !== 'object') { S.plans.custom = {}; changed = true; }
      if (typeof S.plans._u !== 'number') { S.plans._u = 0; changed = true; }
    }
    if (changed) persist();
    return changed;
  }

  // ---------------- #/profile ----------------
  function activePlan() {
    const S = state();
    let id = S && S.plans && S.plans.active, name = '';
    try {
      if (window.FPPlans && typeof window.FPPlans.active === 'function') { const a = window.FPPlans.active(); if (a && a.name) name = a.name; }
    } catch (e) { /* plans module not ready */ }
    if (!name && typeof id === 'string' && id.indexOf('tpl:') === 0) { const t = templateInfo(id.slice(4)); if (t) name = t.name; }
    return { id: id || '', name };
  }
  function pfSeg(key, list, value, labelOf, extraClass) {
    return `<div class="seg fpf-full${extraClass ? ' ' + extraClass : ''}" role="radiogroup">${list.map((item) => {
      const v = Array.isArray(item) ? item[0] : item;
      const label = labelOf ? labelOf(item) : String(v);
      return `<button type="button" role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-pf-key="${key}" data-v="${esc(v)}">${esc(label)}</button>`;
    }).join('')}</div>`;
  }

  // ---- the answers block: the same many-choice questions as setup, for the profile and other screens ----
  const ANSWER_FIELDS = ['goals', 'styles', 'places', 'focus', 'days', 'minutes', 'level'];
  function answersInner(p, only) {
    const chip = (k, v, label, on, full) => `<button type="button" class="fpf-chip${on ? ' on' : ''}" aria-pressed="${!!on}"${full ? ` aria-label="${esc(full)}"` : ''} data-fpn="${k}" data-v="${esc(v)}">${esc(label)}</button>`;
    const group = (label, body, cls) => `<div class="fpn-q"><div class="f fpn-l">${esc(label)}</div><div class="fpf-chips${cls ? ' ' + cls : ''}" role="group" aria-label="${esc(label)}">${body}</div></div>`;
    const many = (k, label, list) => group(label, list.map(([v, l]) => chip(k, v, l, p[k].indexOf(v) >= 0)).join(''));
    const seg = (k, label, list) => `<div class="fpn-q"><div class="f fpn-l">${esc(label)}</div><div class="seg fpf-full" role="radiogroup" aria-label="${esc(label)}">${list.map(([v, l]) =>
      `<button type="button" role="radio" aria-checked="${p[k] === v}" class="${p[k] === v ? 'on' : ''}" data-fpn="${k}" data-v="${v}">${esc(l)}</button>`).join('')}</div></div>`;
    const days = (k, label, list) => group(label, list.map((d) => chip(k, d, DAY_SHORT[d], p[k].indexOf(d) >= 0, DAY_FULL[d])).join(''), 'fpn-days');
    const parts = {
      goals: () => many('goals', 'What you want (up to 3)', GOALS)
        + (p.goals.indexOf('skill') >= 0 ? many('skills', 'Which skill? (up to 2)', SKILLS) : '')
        + `<div class="grid2 fpn-own"><div><label class="f" for="fpn-note">In your own words</label><input type="text" id="fpn-note" data-fpn-text="goalNote" maxlength="${GOAL_NOTE_MAX}" autocomplete="off" enterkeyhint="done" placeholder="Play football with my kids" value="${esc(p.goalNote)}"></div>
          <div><label class="f" for="fpn-date">By when (optional)</label><input type="date" id="fpn-date" data-fpn-text="goalDate" value="${esc(p.goalDate || '')}"></div></div>`,
      styles: () => many('styles', 'How you like to train', STYLES),
      places: () => many('places', 'Where you train', PLACES)
        + (needsKit(p) ? group('What you have', kitChoices(p).map(([v, l]) => chip('kit', v, l, p.kit.indexOf(v) >= 0)).join('') + chip('kit', 'none', 'Nothing', !p.kit.length)) : ''),
      focus: () => group('Focus (up to 3)', chip('focus', 'all', 'Whole body', !p.focus.length) + Q_FOCUS.map((k) => chip('focus', k, labelIn(FOCUS, k), p.focus.indexOf(k) >= 0)).join('')),
      days: () => days('trainDays', 'Days you train', WEEK) + (mixedPlaces(p.places) ? days('gymDays', 'Gym days', p.trainDays) : ''),
      minutes: () => seg('minutes', 'Minutes each time', MINUTES.map((m) => [m, String(m)])),
      level: () => seg('level', 'Experience', LEVELS.map((l) => [l[0], l[2]])),
    };
    return only.map((k) => parts[k]()).join('');
  }
  /**
   * The profile's training answers as HTML. p: a profile (default: the saved one).
   * opts.only: which blocks, any of 'goals','styles','places','focus','days','minutes','level' (default all).
   * Call mountAnswers() on the screen afterwards. One block of answers per screen (the text fields have ids).
   */
  function answersHtml(p, opts) {
    const only = opts && Array.isArray(opts.only) ? ANSWER_FIELDS.filter((k) => opts.only.indexOf(k) >= 0) : ANSWER_FIELDS;
    return `<div class="fpn" data-fpn-box="${only.join(' ')}">${answersInner(sanitize(p || get()), only)}</div>`;
  }
  /**
   * Makes answersHtml() work inside root: every tap saves to the profile and redraws the block.
   * onChange(profile, field) runs after each saved change; field is the profile field that changed.
   * Returns false when there is no answers block in root.
   */
  function mountAnswers(root, onChange) {
    const el = root && (root.matches && root.matches('[data-fpn-box]') ? root : root.querySelector && root.querySelector('[data-fpn-box]'));
    if (!el) return false;
    const only = String(el.dataset.fpnBox || '').split(' ').filter((k) => ANSWER_FIELDS.indexOf(k) >= 0);
    const done = (p, field) => { if (typeof onChange === 'function') onChange(p, field); };
    el.onclick = (e) => {
      const b = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-fpn]') : null;
      if (!b) return;
      const field = b.dataset.fpn, v = b.dataset.v, cur = get();
      const r = pickAnswer(cur, field, v);
      if (r.error !== undefined) { if (r.error) toast(r.error); return; }
      if (JSON.stringify(cur[field]) === JSON.stringify(r.patch[field])) return;
      const p = set(Object.assign(typedText(el), r.patch));
      if (!p) return;
      el.innerHTML = answersInner(p, only);
      refocus(el, `[data-fpn="${field}"][data-v="${v}"]`);
      done(p, field);
    };
    // the two text fields save without a redraw, so a tap that ends the typing is never lost
    el.onchange = (e) => {
      const t = e && e.target, field = t && t.dataset && t.dataset.fpnText;
      if (field !== 'goalNote' && field !== 'goalDate') return;
      const before = get()[field];
      const p = set({ [field]: field === 'goalDate' ? cleanDate(String(t.value || '')) : String(t.value || '') });
      if (p && p[field] !== before) { toast('Saved'); done(p, field); }
    };
    el.onkeydown = (e) => { if (e && e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.fpnText) { e.preventDefault(); e.target.blur(); } };
    return true;
  }
  // words still being typed: an iPhone keeps the text field focused when a button is tapped, so no change event fires
  function typedText(root) {
    const n = root && root.querySelector && root.querySelector('[data-fpn-text="goalNote"]');
    const d = root && root.querySelector && root.querySelector('[data-fpn-text="goalDate"]');
    return Object.assign({}, n ? { goalNote: String(n.value || '') } : {}, d ? { goalDate: cleanDate(String(d.value || '')) } : {});
  }
  function refocus(root, sel) {
    const b = root && root.querySelector && root.querySelector(sel);
    if (b && typeof b.focus === 'function') { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
  }

  // "Update my plan": shown once an answer the plan depends on is different from the answers this plan belongs to.
  // Those answers are kept on this phone (the reload after a change must not forget it). The button opens a new
  // plan to look at (#/program/new); the active plan never changes by itself.
  const PLAN_FIELDS = ['goals', 'skills', 'styles', 'places', 'kit', 'trainDays', 'gymDays', 'focus', 'minutes', 'level', 'limits', 'energy'];
  const PLAN_ANSWERS_KEY = 'formpilot.planAnswers';
  let seen = null; // { plan, sig }, when the phone's storage is not available
  const ownPlan = () => { const S = state(), P = (S && S.plans) || {}, id = String(P.active || ''); return (id.indexOf('custom:') === 0 && P.custom && P.custom[id.slice(7)]) || null; };
  // the plan was made from the person's answers (in setup or with "Build my program")
  const isMade = (c) => !!(c && c.gen && c.gen.at);
  function planChanged(p) {
    const S = state(), own = ownPlan();
    if (!S || !S.onboarded) return false;
    // building the plan again or editing it by hand counts as updated
    const text = own ? JSON.stringify(own) : '';
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    const plan = `${String((S.plans && S.plans.active) || '')}|${h >>> 0}.${text.length}`;
    const sig = JSON.stringify(PLAN_FIELDS.map((k) => p[k]));
    let was = null;
    try { was = JSON.parse(lsGet(PLAN_ANSWERS_KEY) || 'null'); } catch (e) { was = null; }
    was = was || seen;
    if (!was || was.plan !== plan) { was = { plan, sig }; lsSet(PLAN_ANSWERS_KEY, JSON.stringify(was)); }
    seen = was;
    return was.sig !== sig;
  }

  function viewProfile() {
    const p = get(), changed = planChanged(p);
    const rec = recommend(p), recT = templateInfo(rec), cur = activePlan();
    const recIsActive = cur.id === 'tpl:' + rec;
    return `<div class="top"><a class="back" href="#/settings">Settings</a></div>
      <h1>Profile</h1><div class="mute">Changes save as you go.</div>
      <div class="card fpf"><h3>About you</h3>
        <label class="f" for="pf-name">Name (optional)</label>
        <input type="text" id="pf-name" maxlength="${NAME_MAX}" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" value="${esc(p.name)}" placeholder="Your first name">
        <label class="f">Show weights in</label>${pfSeg('units', ['kg', 'lb'], p.units)}</div>
      <div class="card fpf"><h3>Training</h3>${answersHtml(p)}</div>
      <div class="card fpf"><h3>Limitations</h3>
        ${LIMITS.map(([k, label, info]) => {
          const on = p.limits[k];
          return `<button type="button" class="fpf-limit${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-pf-limit="${k}"><span class="grow"><b>${esc(label)}</b><span class="small mute">${esc(info)}</span></span><span class="fpf-switch" aria-hidden="true"></span></button>`;
        }).join('')}
        ${capsActive() ? '<div class="small fpf-note">Leg weight caps are on. You can change the caps in Settings.</div>' : ''}</div>
      ${personalCards(p, changed)}
      ${isMade(ownPlan()) ? '' : `<div class="card fpf"><h3>Closest ready-made plan</h3>
        <div><b>${esc(recT ? recT.name : rec)}</b></div><div class="small mute" style="margin-top:2px">${esc(recommendWhy(p, rec))}</div>${planChips(recT)}
        <div class="row between wrap" style="margin-top:10px">${recIsActive ? '<span class="chip good">This is your current plan</span>' : `<span class="small mute">Current plan: ${esc(cur.name || 'not set')}</span>`}<a class="btn sm" href="#/plans">See plans</a></div></div>`}
      <div class="card small mute"><h3 style="color:var(--text)">Disclaimer</h3>${esc(DISCLAIMER)}</div>
      ${changed ? '<div class="fpn-update"><a class="btn pri block" href="#/program/new">Update my plan</a></div>' : ''}`;
  }

  function personalMod() { return window.FPPersonal || null; }
  function personalCall(fn, arg) {
    const P = personalMod();
    try { return P && typeof P[fn] === 'function' ? P[fn](arg) || '' : ''; } catch (e) { return ''; }
  }
  // the optional body, focus, time and energy cards (all optional, saved as you go)
  function personalCards(p, changed) {
    const u = p.units;
    const wVal = (kg) => (kg === null ? '' : esc(fmtW(kg, { unit: false })));
    const fi = p.heightCm !== null ? feetInches(p.heightCm) : null;
    const height = u === 'lb'
      ? `<div class="fpf-hpair"><label class="fpf-sub"><input type="number" id="pf-hft" inputmode="numeric" min="3" max="7" step="1" value="${fi ? fi.ft : ''}" placeholder="5" aria-label="Height, feet"><span>ft</span></label>
         <label class="fpf-sub"><input type="number" id="pf-hin" inputmode="numeric" min="0" max="11" step="1" value="${fi ? fi.in : ''}" placeholder="9" aria-label="Height, inches"><span>in</span></label></div>`
      : `<label class="fpf-sub"><input type="number" id="pf-hcm" inputmode="decimal" min="120" max="230" step="0.5" value="${p.heightCm === null ? '' : esc(trimNum(p.heightCm))}" placeholder="175" aria-label="Height in centimetres"><span>cm</span></label>`;
    const slot = TIMES.find((t) => t[0] === p.trainTime);
    const togo = p.weightKg !== null && p.goalWeightKg !== null ? Math.abs(p.goalWeightKg - p.weightKg) : null;
    const caution = goalCaution(p);
    return `<div class="card fpf"><h3>Body and goals</h3><div class="small mute">All optional. Changes save as you go.</div>
        <div class="grid2"><div><label class="f" for="pf-age">Age</label><input type="number" id="pf-age" inputmode="numeric" min="18" max="90" step="1" value="${p.age === null ? '' : p.age}" placeholder="30"></div>
          <div><label class="f" for="${u === 'lb' ? 'pf-hft' : 'pf-hcm'}">Height</label>${height}</div></div>
        ${p.age !== null && p.age < 18 ? '<div class="yellowcard small fpf-note">FormPilot is for adults aged 18 and over.</div>' : ''}
        <label class="f">Sex (for estimates)</label>${pfSeg('sex', SEXES, p.sex || '', (x) => x[1])}
        <div class="grid2"><div><label class="f" for="pf-w">Current weight</label><label class="fpf-sub"><input type="number" id="pf-w" inputmode="decimal" min="1" step="0.1" value="${wVal(p.weightKg)}" placeholder="${u === 'lb' ? '170' : '75'}"><span>${esc(u)}</span></label></div>
          <div><label class="f" for="pf-gw">Goal weight</label><label class="fpf-sub"><input type="number" id="pf-gw" inputmode="decimal" min="1" step="0.1" value="${wVal(p.goalWeightKg)}" placeholder="${u === 'lb' ? '160' : '72'}"><span>${esc(u)}</span></label></div></div>
        ${caution ? `<div class="yellowcard small fpf-note">${esc(caution)}</div>` : togo !== null && togo >= 0.5 ? `<div class="small fpf-note">${esc(fmtW(togo))} to your goal weight.</div>` : ''}
        <div class="small mute fpf-note">Used for estimates on this phone and kept in your backup.${staticEd() ? '' : ' If you turn on the AI coach, your age, sex, height and current weight go to it too.'}</div></div>
      <div class="card fpf"><h3>When you train</h3><div class="small mute">Early sessions get a longer warm-up.</div>
        <div class="fpf-grid3" role="radiogroup" aria-label="Training time">${TIMES.map(([k, label, def]) => {
          const on = p.trainTime === k;
          return `<button type="button" role="radio" aria-checked="${on}" class="fpf-slot${on ? ' on' : ''}" data-pf-key="trainTime" data-v="${k}"><b>${esc(label)}</b><span>${esc(fmt12(def))}</span></button>`;
        }).join('')}</div>
        <label class="f" for="pf-at">Exact time (optional)</label>
        <div class="row" style="gap:8px"><input type="time" id="pf-at" value="${esc(p.trainAt || '')}" class="grow" aria-describedby="pf-at-note">${p.trainAt ? '<button type="button" class="btn sm ghost" data-pf-clear="trainAt">Clear</button>' : ''}</div>
        <div class="small mute fpf-note" id="pf-at-note">${slot ? `Without an exact time we use ${esc(fmt12(slot[2]))}.` : 'Pick a time of day first.'}</div>
        ${personalCall('calendarButton')}</div>
      <div class="card fpf"><h3>Typical energy</h3>${pfSeg('energy', ENERGY, p.energy, (x) => x[1])}<div class="small mute fpf-note">${esc((ENERGY.find((e) => e[0] === p.energy) || [])[2] || '')} You can still check in each day on Today.</div></div>
      <div class="card fpf fpf-build"><h3>Your own program</h3><div class="small mute">A full plan made from your goals, places, kit, days, time, experience, limits, focus and typical energy. You can edit it afterwards.</div>
        ${changed ? '' : '<a class="btn pri block" href="#/program" style="margin-top:10px">Build my program</a>'}</div>
      ${personalCall('targetsCard', 'profile')}`;
  }
  // A caution instead of "x kg to your goal weight" when the goal is not a safe target. Same rule
  // as FPPersonal.goalCaution, kept here so the profile works alone: goal BMI under 18.5, or under
  // 18 and aiming to lose weight.
  function goalCaution(p) {
    const P = personalMod();
    if (P && typeof P.goalCaution === 'function') { try { return P.goalCaution(p) || ''; } catch (e) { /* fall through */ } }
    if (p.goalWeightKg === null || p.goalWeightKg === undefined) return '';
    const cm = p.heightCm;
    if (cm > 0 && p.goalWeightKg / ((cm / 100) * (cm / 100)) < 18.5) return 'This goal is below a healthy weight for your height. Please talk to a doctor before aiming for it.';
    if (p.age !== null && p.age < 18 && p.weightKg !== null && p.goalWeightKg < p.weightKg - 0.4) return 'Under 18, aim to get fitter and stronger rather than lighter. Please talk to a doctor before trying to lose weight.';
    return '';
  }
  // "06:00" -> "6:00 am" (same as FPPersonal.fmtTime, kept here so profile works alone)
  function fmt12(t) {
    const m = /^(\d{2}):(\d{2})$/.exec(String(t || ''));
    if (!m) return '';
    const h = Number(m[1]);
    return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
  }
  // the time slot that an exact time falls into
  function slotOf(t) {
    const m = /^(\d{2}):(\d{2})$/.exec(String(t || ''));
    if (!m) return null;
    const mins = Number(m[1]) * 60 + Number(m[2]);
    if (mins < 7 * 60) return 'early';
    if (mins < 10 * 60) return 'morning';
    if (mins < 14 * 60) return 'midday';
    if (mins < 17 * 60) return 'afternoon';
    if (mins < 20 * 60) return 'evening';
    return 'late';
  }

  const LIMIT_TOAST = { back: 'Lower-back alerts and leg caps on', knees: 'Leg weight caps on', shoulders: 'Shoulders noted', neck: 'Neck noted', wrists: 'Wrists noted' };

  function mountProfile() {
    const root = document.getElementById('app');
    if (!root) return;
    const rerender = () => {
      const typed = sanitize(Object.assign(get(), typedText(root))), was = get();
      if (typed.goalNote !== was.goalNote || typed.goalDate !== was.goalDate) set({ goalNote: typed.goalNote, goalDate: typed.goalDate });
      const y = window.scrollY, d = document.activeElement && document.activeElement.dataset;
      root.innerHTML = viewProfile();
      mountProfile();
      window.scrollTo(0, y);
      if (d && d.fpn) refocus(root, `[data-fpn="${d.fpn}"][data-v="${d.v}"]`);
      else if (d && d.pfLimit) refocus(root, `[data-pf-limit="${d.pfLimit}"]`);
      else if (d && d.pfKey) refocus(root, `[data-pf-key="${d.pfKey}"][data-v="${d.v}"]`);
    };
    mountAnswers(root, (p, field) => { if (field !== 'goalNote' && field !== 'goalDate') rerender(); });
    const name = root.querySelector('#pf-name');
    if (name) {
      name.onchange = () => {
        const v = name.value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        if (v === get().name) return;
        if (set({ name: v })) toast('Saved');
      };
      name.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } };
    }
    root.querySelectorAll('[data-pf-key]').forEach((b) => (b.onclick = () => {
      const key = b.dataset.pfKey;
      let v = b.dataset.v;
      if (key === 'sex') v = v || null;
      if (get()[key] === v) {
        // tapping the chosen time slot again clears it
        if (key !== 'trainTime') return;
        if (set({ trainTime: null, trainAt: null })) { toast('Training time cleared'); rerender(); }
        return;
      }
      const patch = { [key]: v };
      if (key === 'trainTime') { const at = get().trainAt; if (at && slotOf(at) !== v) patch.trainAt = null; }
      if (!set(patch)) return;
      toast(key === 'units' ? `Weights now show in ${v}` : 'Saved');
      rerender();
    }));
    const numField = (sel, read, ok, msg, key) => {
      const el = root.querySelector(sel); if (!el) return;
      el.onchange = () => {
        const raw = String(el.value || '').trim();
        const v = raw === '' ? null : read(raw);
        if (raw !== '' && (v === null || !ok(v))) { toast(typeof msg === 'function' ? msg(v) : msg); rerender(); return; }
        if (get()[key] === v) return;
        if (set({ [key]: v })) { toast('Saved'); rerender(); }
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    };
    numField('#pf-age', (r) => { const n = Math.round(Number(r)); return Number.isFinite(n) ? n : null; }, (n) => n >= 18 && n <= 90, (n) => (n !== null && n < 18 ? 'FormPilot is for adults aged 18 and over' : 'Enter an age from 18 to 90'), 'age');
    const wRange = () => (units() === 'lb' ? 'Enter a weight from 66 to 660 lb' : 'Enter a weight from 30 to 300 kg');
    numField('#pf-w', (r) => { const kg = toKg(r); return kg === null ? null : Math.round(kg * 10) / 10; }, (kg) => kg >= 30 && kg <= 300, wRange(), 'weightKg');
    numField('#pf-gw', (r) => { const kg = toKg(r); return kg === null ? null : Math.round(kg * 10) / 10; }, (kg) => kg >= 30 && kg <= 300, wRange(), 'goalWeightKg');
    numField('#pf-hcm', (r) => toCm(r), (cm) => cm !== null, 'Enter a height from 120 to 230 cm', 'heightCm');
    const hft = root.querySelector('#pf-hft'), hin = root.querySelector('#pf-hin');
    if (hft && hin) {
      const onH = () => {
        const f = String(hft.value || '').trim(), i = String(hin.value || '').trim();
        if (f === '' && i === '') { if (get().heightCm !== null && set({ heightCm: null })) { toast('Saved'); rerender(); } return; }
        if (f === '') return; // wait for the feet
        const cm = toCm({ ft: f, in: i });
        if (cm === null) { toast('Enter a height from 4 ft to 7 ft 6 in'); rerender(); return; }
        if (get().heightCm === cm) return;
        if (set({ heightCm: cm })) { toast('Saved'); rerender(); }
      };
      hft.onchange = onH; hin.onchange = onH;
    }
    const at = root.querySelector('#pf-at');
    if (at) at.onchange = () => {
      const v = String(at.value || '').slice(0, 5);
      if (!v) { if (set({ trainAt: null })) { toast('Saved'); rerender(); } return; }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return;
      if (set({ trainAt: v, trainTime: slotOf(v) })) { toast('Saved'); rerender(); }
    };
    root.querySelectorAll('[data-pf-clear]').forEach((b) => (b.onclick = () => { if (set({ [b.dataset.pfClear]: null })) { toast('Cleared'); rerender(); } }));
    const PM = personalMod();
    if (PM) {
      try { if (typeof PM.mountTargets === 'function') PM.mountTargets(root); } catch (e) { /* optional module */ }
      try { if (typeof PM.mountCalendar === 'function') PM.mountCalendar(root); } catch (e) { /* optional module */ }
    }
    root.querySelectorAll('[data-pf-limit]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.pfLimit;
      const on = !get().limits[k];
      if (!set({ limits: { [k]: on } })) return;
      toast(on ? LIMIT_TOAST[k] || 'Saved' : 'Turned off');
      rerender();
    }));
  }

  window.FPProfile = {
    get, set, limits, units, fmtW, fromKg, toKg, capsActive,
    recommend, recommendTag, recommendWhy, templateInfo,
    normalize, answersHtml, mountAnswers,
    onboardingQuiz, opensBeforeSetup, ensureProfileForExisting, maybeHomeSheet,
    viewProfile, mountProfile,
    sanitize, fmtHeight, toCm,
    LIMITS: LIMITS.map(([key, label, info]) => ({ key, label, info })),
    GOALS: GOALS.map(([key, label, short, info]) => ({ key, label, short, info })),
    FOCUS: FOCUS.map(([key, label]) => ({ key, label })),
    STYLES: STYLES.map(([key, label, info]) => ({ key, label, info })),
    PLACES: PLACES.map(([key, label]) => ({ key, label })),
    KIT: KIT.map(([key, label]) => ({ key, label })),
    SKILLS: SKILLS.map(([key, label]) => ({ key, label })),
    MINUTES: MINUTES.slice(),
    TIMES: TIMES.map(([key, label, time]) => ({ key, label, time })),
  };
})();
