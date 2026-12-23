/* FormPilot profile: who you are, weight units, limitations, the onboarding quiz and the #/profile screen.
   Sets window.FPProfile. Touches window.FPApp only at call time, never at load time.
   Weights are always stored in kg; units only change how they are shown and typed. */
(function () {
  'use strict';

  const LB_PER_KG = 2.20462;
  const LEGACY_PLAN = 'tpl:back_friendly_6';
  const NAME_MAX = 40;

  const LEVELS = [
    ['new', 'New to the gym', 'New', 'First time training with weights.'],
    ['returning', 'Coming back', 'Coming back', 'Trained before, then had a break or an injury.'],
    ['some', 'Some experience', 'Some', 'You train now and then and know the basics.'],
  ];
  const GOALS = [
    ['muscle', 'Build muscle', 'Muscle', 'More muscle and shape, with extra work for your focus areas.'],
    ['fat_loss', 'Lose fat', 'Fat loss', 'Strength work plus more cardio.'],
    ['recomp', 'Lose fat and build muscle', 'Both', 'Lose some fat and add some muscle at the same time.'],
    ['strength', 'Get stronger', 'Strength', 'Lift a bit more, week by week.'],
    ['general', 'General fitness', 'General', 'Move better, feel better, keep it steady.'],
  ];
  const EQUIP = [
    ['gym', 'Full gym', 'Full gym', 'Machines, cables, benches and dumbbells.'],
    ['dumbbells', 'Dumbbells only', 'Dumbbells', 'A pair of dumbbells and a bench or the floor.'],
    ['home', 'At home', 'Home', 'Floor space and a pair of light dumbbells.'],
  ];
  const DAYS = [3, 4, 5, 6];
  const MINUTES = [30, 45, 60, 75];
  const LIMITS = [
    ['back', 'Lower back', 'Shows the full lower-back alert before any exercise that loads your spine, and turns on the leg weight caps.'],
    ['knees', 'Knees', 'Turns on the leg weight caps, so leg press, extension and curl stay light until you raise the caps in Settings.'],
    ['shoulders', 'Shoulders', 'No automatic limits. Keep pressing and overhead work light, and stop if anything pinches.'],
    ['neck', 'Neck', 'No automatic limits. Keep your chin tucked and your head on the pad; neck cues show on every exercise.'],
  ];
  const LIMIT_KEYS = LIMITS.map((l) => l[0]);
  const FOCUS = [['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['glutes', 'Glutes'], ['legs', 'Legs'], ['core', 'Core']];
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

  const DEFAULT_PROFILE = Object.assign({
    name: '', units: 'kg', level: 'new', goal: 'general', daysPerWeek: 3, minutes: 45, equipment: 'gym',
    limits: { back: false, knees: false, shoulders: false, neck: false }, _u: 0,
  }, BODY_DEFAULTS, { focus: [] });
  // The original user's profile: his plan was built around his lower back (and neck), 6 days, full gym.
  const LEGACY_PROFILE = Object.assign({
    name: '', units: 'kg', level: 'returning', goal: 'general', daysPerWeek: 6, minutes: 60, equipment: 'gym',
    limits: { back: true, knees: false, shoulders: false, neck: true }, _u: 0,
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
  function sanitize(p) {
    p = p && typeof p === 'object' ? p : {};
    const d = DEFAULT_PROFILE;
    const lim = p.limits && typeof p.limits === 'object' ? p.limits : {};
    const days = Math.round(Number(p.daysPerWeek));
    const mins = Number(p.minutes);
    return {
      name: typeof p.name === 'string' ? p.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '',
      units: p.units === 'lb' ? 'lb' : 'kg',
      level: has(LEVELS, p.level) ? p.level : d.level,
      goal: has(GOALS, p.goal) ? p.goal : d.goal,
      daysPerWeek: Number.isFinite(days) ? Math.min(6, Math.max(3, days)) : d.daysPerWeek,
      minutes: Number.isFinite(mins) ? MINUTES.reduce((best, m) => (Math.abs(m - mins) < Math.abs(best - mins) ? m : best), MINUTES[0]) : d.minutes,
      equipment: has(EQUIP, p.equipment) ? p.equipment : d.equipment,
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
    if (S && S.onboarded) return clone(LEGACY_PROFILE);
    return clone(DEFAULT_PROFILE);
  }

  /** Merge a patch into the profile, stamp _u and save. Returns the new profile copy, or null without app state. */
  function set(patch) {
    const S = state();
    if (!S) return null;
    patch = patch && typeof patch === 'object' ? patch : {};
    const base = get();
    const next = sanitize(Object.assign({}, base, patch, { limits: Object.assign({}, base.limits, patch.limits || {}) }));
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

  /** Bare template id (no "tpl:" prefix) that suits a profile. */
  function recommend(profile) {
    const p = sanitize(profile || get());
    let id;
    // Deviation from the spec order: the back-friendly plan needs gym machines, so people training at home
    // or with dumbbells get the dumbbell plan even with a back limit (their lower-back alerts stay on).
    if (p.equipment !== 'gym') id = 'db_home_3';
    else if (p.limits.back || (p.level === 'new' && p.daysPerWeek === 6)) id = 'back_friendly_6';
    else if (p.daysPerWeek >= 4) id = 'upper_lower_4';
    else id = 'full_body_3';
    const list = templates();
    if (!list.some((t) => t.id === id)) {
      const fb = list.find((t) => t.id === 'back_friendly_6') || list[0];
      id = fb ? fb.id : 'back_friendly_6';
    }
    return id;
  }

  /** One plain line on why a template fits this profile. */
  function recommendWhy(profile, id) {
    const p = sanitize(profile || get());
    id = id || recommend(p);
    const t = templateInfo(id);
    const tDays = t && t.daysPerWeek;
    let why;
    if (id === 'back_friendly_6') {
      why = p.limits.back
        ? 'You asked us to protect your lower back, and this plan was built around exactly that.'
        : 'You are new and can train 6 days, so this plan spreads the work across the week with a gentle start.';
    } else if (id === 'db_home_3') {
      why = `You train with ${p.equipment === 'home' ? 'light weights at home' : 'dumbbells'}, so this plan uses only dumbbells and floor work.`;
      if (p.limits.back) why += ' Your lower-back alerts stay on.';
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

  /** Is this ready-made plan more than 5 minutes longer than asked, or a different number of days? */
  function offAnswers(p, t) {
    if (!t) return false;
    const mins = Object.keys(t.days || {}).map((k) => t.days[k]).filter((d) => d && !d.rest && d.mins).map((d) => d.mins);
    return !!(t.daysPerWeek && t.daysPerWeek !== p.daysPerWeek) || (mins.length > 0 && Math.max(...mins) > p.minutes + 5);
  }
  /** The program builder's own plan for these answers, when no ready-made plan matches the days and minutes.
   * null when one does, or for 5 and 6 days (made plans are free up to 4). Same shape as a template. */
  const FIT = 'fit', FIT_DAYS = 4;
  let fitMemo = { sig: '', plan: null };
  function fitPlan(profile, week) {
    const p = sanitize(profile), G = window.FPProgram;
    if (!G || typeof G.generate !== 'function' || p.daysPerWeek > FIT_DAYS || !offAnswers(p, templateInfo(recommend(p)))) return null;
    const sig = JSON.stringify([p, week || 0]);
    if (fitMemo.sig !== sig) {
      let plan = null;
      try {
        const r = G.generate(p, { week });
        plan = { id: FIT, name: r.name, days: r.days, daysPerWeek: p.daysPerWeek, equipment: p.equipment, result: r };
      } catch (e) { if (window.console) console.error('FPProfile fitPlan failed', e); }
      fitMemo = { sig, plan };
    }
    return fitMemo.plan;
  }

  function planChips(t) {
    if (!t) return '';
    const eq = t.equipment === 'dumbbells' ? 'dumbbells' : t.equipment === 'gym' ? 'full gym' : t.equipment;
    return `<div class="row wrap" style="gap:4px;margin-top:6px">${t.daysPerWeek ? `<span class="chip">${t.daysPerWeek} days a week</span>` : ''}${eq ? `<span class="chip">${esc(eq)}</span>` : ''}${t.backFriendly ? '<span class="chip good">back-friendly</span>' : ''}</div>`;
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
  const Q_GOALS = [['strength', 'Get stronger', 'dumbbell'], ['muscle', 'Build muscle', 'muscle'], ['fat_loss', 'Lose fat', 'flame'],
    ['recomp', 'Lose fat, build muscle', 'pulse'], ['general', 'General fitness', 'heart']];
  const Q_LEVELS = [['new', 'New to it', 'bars1'], ['returning', 'Coming back', 'bars2'], ['some', 'Some experience', 'bars3']];
  const Q_EQUIP = [['gym', 'Full gym', 'gym', 'Machines, cables, dumbbells'], ['dumbbells', 'Dumbbells only', 'dumbbell', 'A pair, with a bench or floor'],
    ['home', 'At home', 'home', 'Floor space, light dumbbells']];
  const Q_LIMITS = [['back', 'Lower back'], ['neck', 'Neck'], ['knees', 'Knees'], ['shoulders', 'Shoulders']];
  const QUESTIONS = 6; // goal, experience, days, where, protect, start
  const HOME_SHEET_KEY = 'formpilot.homeSheet';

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
    if (ex.amrap) return `${n} × 2 short of max`;
    const r = it && Array.isArray(it.reps) && it.reps.length === 2 ? it.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12];
    const reps = r[0] === r[1] ? String(r[0]) : r.join('–');
    return `${n} × ${reps}${ex.type === 'time' ? ' s' : ex.type === 'perSide' ? ' each side' : ''}`;
  }
  /** The first training day of a template: today's when today is a training day and fromToday is set, else the
   * first one from Monday (id: a template id, or a plan object). { dow, day, items: [{ name, dose }] } or null. */
  function firstWorkout(id, fromToday) {
    const t = id && typeof id === 'object' ? id : templateInfo(id);
    const X = (window.FP && window.FP.exercises) || {};
    const days = t && t.days;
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
  const equipLabel = (e) => (e === 'dumbbells' ? 'Dumbbells' : e === 'home' ? 'At home' : e === 'gym' ? 'Full gym' : '');

  let lastOnDone = null;
  let returnWatch = null;

  /**
   * First run for new users, full screen inside #modal: welcome, six one-question screens, then "Your plan is
   * ready". On "Start training" it sets S.profile, S.plans.active, S.plans.firstChoice, S.startDate,
   * S.onboarded and S.grandfathered (false), saves, closes the modal and calls onDone({ profile, planId,
   * startDate }) from inside that tap (so audio can be unlocked there). Without onDone it calls FPApp.route().
   * On iPhone Safari (not the home-screen app) a small "Keep FormPilot handy" sheet follows, once.
   * Returns false if the app state is not available.
   */
  function onboardingQuiz(onDone) {
    const S0 = state();
    if (!S0) return false;
    if (typeof onDone === 'function') lastOnDone = onDone;
    const draft = sanitize(S0.profile || Object.assign({}, DEFAULT_PROFILE, { units: guessUnits() }));
    const q = {
      step: 0, // 0 welcome, 1..6 questions, 7 plan ready
      limitsPicked: !!S0.profile,
      plan: null, // null = use the recommendation
      start: 'this',
      sheet: null, // 'info' (not medical advice), 'back' (I already use FormPilot), 'plans' (change plan)
      code: false, // move code field open in the "back" sheet
    };
    const mon = mondayOf(todayKey());
    const STARTS = [
      ['this', 'This week', mon],
      ['next', 'Next Monday', addDays(mon, 7)],
      ['last', 'Last week', addDays(mon, -7)],
    ];
    // the plan made for these answers when the ready-made one has other days or longer sessions
    const fitted = () => fitPlan(draft, q.start === 'last' ? 2 : 1);
    const defaultPlan = () => (fitted() ? FIT : recommend(draft));
    const chosenPlan = () => (q.plan === FIT && !fitted() ? recommend(draft) : q.plan || defaultPlan());
    const planOf = (id) => (id === FIT ? fitted() : templateInfo(id));
    // the plan can have more days or longer sessions than the answers: say why in one short line
    const fitLine = (t, fw) => {
      if (!t) return '';
      if (t.id === FIT) return `<div class="fpo-fit">Made for your answers. <button type="button" class="fpo-why" data-q="sheet" data-v="why">Why this plan</button></div>`;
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
    const card = (k, v, label, icon, on, cls, sub) => `<button type="button" class="fpo-card ${cls || ''}${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-q="pick" data-k="${k}" data-v="${esc(v)}">${icon ? `<span class="fpo-ic">${svg(icon)}</span>` : ''}<span class="fpo-lb">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tick(on)}</button>`;
    const dots = () => `<div class="fpo-dots" role="img" aria-label="Step ${q.step} of ${QUESTIONS}">${Array.from({ length: QUESTIONS }, (_, i) => `<i class="${i + 1 < q.step ? 'done' : i + 1 === q.step ? 'now' : ''}"></i>`).join('')}</div>`;
    const top = (withDots) => `<div class="fpo-top"><button type="button" class="fpo-back" data-q="back" aria-label="Back">${svg('back', 26, 2)}</button>${withDots ? dots() : ''}<span class="fpo-sp" aria-hidden="true"></span></div>`;
    const head = (title, sub) => `<h1 class="fpo-h" id="fpq-title" tabindex="-1">${esc(title)}</h1>${sub ? `<p class="fpo-sub">${esc(sub)}</p>` : ''}`;
    const cta = (label, ok) => `<div class="fpo-foot"><button type="button" class="fpo-cta" data-q="next"${ok === false ? ' disabled' : ''}>${esc(label)}</button></div>`;
    const question = (title, sub, body, ok, cls) => `<div class="fpo-screen fpo-quiz ${cls || ''}">${top(true)}${head(title, sub)}<div class="fpo-body">${body}</div>${cta('Continue', ok)}</div>`;

    function welcome() {
      return `<div class="fpo-screen fpo-welcome">
        <div class="fpo-brand">${MARK}<span><b>form<i>pilot</i></b><small>by MetaSys</small></span></div>
        <div class="fpo-art">${MOTION}</div>
        <h1 class="fpo-hero" id="fpq-title" tabindex="-1">Train safely.<br><span>Get stronger.</span></h1>
        <p class="fpo-lead">A personal trainer that protects your back.</p>
        <ul class="fpo-points">
          <li>${svg('calCheck', 20)}<span>Today's workout, ready</span></li>
          <li>${svg('play', 20)}<span>A demo for every move</span></li>
          <li>${svg('shield', 20)}<span>A pain button in every workout</span></li>
        </ul>
        <button type="button" class="fpo-cta" data-q="next">Get started</button>
        <button type="button" class="fpo-link" data-q="sheet" data-v="back">I already use FormPilot</button>
        <button type="button" class="fpo-quiet" data-q="sheet" data-v="info">Not medical advice</button>
      </div>`;
    }

    const screens = {
      1: () => question("What's your goal?", '', `<div class="fpo-grid" role="radiogroup" aria-labelledby="fpq-title">${Q_GOALS.map(([v, label, icon], i) =>
        card('goal', v, label, icon, draft.goal === v, i === Q_GOALS.length - 1 ? 'tall wide' : 'tall')).join('')}</div>`),
      2: () => question('How experienced are you?', '', `<div class="fpo-list" role="radiogroup" aria-labelledby="fpq-title">${Q_LEVELS.map(([v, label, icon]) =>
        card('level', v, label, icon, draft.level === v, 'row')).join('')}</div>`),
      3: () => question('How many days a week?', '', `<div class="fpo-nums" role="radiogroup" aria-labelledby="fpq-title">${DAYS.map((v) =>
        `<button type="button" class="fpo-num${draft.daysPerWeek === v ? ' on' : ''}" role="radio" aria-checked="${draft.daysPerWeek === v}" aria-label="${v} days" data-q="pick" data-k="days" data-v="${v}">${v}</button>`).join('')}</div>
        <div class="fpo-label" id="fpo-mins">Minutes each time</div>
        <div class="fpo-nums sm" role="radiogroup" aria-labelledby="fpo-mins">${MINUTES.map((v) =>
          `<button type="button" class="fpo-num${draft.minutes === v ? ' on' : ''}" role="radio" aria-checked="${draft.minutes === v}" aria-label="${v} minutes" data-q="pick" data-k="mins" data-v="${v}">${v}</button>`).join('')}</div>`),
      4: () => question('Where will you train?', '', `<div class="fpo-list" role="radiogroup" aria-labelledby="fpq-title">${Q_EQUIP.map(([v, label, icon, sub]) =>
        card('equip', v, label, icon, draft.equipment === v, 'row', sub)).join('')}</div>
        <p class="fpo-note">Every plan needs at least a pair of light dumbbells. There is no bodyweight-only plan yet.</p>`),
      5: () => {
        const none = q.limitsPicked && !LIMIT_KEYS.some((k) => draft.limits[k]);
        const multi = (k, label, on) => `<button type="button" class="fpo-card chip${on ? ' on' : ''}" aria-pressed="${on}" data-q="limit" data-v="${k}"><span class="fpo-lb">${esc(label)}</span>${tick(on, true)}</button>`;
        return question('Anything to protect?', 'Pick all that apply.', `<div class="fpo-grid" role="group" aria-labelledby="fpq-title">${Q_LIMITS.map(([k, label]) => multi(k, label, draft.limits[k])).join('')}${multi('none', 'None of these', none)}</div>`, q.limitsPicked);
      },
      6: () => question('When does week 1 start?', '', `<div class="fpo-list" role="radiogroup" aria-labelledby="fpq-title">${STARTS.map(([v, label, k]) =>
        `<button type="button" class="fpo-card row${q.start === v ? ' on' : ''}" role="radio" aria-checked="${q.start === v}" data-q="pick" data-k="start" data-v="${v}"><span class="fpo-ic">${svg('cal')}</span><span class="fpo-lb">${esc(label)}<small>${esc(niceDate(k))}</small></span>${tick(q.start === v)}</button>`).join('')}</div>`),
      7: () => {
        const id = chosenPlan(), t = planOf(id), fw = firstWorkout(t || id, q.start !== 'next');
        const rec = templateInfo(recommend(draft)), length = `${draft.daysPerWeek} days, ${draft.minutes} min`;
        // the other choice, one tap away: the ready-made plan, or the one that fits the answers
        const other = id === FIT ? (rec ? `<button type="button" class="fpo-link" data-q="plan" data-v="${esc(rec.id)}">Use ${esc(rec.name)}</button>` : '')
          : !fitLine(t, fw) ? '' : fitted() ? `<button type="button" class="fpo-link" data-q="plan" data-v="${FIT}">Use the plan that fits: ${length}</button>`
            : `<button type="button" class="fpo-link" data-q="fit">Make one that fits: ${length}</button>`;
        const care = ['back', 'neck', 'knees', 'shoulders'].filter((k) => draft.limits[k]).map((k) => (k === 'back' ? 'back' : k));
        const careText = care.length ? ` for your ${care.length > 1 ? care.slice(0, -1).join(', ') + ' and ' + care[care.length - 1] : care[0]}` : '';
        const when = q.start === 'last' ? 'Week 1 started last week.' : q.start === 'next' ? 'Week 1 starts next Monday.' : 'Week 1 starts this week.';
        const meta = t ? [t.daysPerWeek ? `${t.daysPerWeek} days a week` : '', id === FIT ? `About ${draft.minutes} min` : '', equipLabel(t.equipment), t.backFriendly ? 'Back-friendly' : ''].filter(Boolean).join(' · ') : '';
        return `<div class="fpo-screen fpo-ready">${top(false)}${head('Your plan is ready', `${when} Gentle ramp-up${careText}.`)}
          <div class="fpo-plan">
            <div class="fpo-rowh"><span class="fpo-label">Your plan</span><button type="button" class="fpo-mini" data-q="sheet" data-v="plans">Change</button></div>
            <div class="fpo-pname">${esc(t ? t.name : id)}</div>${meta ? `<div class="fpo-pmeta">${esc(meta)}</div>` : ''}
            ${fitLine(t, fw)}
          </div>
          ${fw ? `<div class="fpo-first">
            <div class="fpo-rowh"><span class="fpo-label">First workout</span><span class="fpo-count">${fw.items.length} exercises${fw.day.mins ? ` · ${fw.day.mins} min` : ''}</span></div>
            <ol class="fpo-exlist">${fw.items.slice(0, 3).map((x, i) => `<li><span class="n">${pad(i + 1)}</span><span class="nm">${esc(x.name)}</span><span class="ds">${esc(x.dose)}</span></li>`).join('')}</ol></div>` : ''}
          ${!other ? cta('Start training') : `<div class="fpo-foot two"><button type="button" class="fpo-cta" data-q="next">Start training</button>${other}</div>`}</div>`;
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
      } else if (q.sheet === 'why') {
        const r = (fitted() || {}).result || { why: [], warnings: [] };
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">Why this plan</h2><ul class="fpo-whys">${r.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
          ${r.warnings.length ? `<h3 class="fpo-whyh">Good to know</h3><ul class="fpo-whys">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
          <p class="fpo-fine">You can change it any time in Plans.</p>
          <div class="fpo-sfoot"><button type="button" class="fpo-cta" data-q="close">Got it</button></div>`;
      } else if (q.sheet === 'plans') {
        const fp = fitted(), rec = defaultPlan(), id = chosenPlan();
        inner = `<h2 id="fpo-sheet-t" tabindex="-1">Pick a plan</h2><p class="fpo-sheet-p">${esc(fp ? `The first one is made for your answers: ${draft.daysPerWeek} days, about ${draft.minutes} minutes.` : recommendWhy(draft, rec))}</p>
          <div class="fpo-list" role="radiogroup" aria-labelledby="fpo-sheet-t">${(fp ? [fp] : []).concat(templates()).map((t) => {
            const on = t.id === id;
            const meta = [t.daysPerWeek ? `${t.daysPerWeek} days` : '', equipLabel(t.equipment), t.id === rec ? 'Recommended' : ''].filter(Boolean).join(' · ');
            return `<button type="button" class="fpo-card row slim${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-q="plan" data-v="${esc(t.id)}"><span class="fpo-lb">${esc(t.name)}<small>${esc(meta)}</small></span>${tick(on)}</button>`;
          }).join('')}</div>
          <p class="fpo-fine">Free includes one ready-made plan. You can build your own later in Plans.</p>
          <div class="fpo-sfoot"><button type="button" class="fpo-cta" data-q="close">Done</button></div>`;
      }
      return `<div class="fpo-scrim" data-q="close"></div><div class="fpo-sheet" role="dialog" aria-modal="true" aria-labelledby="fpo-sheet-t"><div class="fpo-grab" aria-hidden="true"></div>${inner}</div>`;
    }

    function render() {
      if (!box || box.isConnected === false) return false;
      const body = q.step === 0 ? welcome() : screens[q.step]();
      box.innerHTML = `<div class="fpq fpo${q.sheet ? ' has-sheet' : ''}">${body}${sheetHtml()}</div>`;
      return true;
    }
    function focusSel(sel) {
      const h = box && box.querySelector(sel);
      if (h && typeof h.focus === 'function') { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }
    function go(step) {
      q.step = Math.max(0, Math.min(QUESTIONS + 1, step));
      q.sheet = null;
      const A = app();
      if (q.step > 0 && A && typeof A.holdBack === 'function') A.holdBack();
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
    const valid = () => q.step !== 5 || q.limitsPicked;
    // the phone's Back button: close the sheet, then one question back; on the welcome screen it leaves
    function phoneBack() {
      if (q.sheet) { sheet(null); return true; }
      if (q.step > 0) { go(q.step - 1); return true; }
      return 'leave';
    }
    // Back from the welcome screen can land on a screen that opens before the first run: step aside for it
    function onLeave() {
      if (!box || !opensBeforeSetup(window.location.hash)) return;
      closeFlow();
      watchReturn();
    }
    function next() {
      if (!valid()) return;
      if (q.step <= QUESTIONS) go(q.step + 1);
      else finish();
    }

    function onClick(e) {
      const t = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-q]') : null;
      if (!t || t.disabled) return;
      const a = t.dataset.q, v = t.dataset.v;
      if (a === 'next') return next();
      if (a === 'fit') { finish(); window.location.hash = '#/program'; return; } // the program builder works from the same answers
      if (a === 'back') return go(q.step - 1);
      if (a === 'sheet') return sheet(v);
      if (a === 'close') return sheet(null);
      if (a === 'pick') {
        const k = t.dataset.k;
        if (k === 'goal') draft.goal = v;
        else if (k === 'level') draft.level = v;
        else if (k === 'days') draft.daysPerWeek = Number(v);
        else if (k === 'mins') draft.minutes = Number(v);
        else if (k === 'equip') draft.equipment = v;
        else if (k === 'start') q.start = v;
        if (k !== 'start') q.plan = null; // answers can change the recommendation
        return render();
      }
      if (a === 'limit') {
        if (v === 'none') LIMIT_KEYS.forEach((x) => { draft.limits[x] = false; });
        else draft.limits[v] = !draft.limits[v];
        q.limitsPicked = true;
        q.plan = null;
        return render();
      }
      if (a === 'plan') {
        q.plan = v === defaultPlan() ? null : v;
        render();
        if (!q.sheet) { if (box && typeof box.scrollTo === 'function') box.scrollTo(0, 0); focusSel('#fpq-title'); }
        return;
      }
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
      if (e && e.key === 'Enter' && e.target && e.target.id === 'fpo-code') { e.preventDefault && e.preventDefault(); onClick({ target: { closest: () => ({ dataset: { q: 'code-go' } }) } }); }
    }

    // "I already use FormPilot": leave the first run for a screen of the app, and come back to it if this
    // phone is still not set up when the person moves on (a backup or the cloud copy usually sets it up).
    function closeFlow() {
      try { window.removeEventListener('fpaccount:merged', onMerged); window.removeEventListener('hashchange', onLeave); } catch (e) { /* no window events */ }
      closeModal(); box = null;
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

    function finish() {
      const S = state();
      if (!S) { toast('Could not save your answers. Please reload and try again.'); return; }
      // First-run answers carry no edit time (_u 0): if this person already has an account with a
      // profile and plan from another phone, the next sync keeps those instead of these fresh answers.
      // Later edits on the profile screen stamp a real time.
      const now = 0;
      const profile = sanitize(draft);
      profile._u = now;
      // a plan made for the answers is saved as the person's own plan; the ready-made one stays the free first choice
      let pick = chosenPlan(), made = null;
      if (pick === FIT) {
        const M = window.FPPlans, r = M && typeof M.saveGenerated === 'function' ? M.saveGenerated(fitted().result, { quiet: true }) : null;
        if (r && r.ok) made = r; else pick = recommend(draft);
      }
      const planId = made ? made.id : 'tpl:' + pick;
      const startDate = (STARTS.find((s) => s[0] === q.start) || STARTS[0])[2];
      const plans = S.plans && typeof S.plans === 'object' ? S.plans : {};
      if (!plans.custom || typeof plans.custom !== 'object') plans.custom = {};
      plans.active = planId;
      plans.firstChoice = made ? 'tpl:' + recommend(draft) : planId;
      plans._u = now;
      if (made && plans.custom[made.key]) plans.custom[made.key]._u = now;
      S.profile = profile;
      S.plans = plans;
      S.startDate = startDate;
      S.onboarded = true;
      // "Start training" opens on a workout: when today is a rest day in the new plan, today takes the first
      // workout (the one the ready screen showed), the same as "Missed a day? Train today". Not when week 1
      // starts next Monday.
      if (q.start !== 'next') {
        try {
          const t = planOf(pick), fw = firstWorkout(t, true), today = new Date().getDay();
          const App = window.FPApp;
          if (t && t.days && (!t.days[today] || t.days[today].rest) && fw && App && typeof App.session === 'function') {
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
      m.fpBack = phoneBack;
      box = (m.querySelector && m.querySelector('.box')) || m;
      if (box.classList) box.classList.add('fpo-box');
      if (box.setAttribute) { box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'fpq-title'); }
      box.onclick = onClick;
      box.onkeydown = onKey;
      go(0);
    });
    try { window.addEventListener('fpaccount:merged', onMerged); window.addEventListener('hashchange', onLeave); } catch (e) { /* no window events */ }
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
    if (!S.profile || typeof S.profile !== 'object') { S.profile = clone(LEGACY_PROFILE); changed = true; }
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

  function viewProfile() {
    const p = get();
    const rec = recommend(p), recT = templateInfo(rec), cur = activePlan();
    const fit = fitPlan(p), fitIsActive = !!fit && /^custom:/.test(cur.id) && cur.name === fit.name;
    const recIsActive = cur.id === 'tpl:' + rec;
    return `<div class="top"><a class="back" href="#/settings">Settings</a></div>
      <h1>Profile</h1><div class="mute">Changes save as you go.</div>
      <div class="card fpf"><h3>About you</h3>
        <label class="f" for="pf-name">Name (optional)</label>
        <input type="text" id="pf-name" maxlength="${NAME_MAX}" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" value="${esc(p.name)}" placeholder="Your first name">
        <label class="f">Show weights in</label>${pfSeg('units', ['kg', 'lb'], p.units)}</div>
      <div class="card fpf"><h3>Training</h3>
        <label class="f">Experience</label>${pfSeg('level', LEVELS, p.level, (x) => x[2])}
        <label class="f">Main goal</label>${pfSeg('goal', GOALS, p.goal, (x) => x[2], 'fpf-wrap')}
        <label class="f">Days per week</label>${pfSeg('daysPerWeek', DAYS, p.daysPerWeek)}
        <label class="f">Minutes per session</label>${pfSeg('minutes', MINUTES, p.minutes)}
        <label class="f">Where you train</label>${pfSeg('equipment', EQUIP, p.equipment, (x) => x[2])}</div>
      <div class="card fpf"><h3>Limitations</h3>
        ${LIMITS.map(([k, label, info]) => {
          const on = p.limits[k];
          return `<button type="button" class="fpf-limit${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-pf-limit="${k}"><span class="grow"><b>${esc(label)}</b><span class="small mute">${esc(info)}</span></span><span class="fpf-switch" aria-hidden="true"></span></button>`;
        }).join('')}
        ${capsActive() ? '<div class="small fpf-note">Leg weight caps are on. You can change the caps in Settings.</div>' : ''}</div>
      ${personalCards(p)}
      <div class="card fpf"><h3>Plan for these answers</h3>
        ${fit && !recIsActive ? `<div><b>${esc(fit.name)}</b></div><div class="small mute" style="margin-top:2px">Made for you: ${p.daysPerWeek} days a week, about ${p.minutes} minutes each.</div>${planChips(fit)}
        <div class="row between wrap" style="margin-top:10px">${fitIsActive ? '<span class="chip good">This is your current plan</span>' : `<span class="small mute">Current plan: ${esc(cur.name || 'not set')}</span>`}<a class="btn sm" href="${fitIsActive ? '#/plans' : '#/program'}">${fitIsActive ? 'See plans' : 'Build it'}</a></div></div>` : `<div><b>${esc(recT ? recT.name : rec)}</b></div><div class="small mute" style="margin-top:2px">${esc(recommendWhy(p, rec))}</div>${planChips(recT)}
        <div class="row between wrap" style="margin-top:10px">${recIsActive ? '<span class="chip good">This is your current plan</span>' : `<span class="small mute">Current plan: ${esc(cur.name || 'not set')}</span>`}<a class="btn sm" href="#/plans">See plans</a></div></div>`}
      <div class="card small mute"><h3 style="color:var(--text)">Disclaimer</h3>${esc(DISCLAIMER)}</div>`;
  }

  function personalMod() { return window.FPPersonal || null; }
  function personalCall(fn, arg) {
    const P = personalMod();
    try { return P && typeof P[fn] === 'function' ? P[fn](arg) || '' : ''; } catch (e) { return ''; }
  }
  // the optional body, focus, time and energy cards (all optional, saved as you go)
  function personalCards(p) {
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
      <div class="card fpf"><h3>Focus areas</h3><div class="small mute">Pick up to 3. Your program adds extra work for them.</div>
        <div class="fpf-chips" role="group" aria-label="Focus areas">${FOCUS.map(([k, label]) => {
          const on = p.focus.indexOf(k) >= 0;
          return `<button type="button" class="fpf-chip${on ? ' on' : ''}" aria-pressed="${on}" data-pf-focus="${k}">${esc(label)}</button>`;
        }).join('')}</div></div>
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
      <div class="card fpf fpf-build"><h3>Your own program</h3><div class="small mute">A full plan made from your goal, experience, days, time, equipment, limits, focus areas and typical energy. You can edit it afterwards.</div>
        <a class="btn pri block" href="#/program" style="margin-top:10px">Build my program</a></div>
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

  const LIMIT_TOAST = { back: 'Lower-back alerts and leg caps on', knees: 'Leg weight caps on', shoulders: 'Shoulders noted', neck: 'Neck noted' };

  function mountProfile() {
    const root = document.getElementById('app');
    if (!root) return;
    const rerender = () => {
      const y = window.scrollY;
      root.innerHTML = viewProfile();
      mountProfile();
      window.scrollTo(0, y);
    };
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
      let v = key === 'daysPerWeek' || key === 'minutes' ? Number(b.dataset.v) : b.dataset.v;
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
    root.querySelectorAll('[data-pf-focus]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.pfFocus, cur = get().focus;
      const on = cur.indexOf(k) >= 0;
      if (!on && cur.length >= FOCUS_MAX) { toast('Pick up to 3'); return; }
      if (!set({ focus: on ? cur.filter((x) => x !== k) : cur.concat([k]) })) return;
      toast('Saved');
      rerender();
    }));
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
    recommend, recommendWhy, templateInfo,
    onboardingQuiz, opensBeforeSetup, ensureProfileForExisting, maybeHomeSheet,
    viewProfile, mountProfile,
    sanitize, fmtHeight, toCm,
    LIMITS: LIMITS.map(([key, label, info]) => ({ key, label, info })),
    GOALS: GOALS.map(([key, label, short, info]) => ({ key, label, short, info })),
    FOCUS: FOCUS.map(([key, label]) => ({ key, label })),
    TIMES: TIMES.map(([key, label, time]) => ({ key, label, time })),
  };
})();
