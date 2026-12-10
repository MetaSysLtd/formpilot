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
    return /iPad|iPhone|iPod/.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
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
      age: numIn(p.age, 13, 90, 0),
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

  // ---------------- onboarding quiz ----------------
  const DISCLAIMER = 'FormPilot is a training guide, not medical advice. If you have an injury or a health condition, check with a doctor or physiotherapist before you start. Stop and get help if you feel sharp pain, numbness or tingling.';

  function optList(name, list, value) {
    return `<div class="fpq-list" role="radiogroup">${list.map(([v, label, , sub]) =>
      `<button type="button" class="opt fpq-opt${v === value ? ' on' : ''}" role="radio" aria-checked="${v === value}" data-q-${name}="${v}"><span class="fpq-tick" aria-hidden="true"></span><span class="grow"><b>${esc(label)}</b><span>${esc(sub)}</span></span></button>`).join('')}</div>`;
  }
  function segRow(name, list, value, fmt) {
    return `<div class="seg fpq-full" role="radiogroup">${list.map((v) =>
      `<button type="button" role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-q-${name}="${v}">${esc(fmt ? fmt(v) : v)}</button>`).join('')}</div>`;
  }

  /**
   * Multi-step setup for new users inside #modal. On finish it sets S.profile, S.plans.active,
   * S.plans.firstChoice, S.startDate and S.onboarded, saves, closes the modal and calls
   * onDone({ profile, planId, startDate }) from inside the final tap (so audio can be unlocked there).
   * Without onDone it calls FPApp.route(). Returns false if the app state is not available.
   */
  function onboardingQuiz(onDone) {
    const S0 = state();
    if (!S0) return false;
    const draft = sanitize(S0.profile || DEFAULT_PROFILE);
    const q = {
      step: 0,
      limitsPicked: !!S0.profile,
      plan: null, // null = use the recommendation
      showPicker: false,
      start: 'this',
    };
    const mon = mondayOf(todayKey());
    const STARTS = [
      ['this', 'This week', mon],
      ['next', 'Next Monday', addDays(mon, 7)],
      ['last', 'Last week', addDays(mon, -7)],
    ];
    const chosenPlan = () => q.plan || recommend(draft);

    const steps = [
      { // 1 name and units
        render: () => `<div class="fpq-hello" aria-hidden="true">🏋️</div>
          <h2 id="fpq-title" tabindex="-1">Welcome to FormPilot</h2>
          <p class="mute fpq-sub">Your pocket personal trainer. Six quick questions and we will pick a starting plan for you.</p>
          <label class="f" for="fpq-name">What should we call you? (optional)</label>
          <input type="text" id="fpq-name" maxlength="${NAME_MAX}" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(draft.name)}" placeholder="Your first name">
          <label class="f">Show weights in</label>${segRow('units', ['kg', 'lb'], draft.units)}`,
        mount: (box) => {
          const inp = box.querySelector('#fpq-name');
          inp.oninput = () => { draft.name = inp.value; };
          inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
          box.querySelectorAll('[data-q-units]').forEach((b) => (b.onclick = () => { draft.units = b.dataset.qUnits; render(); }));
        },
      },
      { // 2 experience
        render: () => `<h2 id="fpq-title" tabindex="-1">How much have you trained?</h2><p class="mute fpq-sub">This sets how gently the plan starts.</p>${optList('level', LEVELS, draft.level)}`,
        mount: (box) => box.querySelectorAll('[data-q-level]').forEach((b) => (b.onclick = () => { draft.level = b.dataset.qLevel; render(); })),
      },
      { // 3 goal
        render: () => `<h2 id="fpq-title" tabindex="-1">What is your main goal?</h2><p class="mute fpq-sub">Pick the one that matters most right now.</p>${optList('goal', GOALS, draft.goal)}`,
        mount: (box) => box.querySelectorAll('[data-q-goal]').forEach((b) => (b.onclick = () => { draft.goal = b.dataset.qGoal; render(); })),
      },
      { // 4 days and minutes
        render: () => `<h2 id="fpq-title" tabindex="-1">How often can you train?</h2><p class="mute fpq-sub">Pick what you can keep up on a busy week.</p>
          <label class="f">Days per week</label>${segRow('days', DAYS, draft.daysPerWeek, (v) => `${v} days`)}
          <label class="f">Time per session</label>${segRow('mins', MINUTES, draft.minutes, (v) => `${v} min`)}`,
        mount: (box) => {
          box.querySelectorAll('[data-q-days]').forEach((b) => (b.onclick = () => { draft.daysPerWeek = Number(b.dataset.qDays); render(); }));
          box.querySelectorAll('[data-q-mins]').forEach((b) => (b.onclick = () => { draft.minutes = Number(b.dataset.qMins); render(); }));
        },
      },
      { // 5 equipment
        render: () => `<h2 id="fpq-title" tabindex="-1">Where will you train?</h2><p class="mute fpq-sub">We only suggest exercises you can do there.</p>${optList('equip', EQUIP, draft.equipment)}`,
        mount: (box) => box.querySelectorAll('[data-q-equip]').forEach((b) => (b.onclick = () => { draft.equipment = b.dataset.qEquip; render(); })),
      },
      { // 6 limitations and disclaimer
        render: () => {
          const none = q.limitsPicked && !LIMIT_KEYS.some((k) => draft.limits[k]);
          return `<h2 id="fpq-title" tabindex="-1">Anything we should protect?</h2><p class="mute fpq-sub">Pick all that apply. Lower back and knees switch on extra safety limits.</p>
          <div class="fpq-list" role="group" aria-label="Limitations">${LIMITS.map(([k, label, info]) => {
            const on = draft.limits[k];
            return `<button type="button" class="opt fpq-opt fpq-multi${on ? ' on' : ''}" aria-pressed="${on}" data-q-limit="${k}"><span class="fpq-tick" aria-hidden="true"></span><span class="grow"><b>${esc(label)}</b><span>${esc(info)}</span></span></button>`;
          }).join('')}
          <button type="button" class="opt fpq-opt fpq-multi${none ? ' on' : ''}" aria-pressed="${none}" data-q-limit="none"><span class="fpq-tick" aria-hidden="true"></span><span class="grow"><b>None</b><span>Nothing to protect right now.</span></span></button></div>
          <div class="warncard small" style="margin-top:12px"><b>Not medical advice.</b> ${esc(DISCLAIMER)}</div>`;
        },
        mount: (box) => box.querySelectorAll('[data-q-limit]').forEach((b) => (b.onclick = () => {
          const k = b.dataset.qLimit;
          if (k === 'none') LIMIT_KEYS.forEach((x) => { draft.limits[x] = false; });
          else draft.limits[k] = !draft.limits[k];
          q.limitsPicked = true;
          q.plan = null; // limits can change the recommendation
          render();
        })),
        valid: () => q.limitsPicked,
        nextLabel: 'I understand, next',
      },
      { // 7 recommended plan
        render: () => {
          const rec = recommend(draft), id = chosenPlan(), t = templateInfo(id);
          const others = templates();
          return `<h2 id="fpq-title" tabindex="-1">Your starting plan</h2>
          <div class="card fpq-plan"><div class="small mute">${id === rec ? 'Recommended for you' : 'Your pick'}</div>
            <div class="fpq-planname">${esc(t ? t.name : id)}</div>${t && t.blurb ? `<div class="small" style="margin-top:2px">${esc(t.blurb)}</div>` : ''}${planChips(t)}
            <p class="small fpq-why"><b>Why:</b> ${esc(id === rec ? recommendWhy(draft, id) : 'You picked this one yourself. You can still go back to our suggestion.')}</p></div>
          <button type="button" class="fpq-link" data-q="picker" aria-expanded="${q.showPicker}">${q.showPicker ? 'Hide other plans' : 'Pick a different plan'}</button>
          ${q.showPicker ? `<div class="fpq-list" role="radiogroup">${others.map((o) => `<button type="button" class="opt fpq-opt${o.id === id ? ' on' : ''}" role="radio" aria-checked="${o.id === id}" data-q-plan="${esc(o.id)}"><span class="fpq-tick" aria-hidden="true"></span><span class="grow"><b>${esc(o.name)}${o.id === rec ? ' (recommended)' : ''}</b>${o.blurb ? `<span>${esc(o.blurb)}</span>` : ''}${planChips(o)}</span></button>`).join('')}</div>` : ''}
          <p class="small mute">The free version includes one ready-made plan, so pick the one that fits. You can also build your own plan later in Plans.</p>`;
        },
        mount: (box) => {
          const pk = box.querySelector('[data-q=picker]');
          if (pk) pk.onclick = () => { q.showPicker = !q.showPicker; render(true); };
          box.querySelectorAll('[data-q-plan]').forEach((b) => (b.onclick = () => { q.plan = b.dataset.qPlan === recommend(draft) ? null : b.dataset.qPlan; render(true); }));
        },
        nextLabel: 'Use this plan',
      },
      { // 8 start week and install tip
        render: () => {
          const tip = isStandalone() ? '' : isIOS()
            ? '<div class="infocard small"><b>📲 Install it:</b> in Safari tap <b>Share</b>, then <b>Add to Home Screen</b>. It then opens full screen like a real app and works at the gym without signal.</div>'
            : '<div class="infocard small"><b>📲 Install it:</b> in Chrome open the menu (three dots) and tap <b>Install app</b> or <b>Add to Home screen</b>. On iPhone, use Safari: <b>Share</b>, then <b>Add to Home Screen</b>. It then works at the gym without signal.</div>';
          return `<h2 id="fpq-title" tabindex="-1">When does week 1 start?</h2><p class="mute fpq-sub">Weeks 1 and 2 are a gentle ramp-up with 2 sets per exercise.</p>
          <div class="fpq-list" role="radiogroup">${STARTS.map(([v, label, k]) => `<button type="button" class="opt fpq-opt${q.start === v ? ' on' : ''}" role="radio" aria-checked="${q.start === v}" data-q-start="${v}"><span class="fpq-tick" aria-hidden="true"></span><span class="grow"><b>${esc(label)}</b><span>Week 1 starts ${esc(niceDate(k))}</span></span></button>`).join('')}</div>
          ${tip}`;
        },
        mount: (box) => box.querySelectorAll('[data-q-start]').forEach((b) => (b.onclick = () => { q.start = b.dataset.qStart; render(); })),
        nextLabel: "Let's train",
      },
    ];
    const N = steps.length;
    let box = null;

    function render(keepScroll) {
      if (!box || !box.isConnected) return;
      const st = steps[q.step];
      const pct = Math.round(((q.step + 1) / N) * 100);
      const ok = !st.valid || st.valid();
      const y = keepScroll ? box.scrollTop : 0;
      box.innerHTML = `<div class="fpq">
        <div class="fpq-top"><button type="button" class="fpq-back${q.step ? '' : ' fpq-hide'}" data-q="back" aria-label="Back to the previous question"${q.step ? '' : ' tabindex="-1" aria-hidden="true"'}>‹ Back</button>
          <span class="small mute">Step ${q.step + 1} of ${N}</span></div>
        <div class="fpq-bar" role="progressbar" aria-label="Setup progress" aria-valuemin="1" aria-valuemax="${N}" aria-valuenow="${q.step + 1}"><i style="width:${pct}%"></i></div>
        <div class="fpq-body">${st.render()}</div>
        <button type="button" class="btn pri block fpq-next" data-q="next"${ok ? '' : ' disabled'}>${esc(st.nextLabel || 'Next')}</button>
      </div>`;
      box.querySelector('[data-q=back]').onclick = back;
      box.querySelector('[data-q=next]').onclick = next;
      if (st.mount) st.mount(box);
      box.scrollTop = y;
      return true;
    }
    function go(step) {
      q.step = Math.max(0, Math.min(N - 1, step));
      render();
      const h = box && box.querySelector('#fpq-title');
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }
    function back() { if (q.step > 0) go(q.step - 1); }
    function next() {
      const st = steps[q.step];
      if (st.valid && !st.valid()) return;
      if (q.step < N - 1) go(q.step + 1);
      else finish();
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
      const planId = 'tpl:' + chosenPlan();
      const startDate = (STARTS.find((s) => s[0] === q.start) || STARTS[0])[2];
      const plans = S.plans && typeof S.plans === 'object' ? S.plans : {};
      if (!plans.custom || typeof plans.custom !== 'object') plans.custom = {};
      plans.active = planId;
      plans.firstChoice = planId;
      plans._u = now;
      S.profile = profile;
      S.plans = plans;
      S.startDate = startDate;
      S.onboarded = true;
      // Onboarded after Pro existed: not an early user. Written explicitly so ensureProfileForExisting()
      // can tell this phone apart from one that onboarded before this release.
      if (typeof S.grandfathered !== 'boolean') S.grandfathered = false;
      // record the answers as the starting point, so saving them does not stamp edit times either
      try { if (window.FPAccount && typeof window.FPAccount.stampEdits === 'function') window.FPAccount.stampEdits(S, true); } catch (e) { /* optional module */ }
      persist();
      closeModal();
      const result = { profile: clone(profile), planId, startDate };
      if (typeof onDone === 'function') {
        try { onDone(result); } catch (e) { if (window.console) console.error('FPProfile onboarding onDone failed', e); rerouteApp(); }
      } else rerouteApp();
    }

    openModal('<div class="fpq-mount"></div>', (m) => {
      m.dataset.sticky = '1';
      box = m.querySelector('.box') || m;
      go(0);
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
    const recIsActive = cur.id === 'tpl:' + rec;
    const sub = (list, v) => (list.find((x) => x[0] === v) || [])[3] || '';
    return `<div class="top"><a class="back" href="#/settings">‹ Settings</a></div>
      <h1>Profile</h1><div class="mute">Your answers shape plan suggestions and safety warnings. Changes save as you go.</div>
      <div class="card fpf"><h3>About you</h3>
        <label class="f" for="pf-name">Name (optional)</label>
        <input type="text" id="pf-name" maxlength="${NAME_MAX}" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" value="${esc(p.name)}" placeholder="Your first name">
        <label class="f">Show weights in</label>${pfSeg('units', ['kg', 'lb'], p.units)}
        <div class="small mute fpf-note">Your logged weights stay the same; only how they show changes.</div></div>
      <div class="card fpf"><h3>Training</h3>
        <label class="f">Experience</label>${pfSeg('level', LEVELS, p.level, (x) => x[2])}<div class="small mute fpf-note">${esc(sub(LEVELS, p.level))}</div>
        <label class="f">Main goal</label>${pfSeg('goal', GOALS, p.goal, (x) => x[2], 'fpf-wrap')}<div class="small mute fpf-note"><b>${esc((GOALS.find((g) => g[0] === p.goal) || [])[1] || '')}.</b> ${esc(sub(GOALS, p.goal))}</div>
        <label class="f">Days per week</label>${pfSeg('daysPerWeek', DAYS, p.daysPerWeek)}
        <label class="f">Minutes per session</label>${pfSeg('minutes', MINUTES, p.minutes)}
        <label class="f">Where you train</label>${pfSeg('equipment', EQUIP, p.equipment, (x) => x[2])}<div class="small mute fpf-note">${esc(sub(EQUIP, p.equipment))}</div></div>
      <div class="card fpf"><h3>Limitations</h3><div class="small mute">Turn on anything you need to protect. Here is what each one switches on.</div>
        ${LIMITS.map(([k, label, info]) => {
          const on = p.limits[k];
          return `<button type="button" class="fpf-limit${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-pf-limit="${k}"><span class="grow"><b>${esc(label)}</b><span class="small mute">${esc(info)}</span></span><span class="fpf-switch" aria-hidden="true"></span></button>`;
        }).join('')}
        ${capsActive() ? '<div class="small fpf-note">🔒 Leg weight caps are on. You can change the caps in Settings.</div>' : ''}</div>
      ${personalCards(p)}
      <div class="card fpf"><h3>Plan for these answers</h3>
        <div><b>${esc(recT ? recT.name : rec)}</b></div><div class="small mute" style="margin-top:2px">${esc(recommendWhy(p, rec))}</div>${planChips(recT)}
        <div class="row between wrap" style="margin-top:10px">${recIsActive ? '<span class="chip good">This is your current plan</span>' : `<span class="small mute">Current plan: ${esc(cur.name || 'not set')}</span>`}<a class="btn sm" href="#/plans">See plans</a></div></div>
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
        <div class="grid2"><div><label class="f" for="pf-age">Age</label><input type="number" id="pf-age" inputmode="numeric" min="13" max="90" step="1" value="${p.age === null ? '' : p.age}" placeholder="30"></div>
          <div><label class="f" for="${u === 'lb' ? 'pf-hft' : 'pf-hcm'}">Height</label>${height}</div></div>
        <label class="f">Sex (for estimates only)</label>${pfSeg('sex', SEXES, p.sex || '', (x) => x[1])}
        <div class="grid2"><div><label class="f" for="pf-w">Current weight</label><label class="fpf-sub"><input type="number" id="pf-w" inputmode="decimal" min="1" step="0.1" value="${wVal(p.weightKg)}" placeholder="${u === 'lb' ? '170' : '75'}"><span>${esc(u)}</span></label></div>
          <div><label class="f" for="pf-gw">Goal weight</label><label class="fpf-sub"><input type="number" id="pf-gw" inputmode="decimal" min="1" step="0.1" value="${wVal(p.goalWeightKg)}" placeholder="${u === 'lb' ? '160' : '72'}"><span>${esc(u)}</span></label></div></div>
        ${caution ? `<div class="yellowcard small fpf-note">${esc(caution)}</div>` : togo !== null && togo >= 0.5 ? `<div class="small fpf-note">${esc(fmtW(togo))} to your goal weight.</div>` : ''}
        <div class="small mute fpf-note">Used only for estimates on this phone and in your backup.</div></div>
      <div class="card fpf"><h3>Focus areas</h3><div class="small mute">Pick up to 3. Your program adds extra work for them.</div>
        <div class="fpf-chips" role="group" aria-label="Focus areas">${FOCUS.map(([k, label]) => {
          const on = p.focus.indexOf(k) >= 0;
          return `<button type="button" class="fpf-chip${on ? ' on' : ''}" aria-pressed="${on}" data-pf-focus="${k}">${on ? '✓ ' : ''}${esc(label)}</button>`;
        }).join('')}</div></div>
      <div class="card fpf"><h3>When you train</h3><div class="small mute">Today shows your planned time. Early sessions get a longer warm-up.</div>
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
        if (raw !== '' && (v === null || !ok(v))) { toast(msg); rerender(); return; }
        if (get()[key] === v) return;
        if (set({ [key]: v })) { toast('Saved'); rerender(); }
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    };
    numField('#pf-age', (r) => { const n = Math.round(Number(r)); return Number.isFinite(n) ? n : null; }, (n) => n >= 13 && n <= 90, 'Enter an age from 13 to 90', 'age');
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
    onboardingQuiz, ensureProfileForExisting,
    viewProfile, mountProfile,
    sanitize, fmtHeight, toCm,
    LIMITS: LIMITS.map(([key, label, info]) => ({ key, label, info })),
    GOALS: GOALS.map(([key, label, short, info]) => ({ key, label, short, info })),
    FOCUS: FOCUS.map(([key, label]) => ({ key, label })),
    TIMES: TIMES.map(([key, label, time]) => ({ key, label, time })),
  };
})();
