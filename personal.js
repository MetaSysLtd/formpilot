/* FormPilot personal day: daily energy check-in, time of day (planned time, longer early warm-up, late tip,
   calendar file) and daily food and water targets.
   Sets window.FPPersonal. The pure functions (adjust, applyToItems, isAccessory, warmup, slotTime, fmtTime,
   buildIcs, targets, weightKg) also load in node (module.exports) for tests.
   Touches FPApp, FPAccount, FPProfile and FPPlans only at call time and copes when any is missing.
   The check-in, the time-of-day features and the calendar file are free; daily targets are Pro. */
(function () {
  'use strict';

  const TIMES = { early: ['Early morning', '06:00'], morning: ['Morning', '08:00'], midday: ['Midday', '12:00'], afternoon: ['Afternoon', '15:00'], evening: ['Evening', '18:00'], late: ['Late evening', '20:30'] };
  const WEEK = [1, 2, 3, 4, 5, 6, 0];
  const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  // accessories on plans without acc flags (the original back-friendly plan)
  const LEGACY_ACC = ['cable_crossover', 'triceps_pushdown', 'overhead_triceps_ext', 'db_curl', 'hammer_curl', 'incline_curl', 'db_lateral_raise', 'cable_lateral_raise', 'rear_delt_fly', 'cable_hip_abduction', 'calf_raise'];
  const MIN_STRENGTH = 3;

  const NOTE_LOW = 'Low energy today. We dropped the last set of each exercise and skipped the extras. Showing up still counts.';
  const NOTE_LOW_NO_SKIP = 'Low energy today. We dropped the last set of each exercise. Showing up still counts.';
  const NOTE_SLEEP = 'Short on sleep: keep the weights steady today.';
  // the same check-in on a day without weights, and on a day with cardio only
  const NOTE_SLEEP_FREE = 'Short on sleep: keep it steady today, nothing harder than last time.';
  const NOTE_LOW_CARDIO = 'Low energy today. We made the session shorter. Showing up still counts.';
  const NOTE_HIGH_CARDIO = 'Feeling strong? You can add 5 easy minutes.';
  const NOTE_HIGH = 'Feeling strong? You can add one extra set to your first two exercises.';
  const NOTE_SORE_FIRST = 'Tell us how sore you are first, then we can offer an extra set.';
  const EARLY_ITEM = { name: 'Early start: 3 more easy minutes', dose: '3 min', secs: 180, tip: 'Your body is stiffer first thing in the morning. Keep it easy until you feel warm.' };
  const LATE_TIP = 'Training late: keep the cardio easy, have a light snack with protein afterwards, and dim your screens. Sleep comes easier if you finish about 2 hours before bed.';
  const TARGETS_DISCLAIMER = 'Estimates only, not medical advice. Ask a doctor or dietitian if you have a health condition.';
  const ACTIVITY = [1.2, 1.2, 1.3, 1.375, 1.45, 1.55, 1.65, 1.65];
  const GOAL_FACTOR = { muscle: 1.10, strength: 1.05, general: 1.00, recomp: 0.90, fat_loss: 0.80 };

  // ---------------- small helpers ----------------
  const W = () => (typeof window !== 'undefined' ? window : {});
  const has = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const round5 = (v) => Math.round(v / 5) * 5;
  const round10 = (v) => Math.round(v / 10) * 10;
  const round1 = (v) => Math.round(v * 10) / 10;
  const pad = (n) => String(n).padStart(2, '0');
  const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const exOf = (X, id) => (X && has(X, id) ? X[id] : null);
  const isCardioItem = (it, X) => { const ex = exOf(X, it && it.ex); return !!ex && ex.type === 'cardio'; };

  // ---------------- energy check-in (pure) ----------------
  /**
   * How today's session changes for energy, sleep and soreness. The more cautious signal always wins.
   * Returns { level: 'recovery'|'low'|'normal'|'high', dropLastSet, skipAccessories, offerExtra, cardioFactor, skipFinisher, notes }.
   */
  function adjust(o) {
    o = o || {};
    const adj = { level: 'normal', dropLastSet: false, skipAccessories: false, offerExtra: false, cardioFactor: 1, skipFinisher: false, notes: [] };
    const soreness = num(o.soreness);
    if (o.mode === 'stopped' || o.mode === 'light' || soreness === 5) { adj.level = 'recovery'; return adj; }
    const sleep = num(o.sleep);
    const week = num(o.week) || 1;
    const shortSleep = sleep !== null && sleep < 6;
    if (o.energy === 'low') {
      adj.level = 'low';
      adj.dropLastSet = true;
      adj.skipAccessories = true;
      adj.cardioFactor = 0.5;
      adj.skipFinisher = true;
      adj.notes.push(NOTE_LOW);
    } else if (o.energy === 'high') {
      let why = '';
      if (soreness === null) why = 'first';
      else if (soreness >= 3) why = 'you are sore';
      else if (week < 3) why = 'it is your first two weeks';
      else if (shortSleep) why = 'you slept less than 6 hours';
      else if (o.pain) why = 'you reported pain today';
      if (!why) { adj.level = 'high'; adj.offerExtra = true; adj.notes.push(NOTE_HIGH); }
      else adj.notes.push(why === 'first' ? NOTE_SORE_FIRST : `You feel good, but ${why}, so we kept today as planned.`);
    }
    if (shortSleep) adj.notes.push(NOTE_SLEEP);
    if (soreness === 4) { adj.skipFinisher = true; adj.offerExtra = false; if (adj.level === 'high') adj.level = 'normal'; }
    return adj;
  }

  /** The check-in notes for what was really applied today: no "skipped the extras" when nothing was skipped. */
  function notesFor(adj, applied) {
    if (!adj || !Array.isArray(adj.notes)) return [];
    const skipped = applied && Array.isArray(applied.skipped) ? applied.skipped.length : 0;
    const free = !!(applied && applied.noWeights), cardio = !!(applied && applied.cardioOnly);
    return adj.notes.map((n) => (n === NOTE_LOW ? (cardio ? NOTE_LOW_CARDIO : skipped ? n : NOTE_LOW_NO_SKIP) : n === NOTE_SLEEP && free ? NOTE_SLEEP_FREE : n === NOTE_HIGH && cardio ? NOTE_HIGH_CARDIO : n));
  }

  /** Is this plan item an accessory (may be skipped on a low-energy day)? */
  function isAccessory(item, X, hasAccFlags) {
    if (!item || typeof item !== 'object') return false;
    if (hasAccFlags) return item.acc === true;
    return LEGACY_ACC.indexOf(item.ex) >= 0;
  }

  /**
   * Apply an adjustment to today's items. Returns new item objects (input is never changed):
   * { items, skipped: [exId], cardioExtra } where items may carry setsDelta (-1 or +1).
   * ctx: { X, hasAccFlags (boolean; derived from the items when not given), extraAccepted, backLimit, capsOn }
   */
  function applyToItems(items, adj, ctx) {
    ctx = ctx || {};
    adj = adj || {};
    const X = ctx.X || (W().FP && W().FP.exercises) || {};
    const list = (Array.isArray(items) ? items : []).map((it) => Object.assign({}, it));
    const res = { items: list, skipped: [], cardioExtra: 0 };
    if (adj.level === 'recovery') return res;
    const flags = typeof ctx.hasAccFlags === 'boolean' ? ctx.hasAccFlags : list.some((it) => it && it.acc === true);
    if (adj.skipAccessories) {
      let strength = list.filter((it) => !isCardioItem(it, X)).length;
      for (let i = list.length - 1; i >= 0 && strength > MIN_STRENGTH; i--) {
        const it = list[i];
        if (isCardioItem(it, X) || !isAccessory(it, X, flags)) continue;
        res.skipped.unshift(it.ex);
        list.splice(i, 1);
        strength--;
      }
    }
    if (adj.dropLastSet) {
      list.forEach((it) => {
        const ex = exOf(X, it.ex);
        if (!ex || ex.type === 'cardio') return;
        const base = it.sets || ex.sets || 3;
        if (base > 1) it.setsDelta = -1;
      });
    }
    if (adj.offerExtra && ctx.extraAccepted) {
      let n = 0;
      list.forEach((it) => {
        if (n >= 2) return;
        const ex = exOf(X, it.ex);
        if (!ex || ex.type === 'cardio' || ex.fixedSets || ex.amrap) return;
        if (ex.cap && ctx.capsOn) return;
        if (ex.lumbar && ctx.backLimit) return;
        it.setsDelta = 1;
        n++;
      });
      if (!n) res.cardioExtra = 5;
    }
    return res;
  }

  /** Cardio minutes for today: half (rounded to 5, at least 5, optional) on a low day, +5 when the extra went to cardio. */
  function cardioFor(minutes, adj, applied) {
    const m = Number(minutes) || 0;
    if (!m) return { minutes: 0, optional: false };
    if (adj && adj.cardioFactor && adj.cardioFactor < 1) return { minutes: Math.max(5, round5(m * adj.cardioFactor)), optional: true };
    return { minutes: m + ((applied && applied.cardioExtra) || 0), optional: false };
  }

  // ---------------- time of day (pure) ----------------
  /** The warm-up list for a time slot. Early sessions get 3 more easy minutes at the end. Never changes the input. */
  function warmup(list, slot) {
    if (!list || typeof list !== 'object' || slot !== 'early') return list;
    const out = Object.assign({}, list);
    out.items = (Array.isArray(list.items) ? list.items.slice() : []).concat([Object.assign({}, EARLY_ITEM)]);
    out.mins = (Number(list.mins) || 0) + 3;
    return out;
  }
  /** 'HH:MM' from the exact time, else the slot's default, else null. */
  function slotTime(profile) {
    const p = profile || {};
    if (typeof p.trainAt === 'string' && TIME_RE.test(p.trainAt)) return p.trainAt;
    if (has(TIMES, p.trainTime)) return TIMES[p.trainTime][1];
    return null;
  }
  /** '18:30' -> '6:30 pm' (fixed 12-hour format). Empty string for bad input. */
  function fmtTime(t) {
    const m = TIME_RE.exec(String(t || ''));
    if (!m) return '';
    const h = Number(m[1]);
    return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
  }

  // ---------------- calendar file (pure) ----------------
  function icsText(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }
  function utf8Len(ch) {
    const c = ch.codePointAt(0);
    return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  // fold at 75 octets, never inside a character; continuation lines start with one space
  function fold(line) {
    const out = [];
    let cur = '', len = 0, max = 75;
    for (const ch of line) {
      const l = utf8Len(ch);
      if (len + l > max) { out.push(cur); cur = ' '; len = 1; max = 75; }
      cur += ch; len += l;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  const icsLocal = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const icsUtc = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  /** The next date (local) on weekday dow at hh:mm; today counts when that time has not passed. */
  function nextOccurrence(now, dow, hh, mm) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    let add = (dow - d.getDay() + 7) % 7;
    if (add === 0 && d.getTime() <= now.getTime()) add = 7;
    d.setDate(d.getDate() + add);
    return d;
  }
  /**
   * A calendar file with one weekly repeating event per training weekday.
   * o: { days: {0..6: Day}, time: 'HH:MM', minutes (default length), planName, now: Date, uidSeed }
   */
  function buildIcs(o) {
    o = o || {};
    const m = TIME_RE.exec(String(o.time || ''));
    if (!m) return '';
    const hh = Number(m[1]), mm = Number(m[2]);
    const now = o.now instanceof Date ? o.now : new Date(o.now || Date.now());
    const seed = String(o.uidSeed || 'plan').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'plan';
    const days = o.days || {};
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MetaSys//FormPilot//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(o.planName ? 'FormPilot: ' + o.planName : 'FormPilot training')}`];
    WEEK.forEach((dow) => {
      const D = days[dow];
      if (!D || D.rest || !Array.isArray(D.items) || !D.items.length) return;
      const len = Math.max(10, Math.min(240, Math.round(Number(D.mins) || Number(o.minutes) || 60)));
      const start = nextOccurrence(now, dow, hh, mm);
      const summary = `FormPilot: ${D.name || 'Workout'}`;
      lines.push('BEGIN:VEVENT',
        `UID:fp-${dow}-${seed}@formpilot.metasysltd.com`,
        `DTSTAMP:${icsUtc(now)}`,
        `DTSTART:${icsLocal(start)}`,
        `DURATION:PT${len}M`,
        `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[dow]}`,
        `SUMMARY:${icsText(summary)}`,
        `DESCRIPTION:${icsText(D.focus || '')}`,
        'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(summary)}`, 'END:VALARM',
        'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  // ---------------- daily targets (pure) ----------------
  /** The newest bodyweight in kg: the profile weight (dated weightAt) or the latest body log entry; ties go to the log. */
  function weightKg(state) {
    const S = state || {};
    const p = S.profile || {};
    let best = null, bestDate = '';
    const pw = num(p.weightKg);
    if (pw !== null && pw > 0) { best = pw; bestDate = typeof p.weightAt === 'string' ? p.weightAt : ''; }
    const log = Array.isArray(S.body) ? S.body : [];
    let lw = null, ld = '';
    log.forEach((b) => {
      if (!b || typeof b.date !== 'string') return;
      const w = num(b.weight);
      if (w === null || w <= 0) return;
      if (lw === null || b.date >= ld) { lw = w; ld = b.date; }
    });
    if (lw !== null && (best === null || ld >= bestDate)) return lw;
    return best;
  }
  const BMI_LOW = 18.5;
  const GOAL_LOW_NOTE = 'This goal is below a healthy weight for your height. Please talk to a doctor before aiming for it.';
  const TEEN_LOSS_NOTE = 'Under 18, aim to get fitter and stronger rather than lighter. Please talk to a doctor before trying to lose weight.';
  const bmiOf = (kg, cm) => (kg > 0 && cm > 0 ? kg / ((cm / 100) * (cm / 100)) : null);
  /**
   * A caution instead of a countdown when the goal weight is not a safe target: a goal BMI under
   * 18.5, or anyone under 18 aiming to lose weight. Returns the caution text, or '' when the goal
   * looks fine (or there is not enough data to tell).
   */
  function goalCaution(profile, currentKg) {
    const p = profile || {};
    const gw = num(p.goalWeightKg), cm = num(p.heightCm), age = num(p.age);
    const kg = num(currentKg) !== null ? currentKg : num(p.weightKg);
    if (gw === null) return '';
    const goalBmi = bmiOf(gw, cm);
    if (goalBmi !== null && goalBmi < BMI_LOW) return GOAL_LOW_NOTE;
    if (age !== null && age < 18 && kg !== null && gw < kg - 0.4) return TEEN_LOSS_NOTE;
    return '';
  }
  /**
   * The goal that decides how much to eat: 'muscle' | 'strength' | 'general' | 'recomp' | 'fat_loss'. It is the
   * old goal field (profile.js keeps it in step). Eating less than you burn is only for someone who picked fat loss;
   * goals such as stamina, mobility or a habit eat to stay as they are.
   */
  function eatingGoal(profile) {
    const p = profile || {};
    const goals = Array.isArray(p.goals) && p.goals.length ? p.goals : null;
    if (!goals) return has(GOAL_FACTOR, p.goal) ? p.goal : 'general';
    const body = goals.filter((g) => g === 'muscle' || g === 'strength' || g === 'fat_loss');
    if (goals.indexOf('fat_loss') >= 0) return body.length > 1 ? 'recomp' : 'fat_loss';
    return body[0] || 'general';
  }
  /**
   * Estimated daily calories (Mifflin-St Jeor), protein and water. null without weight or height.
   * extra: { weightKg (overrides profile.weightKg), trainingDays (per week) }
   */
  function targets(profile, extra) {
    const p = profile || {};
    extra = extra || {};
    const kg = num(extra.weightKg) !== null ? extra.weightKg : num(p.weightKg);
    const cm = num(p.heightCm);
    if (!kg || !cm || kg <= 0 || cm <= 0) return null;
    const notes = [];
    let age = num(p.age);
    if (age === null) { age = 30; notes.push('Add your age for a better estimate.'); }
    const goal = eatingGoal(p);
    const proteinG = round5(kg * (goal === 'fat_loss' || goal === 'recomp' ? 2.0 : 1.6));
    const waterL = round1(kg * 0.035);
    const waterNote = 'Add about 0.5 L on training days.';
    if (age < 18) return { calories: null, bmr: null, tdee: null, proteinG, waterL, under18: true, notes: notes.concat(['We do not give calorie targets for under 18s.', waterNote]) };
    const s = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
    const bmr = 10 * kg + 6.25 * cm - 5 * age + s;
    let td = Math.round(Number(extra.trainingDays));
    if (!Number.isFinite(td)) td = Math.round(Number(p.daysPerWeek)) || 3;
    td = Math.max(0, Math.min(7, td));
    const tdee = bmr * ACTIVITY[td];
    // never a fat-loss deficit for someone who is already under a healthy weight for their height
    const low = (bmiOf(kg, cm) || 99) < BMI_LOW;
    const factor = low ? Math.max(1, GOAL_FACTOR[goal]) : GOAL_FACTOR[goal];
    if (low && GOAL_FACTOR[goal] < 1) notes.push('Your weight is already low for your height, so this is not a fat-loss target. Please talk to a doctor before eating less.');
    const calories = round10(Math.max(tdee * factor, bmr, 1200));
    notes.push(waterNote);
    return { calories, bmr: Math.round(bmr), tdee: Math.round(tdee), proteinG, waterL, under18: false, notes };
  }

  // ---------------- app glue (call time only) ----------------
  const APP = () => W().FPApp || null;
  function appState() { const a = APP(); try { return a && typeof a.S === 'function' ? a.S() : null; } catch (e) { return null; } }
  function profile() {
    try { if (W().FPProfile && typeof W().FPProfile.get === 'function') return W().FPProfile.get() || {}; } catch (e) { /* fall through */ }
    const S = appState(); return (S && S.profile) || {};
  }
  function isPro() { try { return !!(W().FPAccount && typeof W().FPAccount.isPro === 'function' && W().FPAccount.isPro()); } catch (e) { return false; } }
  function toast(t) { const a = APP(); if (a && typeof a.toast === 'function') a.toast(t); }
  function fmtW(kg) {
    try { if (W().FPProfile && typeof W().FPProfile.fmtW === 'function') return W().FPProfile.fmtW(kg); } catch (e) { /* fall through */ }
    return `${round1(kg)} kg`;
  }
  function todayKey() {
    const a = APP(); if (a && typeof a.todayKey === 'function') return a.todayKey();
    const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function planDays() {
    try { if (W().FPPlans && typeof W().FPPlans.days === 'function') return W().FPPlans.days() || {}; } catch (e) { /* fall through */ }
    return (W().FP && W().FP.days) || {};
  }
  function currentWeek() {
    const a = APP();
    try { if (a && typeof a.week === 'function') return a.week(); } catch (e) { /* fall through */ }
    return 1;
  }
  function trainingCount() {
    if (!W().FPPlans || typeof W().FPPlans.days !== 'function') return Number(profile().daysPerWeek) || 3;
    const d = planDays();
    const n = WEEK.filter((k) => d[k] && !d[k].rest && Array.isArray(d[k].items) && d[k].items.length).length;
    return n || Number(profile().daysPerWeek) || 3;
  }

  /** "Planned for 6:00 am", or '' when no training time is set. */
  function plannedLabel() {
    const t = slotTime(profile());
    return t ? `Planned for ${fmtTime(t)}` : '';
  }
  /** An info card for late sessions (late slot, or an exact time from 7 pm), else ''. */
  function lateTip() {
    const p = profile();
    const t = slotTime(p);
    if (p.trainTime !== 'late' && !(t && t >= '19:00')) return '';
    return `<div class="infocard small fpe-late"><b>🌙 Training late:</b> ${esc(LATE_TIP.replace(/^Training late: /, ''))}</div>`;
  }

  // check-in card
  const declined = {}; // "No thanks" to the extra set, per day, this visit only
  function sessionAdj(s) {
    return adjust({ energy: s.energy, sleep: s.sleep, soreness: s.soreness, week: currentWeek(), pain: Array.isArray(s.pain) && s.pain.length > 0, mode: s.mode });
  }
  const ENERGY_LABEL = { low: 'Low', normal: 'Normal', high: 'High' };
  const SLEEP = [[5, '5 or less'], [6, '6'], [7, '7'], [8, '8'], [9, '9 or more']];
  /** Energy check-in for Today. opts.notes === false leaves the notes out (when Today shows them itself); opts.cardioOnly: no sets today. */
  function checkinCard(s, opts) {
    if (!s || typeof s !== 'object') return '';
    opts = opts || {};
    if (s.mode === 'stopped' || s.mode === 'light' || s.soreness === 5) return '';
    if (!s.energy) {
      return `<div class="card fpe-check fade-in"><h3>How is your energy today?</h3><div class="small mute">Low energy makes today a little lighter. High energy can add ${opts.cardioOnly ? 'a few minutes' : 'an extra set'}.</div>
        <div class="fpe-energy" role="group" aria-label="Energy today">
          <button type="button" data-fpe-energy="low"><span aria-hidden="true">🪫</span>Low</button>
          <button type="button" data-fpe-energy="normal"><span aria-hidden="true">🙂</span>Normal</button>
          <button type="button" data-fpe-energy="high"><span aria-hidden="true">⚡</span>High</button></div>
        <div class="fpe-sleep"><span class="small mute">Sleep last night (optional, hours)</span><div class="fpe-chips" role="group" aria-label="Hours of sleep">${SLEEP.map(([v, l]) => `<button type="button" class="fpe-chip${s.sleep === v ? ' on' : ''}" aria-pressed="${s.sleep === v}" data-fpe-sleep="${v}">${esc(l)}</button>`).join('')}</div></div></div>`;
    }
    const adj = sessionAdj(s);
    const bits = [`Energy: ${ENERGY_LABEL[s.energy] || 'Normal'}`];
    if (typeof s.sleep === 'number') bits.push(`sleep ${s.sleep <= 5 ? '5 h or less' : s.sleep >= 9 ? '9 h or more' : s.sleep + ' h'}`);
    let h = `<div class="card tight fpe-check fpe-done"><div class="row between"><div class="grow"><b>${esc(bits.join(' · '))}</b></div><button type="button" class="btn sm ghost" data-fpe-change>Change</button></div>`;
    if (opts.notes !== false && adj.notes.length) h += adj.notes.map((n) => `<div class="small fpe-note">${esc(n)}</div>`).join('');
    if (adj.offerExtra) {
      if (s.extra === true) h += `<div class="row between fpe-extra"><span class="small">${opts.cardioOnly ? '<b>✓ 5 more minutes</b> added to your cardio.' : '<b>✓ Extra set added</b> to your first two exercises.'}</span><button type="button" class="btn sm ghost" data-fpe-extra="off">Undo</button></div>`;
      else if (!declined[todayKey()]) h += `<div class="row fpe-extra" style="gap:8px"><button type="button" class="btn sm pri" data-fpe-extra="on">${opts.cardioOnly ? 'Add 5 minutes' : 'Add one extra set'}</button><button type="button" class="fpe-link" data-fpe-noextra>No thanks</button></div>`;
    }
    return h + '</div>';
  }
  function writeSession(fn) {
    const a = APP(); if (!a) return;
    let s = null;
    try {
      if (typeof a.session === 'function') s = a.session();
      else { const S = a.S && a.S(); s = S && S.sessions ? S.sessions[a.todayKey ? a.todayKey() : todayKey()] : null; }
    } catch (e) { s = null; }
    if (!s) { toast('Start today\'s session first.'); return; }
    fn(s);
    if (typeof a.save === 'function') a.save();
    if (typeof a.route === 'function') a.route();
  }
  // Clearing an answer writes an explicit "not answered" value (null, or false for the extra set)
  // instead of deleting the key: cloud sync fills missing keys from the other phone, so a deleted
  // answer would come back on the next sync. null and false are treated as unanswered everywhere.
  function mountCheckin(root) {
    root = root || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    root.querySelectorAll('[data-fpe-energy]').forEach((b) => (b.onclick = () => {
      const v = b.dataset.fpeEnergy;
      if (!ENERGY_LABEL[v]) return;
      writeSession((s) => { s.energy = v; if (v !== 'high') s.extra = false; });
    }));
    root.querySelectorAll('[data-fpe-sleep]').forEach((b) => (b.onclick = () => {
      const v = Number(b.dataset.fpeSleep);
      writeSession((s) => { if (s.sleep === v) s.sleep = null; else if (v >= 3 && v <= 12) s.sleep = v; });
    }));
    root.querySelectorAll('[data-fpe-change]').forEach((b) => (b.onclick = () => {
      delete declined[todayKey()];
      writeSession((s) => { s.energy = null; s.sleep = null; s.extra = false; });
    }));
    root.querySelectorAll('[data-fpe-extra]').forEach((b) => (b.onclick = () => {
      const on = b.dataset.fpeExtra === 'on';
      writeSession((s) => { s.extra = on; });
    }));
    root.querySelectorAll('[data-fpe-noextra]').forEach((b) => (b.onclick = () => {
      declined[todayKey()] = true;
      const a = APP(); if (a && typeof a.route === 'function') a.route();
    }));
  }

  // calendar
  function calendarButton() {
    return `<button type="button" class="btn block fpe-ics" data-fpe-ics>Add training days to my calendar</button>`;
  }
  function hashSeed(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function downloadIcs() {
    const p = profile();
    const time = slotTime(p);
    if (!time) { toast('Pick a training time in your profile first.'); return false; }
    const days = planDays();
    let planName = '', planId = 'plan';
    try { if (W().FPPlans && typeof W().FPPlans.active === 'function') { const a = W().FPPlans.active(); planName = a.name || ''; planId = a.id || planId; } } catch (e) { /* optional */ }
    const ics = buildIcs({ days, time, minutes: 60, planName, now: new Date(), uidSeed: hashSeed(planId) });
    if (!ics || ics.indexOf('BEGIN:VEVENT') < 0) { toast('Your plan has no training days yet.'); return false; }
    try {
      const nav = W().navigator || {};
      const standalone = !!(nav.standalone || (W().matchMedia && W().matchMedia('(display-mode: standalone)').matches));
      const ios = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
      if (ios && standalone) {
        // A home-screen app opens new windows in a separate Safari view, where a blob: link from
        // this page does not exist. A data: link carries the whole file with it. This path cannot be
        // confirmed from here, so the message does not claim it worked.
        const opened = W().open('data:text/calendar;charset=utf-8,' + encodeURIComponent(ics), '_blank');
        toast(opened
          ? 'Opening your calendar. If it does not open, open FormPilot in Safari and tap this button again.'
          : 'Could not open the calendar here. Open FormPilot in Safari and tap this button again.');
        return !!opened;
      }
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'formpilot-training.ics'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('Calendar file ready. Open it to add your training days.');
      return true;
    } catch (e) {
      toast('Could not make the calendar file on this device.');
      return false;
    }
  }
  function mountCalendar(root) {
    root = root || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    root.querySelectorAll('[data-fpe-ics]').forEach((b) => (b.onclick = () => downloadIcs()));
  }

  // targets
  /** Daily targets card for 'today' or 'profile'. Pro only; a locked row on the profile for free users. */
  function targetsCard(placement) {
    const onProfile = placement === 'profile';
    if (!isPro()) {
      return onProfile ? `<button type="button" class="card fpe-locked" data-fpe-pw="targets"><span class="grow"><b>Daily food and water targets</b> · Pro</span><span class="chip acc">Pro</span></button>` : '';
    }
    const p = profile();
    const S = appState() || { profile: p, body: [] };
    const kg = weightKg({ profile: p, body: S.body });
    const t = targets(p, { weightKg: kg, trainingDays: trainingCount() });
    if (!t) return onProfile ? `<div class="card fpe-targets"><h3>Daily targets (estimates)</h3><div class="small mute">Add your height and weight above to see how much to eat and drink each day for your goal.</div></div>` : '';
    let goal = '';
    const gw = num(p.goalWeightKg);
    const caution = goalCaution(p, kg);
    if (gw !== null && kg && !caution) {
      const diff = Math.abs(gw - kg);
      goal = diff < 0.5 ? 'You are at your goal weight.' : `${fmtW(diff)} to go`;
    }
    return `<div class="card fpe-targets"><div class="row between"><h3 style="margin:0">Daily targets (estimates)</h3>${goal ? `<span class="chip acc">${esc(goal)}</span>` : ''}</div>
      <div class="fpe-tgrid">
        <div><b>${t.calories === null ? 'Not shown' : esc(t.calories.toLocaleString('en-US'))}</b><span>${t.calories === null ? 'calories' : 'calories a day'}</span></div>
        <div><b>${esc(t.proteinG)} g</b><span>protein a day</span></div>
        <div><b>${esc(t.waterL)} L</b><span>water a day</span></div></div>
      ${caution ? `<div class="yellowcard small fpe-goalwarn">${esc(caution)}</div>` : ''}
      ${t.notes.map((n) => `<div class="small mute">${esc(n)}</div>`).join('')}
      <div class="small mute fpe-disc">${esc(TARGETS_DISCLAIMER)}</div></div>`;
  }
  function mountTargets(root) {
    root = root || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    root.querySelectorAll('[data-fpe-pw]').forEach((b) => (b.onclick = () => {
      const A = W().FPAccount;
      if (A && typeof A.paywall === 'function') A.paywall(b.dataset.fpePw || 'targets');
      else location.hash = '#/pro';
    }));
  }

  const api = {
    // pure
    adjust, notesFor, applyToItems, isAccessory, cardioFor, warmup, slotTime, fmtTime, buildIcs, targets, eatingGoal, weightKg, goalCaution,
    // app
    plannedLabel, lateTip, checkinCard, mountCheckin, calendarButton, downloadIcs, mountCalendar, targetsCard, mountTargets,
    TIMES: Object.keys(TIMES).map((k) => ({ key: k, label: TIMES[k][0], time: TIMES[k][1] })),
    LEGACY_ACC: LEGACY_ACC.slice(),
  };
  if (typeof window !== 'undefined') window.FPPersonal = api;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
})();
