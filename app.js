/* FormPilot app. Workouts live on this device (localStorage); signed-in Pro users also sync through account.js.
   Optional modules (each may be missing and the app keeps working): FPProfile, FPPlans, FPProgram, FPPersonal,
   FPSupport, FPPlay (Google Play app billing), FPAI (AI coach), FPAccount, FPAds. */
(function () {
  'use strict';
  const FP = window.FP, X = FP.exercises;
  // data.js copy still has em dashes; user-facing text must not, so soften them once at startup.
  (function undash(o, key, seen) {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    Object.keys(o).forEach((k) => {
      const v = o[k];
      if (typeof v === 'string') { if (v.indexOf('\u2014') >= 0) o[k] = v.replace(/\s*\u2014\s*/g, k === 'name' || key === 'name' ? ': ' : ', '); }
      else if (v && typeof v === 'object') undash(v, k, seen);
    });
  })(FP, '', new Set());
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const KEY = 'formpilot.v1';

  // ---------------- dates ----------------
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  // A workout that runs past midnight stays on the day it started: until 4 am, and for 90 minutes after the
  // last thing logged (a set, or pain reported), "today" is still yesterday, unless the new day has sets of its own.
  const LATE_MS = 90 * 60000;
  function lastActive(s) {
    let t = 0;
    Object.values((s && s.sets) || {}).forEach((a) => (Array.isArray(a) ? a : []).forEach((x) => { if (x && x.t > t) t = x.t; }));
    ((s && Array.isArray(s.pain) && s.pain) || []).forEach((x) => { if (x && x.t > t) t = x.t; });
    return t;
  }
  function todayKey() {
    const d = new Date(), k = keyOf(d);
    if (d.getHours() >= 4 || !S || !S.sessions || lastActive(S.sessions[k])) return k;
    const y = addDays(k, -1), gap = d.getTime() - lastActive(S.sessions[y]);
    return gap >= 0 && gap < LATE_MS ? y : k;
  }
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);
  const mondayOf = (k) => { const d = fromKey(k); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return keyOf(d); };
  const shortDate = (k) => fromKey(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const niceDate = (k) => fromKey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  // ---------------- state ----------------
  const defaults = () => ({
    v: 1, created: todayKey(), onboarded: false, startDate: mondayOf(todayKey()),
    settings: { rest: 75, coach: false, voice: true, theme: 'system', rotWeeks: 5, caps: { leg_press: 30, leg_extension: 20, leg_curl: 30, calf_raise: 0 } },
    sessions: {}, body: [], rot: {}, rotStart: {}, custom: {}, sugHide: {}, log: [], daily: {},
  });
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = defaults(); }
  S.settings = Object.assign(defaults().settings, S.settings || {});
  S.settings.caps = Object.assign(defaults().settings.caps, S.settings.caps || {});
  // ---------------- optional modules ----------------
  const mod = (n) => window[n] || null;
  function tryMod(n, fn, fallback) { const m = mod(n); if (!m) return fallback; try { return fn(m); } catch (e) { if (window.console) console.error(n, e); return fallback; } }
  const planDays = () => tryMod('FPPlans', (P) => P.days(), null) || FP.days;
  const legacy = () => tryMod('FPPlans', (P) => P.isLegacy(), true) !== false;
  const isPro = () => !!tryMod('FPAccount', (A) => A.isPro(), false);
  function paywall(key) { if (!tryMod('FPAccount', (A) => { A.paywall(key); return true; }, false)) toast('This is part of FormPilot Pro.'); }
  // without the profile module the app keeps its original, protective behaviour (back alerts and caps on)
  const limits = () => tryMod('FPProfile', (P) => P.limits(), null) || { back: true, knees: false, shoulders: false, neck: true };
  // caps are on with a lower-back or knee limit, and always on the back-friendly 6-day plan (built around them)
  const capsOn = () => tryMod('FPProfile', (P) => P.capsActive(), true) !== false || legacy();
  const units = () => (tryMod('FPProfile', (P) => P.units(), 'kg') === 'lb' ? 'lb' : 'kg');
  const fromKg = (kg) => { const v = tryMod('FPProfile', (P) => P.fromKg(kg), undefined); return v === undefined ? (kg == null || kg === '' ? null : Math.round(Number(kg) * 10) / 10) : v; };
  const fmtW = (kg, opt) => { const v = tryMod('FPProfile', (P) => P.fmtW(kg, opt), undefined); if (v !== undefined) return v; const n = fromKg(kg); return n === null ? '' : opt && opt.unit === false ? String(n) : n + ' kg'; };
  const toKg = (v) => { const r = tryMod('FPProfile', (P) => P.toKg(v), undefined); if (r !== undefined) return r; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  // Pounds: dumbbells and plates come in steps of 2.5 or 5 lb, so weights the app suggests land on one. Only for lb users.
  const LB = 2.20462, lbStep = (ex) => Math.max(2.5, Math.round(((ex.inc || 1) * LB) / 2.5) * 2.5);
  /** A suggested weight (kg) moved to a weight that exists in lb. down: never up. cap (kg): never above it. */
  function realWeight(ex, kg, cap, down) {
    if (units() !== 'lb' || !(kg > 0)) return kg;
    const st = lbStep(ex), n = (kg * LB) / st;
    let v = Math.max(st, (down ? Math.floor(n + 1e-3) : Math.round(n)) * st);
    if (cap !== null && cap !== undefined) while (v > 0 && (toKg(v) || 0) > cap + 1e-6) v -= st;
    return v > 0 ? toKg(v) : kg;
  }
  // a weight typed in lb comes back as typed: only one that was logged in kg is moved to a real lb weight
  const typedLb = (kg) => { const v = kg * LB; return Math.abs(v - Math.round(v * 2) / 2) < 0.01; };
  const wv = (kg) => (units() === 'lb' ? kg * 2.20462 : kg); // a kg total (volume) in display units
  const adSlot = (placement) => tryMod('FPAds', (A) => A.slot(placement), '') || '';
  const migrateBanner = () => tryMod('FPAccount', (A) => A.maybeMigrateBanner(), '') || '';
  // Static edition (config.js: the old address before the new server is live). No /api calls and no
  // sign-in, Pro, AI, support form or move screens; everything on the phone works as normal.
  const staticEdition = () => !!tryMod('FP_CONFIG', (C) => typeof C.staticEdition === 'function' && C.staticEdition() === true, false);
  const coachOn = () => !!S.settings.coach && isPro();

  // Every change to a day's session stamps s.u (sync merges by it). Sessions are compared with their last
  // saved form; a session whose u changed meanwhile was written by a sync merge and is left alone.
  const SIG = {};
  const dropU = (k, v) => (k === 'u' ? undefined : v);
  function stampSessions(fromSync, now) {
    Object.keys(S.sessions || {}).forEach((k) => {
      const s = S.sessions[k]; if (!s || typeof s !== 'object') return;
      const sig = JSON.stringify(s, dropU), prev = SIG[k];
      if (!fromSync && ((!prev && !s.u) || (prev && prev.sig !== sig && prev.u === s.u))) s.u = now;
      SIG[k] = { sig, u: s.u };
    });
  }
  // "Erase everything": all workout data on this phone, including the spare copy from the last import, the sync
  // bookkeeping (a stale copy made the emptied phone look freshly edited, and win over the cloud) and the AI chat.
  const ERASE = [KEY, KEY + '.bak', 'formpilot.sync', 'formpilot.edits', 'formpilot.ai', 'formpilot.aichat', 'formpilot.planDraft', 'formpilot.supportDraft', 'formpilot.rest', 'formpilot.steps', 'formpilot.planAnswers'];
  let erased = false; // set just before the reload: nothing may write the old data back
  /** Save state. opts.fromSync: account.js writing merged data (no stamps, no new sync). */
  function save(opts) {
    if (erased) return;
    const fromSync = !!(opts && opts.fromSync), now = Date.now();
    stampSessions(fromSync, now);
    if (!fromSync) S.updatedAt = now;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save. Is the phone storage full?'); }
    if (!fromSync) tryMod('FPAccount', (A) => A.scheduleSync(), null);
  }
  function hydrateSigs() { Object.keys(SIG).forEach((k) => delete SIG[k]); stampSessions(true, 0); }
  hydrateSigs();
  const logEvent = (type, data) => { S.log.push(Object.assign({ date: todayKey(), type }, data)); };

  const week = () => Math.max(1, Math.floor(daysBetween(S.startDate, todayKey()) / 7) + 1);
  function session(k) {
    k = k || todayKey();
    if (!S.sessions[k]) S.sessions[k] = { dow: fromKey(k).getDay(), soreness: null, mode: 'normal', checks: {}, sets: {}, done: false, pain: [], stopped: {} };
    return S.sessions[k];
  }
  const peekSession = (k) => S.sessions[k || todayKey()];
  // something was done that day: a set, or at least most of a warm-up
  const trained = (s) => !!s && (s.done || anySets(s) || Object.keys(s.checks || {}).length > 2);
  const anySets = (s) => Object.values((s && s.sets) || {}).some((a) => a && a.length);
  /**
   * The day counts as a workout: finished, one exercise done in full, or half of the day's sets logged. A single set or
   * a few warm-up ticks do not, so Progress and Today ("6 of 6 left") say the same.
   */
  function attended(s, k) {
    if (!s) return false;
    if (s.done) return true;
    if (Object.keys(s.checks || {}).some((c) => /^c_/.test(c) && s.checks[c])) return true; // cardio ticked off
    if (!anySets(s)) return false;
    k = k || todayKey();
    const n = (id) => (Array.isArray(s.sets[id]) ? s.sets[id].length : 0);
    const now = k === todayKey(), own = ownDay(k);
    const items = now ? todayModel().items : own ? own.items : dayItems(typeof s.dow === 'number' ? s.dow : fromKey(k).getDay());
    // the sets asked for: two in the first two weeks, one less on a low-energy day
    const need = (id, it) => {
      if (now && it) return planSets(X[id], it);
      const base = (it && it.sets) || X[id].sets || 3, few = !X[id].fixedSets && daysBetween(S.startDate, k) < 14;
      return Math.max(1, (few ? Math.min(2, base) : base) - (s.energy === 'low' ? 1 : 0));
    };
    const full = Object.keys(s.sets).some((id) => n(id) && !(s.stopped && s.stopped[id]) && (!X[id] ? n(id) >= 3 : isCardio(X[id]) || n(id) >= need(id, items.find((it) => it.ex === id))));
    if (full) return true;
    const lifts = items.filter((it) => X[it.ex] && !isCardio(X[it.ex]));
    return lifts.length > 0 && 2 * Object.keys(s.sets).reduce((a, id) => a + n(id), 0) >= lifts.reduce((a, it) => a + need(it.ex, it), 0);
  }

  // ---------------- plan resolution ----------------
  function chainOf(id) { return FP.chains.find((c) => c.ids.includes(id)); }
  const dayOf = (dow) => planDays()[dow] || FP.days[dow];
  // The brother's own adds, swaps and rotation belong to the original plan only.
  function dayItems(dow) {
    const D = dayOf(dow); if (!D || !Array.isArray(D.items)) return [];
    const leg = legacy();
    const cu = (leg && S.custom[dow]) || { adds: [], swaps: {} };
    const list = [];
    D.items.filter((it) => X[it.ex]).forEach((it) => {
      let ex = it.ex, rotated = false, sw = null;
      if (leg && it.slot && S.rot[it.slot] && X[S.rot[it.slot]]) { ex = S.rot[it.slot]; rotated = ex !== it.ex; }
      if (cu.swaps && cu.swaps[it.ex]) { sw = cu.swaps[it.ex]; ex = sw.ex; }
      list.push(Object.assign({}, it, { ex, orig: it.ex, rotated, swap: sw }));
      (cu.adds || []).filter((a) => a.after === it.ex).forEach((a) => list.push({ ex: a.ex, added: a, sets: a.sets }));
    });
    (cu.adds || []).filter((a) => !D.items.some((i) => i.ex === a.after)).forEach((a) => list.push({ ex: a.ex, added: a, sets: a.sets }));
    return list.filter((it) => X[it.ex]);
  }
  // ---------------- train anywhere: what the person has, and "Train something else today" ----------------
  const PLACE_NAME = { home: 'At home', gym: 'Gym', outdoors: 'Outdoors' };
  /** The profile with places, kit and styles filled in (a profile from before those answers is read from its equipment). */
  function me() {
    const p = tryMod('FPProfile', (P) => { const g = P.get() || {}; return Object.assign({}, g, typeof P.normalize === 'function' ? P.normalize(g) : null); }, null) || {};
    const list = (v, d) => (Array.isArray(v) && v.length ? v : d), away = p.equipment === 'dumbbells' || p.equipment === 'home';
    return Object.assign({}, p, {
      places: list(p.places, [away ? 'home' : 'gym']), styles: list(p.styles, ['weights']),
      kit: Array.isArray(p.kit) ? p.kit : p.equipment === 'dumbbells' ? ['dumbbells', 'bench'] : away ? ['dumbbells'] : [],
    });
  }
  /** Everything that can be used on day D (its place, else the profile's places): kit names plus gym and outdoors. */
  function haveOn(D) {
    const p = me(), places = D && PLACE_NAME[D.place] ? [D.place] : p.places;
    const out = new Set(p.kit);
    if (places.includes('gym')) ['gym', 'dumbbells', 'bench', 'bands', 'pullup_bar', 'dip_bars', 'bike', 'treadmill', 'rower', 'rope'].forEach((k) => out.add(k));
    if (places.includes('outdoors') || p.places.includes('outdoors')) out.add('outdoors');
    return out;
  }
  // a ready-made plan for a full gym keeps its bike, whatever the profile says
  const gymTemplate = () => tryMod('FPPlans', (P) => { const a = P.active(), t = a && a.kind === 'template' && P.templates().find((x) => 'tpl:' + x.id === a.id); return !!t && t.equipment === 'gym'; }, false);
  const gymPlan = (D) => !(D && PLACE_NAME[D.place]) && (legacy() || gymTemplate());
  const hasBike = (D) => { if (gymPlan(D) || !mod('FPProfile')) return true; const h = haveOn(D); return h.has('gym') || h.has('bike'); };
  /** Can this move be done on day D, with the person's body limits? */
  function fits(exId, D) {
    const ex = X[exId]; if (!ex) return false;
    const L = limits(), have = haveOn(D);
    if ((ex.lumbar && L.back) || (ex.avoid || []).some((k) => L[k])) return false;
    if (Array.isArray(ex.needs)) return !ex.needs.length || ex.needs.some((alt) => alt.every((k) => have.has(k)));
    const q = tryMod('FPPlans', (P) => P.equipOf(exId), 'bodyweight');
    return q === 'bodyweight' || have.has('gym') || (q === 'dumbbells' && have.has('dumbbells') && (have.has('bench') || !/bench/i.test(ex.equip || '')));
  }
  const DAY_MEMO = new WeakMap();
  /** A day made for one date, cleaned like a plan's day (it may come from a sync or a backup file). null when unusable. */
  function cleanOwn(raw, dow) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    let d = tryMod('FPPlans', (P) => P.cleanDay(raw, dow), undefined);
    if (d === undefined) { const items = raw.items.filter((it) => it && X[it.ex]); d = { name: String(raw.name || 'Workout'), focus: String(raw.focus || ''), mins: Number(raw.mins) || 0, warm: raw.warm, cool: raw.cool, items, cardio: raw.cardio }; }
    if (!d || d.rest || !d.items.length) return null;
    if (PLACE_NAME[raw.place]) d.place = raw.place;
    // the lighter mark of the original plan's Friday press survives an exercise change
    d.items.forEach((it) => { const o = raw.items.find((r) => r && r.ex === it.ex); if (o && o.lighter > 0.5 && o.lighter < 1) it.lighter = o.lighter; });
    return d;
  }
  /** "Train something else today": the day stored for that date only, or null when the plan's day counts. */
  function ownDay(k) {
    const s = S.sessions[k || todayKey()], raw = s && s.day;
    if (!raw || typeof raw !== 'object') return null;
    if (!DAY_MEMO.has(raw)) DAY_MEMO.set(raw, cleanOwn(raw, s.dow));
    return DAY_MEMO.get(raw);
  }
  const todayDay = () => ownDay() || dayOf(curDow());
  /** The items of the day in use today, before the check-in changes anything. */
  const todayItems = (dow) => { const own = ownDay(); return own ? own.items.map((it) => Object.assign({}, it, { orig: it.ex })) : dayItems(dow); };
  /**
   * Put a day in place of the plan's day, for today only (null: back to the plan). Logged sets always stay.
   * Ticks belong to the day they were made on, so they are put aside and come back with the plan's own day.
   * s.dow is left alone: it says which day of the plan counts today (a missed day may have been picked), so going
   * back lands on the workout the person came from.
   * Cleared fields are written as null, not deleted: a sync fills missing fields from the other phone.
   */
  function setOwnDay(day, keepTicks) {
    const s = session();
    const cardioTicks = Object.keys(s.checks || {}).filter((k) => /^c_/.test(k)).reduce((o, k) => { o[k] = true; return o; }, {});
    if (day) {
      if (!keepTicks) {
        if (!s.own) s.own = { checks: s.checks || {}, done: !!s.done };
        s.checks = cardioTicks; s.done = false;
      }
      s.day = day;
    } else {
      const own = s.own && typeof s.own === 'object' ? s.own : null;
      s.day = null; s.own = null;
      if (own) {
        s.checks = Object.assign({}, own.checks && typeof own.checks === 'object' ? own.checks : {}, cardioTicks);
        s.done = own.done === true;
      }
    }
    if (!keepTicks) { delete goWarm[todayKey()]; keepSteps(); todayAll = false; }
    G = null;
    save();
  }
  // a plan item may override the rep range ([lo, hi], same shape as ex.reps)
  const repsOf = (ex, item) => (item && Array.isArray(item.reps) && item.reps.length === 2 ? item.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12]);
  const repsText = (ex, item) => { const r = repsOf(ex, item); return r[0] === r[1] ? String(r[0]) : r.join('–'); };
  // exercise objects carry no id: look it up once (for the weekly review adjustments)
  const ID_OF = new Map(Object.keys(X).map((id) => [X[id], id]));
  /** Today's change from the weekly review (FPAI, S.aiAdj): null or { kg, setsDelta, deload, deloadFrom }. */
  function aiAdj(exId) {
    if (!exId || !mod('FPAI')) return null;
    const a = tryMod('FPAI', (A) => A.adjFor(exId, todayKey()), null);
    return a && typeof a === 'object' ? a : null;
  }
  // today's sets: the plan's sets, 2 in weeks 1 and 2, then the energy check-in's +1 / -1 and the weekly
  // review's one set less (never below 1)
  function planSets(ex, item) {
    const base = (item && item.sets) || ex.sets || 3;
    const n = ex.fixedSets ? base : week() <= 2 ? Math.min(2, base) : base;
    const adj = aiAdj((item && item.ex) || ID_OF.get(ex));
    const delta = ((item && item.setsDelta) || 0) + (adj && adj.setsDelta ? adj.setsDelta : 0);
    return delta ? Math.max(1, n + delta) : n;
  }
  function cardioMinutes(ex, item) {
    if (item && item.dayMinutes) return item.dayMinutes; // already adjusted for today's energy
    if (item && item.minutes) return item.minutes; // the person's own plan says how long: no weekly ramp, no ceiling
    let m = ex.minutes || 10;
    if (ex.minutesWeeklyAdd) m = Math.min(ex.minutesMax || 99, m + ex.minutesWeeklyAdd * (week() - 1));
    return m;
  }
  const isCardio = (ex) => ex.type === 'cardio';
  // a band has no weight to log, so those moves count reps only
  const bandMove = (ex) => Array.isArray(ex.needs) && ex.needs.length > 0 && ex.needs.every((alt) => alt.includes('bands'));
  const usesWeight = (ex) => ex.start !== null && ex.start !== undefined && !bandMove(ex);
  // a real starting weight: the calf raise and the static split squat may take one but start at bodyweight
  const weighted = (ex) => !!ex && !isCardio(ex) && usesWeight(ex) && (ex.start > 0 || ex.week2Start > 0);
  const isStretch = (ex) => !!ex && (ex.style === 'mobility' || ex.g === 'mobility');
  const eachSide = (ex) => ex.type === 'perSide' || ex.sides === true;

  // history
  function history(exId, beforeKey) {
    return Object.keys(S.sessions).sort().filter((k) => (!beforeKey || k < beforeKey) && S.sessions[k].sets && S.sessions[k].sets[exId] && S.sessions[k].sets[exId].length)
      .map((k) => ({ date: k, sets: S.sessions[k].sets[exId] }));
  }
  // Free shows the last 4 weeks of history on screen; everything stays stored and still drives prefill.
  const HIST_DAYS = 28;
  const histFrom = () => (isPro() ? '' : addDays(todayKey(), -(HIST_DAYS - 1)));
  const visHistory = (exId) => { const f = histFrom(); return history(exId).filter((h) => h.date >= f); };
  // weight caps only apply when the profile has a lower-back or knee limit
  const capFor = (ex) => (ex.cap && capsOn() ? S.settings.caps[ex.cap] : null);
  const capText = (cap) => (cap ? fmtW(cap) : 'bodyweight only');
  // exercise notes are written in kg: show them in pounds for lb users ("6–8 kg each" -> "13–18 lb each")
  const kgText = (t, step) => (units() !== 'lb' ? String(t) : String(t).replace(/(\d+(?:\.\d+)?)(\s*[–-]\s*(\d+(?:\.\d+)?))?\s*kg\b/g, (m, a, r, b) => {
    const lb = (x) => (step ? Math.max(step, Math.round((Number(x) * LB) / step) * step) : Math.round(Number(x) * LB)); // step: a starting weight, in weights that exist
    return b && lb(a) !== lb(b) ? `${lb(a)}–${lb(b)} lb` : `${lb(b || a)} lb`;
  }));
  // the "Capped at" note shows the person's real cap, and only when caps apply to them
  function cautionsFor(ex) {
    const cap = capFor(ex);
    return ex.cautions.map((c) => {
      if (!/^(Capped at |Bodyweight only until )/.test(c.t)) return Object.assign({}, c, { t: kgText(c.t) });
      if (cap === null || cap === undefined) return null;
      return Object.assign({}, c, { t: `${cap ? `Capped at ${capText(cap)}` : 'Bodyweight only'} until you raise it in Settings.` });
    }).filter(Boolean);
  }
  function roundTo(w, step) { return Math.round(w / step) * step; }
  function defaultWeight(exId) {
    const ex = X[exId];
    if (!usesWeight(ex)) return 0;
    let w = ex.start;
    if (ex.week2Start && week() >= 2) w = ex.week2Start;
    return w;
  }
  // The plan's lighter day (Friday chest press at about 90%) takes its weight from the last normal day, and never
  // sets the weight for the next normal day (or the weights would creep down week after week).
  function normalDays(exId, list) {
    const light = [0, 1, 2, 3, 4, 5, 6].filter((d) => dayItems(d).some((it) => it.ex === exId && it.lighter));
    if (!light.length) return list;
    const dowOf = (k) => { const s = S.sessions[k]; return ownDay(k) ? -1 : s && typeof s.dow === 'number' ? s.dow : fromKey(k).getDay(); };
    return list.filter((h) => !light.includes(dowOf(h.date)));
  }
  function prefill(exId, idx, item) {
    const ex = X[exId];
    const all = history(exId, todayKey()), normal = normalDays(exId, all);
    const prev = normal.length ? normal[normal.length - 1] : all[all.length - 1];
    const lastSet = prev && (prev.sets[idx] || prev.sets[prev.sets.length - 1]);
    let w = lastSet ? lastSet.w : defaultWeight(exId);
    // bodyweight in week 1 as told, then the plan's first real weight (hip thrust)
    if (lastSet && !lastSet.w && ex.week2Start && week() >= 2 && prev.date < addDays(S.startDate, 7)) w = ex.week2Start;
    let r = lastSet ? lastSet.r : (ex.amrap ? 10 : repsOf(ex, item)[0] || 10);
    // weekly review: a chosen weight for the next workout of this exercise, or an easier week (10% lighter
    // than the last weight from before it, rounded down to the exercise's step; FPAI.reviewWeight). The
    // safety cap below still wins.
    const adj = usesWeight(ex) ? aiAdj(exId) : null;
    if (adj) w = tryMod('FPAI', (A) => A.reviewWeight(w, ex.inc || 2.5, prev ? prev.date : null, adj), w);
    if (item && item.lighter && normal.length && w > 0) { const inc = ex.inc || 2.5; w = Math.max(0, Math.min(roundTo(w * item.lighter, inc), w - inc)); }
    const cap = capFor(ex); if (cap !== null && cap !== undefined && w > cap) w = cap;
    const chosen = adj && typeof adj.kg === 'number'; // the weight on the review's own button stays exactly that
    if (!chosen && !(lastSet && w === lastSet.w && typedLb(w))) w = realWeight(ex, w, cap, !!(adj && adj.deload) || !!(item && item.lighter));
    return { w, r };
  }
  function progression(exId, item) {
    const ex = X[exId]; if (!usesWeight(ex) || ex.amrap || isCardio(ex)) return null;
    if (item && item.lighter) return null;
    const h = normalDays(exId, history(exId, todayKey())).slice(-2);
    if (h.length < 2) return null;
    const top = repsOf(ex, item)[1];
    const hit = h.every((s) => s.sets.length >= planSetsFor(s.date, ex, item) && s.sets.every((x) => x.r >= top && x.e !== 0));
    if (!hit) return null;
    const lastW = Math.max(...h[1].sets.map((s) => s.w || 0));
    if (!lastW && !ex.start) return null; // a bodyweight move (calf raise): adding weight is the person's own choice
    const st = lbStep(ex), next = units() === 'lb' ? toKg((Math.floor((lastW * LB) / st + 0.02) + 1) * st) : Math.round((lastW + (ex.inc || 1)) * 100) / 100;
    const cap = capFor(ex);
    if (cap !== null && cap !== undefined && next > cap) return { capped: true, cap, lastW };
    return { next, lastW };
  }
  function planSetsFor(dateKey, ex, item) {
    const own = ownDay(dateKey), id = ID_OF.get(ex);
    if (own) item = own.items.find((it) => it.ex === id) || item;
    const base = (item && item.sets) || ex.sets || 3;
    if (ex.fixedSets) return base;
    const wk = Math.max(1, Math.floor(daysBetween(S.startDate, dateKey) / 7) + 1);
    return wk <= 2 ? Math.min(2, base) : base;
  }

  /**
   * A move without weight gets harder by changing the move. Every set at the top of the range with an easy or just
   * right effort: the exercise's "harder" one. Two sessions in a row that failed: its "easier" one. Only a tip.
   * Returns { dir: 'harder' | 'easier', from, to } or null.
   */
  // the first exercises carry no steps of their own
  const STEPS = {
    push_up: { easier: 'knee_push_up', harder: 'wide_push_up' }, glute_bridge: { harder: 'single_leg_bridge' }, calf_raise: { harder: 'single_leg_calf_raise' },
    split_squat: { easier: 'chair_squat', harder: 'bulgarian_split_squat' }, walking_lunge: { easier: 'split_squat', harder: 'bulgarian_split_squat' },
  };
  const stepOf = (exId, dir) => (X[exId] || {})[dir] || (STEPS[exId] || {})[dir] || null;
  function levelTip(exId, item, D) {
    const ex = X[exId];
    if (!ex || isCardio(ex) || isStretch(ex) || ex.type === 'time' || weighted(ex)) return null;
    const h = history(exId).slice(-2), last = h[h.length - 1];
    if (!last || last.sets.some((x) => x.w > 0)) return null;
    if (last.date === todayKey() && last.sets.length < planSets(ex, item)) return null; // in the middle of it: no advice yet
    const amrap = ex.amrap && !(item && item.reps); // no fixed range: 5 is a hard day, 20 is ready for more
    const [lo, hi] = amrap ? [5, 20] : repsOf(ex, item);
    const ready = last.sets.length >= planSetsFor(last.date, ex, item) && last.sets.every((x) => x.r >= hi && x.e >= 2);
    const failed = (d) => d.sets.some((x) => x.e === 0) || d.sets.every((x) => x.r < lo);
    const dir = ready ? 'harder' : h.length === 2 && h.every(failed) ? 'easier' : null;
    const to = dir && stepOf(exId, dir);
    if (!to || !fits(to, D)) return null;
    const hid = S.sugHide['lvl:' + exId]; if (hid && hid > todayKey()) return null;
    return { dir, from: exId, to };
  }

  // ---------------- audio / voice ----------------
  let AC = null;
  function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
  function beep(f, d, v) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = f || 880;
    g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(v || 0.25, a.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (d || 0.15));
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + (d || 0.15) + 0.02);
  }
  function say(t) {
    if (!S.settings.voice || !window.speechSynthesis || !t) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.05; speechSynthesis.speak(u); } catch (e) { }
  }
  // Recorded coach voice (ElevenLabs). Clips are decoded into the same WebAudio context as the beeps,
  // which iOS unlocks on the first tap. Falls back to the phone's built-in voice if a clip is missing.
  const CLIPS = ['push', 'pull', 'up', 'squeeze', 'hold', 'lower', 'down', 'drive', 'back', 'reach', 'brace', 'rest', 'ten', 'go', 'switch', 'time', 'lastset', 'complete', 'coachon', 'pain'];
  const VBUF = {}; let vSrc = null;
  function loadClip(k) {
    if (VBUF[k]) return VBUF[k];
    const a = audio(); if (!a) return null;
    VBUF[k] = fetch('voice/' + k + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => new Promise((res, rej) => a.decodeAudioData(b, res, rej))).catch(() => { delete VBUF[k]; return null; });
    return VBUF[k];
  }
  function preloadVoice() { if (S.settings.voice) CLIPS.forEach(loadClip); }
  let vUntil = 0;
  // minor = a tempo cue: it never cuts off a longer line (rest, coach-on, safety) that is still playing
  function speak(k, fallback, minor) {
    if (!S.settings.voice || !k) return;
    if (minor && AC && AC.currentTime < vUntil) return;
    const p = loadClip(k);
    if (!p) return say(fallback);
    p.then((buf) => {
      if (!buf) return say(fallback);
      const a = audio(); if (!a) return;
      try { if (vSrc) vSrc.stop(); } catch (e) { }
      const src = a.createBufferSource(); src.buffer = buf; src.connect(a.destination); src.start(); vSrc = src; if (!minor) vUntil = a.currentTime + buf.duration;
    });
  }
  // Pick a clip for a tempo step from its label and phase (lift / hold / lower).
  let downAlt = 0;
  function cueFor(step) {
    const L = (step.label || '').toUpperCase();
    if (!L || step.kind === 'rest') return null;
    if (/^OTHER SIDE/.test(L)) return 'switch';
    if (/BRACE|^WALK TALL/.test(L)) return 'brace';
    if (/REACH/.test(L)) return 'reach';
    if (/SQUEEZE/.test(L)) return 'squeeze';
    if (/^HOLD/.test(L)) return 'hold';
    if (/^DRIVE/.test(L)) return 'drive';
    if (/^PULL/.test(L)) return 'pull';
    if (/^(PUSH|PRESS)/.test(L)) return 'push';
    if (/^(LOWER|EASE|SIT BACK|STEP \+ LOWER)/.test(L)) return (downAlt++ % 2) ? 'down' : 'lower';
    if (/^(RETURN|RELEASE|BRING IN|BEND|OPEN)/.test(L) && step.kind !== 'up') return 'back';
    if (/^(CURL|RAISE|RISE|LIFT|EXTEND|STAND|HUG|OPEN)/.test(L)) return 'up';
    return null;
  }
  function buzz(p) { if (navigator.vibrate) navigator.vibrate(p || 60); }

  // ---------------- toast / modal / sheet ----------------
  let toastT;
  // One place for every message: just above whatever is at the bottom (tab bar, Done button, rest timer, dialog).
  // style.css knows the bars; a sheet or dialog has its own height, so that is measured here.
  function placeToast() {
    const el = $('#toast'); if (!el || !el.style) return;
    const over = timer && !timer.slim ? $('#sheet') : modalOpen() ? $('#modal .box') : null;
    if (over && over.matches && over.matches('.fpo-box')) { el.style.bottom = '118px'; return; }
    const h = over ? Number(over.offsetHeight) || 0 : 0;
    if (!h) {
      // a floating bar with a button in it (Update my plan, Save plan) or the slim timer: above that
      const tops = ['.fpn-update', '.fpp-savebar', '.fp-go-end .fp-go-foot', 'body.timer-slim #sheet'].map((q) => { const b = $(q); return b && b.getBoundingClientRect ? Number(b.getBoundingClientRect().top) || 0 : 0; }).filter((y) => y > 120 && y < window.innerHeight);
      if (tops.length) { el.style.bottom = `${Math.round(window.innerHeight - Math.min(...tops) + 10)}px`; return; }
      // the set screen: over the lower edge of the demo picture, never on the numbers it may be about
      const pic = $('.fp-go-set .fp-go-panel'), at = pic && pic.getBoundingClientRect ? Number(pic.getBoundingClientRect().bottom) || 0 : 0;
      el.style.bottom = at > 90 && at < window.innerHeight - 90 ? `${Math.round(window.innerHeight - at + 8)}px` : '';
      return;
    }
    const room = window.innerHeight - h, low = (timer && !timer.slim) || window.innerWidth < 680 ? h + 20 : room / 2 + h + 10;
    el.style.bottom = `${Math.max(12, Math.min(low, window.innerHeight - 76))}px`;
  }
  // A message about the last screen does not follow to the next one. One raised by the same tap that changes the
  // screen ("Workout saved") belongs to the next: by the end of that tap the address is already the new one.
  let toastHash = null, toastTravels = false;
  function clearToast() { const keep = toastTravels || toastHash === null || toastHash === location.hash; toastTravels = false; if (!keep) { clearTimeout(toastT); $('#toast').hidden = true; } }
  /** travels: the screen change this message belongs to comes a moment later (history.back). */
  function toast(t, travels) { placeToast(); toastHash = null; toastTravels = travels === true; Promise.resolve().then(() => { toastHash = location.hash; }); const el = $('#toast'), ok = / ✓$/.test(t); el.textContent = ok ? t.slice(0, -2) : t; if (el.classList) el.classList.toggle('ok', ok); el.hidden = true; void el.offsetWidth; el.hidden = false; requestAnimationFrame(placeToast); clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600); }
  // A double tap must not answer a sheet the person has not read yet: Done, then "Hard" as the sheet slides in under
  // the finger. For a moment after a dialog or the timer sheet opens, taps on it do nothing (on the backdrop a little
  // longer, since a tap there closes it). Event times count, so a slow phone is covered too.
  const TAP_GUARD = 500, BACK_GUARD = 800, openedAt = { modal: -1e9, sheet: -1e9 };
  const clockNow = () => { try { return performance.now(); } catch (e) { return Date.now(); } };
  const tooSoon = (id, e) => { const d = (e && e.timeStamp > 0 ? e.timeStamp : clockNow()) - openedAt[id]; return d < (id === 'modal' && e.target === $('#modal') ? BACK_GUARD : TAP_GUARD); };
  ['modal', 'sheet'].forEach((id) => { const el = $('#' + id); if (el && el.addEventListener) el.addEventListener('click', (e) => { if (tooSoon(id, e)) { e.preventDefault(); e.stopPropagation(); } }, true); });
  let modalAt = null; // the page a dialog was opened on
  function modal(html, onMount) {
    const m = $('#modal'), was = modalOpen();
    openedAt.modal = clockNow();
    modalAt = backing ? null : location.hash; // while the address is still changing the page is not known yet
    if (!was) opener = document.activeElement || null;
    m.innerHTML = `<div class="box fade-in" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`; m.hidden = false;
    delete m.dataset.sticky; delete m.dataset.ownback; m.fpBack = null;
    m.onclick = (e) => { if (e.target === m && !m.dataset.sticky) dismiss(); };
    const box = $('.box', m), h = box && $('h1, h2', box);
    if (h && h.setAttribute) { if (!h.id) h.id = 'modal-title'; box.setAttribute('aria-labelledby', h.id); }
    // the dialog takes the focus (this also closes the phone keyboard); a screen that wants it on a field moves it itself
    if (box && box.focus) { try { box.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
    if (onMount) onMount(m);
    placeToast(); // a message still showing moves above the dialog's buttons
    holdBack();
  }
  function closeModal() {
    const m = $('#modal'); m.hidden = true; m.innerHTML = ''; delete m.dataset.sticky; delete m.dataset.ownback; m.fpBack = null; placeToast();
    const o = opener; opener = null;
    // back to the button that opened it (never to a text field: that would open the phone keyboard again)
    if (o && o.isConnected === true && o !== document.body && !/^(INPUT|TEXTAREA|SELECT)$/.test(o.tagName)) { try { o.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
    freeBack();
  }
  /** Close the open dialog without choosing: Back, Escape or a tap beside it. A dialog that has to clean up sets
   * m.fpBack: it closes itself, or returns true to stay open, or 'leave' to let Back leave the screen. */
  function dismiss() {
    const m = $('#modal'); if (!modalOpen()) return;
    if (typeof m.fpBack !== 'function') { closeModal(); return; }
    const r = m.fpBack();
    if (r === 'leave') stepBack(() => { /* nothing to put back */ });
    else if (r === true && modalOpen()) holdBack();
  }
  // The phone's Back button closes a dialog instead of leaving the screen under it: an open dialog has one extra
  // history entry for the same address. Closing it another way takes that entry away again.
  let opener = null, guard = false, backing = false, afterBack = null;
  const modalOpen = () => $('#modal').hidden === false;
  const onGuard = () => { try { return !!(window.history.state && window.history.state.fpModal === 1); } catch (e) { return false; } };
  function holdBack() {
    if (guard || backing || $('#modal').dataset.ownback) return; // the first run keeps its own entries, one a question
    try { window.history.pushState({ fpModal: 1 }, ''); guard = onGuard(); } catch (e) { /* no history: Back works as before */ }
  }
  function stepBack(then) {
    guard = false; backing = true; afterBack = then || null;
    window.history.back();
    setTimeout(settleBack, 500); // nowhere to go back to
  }
  function settleBack() {
    if (!backing) return;
    const f = afterBack; backing = false; afterBack = null;
    if (f) f(); else if (modalOpen()) holdBack();
  }
  function freeBack() {
    if (!guard) return;
    setTimeout(() => {
      if (!guard || modalOpen()) return; // another dialog followed at once: it keeps the entry
      if (onGuard()) stepBack(); else guard = false; // the app went to another screen
    }, 0);
  }
  /** Run fn (which replaces the address) on the real entry, not on a dialog's extra one. */
  function offGuard(fn) { if (backing) afterBack = fn; else if (guard && onGuard()) stepBack(fn); else fn(); }
  window.addEventListener('popstate', () => {
    if (backing) { settleBack(); return; }
    if (guard) { if (!onGuard()) { guard = false; dismiss(); } return; }
    if (!onGuard()) return;
    if (modalOpen()) guard = true; else stepBack(); // an old extra entry, with nothing to close: pass over it
  });
  document.addEventListener('keydown', (e) => {
    if (!e || (e.key !== 'Escape' && e.key !== 'Tab') || !modalOpen()) return;
    const m = $('#modal'), box = $('.box', m); if (!box) return;
    if (e.key === 'Escape') {
      if (e.defaultPrevented || box.classList.contains('fpo-box') || (m.dataset.sticky && !m.fpBack)) return;
      e.preventDefault(); dismiss(); return;
    }
    const all = $$('a[href], button, input, select, textarea, summary, [tabindex="0"]', box).filter((x) => !x.disabled && x.offsetParent !== null);
    if (!all.length) { e.preventDefault(); return; }
    const first = all[0], last = all[all.length - 1], a = document.activeElement;
    if (e.shiftKey ? a === first || a === box || !box.contains(a) : a === last || !box.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  });

  // ---------------- timers (rest + stretch) ----------------
  let timer = null;
  function startTimer(secs, title, opts) {
    opts = opts || {};
    // another timer while cardio still runs in the slim bar: the minutes done so far are logged, never lost
    if (timer && timer.cardioEx) { const mins = keepCardio(); if (mins) toast(`${mins} min of cardio logged ✓`); }
    stopTimer(true);
    audio(); preloadVoice();
    const ph = opts.phases && opts.phases.length ? opts.phases : null; // intervals: the ring runs one phase at a time
    if (ph) secs = ph[0].secs;
    timer = { end: Date.now() + secs * 1000, total: secs, title, sides: opts.sides ? 2 : 1, side: 1, next: opts.next || '', onDone: opts.onDone, t0: Date.now(), held: 0, paused: 0, phases: ph, pi: 0, at: opts.at || location.hash || '#/', slim: false };
    $('#sheet').hidden = false; openedAt.sheet = clockNow();
    layTimer(); renderTimer(); placeToast(); timer.iv = setInterval(tickTimer, 250);
    if (ph && !opts.quiet) phaseCue(ph[0], ph[1]);
    keepRest();
  }
  // The big sheet belongs to the part of the app the timer was started in. Anywhere else it is a slim bar above the
  // tabs, so Today and the plan stay usable; a tap on it goes back to the big one.
  const partOf = (h) => (String(h || '').replace(/^#\/?/, '').split(/[/?]/)[0] || '');
  function layTimer() {
    const on = !!timer;
    if (on) { const slim = partOf(timer.at) !== partOf(location.hash); if (slim !== timer.slim) { timer.slim = slim; timer.drawn = null; openedAt.sheet = clockNow(); } }
    const slim = on && timer.slim, sh = $('#sheet');
    if (sh && sh.classList) sh.classList.toggle('fp-slim', slim);
    document.body.classList.toggle('sheet-open', on && !slim);
    document.body.classList.toggle('timer-slim', slim);
  }
  // Phones drop a web app that is in the background (music, a message). The rest timer and the cardio timer are written
  // down, so opening FormPilot again carries on with them. Holds start again: they last seconds.
  const REST_KEY = 'formpilot.rest';
  function keepRest() {
    if (erased || !timer || (timer.title !== 'Rest' && !timer.cardio)) return;
    const t = timer, o = { end: t.end, total: t.total, next: t.next };
    if (t.cardio) Object.assign(o, { cardio: t.cardio, k: t.k, pi: t.pi, t0: t.t0, held: t.held, at: t.at });
    try { localStorage.setItem(REST_KEY, JSON.stringify(o)); } catch (e) { /* no room: the timer still runs */ }
  }
  function restoreRest() {
    let r = null;
    try { r = JSON.parse(localStorage.getItem(REST_KEY) || 'null'); localStorage.removeItem(REST_KEY); } catch (e) { return; }
    const s = peekSession();
    if (!r || typeof r.end !== 'number' || !S.onboarded || !s || s.mode === 'stopped') return;
    if (r.cardio) { restoreCardio(r, s); return; }
    const left = (r.end - Date.now()) / 1000;
    if (!(left > 1 && left <= 900)) return;
    startTimer(left, 'Rest', { next: typeof r.next === 'string' ? r.next.slice(0, 80) : '', at: '#/go' });
    timer.end = r.end; timer.total = Math.max(left, Number(r.total) || 0); timer.drawn = null;
    renderTimer(); keepRest();
  }
  /** Cardio that was running when the app was closed: carries on in the right phase, or offers to log it when its time is up. */
  function restoreCardio(r, s) {
    const c = r.cardio, exId = c && c.ex, mins = Number(c && c.mins), now = Date.now();
    if (r.k !== todayKey() || !X[exId] || !isCardio(X[exId]) || !(mins > 0 && mins <= 240) || typeof r.t0 !== 'number') return;
    if (s.stopped[exId] || (c.from === 'day' ? s.checks.cardio : (s.sets[exId] || []).length)) return; // done or ended already
    const ph = ivPhases(X[exId], mins), num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
    let pi = ph ? Math.max(0, Math.min(ph.length - 1, Math.floor(num(r.pi)))) : 0, end = r.end, total = Math.max(5, num(r.total));
    while (ph && pi < ph.length - 1 && now >= end) { pi++; total = ph[pi].secs; end += total * 1000; }
    const from = ['go', 'ex', 'day'].includes(c.from) ? c.from : 'go', i = Math.max(0, Math.floor(num(c.i)));
    if (now >= end) {
      modal(`<h2>Did you finish the cardio?</h2><p>Your ${esc(shortName(X[exId]))} timer ran out while FormPilot was closed.</p><div class="fp-stack"><button type="button" class="btn pri block" data-x="yes">Log ${mins} min</button><button type="button" class="btn block" data-x="no">I stopped earlier</button></div>`, (m) => {
        $('[data-x=no]', m).onclick = () => { closeModal(); offGuard(() => { location.hash = from === 'day' ? '#/extras' : `#/go/${i}`; }); };
        $('[data-x=yes]', m).onclick = () => { closeModal(); cardioEnd(from, exId, i, mins)(); };
      });
      return;
    }
    cardioTimer(exId, mins, { from, i, at: typeof r.at === 'string' && r.at.startsWith('#/') ? r.at : `#/go/${i}`, quiet: true });
    Object.assign(timer, { end, total, pi, t0: r.t0, held: num(r.held), drawn: null });
    if (timer.slim && todayShown) route(); // Today says "Continue workout" while it runs
    renderTimer(); keepRest();
  }
  /**
   * The phases of an interval exercise over the whole length: warm-up, work and easy in turn, cool-down. Whole
   * rounds only; what is left over goes to the cool-down. A short session shortens the warm-up and cool-down first
   * (together never more than half). null when the exercise has no intervals. ex.moves (or iv.moves) take turns by round.
   */
  function ivPhases(ex, mins) {
    const iv = ex && ex.iv; if (!iv || !(iv.work > 0)) return null;
    const total = Math.max(10, Math.round(mins * 60)), rest = Math.max(0, iv.rest || 0), one = iv.work + rest;
    const workName = iv.workLabel || 'Work', restName = iv.restLabel || 'Easy';
    const moves = (Array.isArray(ex.moves) ? ex.moves : Array.isArray(iv.moves) ? iv.moves : []).map((m) => (typeof m === 'string' ? m : (m && (m.name || (X[m.ex] || {}).name)) || '')).filter(Boolean);
    let warm = Math.max(0, iv.warm || 0), cool = Math.max(0, iv.cool || 0);
    const room = Math.max(0, Math.min(total - one, total / 2));
    if (warm + cool > room) { const f = room / (warm + cool); warm = Math.floor(warm * f); cool = Math.floor(cool * f); }
    const rounds = Math.max(1, Math.floor((total - warm - cool) / one));
    let over = total - warm - cool - rounds * one;
    const out = [];
    if (warm) out.push({ kind: 'warm', name: 'Warm-up', secs: warm });
    for (let r = 1; r <= rounds; r++) {
      const move = moves.length ? moves[(r - 1) % moves.length] : '';
      out.push({ kind: 'work', name: workName, secs: over < 0 ? Math.min(iv.work, total) : iv.work, round: r, rounds, move });
      const easy = over < 0 ? Math.max(0, total - iv.work) : rest;
      if (easy) out.push({ kind: 'rest', name: restName, secs: easy, round: r, rounds });
    }
    if (over > 0) { if (cool || over >= 30) cool += over; else out[out.length - 1].secs += over; }
    if (cool) out.push({ kind: 'cool', name: 'Cool-down', secs: cool });
    return out;
  }
  const durText = (s) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`);
  /** "6 rounds: run slowly 1 min, walk 1 min 30 s", or '' for steady cardio. */
  function ivText(ex, mins) {
    const ph = ivPhases(ex, mins); if (!ph) return '';
    const w = ph.find((p) => p.kind === 'work'), r = ph.find((p) => p.kind === 'rest');
    return `${w.rounds} round${w.rounds === 1 ? '' : 's'}: ${w.name.toLowerCase()} ${durText(w.secs)}${r ? `, ${r.name.toLowerCase()} ${durText(r.secs)}` : ''}`;
  }
  /**
   * The cardio timer: phase by phase for intervals, one plain countdown for everything else.
   * o.from: 'go' (guided), 'ex' (exercise page) or 'day' (the extra cardio of a day); o.i: its place in today's list.
   */
  function cardioTimer(exId, mins, o) {
    const ph = X[exId] ? ivPhases(X[exId], mins) : null;
    startTimer(mins * 60, ph ? shortName(X[exId]) : 'Cardio', { phases: ph, onDone: cardioEnd(o.from, exId, o.i || 0, mins), at: o.at, quiet: o.quiet });
    timer.cardio = { from: o.from, ex: exId, i: o.i || 0, mins }; timer.k = todayKey();
    if (o.from !== 'day') timer.cardioEx = exId; // one of today's exercises: a pain stop keeps the minutes done
    keepRest();
  }
  /** What happens when the cardio timer ends or "Done" is tapped (then with the seconds really done). */
  function cardioEnd(from, exId, i, mins) {
    return (secs) => {
      const got = timedMins(mins, secs); if (!got) { if (todayShown) route(); return; }
      if (from === 'day') { session().checks.cardio = true; save(); route(); return; }
      logCardio(session(), exId, got);
      if (from === 'go' && partOf(location.hash) === 'go') { goAfterExercise(todayModel(), i, X[exId], false); return; }
      if (from === 'go') toast('Cardio logged ✓');
      route();
    };
  }
  /** A pain stop ends the timer. Cardio already done still counts: a minute or more is logged first. Returns the minutes logged. */
  function keepCardio() {
    const t = timer; if (!t || !t.cardioEx) return 0;
    const secs = Math.round(((t.paused || Date.now()) - t.t0 - t.held) / 1000), mins = Math.round(secs / 60);
    if (secs < 60) return 0;
    logCardio(session(), t.cardioEx, mins);
    return mins;
  }
  // the change of phase must be clear without looking: its own tone and buzz, then a few spoken words
  function phaseCue(p, next) {
    const work = p.kind === 'work', name = p.move || p.name;
    if (work) { beep(990, 0.18); setTimeout(() => beep(1320, 0.22), 160); buzz([120, 60, 120]); } else { beep(520, 0.35); buzz(200); }
    const words = work ? (p.round === p.rounds && p.rounds > 1 ? `Last round. ${name}` : name) : next && next.move ? `${p.name}. Next, ${next.move}` : p.name;
    if (window.speechSynthesis) say(words); else speak(work ? 'go' : 'rest', words);
  }
  /** Moves an interval timer on (over more than one phase when the phone was asleep). false: it was the last one. */
  function nextPhase() {
    const t = timer, now = Date.now(), from = t.pi;
    while (t.pi < t.phases.length - 1 && now >= t.end) { t.pi++; t.total = t.phases[t.pi].secs; t.end += t.total * 1000; }
    if (t.pi === from || now >= t.end) return false;
    ['b1', 'b2', 'b3', 't10'].forEach((k) => delete t[k]);
    t.drawn = null;
    phaseCue(t.phases[t.pi], t.phases[t.pi + 1]);
    renderTimer(); keepRest();
    return true;
  }
  // everything still to come, for "12:30 left in total"
  function totalLeft() {
    const secs = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)) + timer.phases.slice(timer.pi + 1).reduce((a, p) => a + p.secs, 0);
    return `${Math.floor(secs / 60)}:${pad(secs % 60)} left in total`;
  }
  function renderTimer() {
    if (!timer) return;
    const left = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
    const C = 2 * Math.PI * 38, frac = left / timer.total;
    const mm = Math.floor(left / 60), ss = pad(left % 60);
    const sh = $('#sheet');
    if (timer.slim) { renderSlim(left); return; }
    // after the first draw only the ring and the time change, so a tap on a button is never lost to a redraw
    const key = `${timer.side}/${timer.total}/${timer.pi}`;
    if (timer.drawn === key) {
      const ring = sh.querySelector('.fgc'), txt = sh.querySelector('.ringt text'), svg = sh.querySelector('.ringt');
      if (ring && ring.setAttribute) ring.setAttribute('stroke-dashoffset', String(C * (1 - frac)));
      if (txt) txt.textContent = `${mm}:${ss}`;
      if (svg && svg.setAttribute) svg.setAttribute('aria-label', `${mm}:${ss} left`);
      if (timer.phases) { const tl = sh.querySelector('.fp-tleft'); if (tl) tl.textContent = totalLeft(); }
      return;
    }
    timer.drawn = key;
    // restyled in workout.css: a label, one big ring with the time, what comes next, three pill buttons.
    // On the workout screens the "Something hurts" pill moves in here, above the buttons and within thumb reach.
    const ph = timer.phases && timer.phases[timer.pi], after = ph && timer.phases[timer.pi + 1];
    const lab = ph ? (ph.round ? `Round ${ph.round} of ${ph.rounds}` : timer.title) : timer.sides > 1 ? `Side ${timer.side} of 2` : timer.title === 'Rest' ? 'Rest' : 'Timer';
    const phName = (p) => (p.move ? (/^(move|work)$/i.test(p.name) ? p.move : `${p.name}: ${p.move}`) : p.name);
    const about = ph ? `<h3 class="fp-tphase">${esc(phName(ph))}</h3>${after ? `<div class="fp-tnext">Next: ${esc(phName(after))}</div>` : ''}<div class="fp-tnext fp-tleft">${totalLeft()}</div>`
      : `${timer.title !== 'Rest' ? `<h3>${esc(timer.title)}</h3>` : ''}${timer.next ? `<div class="fp-tnext">Next: ${esc(timer.next)}</div>` : ''}`;
    const hurt = !$('#hurt').hidden;
    sh.innerHTML = `<div class="timer fp-timer${ph ? ` fp-ph fp-ph-${ph.kind}` : ''}">
      <div class="fp-label">${esc(lab)}</div>
      <svg class="ringt" viewBox="0 0 92 92" role="img" aria-label="${mm}:${ss} left"><circle class="bgc" cx="46" cy="46" r="38"/><circle class="fgc" cx="46" cy="46" r="38" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/><text x="46" y="53">${mm}:${ss}</text></svg>
      ${about}
      ${hurt ? '<button type="button" class="fp-hurt" data-t="hurt">Something hurts</button>' : ''}
      <div class="fp-tbtns"><button class="btn sm" data-t="-15" aria-label="15 seconds less">−15 s</button><button class="btn sm" data-t="15" aria-label="15 seconds more">+15 s</button><button class="btn sm pri" data-t="skip">${timer.next && timer.title === 'Rest' ? 'Skip rest' : 'Done'}</button></div></div>`;
    $$('#sheet [data-t]').forEach((b) => (b.onclick = () => {
      const v = b.dataset.t;
      if (v === 'hurt') return painFlow();
      if (v === 'skip') return doneEarly();
      timer.end += Number(v) * 1000; timer.total = Math.max(timer.total + Number(v), 5); timer.drawn = null; renderTimer(); keepRest();
    }));
  }
  // the slim bar: what is running, the time left, and one tap back to it
  function renderSlim(left) {
    const sh = $('#sheet'), t = timer, ph = t.phases && t.phases[t.pi], all = left + (ph ? t.phases.slice(t.pi + 1).reduce((a, p) => a + p.secs, 0) : 0);
    const time = `${Math.floor(all / 60)}:${pad(all % 60)}`, what = t.cardio ? shortName(X[t.cardio.ex]) : t.title, sub = ph && ph.round ? `Round ${ph.round} of ${ph.rounds}` : ph ? ph.name : t.next ? `Next: ${t.next}` : 'Timer running';
    const key = `slim/${t.pi}`;
    if (t.drawn === key) { const b = sh.querySelector('.fp-slim-t'); if (b) b.textContent = time; return; }
    t.drawn = key;
    sh.innerHTML = `<button type="button" class="fp-slimbtn" data-t="open" aria-label="Open the timer: ${esc(what)}, ${esc(sub)}"><span class="fp-slim-dot" aria-hidden="true"></span><span class="grow"><b>${esc(what)}</b><small>${esc(sub)}</small></span><b class="fp-slim-t">${time}</b>${I.chev}</button>`;
    $$('#sheet [data-t]').forEach((b) => (b.onclick = () => { if (timer) location.hash = timer.at; }));
  }
  // "Done" before the time is up: onDone gets the seconds really done. Under 5 seconds counts as a wrong tap.
  function doneEarly() {
    const t = timer; if (!t) return;
    const secs = Math.round((Date.now() - t.t0 - t.held) / 1000);
    stopTimer();
    // a hold done on both sides counts the seconds of one side
    if (t.onDone && secs >= 5) t.onDone(t.side > 1 ? Math.max(5, Math.round(secs / 2)) : secs);
  }
  // cardio minutes from a timer: the plan's when it ran to the end, else the minutes really done (0: too short to log)
  function timedMins(plan, secs) {
    if (secs === undefined) return plan;
    if (secs < 60) { toast('Under a minute, so nothing was logged'); return 0; }
    return Math.round(secs / 60);
  }
  // the pain form freezes the clock, so no timer can end, cover the form or log anything while it is open
  function pauseTimer() { if (timer && !timer.paused) timer.paused = Date.now(); }
  function resumeTimer() { if (!timer || !timer.paused) return; const d = Date.now() - timer.paused; timer.end += d; timer.held += d; timer.paused = 0; keepRest(); tickTimer(); }
  function tickTimer() {
    if (!timer || timer.paused) return;
    const left = (timer.end - Date.now()) / 1000;
    if (timer.total >= (timer.phases ? 60 : 30) && left <= 10.2 && left > 9 && !timer.t10) { timer.t10 = 1; speak('ten', 'Ten seconds'); }
    if (left <= 3.2 && left > 0 && !timer['b' + Math.ceil(left)]) { timer['b' + Math.ceil(left)] = 1; beep(660, 0.08, 0.15); }
    if (left <= 0) {
      if (timer.phases && nextPhase()) return;
      if (timer.side < timer.sides) { timer.side++; timer.end = Date.now() + timer.total * 1000; ['b1', 'b2', 'b3', 't10'].forEach((k) => delete timer[k]); timer.drawn = null; beep(990, 0.25); speak('switch', 'Switch sides'); buzz([80, 60, 80]); renderTimer(); return; }
      beep(990, 0.3); setTimeout(() => beep(1320, 0.35), 180); buzz([120, 80, 120]);
      speak(timer.next ? 'go' : 'time', timer.next ? 'Rest over. ' + timer.next : 'Time');
      const cb = timer.onDone; stopTimer(); if (cb) cb();
      return;
    }
    renderTimer();
  }
  function stopTimer(silent) { if (timer && timer.iv) clearInterval(timer.iv); if (timer) { try { localStorage.removeItem(REST_KEY); } catch (e) { /* ignore */ } } timer = null; const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; layTimer(); void silent; }
  const sidesFrom = (dose) => /side/i.test(dose || '');

  // ---------------- wake lock ----------------
  let wl = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => (wl = null)); } } catch (e) { } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && /^#\/(ex|go)/.test(location.hash)) keepAwake(); if (document.visibilityState === 'visible' && timer) tickTimer(); });

  // ---------------- router ----------------
  // Plays a real demo clip with the same controls as the drawn animation (pause, speed, tempo bar, voice coach).
  class VideoDemo {
    constructor(el, v) {
      this.v = v; this.speed = 1; this.playing = true; this.last = -1;
      el.innerHTML = `<video class="demo" src="${v.src}" muted loop playsinline autoplay preload="auto"></video>`;
      this.vid = el.firstChild; this.vid.muted = true;
      // the clip failed to load (offline and not cached yet, or a bad file): let the screen fall back to the drawing
      this.vid.addEventListener('error', () => { if (!this.dead && this.onFail) this.onFail(); });
      const dur = v.dur;
      const st = v.steps.map((s, i) => ({ at: s[0], label: s[1], kind: s[2], d: +(((v.steps[i + 1] ? v.steps[i + 1][0] : dur) - s[0]).toFixed(1)) }));
      this.tl = { steps: st, cycle: false };
      const tick = () => {
        if (this.dead) return;
        const t = this.vid.currentTime || 0;
        let i = st.length - 1; while (i > 0 && t < st[i].at) i--;
        if (i !== this.last) { this.last = i; if (this.onStep && this.playing) this.onStep(st[i]); }
        const s = st[i];
        if (this.onTick) this.onTick({ step: s, stepIdx: i, stepT: Math.min(1, (t - s.at) / (s.d || 1)), remain: Math.max(0, s.at + s.d - t) }, this.tl);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
      const p = this.vid.play(); if (p && p.catch) p.catch(() => {});
    }
    toggle() { this.playing = !this.playing; if (this.playing) this.vid.play(); else this.vid.pause(); return this.playing; }
    setSpeed(s) { this.speed = s; this.vid.playbackRate = s; }
    destroy() { this.dead = true; cancelAnimationFrame(this.raf); try { this.vid.pause(); this.vid.removeAttribute('src'); this.vid.load(); } catch (e) { } }
  }
  const VIDS = window.FP_VIDEOS || {};

  let anims = [];
  function clearAnims() { anims.forEach((a) => a.destroy()); anims = []; }
  // ---------------- theme (System / Light / Dark) ----------------
  const SUN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const mqLight = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function applyTheme() {
    const pref = S.settings.theme || 'system';
    const light = pref === 'light' || (pref === 'system' && mqLight && mqLight.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const tc = $('#themecolor'); if (tc) tc.content = light ? '#DCEBEE' : '#1C2E36';
    const b = $('#themebtn'); if (b) b.innerHTML = light ? MOON : SUN;
  }
  if (mqLight && mqLight.addEventListener) mqLight.addEventListener('change', applyTheme);
  function toggleTheme() { S.settings.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; save(); applyTheme(); if (location.hash.startsWith('#/settings')) route(); }

  // bottom tab for each route
  const TAB_OF = { plan: 'plan', plans: 'plan', day: 'plan', lib: 'plan', progress: 'progress', settings: 'settings', account: 'settings', pro: 'settings', profile: 'settings', support: 'settings', program: 'plan', coach: 'today', go: 'today', extras: 'today' };
  const unavailable = (what) => `<h1>${esc(what)}</h1><div class="card">This part of FormPilot did not load. Check your connection and reload the app.</div>`;
  // a module view; a missing or failing module shows a friendly card instead of a blank screen
  const modView = (n, what, fn) => tryMod(n, fn, null) || unavailable(what);
  const backTo = (href, label) => `<div class="top"><a class="back" href="${href}">${esc(label)}</a></div>`;
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    const [p, a, b] = h.split('/');
    return [p || '', a, b];
  }
  function route() {
    clearAnims();
    const [p, a, b] = parseHash();
    const tab = TAB_OF[p] || 'today';
    $$('#tabs a').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
    const app = $('#app');
    let html;
    todayShown = false;
    if (p === 'go') html = viewGo(a);
    else if (p === 'extras') html = viewExtras();
    else if (p === 'ex') html = viewExercise(decodeURIComponent(a || ''), b);
    else if (p === 'sug') html = viewSuggestion(Number(a), Number(b));
    else if (p === 'day') html = viewDayPreview(Number(a));
    else if (p === 'plan') html = viewPlan();
    else if (p === 'plans') {
      if (a === 'new') html = modView('FPPlans', 'Plan builder', (P) => P.viewBuilder('new'));
      else if (a === 'edit') html = modView('FPPlans', 'Plan builder', (P) => P.viewBuilder(decodeURIComponent(b || '')));
      else html = modView('FPPlans', 'Plans', (P) => P.viewPlans()) + adSlot('plan');
    }
    else if (p === 'lib') html = viewLibrary();
    else if (p === 'progress') html = viewProgress(a);
    else if (p === 'settings') html = viewSettings();
    else if (p === 'profile') html = modView('FPProfile', 'Profile', (P) => P.viewProfile());
    else if (p === 'program') html = modView('FPProgram', 'Build my program', (P) => P.viewBuild());
    else if (p === 'support') html = modView('FPSupport', 'Help and support', (P) => P.viewSupport());
    else if (p === 'coach') html = modView('FPAI', 'Ask your coach', (A) => A.viewCoach());
    else if (p === 'account') html = backTo('#/settings', 'Settings') + modView('FPAccount', 'Account', (A) => A.viewAccount());
    else if (p === 'pro') html = backTo('#/settings', 'Settings') + modView('FPAccount', 'FormPilot Pro', (A) => A.viewPro());
    else if (p === 'import') html = modView('FPAccount', 'Import', (A) => A.viewImport(decodeURIComponent(a || '')));
    else html = viewToday();
    // "Something hurts" floats on the workout screens: Today (not on rest days), extras, exercise, the set screen, coach
    const restToday = !!todayDay().rest;
    const goSet = p === 'go' && !todayShown && !!goEx;
    $('#hurt').hidden = !(((todayShown || p === 'extras') && !restToday) || p === 'ex' || p === 'coach' || goSet || (p === 'go' && html.includes('fp-go-warm')));
    // the tab bar and the pinned footers make room beside themselves for the pain button
    document.body.classList.toggle('hurt-on', !$('#hurt').hidden);
    // Today has its own header (day, week, mark); the set screens are full screen (workout.css)
    document.body.classList.toggle('fp-home', todayShown);
    document.body.classList.toggle('fp-gomode', p === 'go' && !todayShown);
    // the exercise screen has its own back bar (no app bar); from Today it is full screen with Log set pinned at the bottom
    document.body.classList.toggle('fp-exhead', p === 'ex');
    // sub-pages carry their own floating back button, so the app bar steps aside
    document.body.classList.toggle('fp-subpage', html.includes('<a class="back"'));
    document.body.classList.toggle('fp-exmode', p === 'ex' && html.includes('fp-exfoot'));
    // the plan builder has its own save bar instead of the tabs
    document.body.classList.toggle('fp-build', html.includes('fpp-savebar'));
    app.innerHTML = html;
    window.scrollTo(0, 0);
    mount(p, a, b);
    if (timer) { layTimer(); renderTimer(); }
    if ($('#toast').hidden === false) placeToast(); // a message still showing keeps clear of this screen's bars
  }
  // sub-pages: the strip behind the back button shows only while something is scrolled under it
  window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 6), { passive: true });
  // a dialog opened on the page just left closes with it (setup, pain and warning boxes stay)
  function leavePage() { if (modalOpen() && !$('#modal').dataset.sticky && modalAt !== null && modalAt !== location.hash) closeModal(); clearToast(); route(); if (modalOpen()) holdBack(); }
  window.addEventListener('hashchange', leavePage);
  // "Back" on a preview goes back in history when there is somewhere to go (no javascript: URL, which the CSP blocks)
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[data-back]') : null;
    if (a && window.history.length > 1) { e.preventDefault(); window.history.back(); } // window.history: history() below is the set history
  });
  // sets from the other phone arrived while a workout screen is open: redraw it in place
  window.addEventListener('fpaccount:merged', () => {
    if (!/^#\/(ex|go|extras|$)|^#?$/.test(location.hash || '#/')) return;
    const ae = document.activeElement, m = document.getElementById('modal');
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    if (m && !m.hidden) return;
    const y = window.scrollY; route(); requestAnimationFrame(() => window.scrollTo(0, y));
  });
  const curDow = () => { const s = peekSession(); return s ? s.dow : fromKey(todayKey()).getDay(); };

  // ---------------- TODAY ----------------
  // Round 2 look (V2_Today, V2_DuringSet): line icons, the Flight F mark and the thin motion-path graphic.
  const ico = (d, cls) => `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    play: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
    close: ico('<path d="M18 6 6 18M6 6l12 12"/>'),
    back: ico('<path d="m15 5-7 7 7 7"/>'),
    chev: ico('<path d="m9 6 6 6-6 6"/>', 'chev'),
    minus: ico('<path d="M5 12h14"/>'),
    plus: ico('<path d="M5 12h14M12 5v14"/>'),
    check: ico('<path d="M5 12.5 9.5 17 19 7.5"/>'),
    volOn: ico('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
    volOff: ico('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m16 9 6 6M22 9l-6 6"/>'),
    user: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    cal: ico('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    help: ico('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01"/>'),
    tool: ico('<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.5 6.5 17 4l3 3-2.5 2.5"/>'),
    info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'),
    book: ico('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>'),
  };
  let uid = 0;
  // the Flight F mark (round 2 logo only)
  function markSvg(size) {
    const id = 'fpmk' + (++uid);
    return `<svg class="fp-mark" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="14" y1="56" x2="52" y2="8"><stop offset="0" stop-color="#17B4CC"/><stop offset="1" stop-color="#2DD4BF"/></linearGradient></defs><path d="M21 55V31C21 19.5 29 12 41 12h8" fill="none" stroke="url(#${id})" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 35h13" fill="none" stroke="url(#${id})" stroke-width="9" stroke-linecap="round"/><circle cx="46" cy="35" r="5.2" fill="url(#${id})"/></svg>`;
  }
  // the thin squat motion path with joint dots; colours come from workout.css (--mo-*), so it follows the theme
  function motionSvg(w, h) {
    const id = 'fpmo' + (++uid);
    const path = 'M96 40C116 62 128 92 124 118S108 168 100 190';
    return `<svg class="fp-mo" viewBox="0 0 240 230" width="${w}" height="${h}" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="100" y1="200" x2="160" y2="30"><stop offset="0" class="fp-mo-s1"/><stop offset="1" class="fp-mo-s2"/></linearGradient><radialGradient id="${id}g"><stop offset="0" class="fp-mo-g1"/><stop offset="1" class="fp-mo-g2"/></radialGradient></defs>
      <circle class="fp-mo-ln" cx="120" cy="115" r="104"/><circle class="fp-mo-ln" cx="120" cy="115" r="72"/><path class="fp-mo-ln fp-mo-dash" d="M120 11v208M16 115h208"/>
      <path class="fp-mo-sh" d="${path}"/><path d="${path}" fill="none" stroke="url(#${id})" stroke-width="3" stroke-linecap="round"/><path class="fp-mo-arc" d="M124 118A40 40 0 0 1 160 96"/>
      ${[[96, 40], [112, 78], [124, 118], [118, 158], [100, 190]].map(([x, y]) => `<circle class="fp-mo-j" cx="${x}" cy="${y}" r="5"/>`).join('')}
      <circle cx="124" cy="118" r="22" fill="url(#${id}g)"/><circle class="fp-mo-c" cx="124" cy="118" r="7"/><text class="fp-mo-t" x="166" y="94">85°</text></svg>`;
  }
  const num2 = (i) => pad(i + 1);
  // ---------------- personal day (FPPersonal: energy check-in, time of day, targets) ----------------
  const trainSlot = () => tryMod('FPProfile', (P) => (P.get() || {}).trainTime || null, null);
  function energyAdj(s) {
    return tryMod('FPPersonal', (P) => P.adjust({ energy: s.energy, sleep: s.sleep, soreness: s.soreness, week: week(), pain: Array.isArray(s.pain) && s.pain.length > 0, mode: s.mode }), null);
  }
  // One adjusted list for Today, the exercise screen and progress. Without FPPersonal the plan is used as is.
  function adjustItems(items, adj, s, hasFinishCardio, own) {
    if (!adj || !items.length) return { items, skipped: [], cardioExtra: 0 };
    const hasAcc = !!tryMod('FPPlans', (P) => P.hasAccFlags(own ? { 0: own } : planDays()), false);
    const r = tryMod('FPPersonal', (P) => P.applyToItems(items, adj, { X, hasAccFlags: hasAcc, extraAccepted: s.extra === true, backLimit: !!limits().back, capsOn: capsOn() }), null);
    if (!r || !Array.isArray(r.items)) return { items, skipped: [], cardioExtra: 0 };
    // cardio inside the exercise list follows the same rule as the cardio finish
    r.items.forEach((it) => {
      const ex = X[it.ex]; if (!ex || !isCardio(ex)) return;
      // a +5 minute bonus (high energy, no lift could take an extra set) goes to the cardio finish when there is one
      const base = cardioMinutes(ex, it), c = tryMod('FPPersonal', (P) => P.cardioFor(base, adj, hasFinishCardio ? { cardioExtra: 0 } : r), null);
      if (c && c.minutes && c.minutes !== base) it.dayMinutes = c.minutes;
    });
    return r;
  }
  // the recovery day's cardio: the bike when there is one, else a walk, else marching indoors
  function lightCardio(D) {
    if (!hasBike(D)) {
      const h = haveOn(D), id = X.brisk_walk && (h.has('outdoors') || h.has('treadmill')) ? 'brisk_walk' : X.indoor_march ? 'indoor_march' : null;
      if (id) return { ex: id, minutes: 20, note: 'Very easy: you can still talk. Recovery only.', line: id === 'brisk_walk' ? 'Easy walk and gentle stretching only.' : 'Easy marching and gentle stretching only.' };
    }
    return { ex: 'bike', minutes: 20, note: 'Very easy, level 2 to 3. Recovery only.', line: 'Easy bike and gentle stretching only.' };
  }
  /**
   * The gym warm-ups start on the bike and end with a ramp-up set at half the weight. Without a bike the bike becomes
   * marching; without weights the ramp-up set becomes an easy half set, and it goes when the day has no strength at all.
   */
  function fitWarm(warm, D, items) {
    if (!warm || !Array.isArray(warm.items) || gymPlan(D)) return warm;
    const bike = hasBike(D), w = items.some((it) => weighted(X[it.ex])), strength = items.some((it) => X[it.ex] && !isCardio(X[it.ex]) && !isStretch(X[it.ex]));
    const out = warm.items.map((it) => {
      if (!bike && /\bbike\b/i.test(it.name)) return Object.assign({}, it, { name: 'March on the spot', tip: 'Easy pace, swing your arms. You only want to feel warm.' });
      if (!w && /^ramp/i.test(it.name)) return strength ? Object.assign({}, it, { name: 'Easy first set', dose: 'half a set', tip: 'Your first exercise, slowly: half the reps or half the time.' }) : null;
      return it;
    });
    return out.every((it, i) => it === warm.items[i]) ? warm : Object.assign({}, warm, { items: out.filter(Boolean) });
  }
  /**
   * Warm-ups and cool-downs follow the body limits too: the few moves that kneel, squat, lean on the hands or hold the
   * arm at shoulder height are swapped for a gentle one. The list keeps its length, so ticks stay on their row.
   */
  const LYING = { name: 'Lie down and breathe', tip: 'On your back, knees bent or a pillow under them. Breathe in for 4, out for 6.' };
  const SAFE_SWAPS = [
    [/^child.s pose$/i, ['knees'], [LYING]],
    [/^kneeling hip flexor/i, ['knees'], [{ name: 'Standing hip stretch', tip: 'One foot a step behind, both knees soft, a hand on a wall. Tuck the tailbone under and shift forward a little.' }]],
    [/^standing quad stretch$/i, ['knees'], [{ name: 'Bent-knee calf stretch', tip: 'Hands on a wall, back foot behind, knee softly bent, heel flat. Lean in gently.' }, { name: 'Ankle circles', dose: '10 each way', secs: 0, tip: 'Hold a wall, lift one foot and draw slow circles. Do both feet.' }]],
    [/^(half|bodyweight) squats$/i, ['knees'], [{ name: 'Chair squats', tip: 'Sit back to a chair and stand up again. Go only as low as feels fine.' }]],
    [/^cat-cow$/i, ['knees', 'wrists'], [{ name: 'Seated cat-cow', tip: 'Sit on the front of a chair, hands on your thighs. Breathe out and round the back, breathe in and lift the chest.' }]],
    [/^doorway chest opener$/i, ['shoulders'], [{ name: 'Easy chest opener', dose: '30 s', tip: 'Stand tall, arms low at your sides, palms forward. Draw the shoulder blades back until the chest opens. Keep the arms well below shoulder height.' }]],
    [/^arm swings$/i, ['shoulders'], [{ name: 'Low arm swings', dose: '20 easy swings', tip: 'Swing both arms a little forward and back, well below shoulder height.' }]],
    [/^shoulder circles$/i, ['shoulders'], [{ name: 'Shoulder rolls', tip: 'Arms hanging at your sides. Roll the shoulders in small, slow circles.' }]],
  ];
  function safeList(list) {
    const L = limits();
    if (!list || !Array.isArray(list.items) || !(L.knees || L.shoulders || L.wrists)) return list;
    const names = new Set(list.items.map((it) => it.name));
    let changed = false;
    const items = list.items.map((it) => {
      const row = SAFE_SWAPS.find((r) => r[0].test(it.name) && r[1].some((k) => L[k])); if (!row) return it;
      const to = row[2].find((x) => !names.has(x.name)) || LYING;
      names.add(to.name); changed = true;
      return Object.assign({}, it, to);
    });
    return changed ? Object.assign({}, list, { items }) : list;
  }
  const warmOf = (D, items) => safeList(fitWarm(FP.warmups[D.warm], D, items));
  function todayModel() {
    const k = todayKey(), s = session(k), dow = s.dow, own = ownDay(k), D = own || dayOf(dow);
    const light = s.mode === 'light';
    const adj = light || D.rest ? null : energyAdj(s);
    const applied = adjustItems(light ? [] : todayItems(dow), adj, s, !!(D.cardio && X[D.cardio.ex]), own);
    const items = applied.items;
    const baseWarm = light ? null : warmOf(D, items);
    const warm = baseWarm ? tryMod('FPPersonal', (P) => P.warmup(baseWarm, trainSlot()), null) || baseWarm : baseWarm;
    const cool = safeList(light ? FP.cooldowns.light : FP.cooldowns[D.cool] || (D.rest ? FP.cooldowns.sunday : null));
    let cardio = light ? lightCardio(D) : D.cardio && X[D.cardio.ex] ? D.cardio : null;
    if (cardio && adj && !light) {
      const c = tryMod('FPPersonal', (P) => P.cardioFor(cardio.minutes, adj, applied), null);
      if (c && c.minutes && c.minutes !== cardio.minutes) cardio = Object.assign({}, cardio, { minutes: c.minutes, minutesMax: undefined, optional: cardio.optional || c.optional });
    }
    // leg: the original plan's own day (rotation, trials, finisher and suggestions belong to it only)
    // noWeights: nothing today starts from a weight, so copy about kilos would make no sense
    // cardioOnly: no sets to add or drop today, only minutes
    const lifts = items.filter((it) => !isCardio(X[it.ex]));
    const leg = !own && legacy(), noWeights = !leg && !light && items.length > 0 && !items.some((it) => weighted(X[it.ex]));
    return { k, s, dow, D, items, warm, cool, cardio, light, adj, skipped: applied.skipped || [], own, leg, noWeights, cardioOnly: !leg && !light && items.length > 0 && !lifts.length };
  }
  /** How much of today is done, 0 to 1: the exercises only. Warm-up and cool-down ticks count on a day without any. */
  function progressOf(m) {
    let total = 0, done = 0;
    const c = m.s.checks;
    if (m.items.length) {
      m.items.forEach((it) => {
        const ex = X[it.ex];
        if (isCardio(ex)) { total++; if (itemFull(m.s, it)) done++; return; }
        const n = planSets(ex, it); total += n; done += Math.min(n, (m.s.sets[it.ex] || []).length);
      });
      return total ? done / total : 0;
    }
    if (m.cardio) { total++; if (c.cardio) done++; }
    if (m.cool) m.cool.items.forEach((_, i) => { total++; if (c['k' + i]) done++; });
    return total ? done / total : 0;
  }
  function checklist(list, prefix, s, title) {
    if (!list) return '';
    const doneN = list.items.filter((_, i) => s.checks[prefix + i]).length;
    return `<div class="section-h"><h2>${esc(title)} <span class="mute small">${esc(list.name)}${list.mins ? ` · ${list.mins} min` : ''}</span></h2><span class="chip ${doneN === list.items.length ? 'good' : ''}">${doneN}/${list.items.length}</span></div>
    ${checkRows(list, prefix, s)}`;
  }
  // howto: the explanation folds away behind the name (the warm-up step), else it is always shown
  function checkRows(list, prefix, s, howto) {
    return `<div class="card tight">${list.items.map((w, i) => `<div class="check ${s.checks[prefix + i] ? 'done' : ''}">
      <button class="tick ${s.checks[prefix + i] ? 'on' : ''}" data-check="${prefix + i}" aria-label="Tick ${esc(w.name)}" aria-pressed="${!!s.checks[prefix + i]}"></button>
      ${howto && w.tip ? `<details class="grow fp-how"><summary><b>${esc(w.name)}</b> <span class="mute">${esc(w.dose)}</span></summary><p>${esc(w.tip)}</p></details>` : `<div class="grow"><div class="nm"><b>${esc(w.name)}</b> <span class="mute">${esc(w.dose)}</span></div></div>`}
      ${w.secs ? `<button class="btn sm tbtn" data-stretch="${prefix + i}" aria-label="Start the ${esc(w.name)} timer">${I.play}${w.secs % 60 === 0 ? w.secs / 60 + ' min' : w.secs + ' s'}</button>` : '<span></span>'}
      ${w.tip && !howto ? `<div class="tip">${esc(w.tip)}</div>` : ''}</div>`).join('')}</div>`;
  }
  // ---------- today's exercise list: state of one item ----------
  function itemDone(s, it) {
    const ex = X[it.ex]; if (!ex) return true;
    return !!(s.stopped && s.stopped[it.ex]) || itemFull(s, it);
  }
  // really finished: every set logged, or the cardio done (cardio ended by pain never counts as finished)
  function itemFull(s, it) {
    const ex = X[it.ex], logged = (s.sets[it.ex] || []).length;
    if (isCardio(ex)) return !(s.stopped && s.stopped[it.ex]) && (logged > 0 || !!s.checks['c_' + it.ex]);
    return logged >= planSets(ex, it);
  }
  /** { done, stopped, over }: exercises finished, ended by pain, and whether everything ended with nothing finished. */
  function dayState(m) {
    const done = m.items.filter((it) => itemFull(m.s, it)).length, stopped = m.items.filter((it) => m.s.stopped[it.ex] && !itemFull(m.s, it)).length;
    return { done, stopped, over: stopped > 0 && stopped === m.items.length };
  }
  // cardio from today's list is on the timer right now: the workout has started, even with nothing logged yet
  const running = (m) => !!(timer && timer.cardioEx && m.items.some((it) => it.ex === timer.cardioEx));
  const anyLogged = (m) => m.items.some((it) => (m.s.sets[it.ex] || []).length);
  // no fixed number of reps: the same words everywhere ("2 sets, stop 2 reps early")
  const amrapText = (n) => `set${n === 1 ? '' : 's'}, stop 2 reps early`;
  // "3 × 10", "3 × 30 s", "2 × 8 each side", "20 min"
  function doseText(ex, it) {
    if (isCardio(ex)) return `${cardioMinutes(ex, it)} min`;
    const n = planSets(ex, it);
    if (ex.amrap) return `${n} ${amrapText(n)}`;
    return `${n} × ${repsText(ex, it)}${ex.type === 'time' ? ' s' : ''}${eachSide(ex) ? ' each side' : ''}`;
  }
  /** What a finished day adds up to: sets and weight moved, or sets, or minutes, whichever it was made of. */
  function dayTotals(m) {
    const s = m.s, vol = volumeOf(s), sets = setsLogged(s), mins = minsLogged(s);
    if (vol > 0) return { kg: true, sets, mins, big: `${sets} set${sets === 1 ? '' : 's'}`, sub: `${fmtVol(s)} moved` };
    if (sets) return { kg: false, sets, mins, big: `${sets} set${sets === 1 ? '' : 's'}`, sub: mins ? `${mins} min cardio` : m.D.focus || '' };
    return { kg: false, sets, mins, big: mins || m.cardioOnly ? `${mins} min` : '0 sets', sub: mins ? 'Cardio done' : '' };
  }
  // one cardio entry is minutes, not a set
  const setsLogged = (s) => Object.entries(s.sets || {}).reduce((a, [id, x]) => a + (Array.isArray(x) && !(X[id] && isCardio(X[id])) ? x.length : 0), 0);
  const minsLogged = (s) => Object.entries(s.sets || {}).reduce((a, [id, x]) => a + (Array.isArray(x) && X[id] && isCardio(X[id]) ? x.reduce((t, y) => t + (Number(y && y.r) || 0), 0) : 0), 0);
  const fmtVol = (s) => `${Math.round(wv(volumeOf(s))).toLocaleString()} ${units()}`;
  // your own words for the goal, one quiet line (never sent to the AI)
  function goalLine() {
    const p = tryMod('FPProfile', (P) => P.get(), null) || {};
    const note = typeof p.goalNote === 'string' ? p.goalNote.trim() : '', d = /^\d{4}-\d{2}-\d{2}$/.test(String(p.goalDate || '')) ? daysBetween(todayKey(), p.goalDate) : null;
    const left = d === null || d < 0 ? '' : d === 0 ? 'today is the day' : `${d} day${d === 1 ? '' : 's'} left`;
    if (!note && !left) return '';
    return `<p class="fp-note fp-goal">Your goal: ${esc([note, left].filter(Boolean).join(' · '))}</p>`;
  }
  const subline = (focus, mins) => [focus, mins ? `about ${mins} min` : ''].filter(Boolean).join(' · ');
  /** Today's minutes after the energy check-in (fewer sets, skipped extras, an extra set), else the plan's. */
  function todayMins(m) {
    if (!m.D.mins || m.light) return 0;
    const changed = m.adj && (m.adj.dropLastSet || m.skipped.length || m.items.some((it) => it.setsDelta));
    if (!changed) return m.D.mins;
    const day = Object.assign({}, m.D, {
      items: m.items.map((it) => Object.assign({}, it, X[it.ex] ? { sets: planSets(X[it.ex], it), minutes: it.dayMinutes || it.minutes } : {})),
      cardio: m.cardio ? { ex: m.cardio.ex, minutes: m.cardio.minutes } : undefined,
    });
    return tryMod('FPPlans', (P) => P.estimateMinutes(day), 0) || m.D.mins;
  }
  // "MONDAY · WEEK 1" with the small mark on the right
  function todayHead(dow) {
    const t = fromKey(todayKey()).getDay();
    return `<div class="fp-head"><div class="fp-label">${DAYF[t]}${ownDay() ? ' · Today only' : dow !== t ? ` · ${DAYN[dow]} plan` : ''} · Week ${week()}</div>${markSvg(26)}</div>`;
  }
  // the one big card: label, big number, small line, round button
  function startCard(o) {
    const tag = o.href ? 'a' : 'button';
    const attrs = o.href ? `href="${o.href}"` : `type="button" ${o.attrs || ''}`;
    return `<${tag} class="fp-start${o.cls ? ' ' + o.cls : ''}" ${attrs} aria-label="${esc(o.aria)}">
      <span class="fp-start-art">${motionSvg(230, 220)}</span>
      <span class="fp-start-info"><span class="fp-label">${esc(o.label)}</span><span class="fp-big">${esc(o.big)}</span>${o.sub ? `<span class="fp-sub">${esc(o.sub)}</span>` : ''}</span>
      <span class="fp-play${o.done ? ' fp-play-done' : ''}">${o.done ? I.check : I.play}${esc(o.cta || (o.done ? 'Done' : 'Start'))}</span></${tag}>`;
  }
  const fpRow = (num, name, meta, href, cls) => `<a class="fp-row${cls ? ' ' + cls : ''}" href="${href}"><span class="fp-num">${esc(num)}</span><span class="fp-nm">${esc(name)}</span><span class="fp-meta">${meta}</span></a>`;
  // ONE quiet row for everything around the lifts: check-in, warm-up, cardio, cool-down, tips, coach, review
  function quietRow(m) {
    const s = m.s, rest = !!m.D.rest, bits = [];
    const needCheck = !rest && !m.light && s.mode !== 'stopped' && !s.done && !goSkip[m.k] && !anySets(s) && !running(m) && (s.soreness === null || (!!mod('FPPersonal') && !s.energy && s.soreness !== 5));
    const decide = !rest && m.leg && (rotationDue(m.dow).length > 0 || trialsEnded(m.dow).length > 0);
    // what needs a look comes first, in words (not only a dot), so it reads and is announced
    const due = [needCheck ? 'Check-in needed' : '', decide ? 'Swap to review' : ''].filter(Boolean);
    if (m.warm) bits.push('Warm-up');
    if (m.cardio && !m.light) bits.push('Cardio');
    if (m.cool) bits.push(rest || m.light ? 'Stretch' : 'Cool-down');
    bits.push('Daily basics');
    const sub = due.length ? `<em class="fp-due">${esc(due.join(' · '))}</em> · ${esc(bits.slice(0, 2).join(' · '))}` : esc(bits.join(' · '));
    return `<a class="fp-quiet" href="#/extras"><span class="grow"><b>${rest || m.light ? 'Stretch and more' : 'Warm-up and more'}</b><span>${sub}</span></span>${I.chev}</a>`;
  }
  // "Train something else today": a quiet row under it, also on rest days (not after a back-pain stop or on a recovery day)
  function mixRow(m) {
    if (m.light || m.s.mode === 'stopped' || !tryMod('FPProgram', (P) => typeof P.session === 'function', false)) return '';
    return `<button type="button" class="fp-quiet fp-mixrow" data-act="mix"><span class="grow"><b>Train something else today</b><span>${m.own ? 'Pick again: focus, place and time' : 'Pick a focus, a place and the time'}</span></span>${I.chev}</button>`;
  }
  // sets logged today for exercises that are not on the day shown (the workout was switched after they were done)
  function alsoLogged(m) {
    if (m.s.day === undefined) return '';
    const ids = Object.keys(m.s.sets || {}).filter((id) => X[id] && (m.s.sets[id] || []).length && !m.items.some((it) => it.ex === id));
    return ids.length ? `<p class="fp-note">Also logged today: ${esc(ids.map((id) => shortName(X[id])).join(', '))}</p>` : '';
  }
  // "Hurts to walk": rest comes first. Easy movement is only offered folded away, for when walking is comfortable again.
  const WALK_DOCTOR = 'If the pain is sharp, there is swelling, or it is not easing in a few days, see a doctor.';
  function easyLater(m) {
    const c = m.cardio, cx = c && X[c.ex]; if (!cx) return '';
    if (m.s.checks.cardio) return `<p class="fp-note">${esc(shortName(cx))}, ${c.minutes} min: done.</p>`;
    return `<details class="fp-more"><summary>Walking feels comfortable again?</summary><p class="small"><b>${esc(shortName(cx))}</b>, up to ${c.minutes} min. ${esc(c.line)} Stop if it starts to hurt.</p><button type="button" class="btn sm" data-cardio="${c.minutes}" aria-label="Start the ${c.minutes} minute ${esc(cx.name)} timer">${I.play}Start ${c.minutes} min</button></details>`;
  }
  let todayAll = false, todayShown = false;
  function viewToday() {
    todayShown = true; exEdit = null;
    const m = todayModel(), { s, D, dow } = m;
    let h = migrateBanner() + `<div class="fp-today">` + todayHead(dow);
    if (D.rest) return h + viewRestToday(m) + '</div>';
    // stopped: the advice and nothing to train with (no warm-up, no cardio)
    if (s.mode === 'stopped') {
      const kind = stopKind(s);
      if (kind === 'chest') return h + `<h1 class="fp-h1">Session stopped</h1><div class="fp-stopnote">${urgentText()}</div><button type="button" class="fp-textbtn" data-act="unstop">I tapped this by mistake</button></div>`;
      if (kind === 'rest') return h + `<h1 class="fp-h1">Resting today</h1><p class="fp-note">Good call. Walk gently if it feels fine, and avoid bending or lifting while it is sore.</p>${doctorMore()}<button class="btn block fp-gap" data-act="unstop">Train after all</button></div>`;
      return h + `<h1 class="fp-h1">Session stopped</h1><p class="fp-note fp-note-bad">Lower-back pain ends today's session. Rest, and avoid bending or lifting.</p>
        ${doctorMore()}
        <button class="btn block fp-gap" data-act="unstop">I was wrong, resume the session</button></div>`;
    }
    if (m.light) {
      const n = m.cool ? m.cool.items.length : 0, doneN = m.cool ? m.cool.items.filter((_, i) => s.checks['k' + i]).length : 0;
      h += `<h1 class="fp-h1">Recovery day</h1><p class="fp-note">Rest is the plan today. No training, and no long walks while walking hurts. Skip any stretch that hurts too.</p>`;
      if (m.cool) h += startCard({ href: '#/extras', aria: 'Open the gentle stretch', cta: doneN === n ? 'Done' : 'Open the stretch', label: 'Gentle stretch, optional', big: `${m.cool.mins || 5} min`, sub: doneN === n ? 'Done' : `${n} slow stretches`, done: doneN === n });
      h += `<p class="fp-note">${WALK_DOCTOR}</p>` + easyLater(m);
      return h + quietRow(m) + `<div class="fp-after">${finishLink(m)}<button class="fp-textbtn" data-act="unlight">Undo, train normally</button></div></div>`;
    }
    const all = m.items.length > 0 && m.items.every((it) => itemDone(s, it));
    const started = anyLogged(m) || running(m);
    h += `<h1 class="fp-h1">${dayState(m).over ? 'Stopped for today' : s.done ? 'Workout done' : all ? (m.cardioOnly ? 'All done' : 'All sets done') : started ? 'Keep it going' : 'Ready when you are'}</h1>`;
    // one calm line for today's special state (very sore, an easier week, low energy)
    let note = '';
    if (s.soreness === 4) note = m.cardioOnly ? 'Very sore: keep it slow and stop early if you need to.' : m.noWeights ? 'Very sore: do fewer reps and stop well before it gets hard.' : 'Very sore: go about 20% lighter, skip the finisher.';
    else if (m.items.some((it) => { const a = X[it.ex] && !isCardio(X[it.ex]) && aiAdj(it.ex); return a && a.deload; })) note = m.noWeights ? 'Easier week: one set less.' : 'Easier week: one set less, a little lighter.';
    else if (m.adj && m.adj.dropLastSet) note = m.cardioOnly ? 'Low energy: a shorter session today.' : 'Low energy: one set less today.';
    if (note) h += `<p class="fp-note">${esc(note)}</p>`;
    // the last workout was stopped for pain: ask before the start card, until something is logged today
    const hurt = !started && !s.done ? lastStop() : '';
    if (hurt) h += `<div class="fp-again"><b>${hurt === 'chest' ? 'You stopped with chest pain, dizziness or short breath last time.' : 'Your back hurt last time. Still sore? Rest today.'}</b>${hurt === 'chest' ? `<p>${URGENT[2]}</p>` : doctorMore()}<button type="button" class="btn sm" data-act="resttoday">Rest today</button></div>`;
    // where today happens, when the day says so and the person trains in more than one place (or picked it just for today)
    const where = PLACE_NAME[D.place] && (m.own || me().places.length > 1) ? ` · ${PLACE_NAME[D.place]}` : '';
    const nEx = m.items.length, left = m.items.filter((it) => !itemDone(s, it)).length, mins = todayMins(m);
    if (s.done) h += startCard({ href: '#/go/done', aria: 'Workout done. See the summary', label: D.name, big: dayTotals(m).big, sub: dayTotals(m).sub, done: true, cta: 'See summary' });
    else if (nEx) h += startCard({ href: running(m) ? timer.at : all ? '#/go/done' : '#/go', aria: `${all ? 'Finish' : started ? 'Continue' : 'Start'} the workout: ${D.name}`, cta: all ? 'Finish workout' : started ? 'Continue workout' : 'Start workout', label: D.name, big: mins ? `${mins} min` : `${nEx} exercises`, sub: (started && left ? `${left} of ${nEx} left` : mins ? `${nEx} exercise${nEx === 1 ? '' : 's'}` : D.focus || '') + where });
    else h += startCard({ href: '#/extras', aria: `Open today: ${D.name}`, cta: 'Open today', label: D.name, big: mins ? `${mins} min` : D.focus || 'Today', sub: m.cardio ? 'Cardio and stretching' : '' });
    if (nEx) {
      const order = m.items.map((it, i) => ({ it, i, done: itemDone(s, it) }));
      let shown = order;
      if (!todayAll && order.length > 3) {
        const f = order.findIndex((o) => !o.done);
        const start = f < 0 ? 0 : Math.min(f, order.length - 3);
        shown = order.slice(start, start + 3);
      }
      h += `<div class="fp-sec"><div class="fp-label">${all ? 'Today' : 'Up next'}</div>${order.length > 3 ? `<button type="button" class="fp-link" data-act="allex">${todayAll ? 'Show less' : `See all ${order.length}`}</button>` : ''}</div><div class="fp-rows">`;
      h += shown.map((o) => {
        const ex = X[o.it.ex], stopped = s.stopped[o.it.ex];
        const meta = stopped ? '<span class="fp-bad">Stopped</span>' : o.done ? `${I.check}Done` : esc(doseText(ex, o.it));
        return fpRow(num2(o.i), ex.name, meta, `#/ex/${o.it.ex}/${o.i}`, o.done ? 'done' : '');
      }).join('') + '</div>';
      if (m.skipped.length) h += `<p class="fp-note">Skipped today: ${esc(m.skipped.map((id) => (X[id] ? X[id].name : id)).join(', '))}</p>`;
    }
    h += alsoLogged(m) + quietRow(m) + mixRow(m) + goalLine();
    const fin = all ? '' : finishLink(m); // then the big card's own button is the finish
    // also after a finished today-only workout, or the planned one looks gone (nothing to go back to on a rest day)
    const picked = dow !== fromKey(m.k).getDay(), restPlan = !!(dayOf(dow) || {}).rest;
    if (m.own ? !(s.done && restPlan) : !s.done && !started && picked) h += `<div class="fp-after"><button type="button" class="fp-textbtn" data-act="undoday">${m.own && picked ? `Go back to ${esc((dayOf(dow) || {}).name || 'your workout')}` : 'Go back to today’s own plan'}</button></div>`;
    return h + (fin ? `<div class="fp-after">${fin}</div>` : '') + '</div>';
  }
  // a quiet way to finish once something is done today (a set, the cardio, a stretch); the guided flow ends there too
  function finishLink(m) {
    const s = m.s;
    if (s.done || m.D.rest || s.mode === 'stopped') return '';
    // with lifts: once a set is logged; a recovery day or a day without lifts: once the cardio or a stretch is ticked
    if (m.items.length ? !anyLogged(m) : !Object.keys(s.checks || {}).some((k) => s.checks[k])) return '';
    return `<a class="fp-textbtn" href="#/go/done">Finish ${m.light ? 'for today' : 'workout'}</a>`;
  }
  // the next training day after today in the active plan
  function nextTraining(fromDow) {
    const days = planDays();
    for (let i = 1; i <= 7; i++) { const d = (fromDow + i) % 7; if (days[d] && !days[d].rest) return { d, D: days[d], inDays: i }; }
    return null;
  }
  // rest day: the same layout, calmer
  function viewRestToday(m) {
    const nx = nextTraining(fromKey(todayKey()).getDay());
    let h = `<h1 class="fp-h1">Rest day</h1>`;
    if (m.cool) {
      const doneN = m.cool.items.filter((_, i) => m.s.checks['k' + i]).length, all = doneN === m.cool.items.length;
      h += startCard({ href: '#/extras', aria: 'Open the optional stretch', cta: all ? 'Done' : 'Open the stretch', label: 'Optional stretch', big: `${m.cool.mins || 5} min`, sub: all ? 'Done' : `${m.cool.items.length} stretches`, done: all });
    }
    if (nx) {
      const items = dayItems(nx.d);
      h += `<div class="fp-sec"><div class="fp-label">${nx.inDays === 1 ? 'Tomorrow' : 'Next workout'} · ${esc(nx.D.name)}</div><a class="fp-link" href="#/day/${nx.d}">See day</a></div><div class="fp-rows">`;
      h += items.slice(0, 3).map((it, i) => fpRow(num2(i), X[it.ex].name, esc(doseText(X[it.ex], it)), `#/day/${nx.d}`)).join('') + '</div>';
    }
    h += alsoLogged(m) + quietRow(m) + mixRow(m) + goalLine();
    if (nx) h += `<button type="button" class="fp-textbtn" data-act="pickday">Missed a day? Train today</button>`;
    return h;
  }

  // ---------------- TODAY EXTRAS (#/extras): check-in, warm-up, cardio, cool-down, tips, coach ----------------
  const SORE = ['None', 'A little', 'Moderate', 'Very sore', 'Hurts to walk'];
  const sorePills = () => `<div class="fp-pills" role="group" aria-label="Soreness today">${SORE.map((l, i) => `<button type="button" class="fp-pill" data-sore="${i + 1}">${l}</button>`).join('')}</div>`;
  function viewExtras() {
    const m = todayModel(), { s, D, dow } = m;
    let h = `<div class="top"><a class="back" href="#/">Today</a></div><h1>${D.rest ? 'Rest and stretch' : s.mode === 'stopped' ? 'No training today' : 'Before and after'}</h1>`;
    const planned = D.rest ? '' : tryMod('FPPersonal', (P) => P.plannedLabel(), '') || '';
    if (planned) h += `<div class="mute small">${esc(planned)}</div>`;
    if (D.rest) {
      return h + `<p class="fp-note">${esc(D.note || 'Rest day. An easy walk and a few minutes of stretching help you recover.')}</p>
        ${aiTile()}${checklist(m.cool, 'k', s, 'Optional stretch')}${dailyHabits()}${aiReview('today')}${tryMod('FPPersonal', (P) => P.targetsCard('today'), '') || ''}`;
    }
    // stopped: only the advice, no warm-up, cardio or finisher
    if (s.mode === 'stopped') return h + `<p class="fp-note fp-note-bad">${stopLine(s)}</p>${stopKind(s) === 'chest' ? `<div class="fp-stopnote">${urgentText()}</div>` : doctorMore()}`;
    if (m.light) h += `<div class="yellowcard small"><b>Recovery day.</b> Soreness that limits walking means your body still needs rest. Normal training resumes when walking feels normal. ${WALK_DOCTOR} <button class="fp-textbtn" data-act="unlight">Undo, train normally</button></div>`;
    else {
      // check-in: soreness, then energy (FPPersonal), with its notes in one quiet line
      h += `<div class="section-h"><h2>Check-in</h2></div>`;
      if (s.soreness === null) h += `<div class="fp-q">How sore are you today?</div>${sorePills()}`;
      else h += `<div class="fp-kv"><span>Soreness</span><span><b>${esc(SORE[s.soreness - 1] || '')}</b> <button type="button" class="fp-textbtn" data-act="resore">Change</button></span></div>`;
      if (s.soreness === 4) h += `<div class="yellowcard small"><b>Very sore today:</b> ${m.noWeights ? 'do less, slowly, and stop anything that makes it worse.' : 'go about 20% lighter, skip the finisher, and stop any exercise that makes it worse.'}</div>`;
      h += tryMod('FPPersonal', (P) => P.checkinCard(s, { notes: false, cardioOnly: m.cardioOnly }), '') || '';
      const notes = m.adj ? tryMod('FPPersonal', (P) => P.notesFor(m.adj, m), null) || m.adj.notes || [] : [];
      if (notes.length && s.energy) h += `<div class="yellowcard small fpe-notes">${notes.map((n) => `<div>${esc(n)}</div>`).join('')}</div>`;
    }
    h += aiTile();
    // rotation + trial prompts (the original plan's own features)
    if (m.leg) h += rotationCards(dow) + trialCards(dow);
    if (D.note && !m.light) h += `<div class="infocard small">${esc(D.note)}</div>`;
    h += checklist(m.warm, 'w', s, 'Warm-up');
    if (!m.light && m.leg) h += suggestionBlock(dow);
    if (m.cardio && !m.light) {
      const ex = X[m.cardio.ex];
      h += `<div class="section-h"><h2>Cardio finish</h2></div><div class="card tight"><div class="check ${s.checks.cardio ? 'done' : ''}">
        <button class="tick ${s.checks.cardio ? 'on' : ''}" data-check="cardio" aria-label="Tick ${esc(ex.name)}" aria-pressed="${!!s.checks.cardio}"></button>
        <div class="grow"><div class="nm"><b>${esc(ex.name)}</b> <span class="mute">${m.cardio.minutes}${m.cardio.minutesMax ? '–' + m.cardio.minutesMax : ''} min${m.cardio.optional ? ', optional' : ''}</span></div></div>
        <button class="btn sm tbtn" data-cardio="${m.cardio.minutes}" aria-label="Start the cardio timer">${I.play}${m.cardio.minutes} min</button>${m.cardio.note || ivText(ex, m.cardio.minutes) ? `<div class="tip">${esc(m.cardio.note || ivText(ex, m.cardio.minutes))}</div>` : ''}</div></div>`;
    }
    if (!m.light && m.leg && FP.finisherDays.includes(dow) && s.soreness !== 4 && !(m.adj && m.adj.skipFinisher) && X[FP.finisher]) {
      const fw = X[FP.finisher], logged = (s.sets[FP.finisher] || []).length;
      h += `<div class="section-h"><h2>Optional finisher</h2></div><div class="fp-rows">${fpRow('+', fw.name, logged ? `${I.check}Logged` : esc(`3 × 30–40 s · ${fmtW(prefill(FP.finisher, 0).w)} each`), `#/ex/${FP.finisher}/f`, logged ? 'done' : '')}</div>`;
    }
    h += checklist(m.cool, 'k', s, m.light ? 'Gentle stretch' : 'Cool-down');
    if (m.light) h += easyLater(m);
    h += tryMod('FPPersonal', (P) => P.lateTip(), '') || '';
    h += dailyHabits(m.light);
    h += aiReview('today');
    h += tryMod('FPPersonal', (P) => P.targetsCard('today'), '') || '';
    h += `<p class="small mute" style="margin-top:24px">Not medical advice. Stop and see a doctor if you have worrying pain.</p>`;
    return h;
  }

  // ---------------- GUIDED WORKOUT (#/go, #/go/<item>, #/go/done) ----------------
  // One focused screen per set (V2_DuringSet). Sets go through the same prefill, caps, effort sheet,
  // S.sessions structure, rest timer, voice cues and pain flow as the exercise screen.
  let G = null; // the set on screen: { k, exId, i, setIdx, wd (display units), r, t0 }
  let goEx = null; // the exercise on screen (for the pain flow)
  const goSkip = {}; // check-in skipped, per day
  const goWarm = {}; // the warm-up step, per day: 'show' until Start or Skip, then 'done'
  // both are written down for the day: a phone that drops the app in the middle of a workout must not ask again
  const STEPS_KEY = 'formpilot.steps';
  function keepSteps() {
    if (erased) return;
    const k = todayKey();
    try { localStorage.setItem(STEPS_KEY, JSON.stringify({ k, skip: goSkip[k] === true, warm: goWarm[k] === 'done' })); } catch (e) { /* asked again after a reload, no more */ }
  }
  function restoreSteps() {
    try {
      const r = JSON.parse(localStorage.getItem(STEPS_KEY) || 'null');
      if (!r || r.k !== todayKey()) return;
      if (r.skip === true) goSkip[r.k] = true;
      if (r.warm === true) goWarm[r.k] = 'done';
    } catch (e) { /* asked again */ }
  }
  function go(h) { if ((location.hash || '') === h) { route(); return; } offGuard(() => { try { location.replace(h); } catch (e) { location.hash = h; } }); }
  function replaceHash(h) { offGuard(() => { try { window.history.replaceState(null, '', h); } catch (e) { /* not available */ } }); }
  // the next exercise still to do after item i (wrapping round), or -1
  function nextIdx(m, i) {
    for (let k = 1; k <= m.items.length; k++) { const j = (i + k) % m.items.length; if (!itemDone(m.s, m.items[j])) return j; }
    return -1;
  }
  const goTop = (title, right) => `<div class="fp-go-top"><a class="fp-ic" href="#/" aria-label="Leave the workout">${I.close}</a><span class="fp-go-title">${esc(title)}</span>${right || '<span class="fp-ic" aria-hidden="true"></span>'}</div>`;
  const voiceBtn = () => `<button type="button" class="fp-ic" data-act="govoice" aria-pressed="${S.settings.voice ? 'true' : 'false'}" aria-label="Voice cues ${S.settings.voice ? 'on' : 'off'}">${S.settings.voice ? I.volOn : I.volOff}</button>`;
  function viewGo(a) {
    const m = todayModel(), s = m.s;
    goEx = null; exEdit = null;
    // the finish screen also closes a recovery day or a day without lifts (cardio, stretches)
    if (a === 'done' && !m.D.rest && s.mode !== 'stopped') return goDoneView(m);
    // nothing to guide today: back to Today (rest day, recovery day, a stopped session, no exercises)
    if (m.D.rest || m.light || s.mode === 'stopped' || !m.items.length) { replaceHash('#/'); G = null; return viewToday(); }
    // a quick check-in before the first set (soreness protects from training through real soreness)
    if (!s.done && !anyLogged(m) && !goSkip[m.k] && a === undefined && !running(m)) {
      if (s.soreness === null) {
        return `<div class="fp-go fp-go-check">${goTop('Check-in')}<h1 class="fp-h1">How sore are you?</h1>${sorePills()}
          <button type="button" class="fp-textbtn" data-act="goskip">Skip</button></div>`;
      }
      const card = s.soreness === 5 ? '' : tryMod('FPPersonal', (P) => P.checkinCard(s, { notes: false, cardioOnly: m.cardioOnly }), '') || '';
      if (!s.energy && card) {
        return `<div class="fp-go fp-go-check">${goTop('Check-in')}<h1 class="fp-h1">How is your energy?</h1>${card}
          <button type="button" class="fp-textbtn" data-act="goskip">Skip</button></div>`;
      }
    }
    // then the warm-up, once, unless it was started on the extras page already
    if (!s.done && !anyLogged(m) && a === undefined && m.warm && !running(m)) {
      if (!goWarm[m.k]) goWarm[m.k] = m.warm.items.some((_, k) => s.checks['w' + k]) ? 'done' : 'show';
      if (goWarm[m.k] === 'show') return goWarmView(m);
    }
    if (a === undefined && running(m)) a = String(m.items.findIndex((it) => it.ex === timer.cardioEx));
    let i = a !== undefined && a !== '' && /^\d+$/.test(String(a)) ? Number(a) : -1;
    if (!(i >= 0 && i < m.items.length)) { i = m.items.findIndex((it) => !itemDone(s, it)); if (i < 0) return goDoneView(m); }
    return goSetView(m, i);
  }
  // the warm-up step before set 1: the list to tick (with its timers), one button to start, Skip
  function goWarmView(m) {
    const w = m.warm, s = m.s;
    return `<div class="fp-go fp-go-check fp-go-warm">${goTop('Warm-up')}<h1 class="fp-h1">Warm up first</h1>
      <div class="fp-label fp-warm-l">${esc(w.name)}${w.mins ? ` · ${w.mins} min` : ''}</div>${checkRows(w, 'w', s, true)}
      <div class="fp-go-foot"><button type="button" class="btn pri block" data-act="gowarm">Start workout</button><button type="button" class="fp-textbtn" data-act="gowarmskip">Skip warm-up</button></div></div>`;
  }
  const goStart = (cardio, r) => `Start ${esc(String(r || 0))} ${cardio ? 'min' : 's'}`;
  function goSetView(m, i) {
    const s = m.s, it = m.items[i], exId = it.ex, ex = X[exId];
    const cardio = isCardio(ex), n = cardio ? 1 : planSets(ex, it);
    const list = s.sets[exId] || [], logged = list.length;
    goEx = exId; exCtx = { exId, item: it, idx: String(i) };
    if (!G || G.k !== m.k || G.exId !== exId || G.setIdx !== logged) {
      let p;
      if (cardio) p = { w: 0, r: logged ? list[0].r : cardioMinutes(ex, it) };
      else {
        p = prefill(exId, Math.min(logged, n - 1), it);
        // the weight chosen for the set before today carries on to the next set (still under the cap)
        const last = list[logged - 1], cap = capFor(ex);
        if (last && typeof last.w === 'number' && usesWeight(ex)) p = { w: cap !== null && cap !== undefined && last.w > cap ? cap : last.w, r: p.r };
      }
      G = { k: m.k, exId, i, setIdx: logged, wd: usesWeight(ex) ? fromKg(p.w) || 0 : 0, r: p.r, t0: Date.now() };
    }
    G.i = i;
    const stopped = s.stopped[exId], complete = itemDone(s, it);
    let h = `<div class="fp-go fp-go-set">${goTop(shortName(ex), voiceBtn())}`;
    const timed = ex.type === 'time' || cardio;
    h += `<div class="fp-go-panel"><div class="fp-go-stage" id="gstage"></div><span class="fp-clock" id="gclock">0:00</span>
      <button type="button" class="fp-formbtn" data-act="goform">${I.info}Form</button></div>`;
    const title = stopped ? 'Stopped' : complete ? (cardio ? 'Cardio done' : 'All sets done') : cardio ? 'Cardio' : `Set ${logged + 1} of ${n}`;
    h += `<div class="fp-go-meta"><span class="fp-go-set-t">${title}${nameNote(ex) ? `<small>${esc(nameNote(ex).charAt(0).toUpperCase() + nameNote(ex).slice(1))}</small>` : ''}</span><button type="button" class="fp-go-exn" data-act="gojump">Exercise ${i + 1} of ${m.items.length}</button></div>`;
    // filled: logged. Outlined: the set you are on.
    h += `<div class="fp-segs">${Array.from({ length: n }, (_, k) => `<i class="${k < logged ? 'on' : k === logged && !complete ? 'now' : ''}"></i>`).join('')}</div>`;
    if (stopped) {
      return h + `<p class="fp-note fp-note-bad">${esc(stopped)}</p><button type="button" class="fp-textbtn" data-act="unstopEx">Resume this exercise</button>
        <div class="fp-go-foot"><button type="button" class="btn pri block" data-act="gonext">${nextIdx(m, i) < 0 ? 'Finish' : 'Next exercise'}</button></div></div>`;
    }
    if (complete) {
      h += `<div class="fp-rows fp-go-done">${list.map((x, k) => fpRow(`Set ${k + 1}`, cardio ? `${x.r} min` : setText(ex, x), `${I.check}`, `#/ex/${exId}/${i}`).replace('<a ', cardio ? '<a ' : `<a data-goedit="${k}" aria-label="Change set ${k + 1}: ${esc(setText(ex, x))}" `)).join('')}</div>`;
      return h + `<div class="fp-go-foot"><button type="button" class="btn pri block" data-act="gonext">${nextIdx(m, i) < 0 ? 'Finish' : 'Next exercise'}</button></div></div>`;
    }
    // what to aim for, and what was lifted last time
    const lastTime = cardio ? null : visHistory(exId).filter((x) => x.date < m.k).pop();
    const info = [cardio || ex.amrap ? '' : `Target ${repsText(ex, it)}${ex.type === 'time' ? ' s' : ''}`, lastTime ? `Last time ${setsText(ex, lastTime.sets)}` : ''].filter(Boolean);
    if (info.length) h += `<p class="fp-go-info">${info.map((x) => `<span>${esc(x)}</span>`).join('')}</p>`;
    // the sets logged today: tap one to correct it
    if (!cardio && logged) h += `<div class="fp-chips" role="group" aria-label="Sets logged today">${list.map((x, k) => `<button type="button" class="fp-chip" data-goedit="${k}" aria-label="Change set ${k + 1}: ${esc(setText(ex, x))}">${I.check}${esc(setText(ex, x))}</button>`).join('')}</div>`;
    // one short line when it matters: lower back first, then the next step up, the review, the cap
    const cap = capFor(ex), prog = cardio ? null : progression(exId, it), adj = !cardio && aiAdj(exId);
    const back = ex.lumbar && limits().back ? (ex.cautions.find((c) => c.back) || {}).t : '';
    let hint = '';
    if (back && logged === 0) hint = `<p class="fp-hint fp-hint-back">Lower back: ${esc(kgText(back))}</p>`;
    else if (prog && prog.next && isPro()) hint = `<p class="fp-hint">Ready to progress: try ${esc(fmtW(prog.next))}.</p>`;
    else if (adj && adj.deload) hint = `<p class="fp-hint">${usesWeight(ex) ? 'Easier week: about 10% lighter.' : 'Easier week: one set less.'}</p>`;
    else if (cardio && ivText(ex, Number(G.r) || 0)) hint = `<p class="fp-hint">${esc(ivText(ex, Number(G.r) || 0))}</p>`;
    else if (cap !== null && cap !== undefined && usesWeight(ex)) hint = `<p class="fp-hint">Safety cap: ${esc(capText(cap))}</p>`;
    // the first time ever: the weight below is a guess, and says so
    if (!cardio && logged === 0 && usesWeight(ex) && ex.startNote && !history(exId).length) hint += `<p class="fp-hint">First time? ${G.wd ? 'This weight is only a guess. ' : ''}${esc(startText(ex))}</p>`;
    h += hint + tipHtml(levelTip(exId, it, m.D));
    const repLabel = cardio ? 'Minutes' : ex.type === 'time' ? (ex.sides ? 'Seconds each side' : 'Seconds') : ex.type === 'perSide' ? 'Reps each side' : ex.amrap ? 'Reps, stop 2 early' : 'Reps';
    const stepRow = (f, label, val, unit, aria) => `<div class="fp-step"><button type="button" class="fp-rb" data-gstep="${f}" data-d="-1" aria-label="Less ${aria}">${I.minus}</button>
      <label class="fp-step-c"><span class="fp-label">${label}</span><span class="fp-bignum"><span class="fp-in"><span class="fp-sz" aria-hidden="true">${esc(val)}</span><input class="fp-num-in" data-gf="${f}" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" value="${esc(val)}" aria-label="${aria}"></span>${unit ? `<small>${esc(unit)}</small>` : ''}</span></label>
      <button type="button" class="fp-rb" data-gstep="${f}" data-d="1" aria-label="More ${aria}">${I.plus}</button></div>`;
    h += `<div class="fp-steps">${stepRow('r', repLabel, G.r, '', repLabel.toLowerCase())}`;
    if (usesWeight(ex) && !cardio) h += stepRow('w', ex.each ? 'Weight each' : 'Weight', G.wd, units(), 'weight');
    h += '</div>';
    // cardio and holds: the big button starts the timer (which logs it), so nothing is logged before it is done
    if (timed) return h + `<button type="button" class="fp-textbtn fp-already" data-act="godone">I already did it</button><div class="fp-go-foot"><button type="button" class="btn pri block fp-done" data-act="gotimer">${goStart(cardio, G.r)}</button></div></div>`;
    return h + `<div class="fp-go-foot"><button type="button" class="btn pri block fp-done" data-act="godone">Done</button></div></div>`;
  }
  // "14 kg × 10", "20 s"
  const setText = (ex, x) => `${usesWeight(ex) && x.w ? fmtW(x.w) + ' × ' : ''}${x.r}${ex.type === 'time' ? ' s' : ''}`;
  // "14 kg × 10, 10, 9": the weight again only when it changes
  function setsText(ex, sets) {
    let w = null;
    return sets.slice(0, 6).map((x) => { const same = w !== null && x.w === w; w = x.w; return same ? `${x.r}${ex.type === 'time' ? ' s' : ''}` : setText(ex, x); }).join(', ');
  }
  /** Minutes from the first to the last set logged. 0 when that says nothing: one set, or a gap of hours (a set
   * corrected in the evening gets a new time). */
  function setMinutes(s) {
    const ts = Object.values(s.sets || {}).reduce((a, l) => a.concat(l || []), []).map((x) => (x && x.t) || 0).filter((t) => t > 1e12);
    const n = ts.length > 1 ? Math.round((Math.max(...ts) - Math.min(...ts)) / 60000) : 0;
    return n >= 1 && n <= 240 ? n : 0;
  }
  function goDoneView(m) {
    const s = m.s, all = m.items.every((it) => itemDone(s, it));
    const st = dayState(m);
    G = null; goEx = null;
    const lifts = m.items.length > 0, mins = setMinutes(s), tot = dayTotals(m), tile = (v, l) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
    // only what the day was made of: no "0 kg moved" without weights, no "0 sets" on a day of cardio
    const tiles = (m.cardioOnly && !tot.sets ? '' : tile(tot.sets, tot.sets === 1 ? 'set logged' : 'sets logged'))
      + (volumeOf(s) ? tile(Math.round(wv(volumeOf(s))).toLocaleString(), `${units()} moved`) : '') + (tot.mins || m.cardioOnly ? tile(tot.mins, 'min of cardio') : '');
    let h = `<div class="fp-go fp-go-end">${goTop(m.light ? 'Recovery day' : m.D.name)}<div class="fp-end-mark">${st.over ? I.info : I.check}</div>
      <h1 class="fp-h1">${st.over ? 'Stopped for today' : s.done ? (lifts ? 'Workout done' : 'Day done') : lifts && all ? 'Nice work' : 'Finish for today?'}</h1>
      ${lifts ? `<p class="fp-note">${st.done} of ${m.items.length} exercise${m.items.length === 1 ? '' : 's'} done${st.stopped ? `, ${st.stopped} stopped` : ''}</p>` : ''}
      <div class="tiles fp-end-tiles">${lifts ? tiles : ''}
      ${tile(streak(), 'day streak')}${!lifts ? tile(`${Math.round(progressOf(m) * 100)}%`, "of today's plan") : mins ? tile(`${mins} min`, 'first to last set') : ''}</div>`;
    const coolLeft = m.cool && m.cool.items.some((_, i) => !s.checks['k' + i]);
    const cardioLeft = m.cardio && !m.light && !s.checks.cardio; // never a nudge to move on a "hurts to walk" day
    if (cardioLeft || coolLeft) h += `<a class="fp-quiet" href="#/extras"><span class="grow"><b>${cardioLeft ? 'Cardio and cool-down' : m.light ? 'Gentle stretch' : 'Cool-down'}</b><span>${cardioLeft ? `${esc(X[m.cardio.ex].name)} · ${m.cardio.minutes} min` : `${esc(m.cool.name)}${m.cool.mins ? ` · ${m.cool.mins} min` : ''}`}</span></span>${I.chev}</a>`;
    h += `<p class="fp-note">Water, protein and sleep do the rest.</p>`;
    h += `<div class="fp-go-foot">${s.done ? '<a class="btn pri block" href="#/">Back to today</a>' : `<button type="button" class="btn pri block" data-act="finish">Finish ${lifts ? 'workout' : 'for today'}</button>`}${!s.done && lifts && !all ? '<a class="fp-textbtn" href="#/go">Keep training</a>' : !s.done && !lifts ? '<a class="fp-textbtn" href="#/">Not yet</a>' : ''}</div></div>`;
    return h;
  }
  // the demo in the top panel: the video when there is one (falls back to the drawing), else the side view
  function mountGoStage(exId) {
    const el = $('#gstage'), ex = X[exId]; if (!el || !ex) return;
    const wire = (cur) => { cur.onStep = (step) => { if (coachOn() && step.label) { beep(step.kind === 'up' ? 880 : step.kind === 'down' ? 520 : step.kind === 'hold' ? 700 : 400, 0.12); speak(cueFor(step), null, true); } }; };
    const drawn = () => {
      const an = ex.altAnims ? Object.values(ex.altAnims)[0] : ex.anim, v = an && (an.side || an.front);
      if (v && window.FPAnim) { try { el.innerHTML = ''; const a = new FPAnim.Animator(el, v, { tempo: ex.tempo, quiet: true }); anims.push(a); wire(a); return; } catch (e) { /* fall through */ } }
      el.innerHTML = motionSvg(180, 172);
    };
    const vd = VIDS[exId];
    if (vd) {
      try { const cur = new VideoDemo(el, vd); anims.push(cur); wire(cur); cur.onFail = () => { cur.destroy(); drawn(); }; return; } catch (e) { /* fall through */ }
    }
    drawn();
  }
  function mountGo() {
    if (!G || !$('.fp-go-set')) return;
    keepAwake();
    // a logged set opens on the exercise screen, ready to change; saving comes back here
    $$('[data-goedit]').forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      const x = (session().sets[G.exId] || [])[Number(b.dataset.goedit)]; if (!x) return;
      exEdit = { exId: G.exId, t: x.t, back: true };
      location.hash = `#/ex/${G.exId}/${G.i}`;
    }));
    mountGoStage(G.exId);
    const clock = $('#gclock'), t0 = G.t0;
    const tick = () => { const sec = Math.max(0, Math.floor((Date.now() - t0) / 1000)); if (clock) clock.textContent = `${Math.floor(sec / 60)}:${pad(sec % 60)}`; };
    tick(); const iv = setInterval(tick, 1000); anims.push({ destroy() { clearInterval(iv); } });
    // the number keeps its own width (a hidden twin sizes the box), so the unit sits right next to it
    const start = $('.fp-go-set [data-act=gotimer]'), cardio = isCardio(X[G.exId]);
    const fit = (inp) => { const tw = inp && inp.previousElementSibling; if (tw) tw.textContent = String(inp.value || '') || '0'; if (start && G) start.innerHTML = goStart(cardio, G.r); };
    $$('[data-gf]').forEach((inp) => { fit(inp); inp.oninput = () => { if (inp.dataset.gf === 'w') G.wd = inp.value; else G.r = inp.value; fit(inp); }; });
    $$('[data-gstep]').forEach((b) => (b.onclick = () => { goStep(b.dataset.gstep, Number(b.dataset.d)); const inp = $(`[data-gf=${b.dataset.gstep}]`); if (inp) { inp.value = b.dataset.gstep === 'w' ? G.wd : G.r; fit(inp); } }));
  }
  /** Stepper on the set screen: weight in the exercise's step (never above the cap), reps by 1, seconds by 5. */
  function goStep(f, d) {
    if (!G) return;
    const ex = X[G.exId];
    if (f === 'w') G.wd = stepWeight(ex, G.wd, d);
    else G.r = Math.max(0, Math.round((Number(String(G.r || 0).replace(',', '.')) + d * (ex.type === 'time' ? 5 : 1)) * 100) / 100);
  }
  /** Done on the set screen: the same checks as the exercise screen's tick, then the effort sheet (preset e skips it). */
  function goDone(presetE) {
    if (!G) return;
    const exId = G.exId, ex = X[exId], i = G.i, s = session();
    if (noWeight(ex, G.wd)) return askNumber('w', 'Enter the weight, or 0 for none');
    const m = todayModel(), item = m.items[i] && m.items[i].ex === exId ? m.items[i] : m.items.find((x) => x.ex === exId) || null;
    let w = usesWeight(ex) && !isCardio(ex) ? Math.max(0, toKg(G.wd || 0) || 0) : 0;
    const r = Math.max(0, Number(String(G.r || 0).replace(',', '.')) || 0);
    const cap = capFor(ex);
    if (cap !== null && cap !== undefined && w > cap) { w = cap; G.wd = fromKg(cap) || 0; showNumber('w', G.wd); toast(`Capped at ${capText(cap)} for safety.`); }
    if (!r) return askNumber('r', isCardio(ex) ? 'Enter minutes first' : ex.type === 'time' ? 'Enter seconds first' : 'Enter reps first');
    if (isCardio(ex)) { checkNumbers(exId, 0, r, () => { logCardio(s, exId, r); if (nextIdx(m, i) >= 0) toast('Cardio logged ✓'); goAfterExercise(m, i, ex, false); }); return; }
    const commit = (e) => {
      logSet(s, exId, { w, r, e, t: Date.now() }, 0);
      const n = planSets(ex, item), doneN = s.sets[exId].length;
      if (doneN < n) {
        G = null; go('#/go/' + i);
        const rest = () => { startTimer(restOf(ex), 'Rest', { next: `Set ${doneN + 1} of ${n}` }); speak('rest'); };
        if (e === 0) failureModal(rest, ex); else rest();
      } else {
        const after = todayModel();
        if (nextIdx(after, i) >= 0) toast(`${shortName(ex)} done ✓`); // the finish screen says it for the last one
        beep(1046, 0.15); setTimeout(() => beep(1318, 0.2), 140); speak('lastset');
        goAfterExercise(after, i, ex, e === 0);
      }
    };
    // a stretch is not a hard set: no effort question
    if (presetE !== undefined) commit(presetE); else checkNumbers(exId, w, r, () => { if (isStretch(ex)) commit(2); else effortSheet(commit, ex); });
  }
  // after the last set of an exercise: rest, then the next exercise still to do (or the finish screen)
  function goAfterExercise(m, i, ex, failed) {
    const j = nextIdx(m, i);
    G = null; go(j < 0 ? '#/go/done' : '#/go/' + j);
    if (j < 0) return;
    const rest = () => startTimer(restOf(ex), 'Rest', { next: X[m.items[j].ex].name });
    if (failed) failureModal(rest, ex); else rest();
  }
  const restOf = (ex) => ex.rest || (isStretch(ex) ? 15 : S.settings.rest);
  function logCardio(s, exId, mins) { s.sets[exId] = [{ w: 0, r: mins, e: 2, t: Date.now() }]; s.checks['c_' + exId] = true; save(); }
  // the lower-back chip on exercise rows (no warning emoji: the text says it)
  const lumbarChip = () => '<span class="chip back">lower back</span>';
  // AI coach entry points (FPAI): empty when the module is missing or AI is not configured on the server
  const aiTile = () => tryMod('FPAI', (A) => A.coachTile(), '') || '';
  const aiReview = (placement) => tryMod('FPAI', (A) => A.reviewCard(placement), '') || '';
  // resting: a step goal would tell somebody with sore legs to walk
  function dailyHabits(resting) {
    const d = S.daily[todayKey()] || {};
    return `<div class="section-h"><h2>Daily basics</h2></div><div class="row wrap" style="gap:8px">${FP.daily.filter((x) => !resting || x.id !== 'steps').map((x) => `<button class="fpe-chip fp-daily${d[x.id] ? ' on' : ''}" aria-pressed="${!!d[x.id]}" data-daily="${x.id}">${d[x.id] ? I.check : ''}${esc(x.name)}</button>`).join('')}</div>`;
  }

  // rotation
  function rotationDue(dow) {
    const out = [];
    ((FP.days[dow] || {}).items || []).forEach((it) => {
      if (!it.slot) return;
      const cur = S.rot[it.slot] || it.ex, ch = chainOf(cur); if (!ch) return;
      const since = S.rotStart[it.slot] || S.startDate;
      if (daysBetween(since, todayKey()) >= S.settings.rotWeeks * 7) {
        const next = ch.ids[(ch.ids.indexOf(cur) + 1) % ch.ids.length];
        out.push({ slot: it.slot, cur, next, note: ch.notes[next] });
      }
    });
    return out;
  }
  function rotationCards(dow) {
    return rotationDue(dow).map((r) => `<div class="infocard fade-in"><div class="small mute" style="font-weight:700;letter-spacing:.06em">Time for a change · every ${esc(S.settings.rotWeeks)} weeks</div>
      <h3 style="margin:6px 0">${esc(X[r.cur].name)} → ${esc(X[r.next].name)}</h3><div class="small">${esc(r.note)}</div>
      <div class="small mute" style="margin-top:6px">Why: a slightly different angle or grip gives variety and spreads the load on your joints. The extra muscle gain from this is real but modest, so don't expect magic.</div>
      <div class="row" style="margin-top:10px"><a class="btn sm" href="#/ex/${r.next}/v">Preview</a><button class="btn sm pri" data-rot="${r.slot}" data-next="${r.next}">Swap</button><button class="btn sm ghost" data-rotkeep="${r.slot}">Keep current</button></div></div>`).join('');
  }
  // trials
  function trialsEnded(dow) {
    const cu = S.custom[dow]; if (!cu) return [];
    const t = todayKey(), out = [];
    (cu.adds || []).forEach((a, i) => { if (a.trialUntil && a.trialUntil <= t) out.push({ kind: 'add', i, ex: a.ex }); });
    Object.entries(cu.swaps || {}).forEach(([orig, sw]) => { if (sw.trialUntil && sw.trialUntil <= t) out.push({ kind: 'swap', orig, ex: sw.ex }); });
    return out;
  }
  function trialCards(dow) {
    return trialsEnded(dow).map((t) => `<div class="yellowcard"><h3>2-week trial finished: ${esc(X[t.ex].name)}</h3><div class="small">How did it feel? Keep it in your ${DAYN[dow]} plan, or drop it and go back to the original.</div>
      <div class="row" style="margin-top:8px"><button class="btn sm pri" data-trial="keep" data-kind="${t.kind}" data-k="${esc(t.kind === 'add' ? t.i : t.orig)}">Keep it</button><button class="btn sm" data-trial="drop" data-kind="${t.kind}" data-k="${esc(t.kind === 'add' ? t.i : t.orig)}">Drop it</button></div></div>`).join('');
  }
  // suggestions
  function suggestionsFor(dow) {
    const list = FP.suggestions[dow] || [], cu = S.custom[dow] || {};
    return list.map((sg, idx) => Object.assign({ idx }, sg)).filter((sg) => {
      const hid = S.sugHide[dow + ':' + sg.ex]; if (hid && hid > todayKey()) return false;
      if ((cu.adds || []).some((a) => a.ex === sg.ex)) return false;
      if (Object.values(cu.swaps || {}).some((x) => x.ex === sg.ex)) return false;
      if (sg.mode === 'add' && dayItems(dow).length >= 7) return false;
      return true;
    });
  }
  function suggestionBlock(dow) {
    const list = suggestionsFor(dow); if (!list.length) return '';
    const pro = isPro();
    return `<details class="sugcard"><summary class="row between"><div><b>Suggested for today</b> <span class="small mute">· ${list.length} optional idea${list.length > 1 ? 's' : ''}</span>${pro ? '' : ' <span class="chip acc">Pro</span>'}</div><span class="chev" aria-hidden="true"></span></summary>
      <div class="small mute" style="margin:8px 0">${esc(FP.suggestNote)}</div>
      ${list.map((sg) => `<a class="ex" href="#/sug/${dow}/${sg.idx}"${pro ? '' : ' data-pw="swaps"'}><div class="thumb" data-thumb="${sg.ex}"></div><div class="grow"><div class="nm">${esc(X[sg.ex].name)}</div><div class="meta">${sg.mode === 'swap' ? 'Swap for ' + esc(X[sg.replaces].name) : 'Add after ' + esc(X[sg.after] ? X[sg.after].name : 'main lifts')}</div><div class="row wrap" style="gap:4px;margin-top:4px">${X[sg.ex].ifAvailable ? '<span class="chip warn">if available</span>' : ''}${X[sg.ex].lumbar ? lumbarChip() : ''}</div></div><span class="chev" aria-hidden="true"></span></a>`).join('')}
    </details>`;
  }

  // ---------------- EXERCISE DETAIL ----------------
  let exCtx = null;
  function findItem(exId, idx) {
    const m = todayModel();
    if (idx === 'f' || idx === 'v' || idx === undefined) return null;
    const it = m.items[Number(idx)];
    return it && it.ex === exId ? it : m.items.find((x) => x.ex === exId) || null;
  }
  // the demo stage (Dark_09): video or drawing, a tempo chip top left, speed and voice top right, play bottom right,
  // a thin tempo bar along the bottom and the view toggle under it
  function stageHtml(ex) {
    const views = [];
    if (ex.altAnims) Object.keys(ex.altAnims).forEach((k) => views.push(['alt:' + k, k]));
    else if (ex.anim) { if (ex.anim.side) views.push(['side', 'Side view']); if (ex.anim.front) views.push(['front', 'Front view']); }
    const vid = VIDS[Object.keys(X).find((k) => X[k] === ex)];
    if (vid) views.unshift(['video', 'Video']);
    return `<div class="stage${vid ? ' hasvid' : ''}"><div class="svgw" id="stage"></div>
      <div class="ctrls"><span class="fp-tchip"><b id="tlabel">&nbsp;</b><span id="tcount"></span></span>
        <span class="fp-ctl"><button type="button" data-ctl="speed" aria-label="Speed">1×</button><button type="button" data-ctl="coach" class="${coachOn() ? 'on' : ''}" aria-label="Voice coach">${I.volOn}</button></span></div>
      <button type="button" class="fp-playbtn" data-ctl="play" aria-label="Pause or play">${I.pause}</button>
      <div class="fp-caps" id="stagecaps"></div>
      <div class="tbar" id="tbar"></div></div>
      <div class="seg fp-views" id="views"${views.length > 1 ? '' : ' hidden'}>${views.map((v, i) => `<button type="button" data-view="${v[0]}" class="${i === 0 ? 'on' : ''}">${esc(v[1])}</button>`).join('')}</div>`;
  }
  const legendHtml = () => `<div class="legend"><span class="chip"><i style="background:var(--hot)"></i> feel it here</span><span class="chip"><i style="background:var(--good)"></i> neutral spine / target angle</span><span class="chip"><i style="background:var(--warn)"></i> live joint angle</span><span class="chip"><i style="background:#60a5fa"></i> path / reference</span><span class="chip"><i style="background:var(--mute);opacity:.4"></i> ghost = end position</span></div>`;
  function detailHtml(ex) {
    return `<div class="card det">
      <h3>Setup and angles</h3><ul>${ex.setup.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>Movement and tempo</h3><ul>${ex.move.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>You should feel it in</h3><p style="margin:4px 0">${esc(ex.feel)}</p>
      <h3>Cautions</h3><ul class="caut">${cautionsFor(ex).map((c) => `<li class="${c.back ? 'back' : ''}">${esc(c.t)}</li>`).join('')}</ul>
      <a class="btn sm" style="margin-top:10px" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.demo || ex.name + ' proper form')}">Watch a real demo video</a>
    </div>`;
  }
  /** The starting weight as a sentence: "Start with 2 to 3 kg in each hand.", "Start light, with a weight you could lift 14 times." */
  function startText(ex) {
    const t = kgText(ex.startNote, 2.5).replace(/(\d)\s*–\s*(\d)/g, '$1 to $2').replace('–', ' to ').replace(/ each$/, ' in each hand')
      .replace(/^Light: (find )?a weight/, 'Light, with a weight').replace(/^Do /, 'By doing ').replace(/^(\d.*) dumbbell$/, 'one dumbbell of $1');
    return `Start ${/^(very )?light|^by /i.test(t) ? '' : 'with '}${t.charAt(0).toLowerCase()}${t.slice(1)}.`;
  }
  // "Static split squat (beside a wall)": the part in brackets, for a small second line
  const nameNote = (ex) => { const x = String(ex.name).match(/\(([^)]+)\)\s*$/); return x ? x[1] : ''; };
  // short name for tight bars: "Easy cardio: bike, elliptical or brisk walk" -> "Easy cardio"
  // , "Leg curl (lying)" -> "Leg curl"
  const shortName = (ex) => String(ex.name).split(':')[0].replace(/\s*\([^)]*\)\s*$/, '');
  let exEdit = null; // a logged set being changed on the exercise screen: { exId, t }
  function viewExercise(exId, idx) {
    const ex = X[exId];
    if (!ex) return `<p>Exercise not found. <a href="#/">Back</a></p>`;
    const preview = idx === 'v';
    const item = findItem(exId, idx);
    const s = session();
    exCtx = { exId, item, idx };
    if (exEdit && exEdit.exId !== exId) exEdit = null;
    const nItems = !preview && /^\d+$/.test(String(idx || '')) ? todayModel().items.length : 0;
    const fromGo = !!(exEdit && exEdit.back);
    let h = `<div class="fp-extop"><a class="fp-ic" href="${preview ? '#/lib' : fromGo ? '#/go/' + idx : '#/'}"${preview || fromGo ? ' data-back="1"' : ''} aria-label="${preview ? 'Back' : fromGo ? 'Back to the workout' : 'Back to today'}">${I.back}</a>
      <h1 class="fp-extitle">${esc(shortName(ex))}${nameNote(ex) ? `<small>${esc(nameNote(ex))}</small>` : ''}</h1><span class="fp-pos">${nItems ? `${Number(idx) + 1} of ${nItems}` : ''}</span></div>`;
    h += stageHtml(ex);
    // three short form cues; everything else (setup, cautions, tempo, history) behind More
    const cues = (FP.cues && FP.cues[exId]) || ex.move.concat(ex.setup).slice(0, 3);
    const ch = chainOf(exId);
    const hist = visHistory(exId).slice(-4).reverse();
    const guide = `<ul class="fp-cues">${cues.map((c) => `<li>${esc(kgText(c))}</li>`).join('')}</ul>
      <details class="fp-more fp-exmore"${preview ? ' open' : ''}><summary>More</summary><div class="small mute">${esc(ex.muscle)} · ${esc(ex.equip)}</div><div class="small mute" id="tsum">Tempo</div>
      ${detailHtml(ex)}${legendHtml()}
      ${ch ? `<div class="card small fp-chain"><b>Rotation family:</b> ${ch.ids.map((i) => (i === exId ? `<b>${esc(X[i].name)}</b>` : `<a href="#/ex/${i}/v">${esc(X[i].name)}</a>`)).join(' → ')}<div class="mute">The app suggests a swap every ${esc(S.settings.rotWeeks)} weeks for variety and joint health.</div></div>` : ''}
      ${hist.length ? `<div class="section-h"><h2>History</h2><a class="fp-link" href="#/progress/${exId}">See chart</a></div><table><tr><th>Date</th><th>Sets${usesWeight(ex) ? ` (${units()} × reps)` : ''}</th></tr>${hist.map((x) => `<tr><td>${niceDate(x.date)}</td><td>${x.sets.map((st) => (isCardio(ex) ? `${esc(st.r)} min` : `${st.w ? esc(fmtW(st.w, { unit: false })) + '×' : ''}${esc(st.r)}`)).join(', ')}</td></tr>`).join('')}</table>` : ''}</details>`;
    const log = preview ? '' : logHtml(exId, item, s);
    h += log.includes('<!--guide-->') ? log.replace('<!--guide-->', guide) : log + guide;
    h += aiTile();
    if (!preview) h += exFoot(exId, item, s);
    return h;
  }
  // the tip about a harder or easier move, as a link: nothing changes without a tap in the sheet it opens
  const tipHtml = (t) => (t ? `<button type="button" class="fp-link fp-hint-link" data-act="level" data-from="${esc(t.from)}" data-to="${esc(t.to)}" data-dir="${t.dir}">${t.dir === 'harder' ? 'Ready for a harder version' : 'An easier version may fit better'}: ${esc(shortName(X[t.to]))}</button>` : '');
  // one small line under the numbers, only when it matters: lower back first, then failure, progress, review, cap
  function exHint(exId, item, s) {
    const ex = X[exId], logged = s.sets[exId] || [], w = usesWeight(ex), cap = capFor(ex), prog = progression(exId, item), adj = aiAdj(exId);
    const back = ex.lumbar && limits().back ? (ex.cautions.find((c) => c.back) || {}).t : '';
    if (back && !logged.length) return `<p class="fp-hint fp-hint-back">Lower back: ${esc(kgText(back))}</p>`;
    if (logged.some((x) => x && x.e === 0)) return `<p class="fp-hint fp-hint-back">${usesWeight(ex) ? 'That hit failure. Go lighter or stop 2 reps earlier.' : `That hit failure. Stop ${ex.type === 'time' ? 'a few seconds' : '2 reps'} earlier next time.`}</p>`;
    if (prog && prog.next && isPro()) return `<p class="fp-hint">Ready to progress: try ${esc(fmtW(prog.next))}.</p>`;
    if (prog && prog.next) return '<button type="button" class="fp-link fp-hint-link" data-pw="progression">Ready to add weight? <span class="chip acc">Pro</span></button>';
    if (prog && prog.capped) return `<p class="fp-hint">At your safety cap of ${esc(fmtW(prog.cap))}.</p>`;
    if (adj && adj.deload) return `<p class="fp-hint">Easier week: one set less${w ? ', about 10% lighter' : ''}.</p>`;
    if (adj && typeof adj.kg === 'number' && w) return `<p class="fp-hint">From your review: ${esc(fmtW(cap !== null && cap !== undefined && adj.kg > cap ? cap : adj.kg))} today.</p>`;
    if (ex.startNote && w && !history(exId).length) return `<p class="fp-hint">First time? ${esc(startText(ex))}</p>`;
    if (item && item.lighter) {
      // only when there is a normal day to be lighter than, and named after that day
      const normal = normalDays(exId, history(exId, todayKey())), from = normal[normal.length - 1];
      if (from && from.sets.some((x) => x.w > 0)) return `<p class="fp-hint">About 10% lighter than ${DAYF[(S.sessions[from.date] || {}).day ? fromKey(from.date).getDay() : (S.sessions[from.date] || {}).dow] || 'last time'}, slow and controlled.</p>`;
    }
    if (cap !== null && cap !== undefined && w) return `<p class="fp-hint">Safety cap: ${esc(capText(cap))}</p>`;
    return '';
  }
  // the design's inline stepper: round minus, the number with its unit, round plus (44 px targets)
  const miniStep = (f, val, unit, aria, mode) => `<div class="fp-mini"><button type="button" class="fp-mb" data-md="-1" data-mf="${f}" aria-label="Less ${aria}">${I.minus}</button>
    <label class="fp-mv"><input class="fp-mi" data-mi="${f}" inputmode="${mode}" value="${esc(val)}" aria-label="${aria}">${unit ? `<small>${esc(unit)}</small>` : ''}</label>
    <button type="button" class="fp-mb" data-md="1" data-mf="${f}" aria-label="More ${aria}">${I.plus}</button></div>`;
  function logHtml(exId, item, s) {
    const ex = X[exId];
    if (s.mode === 'stopped') return `<p class="fp-note fp-note-bad">${stopLine(s)}</p>`;
    if (s.stopped[exId]) return `<p class="fp-note fp-note-bad">${esc(s.stopped[exId])}</p><button type="button" class="fp-textbtn" data-act="unstopEx">Resume this exercise</button>`;
    const logged = s.sets[exId] || [];
    if (isCardio(ex)) {
      const mins = cardioMinutes(ex, item), l = logged[0];
      return `<div class="fp-exlog"><div class="fp-exhead"><div><div class="fp-exbig">${mins}${ex.minutesMax && !ex.minutesWeeklyAdd ? '–' + ex.minutesMax : ''} <small>min</small></div>
        <div class="fp-dots"><span>${l ? `Logged: ${esc(l.r)} min` : ex.minutesWeeklyAdd && !(item && item.minutes) ? `+${ex.minutesWeeklyAdd} min a week, max ${ex.minutesMax}` : esc(ivText(ex, mins) || 'Easy and steady')}</span></div></div>
        ${miniStep('r', l ? l.r : mins, 'min', 'minutes', 'decimal')}</div>
        <button type="button" class="fp-link" data-act="logset">${l ? 'Change the minutes' : 'Log without the timer'}</button><!--guide--></div>`;
    }
    const n = planSets(ex, item), w = usesWeight(ex), timed = ex.type === 'time';
    const at = exEdit && exEdit.exId === exId ? logged.findIndex((x) => x && x.t === exEdit.t) : -1;
    if (exEdit && at < 0) exEdit = null;
    const all = logged.length >= n && at < 0;
    // the numbers in the steppers: the set being changed, else the next set (the weight just used carries on)
    let p = at >= 0 ? logged[at] : prefill(exId, Math.min(logged.length, n - 1), item);
    if (at < 0) { const last = logged[logged.length - 1], cap = capFor(ex); if (last && typeof last.w === 'number' && w) p = { w: cap !== null && cap !== undefined && last.w > cap ? cap : last.w, r: p.r }; }
    const big = ex.amrap ? `${n} <small>${amrapText(n)}</small>` : `${n} × ${esc(repsText(ex, item))}${timed || eachSide(ex) ? `<small>${timed ? ' s' : ''}${eachSide(ex) ? ' each side' : ''}</small>` : ''}`;
    const cur = at >= 0 ? at : Math.min(logged.length, n - 1);
    const dots = Array.from({ length: n }, (_, k) => `<i class="${k < logged.length && k !== at ? 'on' : k === cur && !all ? 'now' : ''}"></i>`).join('');
    const state = at >= 0 ? `Changing set ${at + 1}` : all ? 'All sets done' : `Set ${logged.length + 1} of ${n}`;
    const repAria = timed ? 'seconds' : 'reps';
    // one labelled row per number, so the pair of buttons always sits under the same thumb
    const numRow = (label, step) => `<div class="fp-exrow"><span class="fp-label">${label}</span>${step}</div>`;
    let h = `<div class="fp-exlog"><div class="fp-exhead"><div class="fp-exbig">${big}</div><div class="fp-dots">${dots}<span>${state}</span></div></div>`;
    if (!all && w) h += numRow(ex.each ? 'Weight each' : 'Weight', miniStep('w', fromKg(p.w) || 0, units(), `weight in ${units()}`, 'decimal'));
    if (!all) h += numRow(timed ? (ex.sides ? 'Seconds each side' : 'Seconds') : ex.type === 'perSide' ? 'Reps each side' : 'Reps', miniStep('r', p.r, '', repAria, 'numeric'));
    if (!all && timed) h += `<button type="button" class="fp-link fp-hold" data-act="exhold">${I.play}Start the ${esc(p.r)} s timer${ex.sides ? ', each side' : ''}</button>`;
    h += exHint(exId, item, s) + tipHtml(levelTip(exId, item, todayDay()));
    h += '<!--guide-->';
    // the sets already logged, as plain rows; tap one to change it
    if (logged.length) {
      h += `<div class="fp-sec"><div class="fp-label">Logged</div>${at >= 0 ? '<button type="button" class="fp-link" data-act="exeditx">Cancel change</button>' : ''}</div><div class="fp-rows">${logged.map((x, k) => {
        const eff = FP.effort.find((e) => e.v === x.e);
        return `<button type="button" class="fp-row${k === at ? ' on' : ''}" data-editset="${k}" aria-label="Change set ${k + 1}"><span class="fp-num">${num2(k)}</span><span class="fp-nm">${w && x.w ? esc(fmtW(x.w)) + ' × ' : ''}${esc(x.r)}${timed ? ' s' : ''}</span><span class="fp-meta">${eff ? esc(eff.label) : ''}${I.check}</span></button>`;
      }).join('')}</div>`;
    }
    return h + '</div>';
  }
  // the pinned footer: one primary button (Log set), with room above it for the "Something hurts" pill
  function exFoot(exId, item, s) {
    const ex = X[exId], logged = s.sets[exId] || [];
    let b;
    if (s.mode === 'stopped' || s.stopped[exId]) b = '<a class="btn pri block" href="#/">Back to today</a>';
    else if (isCardio(ex)) { const mins = cardioMinutes(ex, item); b = logged.length ? '<a class="btn pri block" href="#/">Back to today</a>' : `<button type="button" class="btn pri block" data-cardio="${mins}">Start ${mins} min timer</button>`; }
    else {
      const at = exEdit && exEdit.exId === exId ? logged.findIndex((x) => x && x.t === exEdit.t) : -1;
      if (at >= 0) b = `<button type="button" class="btn pri block fp-logset" data-act="logset">Save set ${at + 1}</button>`;
      else if (logged.length >= planSets(ex, item)) b = '<a class="btn pri block" href="#/">Back to today</a>';
      else b = '<button type="button" class="btn pri block fp-logset" data-act="logset">Log set</button>';
    }
    return `<div class="fp-exfoot">${b}</div>`;
  }
  function viewSuggestion(dow, idx) {
    const sg = (FP.suggestions[dow] || [])[idx];
    if (!sg) return `<p>Suggestion not found. <a href="#/">Back</a></p>`;
    const ex = X[sg.ex];
    const unit = ex.type === 'time' ? 's' : ex.type === 'perSide' ? '/side' : '';
    return `<div class="top"><a class="back" href="#/">Today</a></div>
      <div class="kicker">Optional idea for ${DAYF[dow]}</div>
      <h1>${esc(ex.name)}</h1><div class="mute small">${esc(ex.muscle)} · ${esc(ex.equip)}</div>
      <div class="infocard"><b>Why it's suggested:</b> ${esc(sg.why)}
        <div class="small" style="margin-top:6px"><b>${sg.mode === 'swap' ? 'Swap' : 'Add'}:</b> ${sg.mode === 'swap' ? `replaces ${esc(X[sg.replaces].name)}` : `added after ${esc(X[sg.after].name)}, before the cardio finish`} · <b>${sg.sets || ex.sets} × ${repsText(ex)}${unit}</b>${usesWeight(ex) && ex.start ? ` · start ${esc(ex.startNote ? kgText(ex.startNote) : fmtW(ex.start))}` : ''}</div></div>
      ${stageHtml(ex)}${legendHtml()}${detailHtml(ex)}
      <div class="small mute" style="margin:8px 0">${esc(FP.suggestNote)}</div>
      ${isPro() ? '' : '<div class="infocard small">Swaps and suggestions are part of FormPilot Pro. You can still watch the demo and read the form guide.</div>'}
      <div class="grid2"><button class="btn pri" data-sug="accept" data-dow="${dow}" data-idx="${idx}">${sg.mode === 'swap' ? 'Swap' : 'Add to this day'}</button><button class="btn" data-sug="trial" data-dow="${dow}" data-idx="${idx}">Trial for 2 weeks</button></div>
      <button class="btn ghost block" style="margin-top:8px" data-sug="no" data-dow="${dow}" data-idx="${idx}">Not now</button>`;
  }

  // ---------------- PLAN ----------------
  function viewPlan() {
    const t = new Date().getDay(), days = planDays(), leg = legacy(), own = ownDay(), tod = fromKey(todayKey()).getDay();
    const act = tryMod('FPPlans', (P) => P.active(), null);
    let h = `<h1>Your plan</h1><div class="mute fp-plansub">${act ? esc(act.name) : leg ? '6-day split' : 'Your week'} · Week ${week()}</div>`;
    // one row per day: the day, its name and focus, and how long it is; the exercise list lives on the day page
    h += '<div class="fp-rows fp-days">' + [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const mine = d === tod ? own : null, D = mine || days[d] || FP.days[d], items = mine ? mine.items : dayItems(d);
      const mins = D.rest ? 0 : D.mins || tryMod('FPPlans', (P) => P.estimateMinutes(D), 0);
      const sub = D.rest ? 'Rest, walk, stretch' : [mine ? 'Today only' : '', items.length ? `${items.length} exercise${items.length === 1 ? '' : 's'}` : '', mins ? `~${mins} min` : ''].filter(Boolean).join(' · ');
      return `<a class="fp-row fp-dayrow${d === t ? ' today' : ''}" href="#/day/${d}"><span class="fp-num">${DAYN[d]}</span><span class="grow"><span class="fp-nm">${esc(D.name)}</span><span class="fp-dsub">${esc(sub)}</span></span>${I.chev}</a>`;
    }).join('') + '</div>';
    h += '<div class="fp-srows">' + (mod('FPPlans') ? sRow('#/plans', I.cal, 'Change plan', 'Ready-made plans or build your own') : '') + sRow('#/lib', I.book, 'Exercise library', `${Object.keys(X).length} demos`) + '</div>';
    const caps = S.settings.caps;
    // a week without weights: the rules about adding kilos and barbells are for somebody else
    const kilos = leg || [0, 1, 2, 3, 4, 5, 6].some((d) => dayItems(d).some((it) => weighted(X[it.ex]) || usesWeight(X[it.ex])));
    h += `<details class="fp-more"><summary>Rules for every day</summary><ul class="small fp-rules">
      <li>Weeks 1 and 2: 2 sets per exercise.</li><li>Stop every set with 2 reps in the tank.</li>
      <li>${kilos ? 'Add weight only after the top reps on every set, 2 sessions in a row.' : 'When every set reaches the top reps and feels easy, try the harder version of the move.'}</li>${capsOn() ? `<li>Leg caps: press ${esc(capText(caps.leg_press))} · extension ${esc(capText(caps.leg_extension))} · curl ${esc(capText(caps.leg_curl))}.</li>` : ''}
      ${kilos ? '<li>No deadlifts or heavy barbell work until someone checks your form.</li>' : ''}<li>Burn is fine. Sharp joint pain, numbness or tingling: stop.</li>
      <li>Rest 60 to 90 s. About 2 s up, 1 s squeeze, 3 s down.</li><li>Daily: 3 L water, 8 to 10k steps, 7 to 8 h sleep.</li></ul></details>`;
    return h + adSlot('plan');
  }
  function viewDayPreview(d) {
    const mine = d === fromKey(todayKey()).getDay() ? ownDay() : null;
    const D = mine || planDays()[d]; if (!D) return `${backTo('#/plan', 'Plan')}<p>That day was not found.</p>`;
    const items = mine ? mine.items : dayItems(d), s = peekSession(), warm = D.warm && warmOf(D, items), cool = D.cool && safeList(FP.cooldowns[D.cool]);
    let h = `<div class="top"><a class="back" href="#/plan">Plan</a></div><div class="kicker">${DAYF[d]}${mine ? ' · Today only' : ''}</div><h1>${esc(D.name)}</h1><div class="mute">${esc(subline(D.focus, D.mins))}</div>`;
    if (D.note) h += `<div class="infocard small">${esc(D.note)}</div>`;
    if (warm) h += `<h2>${esc(warm.name)}</h2><div class="card tight small">${warm.items.map((w) => `<div class="check"><div class="grow"><b>${esc(w.name)}</b> · ${esc(w.dose)}</div></div>`).join('')}</div>`;
    if (items.length) h += `<h2>Exercises</h2><div class="fp-list">` + items.map((it) => `<a class="ex" href="#/ex/${it.ex}/v"><div class="thumb" data-thumb="${it.ex}"></div><div class="grow"><div class="nm">${esc(X[it.ex].name)}</div><div class="meta">${esc(X[it.ex].muscle)}</div>${X[it.ex].lumbar ? lumbarChip() : ''}</div><span class="chev" aria-hidden="true"></span></a>`).join('') + '</div>';
    if (D.cardio && X[D.cardio.ex]) h += `<h2>Cardio finish</h2><div class="card small">${esc(X[D.cardio.ex].name)} · ${D.cardio.minutes}${D.cardio.minutesMax ? '–' + D.cardio.minutesMax : ''} min. ${esc(D.cardio.note || '')}</div>`;
    if (cool) h += `<h2>${esc(cool.name)}</h2><div class="card tight small">${cool.items.map((w) => `<div class="check"><div class="grow"><b>${esc(w.name)}</b> · ${esc(w.dose)}</div></div>`).join('')}</div>`;
    if (mine) h += '<button type="button" class="btn block" style="margin-top:14px" data-act="undoday">Go back to today’s own plan</button>';
    else if (!D.rest && (!s || s.dow !== d || ownDay())) h += `<button class="btn pri block" style="margin-top:14px" data-doday="${d}">Do this workout today instead</button>`;
    return h;
  }
  let libArea = '', libFit = false; // the two filters under it, kept the same way
  const LIB_AREAS = [['', 'All areas'], ['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['legs', 'Legs'], ['glutes', 'Glutes'], ['core', 'Belly and core'], ['cardio', 'Cardio'], ['mobility', 'Mobility']];
  let libQ = ''; // the library search, kept while you look at an exercise and come back
  function mountLibrary() {
    const q = $('#libq'); if (!q) return;
    const area = $('#libarea'), fit = $('#libfit');
    const run = () => {
      libQ = q.value; if (area) libArea = area.value; if (fit) fit.setAttribute('aria-pressed', String(libFit)); const w = libQ.trim().toLowerCase(); let n = 0;
      $$('.fp-list .ex').forEach((a) => { const hit = (!w || a.textContent.toLowerCase().indexOf(w) >= 0) && (!libArea || a.dataset.g === libArea) && (!libFit || a.dataset.fit === '1'); a.hidden = !hit; if (hit) n++; });
      const no = $('#libnone'); if (no) no.hidden = n > 0;
    };
    if (area) area.onchange = run;
    if (fit) fit.onclick = () => { libFit = !libFit; fit.classList.toggle('on', libFit); run(); };
    q.oninput = run; run();
  }
  function viewLibrary() {
    return `<div class="top"><a class="back" href="#/plan">Plan</a></div><h1>Exercise library</h1><div class="mute">Tap an exercise for its demo and form guide.</div>
      <input type="search" id="libq" class="fp-libq" placeholder="Search, for example chest" aria-label="Search exercises" autocomplete="off" value="${esc(libQ)}">
      <div class="fp-libf"><select id="libarea" aria-label="Body area">${LIB_AREAS.map(([k, l]) => `<option value="${k}"${k === libArea ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="fpf-chip${libFit ? ' on' : ''}" id="libfit" aria-pressed="${libFit}">Fits my kit and limits</button></div>` +
      '<div class="fp-list">' + Object.entries(X).map(([id, ex]) => `<a class="ex" href="#/ex/${id}/v" data-g="${tryMod('FPPlans', (P) => P.muscleOf(id), '')}" data-fit="${fits(id) ? 1 : 0}"><div class="thumb" data-thumb="${id}"></div><div class="grow"><div class="nm">${esc(ex.name)}</div><div class="meta">${esc(ex.muscle)}</div>${ex.lumbar ? lumbarChip() : ''}</div><span class="chev" aria-hidden="true"></span></a>`).join('') + '<p class="mute small" id="libnone" hidden>No exercise matches. Try a muscle, like back or legs, or fewer filters.</p></div>' + adSlot('library');
  }

  // ---------------- PROGRESS ----------------
  // Charts are drawn at the width they are shown at, so their labels stay the size of the text around them.
  // Turning the phone does not redraw the page, so a chart never grows far past the width it was drawn for.
  function chartW(half) {
    const w = Math.min(640, Number(window.innerWidth) || 390) - 72; // page and panel padding
    return Math.max(248, half && w >= 540 ? Math.floor((w - 20) / 2) : w);
  }
  function lineChart(pts, opts) {
    opts = opts || {};
    const W = chartW(opts.half), H = opts.h || 150, P = { l: 34, r: 10, t: 12, b: 22 };
    if (!pts.length) return `<div class="mute small">No data yet.</div>`;
    const ys = pts.map((p) => p.y);
    let lo = Math.min(...ys), hi = Math.max(...ys); if (lo === hi) { lo -= 1; hi += 1; }
    const pad2 = (hi - lo) * 0.15; lo -= pad2; hi += pad2;
    const X2 = (i) => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (pts.length - 1));
    const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X2(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    const ticks = [lo + pad2, (lo + hi) / 2, hi - pad2];
    return `<div class="chart"><svg style="max-width:${Math.round(W * 1.2)}px" viewBox="0 0 ${W} ${H}">${ticks.map((t) => `<line class="ax" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="2" y="${Y(t) + 3}">${Math.round(t * 10) / 10}</text>`).join('')}
      <path class="ln" d="${path}"/>${pts.map((p, i) => `<circle class="dot" cx="${X2(i)}" cy="${Y(p.y)}" r="3"/>`).join('')}
      ${pts.length > 1 ? `<text x="${P.l}" y="${H - 6}">${esc(pts[0].x)}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${esc(pts[pts.length - 1].x)}</text>` : `<text x="${X2(0)}" y="${H - 6}" text-anchor="middle">${esc(pts[0].x)}</text>`}</svg></div>`;
  }
  function barChart(pts) {
    const W = chartW(), H = 140, P = { l: 6, r: 6, t: 14, b: 22 };
    const hi = Math.max(1, ...pts.map((p) => p.y));
    const bw = (W - P.l - P.r) / pts.length, bar = Math.min(bw - 8, 44);
    return `<div class="chart"><svg style="max-width:${Math.round(W * 1.2)}px" viewBox="0 0 ${W} ${H}">${pts.map((p, i) => { const h = (p.y / hi) * (H - P.t - P.b); return `<rect class="bar" x="${P.l + i * bw + (bw - bar) / 2}" y="${H - P.b - h}" width="${bar}" height="${Math.max(h, 1)}" rx="4" opacity="${i === pts.length - 1 ? 1 : 0.55}"/><text x="${P.l + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>${p.y ? `<text x="${P.l + i * bw + bw / 2}" y="${H - P.b - h - 3}" text-anchor="middle">${p.y >= 1000 ? (p.y / 1000).toFixed(1) + 'k' : Math.round(p.y)}</text>` : ''}`; }).join('')}</svg></div>`;
  }
  // rest days of the active plan never break the streak; training on one still counts
  function streak() {
    const days = planDays();
    let k = todayKey(), n = 0;
    if (!attended(peekSession(k), k)) k = addDays(k, -1);
    for (let i = 0; i < 400; i++) {
      const D = days[fromKey(k).getDay()];
      if (attended(S.sessions[k], k)) n++;
      else if (!(D && D.rest) && !anySets(S.sessions[k])) break; // a day with a set or two adds nothing, and breaks nothing
      k = addDays(k, -1);
      if (k < S.created && k < S.startDate) break;
    }
    return n;
  }
  /** Weight times reps, both hands counted. Holds, carries and cardio log time, not reps, so they add nothing. */
  const exVolume = (ex, sets) => (isCardio(ex) || ex.type === 'time' ? 0 : sets.reduce((a, x) => a + (x.w || 0) * (x.r || 0) * (ex.each ? 2 : 1), 0));
  function volumeOf(s) { let v = 0; Object.entries(s.sets || {}).forEach(([id, arr]) => { if (X[id]) v += exVolume(X[id], arr); }); return v; }
  // ---- body measurements ----
  const BODY_F = ['weight', 'waist', 'chest', 'arm'];
  const BODY_L = { weight: 'Bodyweight', waist: 'Waist', chest: 'Chest', arm: 'Arm' };
  /** Saved days with at least one number, oldest first. A deleted number is kept as 0: cloud sync merges field by field
   * and would bring back a day that is simply gone from this phone. */
  function bodyRows(list) {
    return (Array.isArray(list || S.body) ? list || S.body : []).filter((b) => b && typeof b.date === 'string' && BODY_F.some((f) => b[f] > 0)).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  const BODY_OK = { weight: [25, 350], waist: [40, 220], chest: [45, 220], arm: [12, 80] }; // kg, cm
  /** Numbers that look like a typing slip: far outside what people measure, or far from the nearest other day. */
  function oddBody(e) {
    const rows = bodyRows().filter((b) => b.date !== e.date);
    return BODY_F.filter((f) => {
      const v = e[f]; if (!(v > 0)) return false;
      if (v < BODY_OK[f][0] || v > BODY_OK[f][1]) return true;
      const near = rows.filter((b) => b[f] > 0).sort((a, b) => Math.abs(daysBetween(a.date, e.date)) - Math.abs(daysBetween(b.date, e.date)))[0];
      return !!near && Math.abs(v - near[f]) / near[f] > 0.2;
    });
  }
  const bodyText = (f, v) => (f === 'weight' ? fmtW(v) : `${v} cm`);
  function checkBody(e, ok, back) {
    const odd = oddBody(e);
    if (!odd.length) { ok(); return; }
    modal(`<h2>Is that right?</h2><p><b>${odd.map((f) => `${BODY_L[f]}: ${esc(bodyText(f, e[f]))}`).join('<br>')}</b></p><p>That is far from what is usual, so it may be a typing slip.</p><div class="grid2"><button type="button" class="btn pri" data-x="no">Change it</button><button type="button" class="btn" data-x="yes">Yes, save it</button></div>`, (m) => {
      const no = () => { closeModal(); if (back) back(); };
      m.fpBack = no; $('[data-x=no]', m).onclick = no; $('[data-x=yes]', m).onclick = () => { closeModal(); ok(); };
    });
  }
  const bodyNum = (el, f) => { const x = Number(String((el && el.value) || '').trim().replace(',', '.')); return x > 0 ? (f === 'weight' ? toKg(x) : x) : null; };
  function putBody(next) { S.body = S.body.filter((b) => b && b.date !== next.date); S.body.push(next); save(); }
  function editBody(date, typed) {
    const row = S.body.find((b) => b && b.date === date); if (!row) return;
    const val = (f) => (typed ? typed[f] : row[f] > 0 ? (f === 'weight' ? fromKg(row[f]) : row[f]) : '');
    modal(`<h2>${esc(niceDate(date))}</h2><div class="grid2 fp-bodyed">${BODY_F.map((f) => `<div><label class="f" for="be-${f}">${BODY_L[f]} (${f === 'weight' ? units() : 'cm'})</label><input type="text" inputmode="decimal" autocomplete="off" id="be-${f}" value="${esc(val(f))}"></div>`).join('')}</div>
      <button type="button" class="btn pri block" data-x="save">Save</button><div class="fp-boxrow"><button type="button" class="fp-textbtn fp-bad" data-x="del">Delete this day</button><button type="button" class="fp-textbtn" data-x="no">Cancel</button></div>`, (m) => {
      $('[data-x=no]', m).onclick = closeModal;
      $('[data-x=del]', m).onclick = () => { closeModal(); putBody({ date, weight: 0, waist: 0, chest: 0, arm: 0, u: Date.now() }); toast('Deleted'); route(); };
      $('[data-x=save]', m).onclick = () => {
        const e = { date }, raw = {};
        BODY_F.forEach((f) => { const el = $('#be-' + f, m); raw[f] = (el && el.value) || ''; e[f] = bodyNum(el, f); });
        if (!BODY_F.some((f) => e[f])) return toast('Enter at least one number, or delete the day');
        const next = Object.assign({}, row, { date, u: Date.now() });
        // an untouched weight keeps its exact kg (the box shows it rounded); an emptied box is a deleted number
        BODY_F.forEach((f) => { next[f] = e[f] === null ? (row[f] > 0 ? 0 : row[f] === undefined ? null : row[f]) : String(raw[f]) === String(row[f] > 0 ? (f === 'weight' ? fromKg(row[f]) : row[f]) : '') ? row[f] : e[f]; });
        closeModal(); checkBody(next, () => { putBody(next); toast('Saved ✓'); route(); }, () => editBody(date, raw));
      };
    });
  }
  function viewProgress(sel) {
    const pro = isPro(), from = histFrom(), days = planDays();
    const keys = Object.keys(S.sessions).sort();
    const att = keys.filter((k) => attended(S.sessions[k], k));
    const mon = mondayOf(todayKey());
    const thisWeek = att.filter((k) => k >= mon).length;
    const perWeek = [0, 1, 2, 3, 4, 5, 6].filter((d) => days[d] && !days[d].rest).length || 6;
    const nWeeks = pro ? 8 : 4;
    const weeks = []; for (let i = nWeeks - 1; i >= 0; i--) { const ws = addDays(mon, -7 * i); const we = addDays(ws, 7); const wk = keys.filter((k) => k >= ws && k < we), sum = (f) => wk.reduce((a, k) => a + f(S.sessions[k]), 0); weeks.push({ x: i ? '-' + i + 'w' : 'now', y: wv(sum(volumeOf)), sets: sum(setsLogged), mins: sum(minsLogged) }); }
    // training without weights moves no kilos: count the sets, or the minutes of a cardio-only person, instead of
    // drawing an empty chart. With nothing logged yet the plan decides.
    const some = (f) => weeks.some((w) => w[f] > 0);
    const planned = () => { const ex = [0, 1, 2, 3, 4, 5, 6].reduce((a, d) => a.concat(dayItems(d)), []).map((it) => X[it.ex]); return legacy() || !ex.length || ex.some(weighted) ? 'kg' : ex.some((e) => !isCardio(e)) ? 'sets' : 'mins'; };
    const by = some('y') ? 'kg' : some('sets') ? 'sets' : some('mins') ? 'mins' : planned();
    const now = weeks[weeks.length - 1], unit = { kg: units(), sets: now.sets === 1 ? 'set' : 'sets', mins: 'min' }[by];
    const byTitle = { kg: `Weekly volume, ${units()}`, sets: 'Sets a week', mins: 'Cardio minutes a week' }[by], per = { kg: 'y', sets: 'sets', mins: 'mins' }[by];
    const heatWeeks = pro ? 12 : 4;
    // before the first day with FormPilot nothing was missed: those days stay blank
    const firstDay = [S.created, att[0]].filter((x) => /^\d{4}-\d{2}-\d{2}/.test(String(x || ''))).map((x) => String(x).slice(0, 10)).sort()[0] || S.startDate || '';
    let heat = ''; const start = addDays(mon, -7 * (heatWeeks - 1));
    for (let i = 0; i < heatWeeks * 7; i++) { const k = addDays(start, i); const s = S.sessions[k]; const D = days[fromKey(k).getDay()]; const cls = s && s.done ? 'l2' : anySets(s) || attended(s, k) ? 'l1' : k < firstDay ? 'off' : D && D.rest ? 'rest' : k >= todayKey() ? 'todo' : ''; heat += `<i class="${cls}" title="${k}"></i>`; }
    const heatN = att.filter((k) => k >= start).length, heatLabel = `${heatN} workout${heatN === 1 ? '' : 's'} in the last ${heatWeeks} weeks`;
    // a month's name over the first week that starts in it (not over the last column: no room for the word)
    let months = '', prevM = -1;
    for (let i = 0; i < heatWeeks; i++) { const d = fromKey(addDays(start, i * 7)), mo = d.getMonth(); if (mo !== prevM && i < heatWeeks - 1 && (i || d.getDate() <= 21)) months += `<span style="grid-column:${i + 1}">${d.toLocaleDateString(undefined, { month: 'short' })}</span>`; prevM = mo; }
    // 12 weeks: one column per week, Monday at the top. 4 weeks: a small calendar, one row per week.
    const exIds = Object.keys(X).filter((id) => visHistory(id).length);
    sel = sel && X[sel] && exIds.includes(sel) ? sel : exIds[0];
    let exChart = '<div class="mute small">Log a few sets and your charts appear here.</div>';
    if (sel) {
      const ex = X[sel], hist = visHistory(sel);
      if (isCardio(ex)) exChart = lineChart(hist.map((hh) => ({ x: shortDate(hh.date), y: hh.sets.reduce((a, b) => a + (b.r || 0), 0) })));
      else {
        exChart = `<div class="small mute">${usesWeight(ex) ? `Heaviest set each workout, ${units()}` : ex.type === 'time' ? 'Longest hold each workout, seconds' : 'Most reps in a set, each workout'}</div>` +
          lineChart(hist.map((hh) => ({ x: shortDate(hh.date), y: usesWeight(ex) ? fromKg(Math.max(...hh.sets.map((x) => x.w || 0))) || 0 : Math.max(...hh.sets.map((x) => x.r || 0)) })));
        const vol = usesWeight(ex) && ex.type !== 'time';
        exChart += `<table style="margin-top:8px"><tr><th>Date</th><th>${ex.type === 'time' ? 'Sets (seconds)' : 'Sets'}</th>${vol ? `<th>Volume (${units()})</th>` : ''}</tr>${hist.slice(-6).reverse().map((hh) => `<tr><td>${niceDate(hh.date)}</td><td>${hh.sets.map((x) => esc((x.w ? fmtW(x.w, { unit: false }) + '×' : '') + x.r) + (x.e === 0 ? '⚠' : '')).join(', ')}</td>${vol ? `<td>${Math.round(wv(exVolume(ex, hh.sets))).toLocaleString()}</td>` : ''}</tr>`).join('')}</table>`;
      }
    }
    const older = !pro && keys.some((k) => k < from && anySets(S.sessions[k]));
    let h = `<h1>Progress</h1><div class="mute">Week ${week()} of your plan</div>${aiReview('progress')}
      <div class="tiles" style="margin-top:12px"><div class="tile"><b>${streak()}</b><span>day streak</span></div><div class="tile"><b>${thisWeek}/${perWeek}</b><span>this week</span></div>
      <div class="tile"><b>${att.length}</b><span>workout${att.length === 1 ? '' : 's'}</span></div><div class="tile"><b>${Math.round(now[per]).toLocaleString()}</b><span>${unit} this week</span></div></div>
      ${sLabel(`Last ${heatWeeks} weeks`, 'heat')}<div class="fp-psec">${heatWeeks === 4 ? '<div class="fp-hd" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>' : ''}${heatWeeks === 4 ? `<div class="heat cal" role="img" aria-label="${heatLabel}">${heat}</div>` : `<div class="fp-heat12"><div class="fp-hm" aria-hidden="true">${months}</div><div class="fp-hw" aria-hidden="true"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span></span></div><div class="heat" role="img" aria-label="${heatLabel}">${heat}</div></div>`}</div>
      ${sLabel(byTitle)}<div class="fp-psec">${weeks.some((w) => w[per] > 0) ? barChart(weeks.map((w) => ({ x: w.x, y: w[per] }))) : '<div class="mute small">Log your first set and each week adds a bar here.</div>'}</div>
      ${sLabel('Exercise history')}<div class="fp-psec"><select id="exsel" aria-label="Exercise">${exIds.length ? exIds.map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(X[id].name)}</option>`).join('') : '<option>No exercises logged yet</option>'}</select><div style="margin-top:10px">${exChart}</div></div>`;
    const soon = staticEdition();
    if (older) h += `<div class="infocard small"><b>Showing your last 4 weeks.</b> Your older workouts are still saved on this phone. ${soon ? 'Full history with charts is coming soon with Pro.</div>' : 'Pro shows your full history with charts.<div style="margin-top:8px"><button class="btn sm" data-pw="history">See full history</button></div></div>'}`;
    h += sLabel('Body');
    if (!pro) {
      h += `<div class="card"><div class="row between"><div class="grow"><b>Body measurements</b><div class="small mute">Track bodyweight, waist, chest and arm over time.${bodyRows().length ? ' Your saved entries are kept on this phone.' : ''}${soon ? ' Coming soon with Pro.' : ''}</div></div><span class="chip acc">Pro</span></div>
        ${soon ? '' : '<button class="btn block" style="margin-top:10px" data-pw="body">See what Pro adds</button>'}</div>`;
    } else {
      const body = bodyRows();
      const u = units();
      h += `<div class="card"><div class="grid2"><div><label class="f" for="bw">Bodyweight (${u})</label><input type="number" inputmode="decimal" id="bw" step="0.1"></div><div><label class="f" for="bwaist">Waist (cm)</label><input type="number" inputmode="decimal" id="bwaist" step="0.5"></div>
      <div><label class="f" for="bchest">Chest (cm)</label><input type="number" inputmode="decimal" id="bchest" step="0.5"></div><div><label class="f" for="barm">Arm (cm)</label><input type="number" inputmode="decimal" id="barm" step="0.5"></div></div>
      <button class="btn pri block" style="margin-top:10px" data-act="body">Save today's measurements</button>
      ${body.length ? `<div class="fp-charts">${body.some((b) => b.weight) ? `<div><div class="small mute">Bodyweight, ${u}</div>${lineChart(body.filter((b) => b.weight).map((b) => ({ x: shortDate(b.date), y: fromKg(b.weight) || 0 })), { half: true })}</div>` : ''}
      ${body.some((b) => b.waist) ? `<div><div class="small mute">Waist, cm</div>${lineChart(body.filter((b) => b.waist).map((b) => ({ x: shortDate(b.date), y: b.waist })), { half: true })}</div>` : ''}</div>
      <table class="fp-btable"><tr><th>Date</th><th>${u}</th><th>Waist</th><th>Chest</th><th>Arm</th></tr>${body.slice(-8).reverse().map((b) => `<tr><td><button type="button" class="fp-link" data-bodyrow="${esc(b.date)}" aria-label="Change or delete ${esc(niceDate(b.date))}">${niceDate(b.date)}</button></td><td>${b.weight ? esc(fmtW(b.weight, { unit: false })) : ''}</td><td>${esc(b.waist || '')}</td><td>${esc(b.chest || '')}</td><td>${esc(b.arm || '')}</td></tr>`).join('')}</table><p class="small mute">Tap a date to change or delete it.</p>` : ''}</div>`;
    }
    return h + adSlot('progress');
  }

  // ---------------- SETTINGS ----------------
  function accountCard() {
    const A = mod('FPAccount'); if (!A) return '';
    const u = tryMod('FPAccount', (x) => x.user(), null), pro = isPro();
    const early = pro && !tryMod('FPAccount', (x) => x.serverPro(), false) && tryMod('FPAccount', (x) => x.grandfathered(), false);
    if (staticEdition()) {
      return `<div class="card fp-acct"><div class="row between" style="align-items:flex-start"><div class="grow"><h3 style="margin:0">${pro ? 'FormPilot Pro' : 'FormPilot Free'}</h3><div class="small mute" style="margin-top:2px">${early ? 'Early user: Pro features are on for this phone. ' : ''}Accounts, Pro and the AI coach are coming soon.</div></div><span class="chip ${pro ? 'acc' : ''}">${early ? 'Early user' : pro ? 'Pro' : 'Free'}</span></div></div>`;
    }
    const sub = early ? `Early user: Pro features are on for this phone.${u ? ` Signed in as <b class="fp-email">${esc(u.email)}</b>.` : ' Sign in only if you want cloud backup.'}`
      : u ? `Signed in as <b class="fp-email">${esc(u.email)}</b>` : 'No account needed. Sign in to go Pro or restore a purchase.';
    return `<div class="card fp-acct"><div class="row between" style="align-items:flex-start"><div class="grow"><h3 style="margin:0">${pro ? 'FormPilot Pro' : 'FormPilot Free'}</h3><div class="small mute" style="margin-top:2px">${sub}</div></div><span class="chip ${pro ? 'acc' : ''}">${early ? 'Early user' : pro ? 'Pro' : 'Free'}</span></div>
      ${pro ? '<a class="btn block" style="margin-top:10px" href="#/account">Account and billing</a>'
        : `<div class="grid2" style="margin-top:10px"><a class="btn pri" href="#/pro">Go Pro</a><a class="btn" href="#/account">${u ? 'Account' : 'Sign in'}</a></div>`}</div>`;
  }
  // a settings row: line icon, title, one short line, chevron (the tab bar's 1.8 stroke icons, no emoji)
  const sRow = (href, icon, title, sub) => `<a class="fp-srow" href="${href}">${icon}<span class="grow"><b>${esc(title)}</b>${sub ? `<span>${sub}</span>` : ''}</span>${I.chev}</a>`;
  // small uppercase section label with an optional (i) for the longer explanation
  const sLabel = (t, info) => `<div class="fp-sec fp-slabel"><div class="fp-label">${esc(t)}</div>${info ? `<button type="button" class="fp-ic fp-info" data-info="${info}" aria-label="About ${esc(t.toLowerCase())}">${I.info}</button>` : ''}</div>`;
  const INFO = {
    caps: () => ['Leg weight caps', capsOn() ? "Safety limits for your legs. The app won't suggest going above these until you raise them here yourself." : 'Off, because your profile has no lower-back or knee limits. Turn one on in your profile to use these caps.'],
    data: () => { const sync = tryMod('FPAccount', (A) => A.syncStatus(), null), synced = !!(sync && sync.enabled); const last = synced && sync.syncedAt ? ` Last backup: ${new Date(sync.syncedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : ''; return ['Your data', synced ? `Saved on this phone and backed up to your account automatically.${last}` : 'Everything is stored only on this phone. Export a backup now and then so nothing is lost.']; },
    program: () => ['Program', `You're in week ${week()}. Weeks 1 and 2 use 2 sets per exercise.`],
    heat: () => ['Attendance', `${isPro() ? 'Each column is a week, Monday at the top.' : 'Each row is a week, Monday to Sunday.'} Bright: finished. Dim: partly done. Grey: a training day you did not log. Outline: a training day still to come. Dashed: a rest day, which never breaks your streak. Blank: before you started. A day counts as a workout when you finish it, complete one exercise, or log half the sets.`],
  };
  function viewSettings() {
    const st = S.settings, u = units();
    const act = tryMod('FPPlans', (P) => P.active(), null);
    const seg = (attr, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" ${attr}="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    return `${migrateBanner()}<h1>Settings</h1>
      ${accountCard()}
      <div class="fp-srows">
      ${mod('FPProfile') ? sRow('#/profile', I.user, 'Profile', 'Units, goals and limits') : ''}
      ${mod('FPPlans') ? sRow('#/plans', I.cal, 'Plans', act ? esc(act.name) : 'Ready-made plans and your own') : ''}
      ${sRow('#/support', I.help, 'Help and support', '')}
      ${adminState.is ? sRow('admin', I.tool, 'Admin', 'Users, free Pro, support inbox') : ''}
      </div>
      ${aiTile()}
      ${sLabel('Program', 'program')}
      <div class="fp-group">
      <div class="fp-set"><label for="sdate">Week 1 started on<small>A Monday</small></label><input type="date" id="sdate" value="${esc(S.startDate)}"></div>
      <div class="fp-set"><span>Rest between sets</span>${seg('data-rest', [60, 75, 90].map((v) => [v, v + 's']), st.rest)}</div>
      ${legacy() ? `<div class="fp-set"><span>Swap ideas every</span>${seg('data-rotw', [4, 5, 6].map((v) => [v, v + ' wk']), st.rotWeeks)}</div>` : ''}
      </div>
      ${sLabel('App')}
      <div class="fp-group">
      <div class="fp-set"><span>Appearance</span>${seg('data-theme-pref', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], st.theme || 'system')}</div>
      <div class="fp-set"><span>Voice cues</span>${seg('data-voice', [['1', 'On'], ['0', 'Off']], st.voice ? '1' : '0')}</div>
      </div>
      ${sLabel('Leg weight caps', 'caps')}
      <div class="fp-group">
      ${Object.entries(FP.caps).map(([k, c]) => { const [nm, more] = String(c.label).split(' ('); return `<div class="fp-set"><label for="cap-${k}">${esc(nm)}${more ? `<small>${esc(more.replace(')', '').replace('=', 'means'))}</small>` : ''}</label><span class="fp-capin"><input type="number" inputmode="decimal" step="${u === 'lb' ? 5 : 2.5}" id="cap-${k}" data-cap="${k}" value="${esc(fromKg(st.caps[k]) || 0)}">${u} max</span></div>`; }).join('')}
      </div>
      ${sLabel('Your data', 'data')}
      <div class="grid2"><button type="button" class="btn" data-act="export">Export backup</button><label class="btn" style="cursor:pointer">Import<input type="file" accept="application/json,.json" id="imp" hidden></label></div>
      ${tryMod('FPAccount', (A) => A.hasPreviousData(), false) ? '<button class="btn sm block" style="margin-top:8px" data-act="restorePrev">Go back to the data from before the last import</button>' : ''}
      ${staticEdition() ? '' : `<label class="f" for="movecode">Moving from the old FormPilot address? Paste your move code</label>
      <div class="row" style="gap:6px"><input type="text" id="movecode" class="grow" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="128" placeholder="Move code"><button class="btn sm" data-act="movecode">Bring over</button></div>`}
      <button type="button" class="fp-textbtn fp-danger" data-act="reset">Erase all data on this phone</button>
      ${tryMod('FPPlay', (P) => P.isTwa(), false) ? '' : `<details class="fp-more"><summary>Install on iPhone</summary><ol class="small" style="padding-left:18px;margin:0 0 8px"><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b>.</li><li>Choose <b>Add to Home Screen</b>.</li></ol><p class="small" style="margin:0 0 8px">Do this before you start training. The home screen app keeps its own data. Already logged workouts in Safari? Tap <b>Export backup</b> here first, then open the home screen app, tap <b>I already use FormPilot</b> and restore that file.</p></details>`}
      <p class="small mute fp-foot-links">Not medical advice. FormPilot by MetaSys Solutions LLC<br><a href="#/support">Help</a> · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></p>`;
  }
  // The Admin tile shows only when the server confirms this account is an admin (checked once per account
  // per app start; the admin page and every admin request check again on the server).
  let adminState = { email: null, is: false };
  function checkAdmin() {
    const u = tryMod('FPAccount', (A) => A.user(), null);
    const email = u && typeof u.email === 'string' ? u.email : null;
    if (!email || staticEdition()) { adminState = { email: null, is: false }; return; }
    if (adminState.email === email || !window.fetch || (navigator.onLine === false)) return;
    adminState = { email, is: false };
    fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-FP': '1' }, body: JSON.stringify({ op: 'whoami' }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.email && adminState.email === email) { adminState.is = true; if (location.hash.startsWith('#/settings')) route(); } })
      .catch(() => { });
  }

  // ---------------- pain flow ----------------
  // Chest pain, breathlessness or feeling faint: the same words as the AI coach's urgent reply (ai.js TEXT.urgent)
  const URGENT = ['Please stop and rest now. Chest pain, trouble breathing, or feeling faint or dizzy during exercise can be serious.', 'If it is severe, or it does not settle quickly with rest, call your local emergency number now.', 'Even if it settles, see a doctor before you train again.'];
  const URGENT_LABEL = 'Chest pain, dizzy or short of breath';
  const urgentText = () => `<p>${URGENT[0]}</p><p class="fp-alert">${URGENT[1]}</p><p>${URGENT[2]}</p>`;
  const DOCTOR = 'See a doctor or physiotherapist if the pain is sharp, does not ease within a few days, spreads down a leg, or comes with numbness, tingling or weakness. Seek urgent care for loss of bladder or bowel control.';
  const doctorMore = () => `<details class="fp-more"><summary>When to see a doctor</summary><p class="small">${DOCTOR}</p></details>`;
  /** Why a session was stopped: 'chest' (urgent signs), 'back' (lower-back pain) or 'rest' (chose to rest today). */
  function stopKind(s) {
    const p = (Array.isArray(s.pain) ? s.pain : []).filter((x) => x && (x.t || 0) > (s.resumeAt || 0));
    return p.some((x) => x.where === 'chest') ? 'chest' : p.some((x) => x.where === 'back') || !s.stopAt ? 'back' : 'rest';
  }
  const stopLine = (s) => ({ chest: 'Session stopped after chest pain, dizziness or shortness of breath. No more sets today.', back: 'Session stopped after lower-back pain. No more sets today.', rest: 'You chose to rest today. No more sets.' }[stopKind(s)]);
  /** The last time the person trained ended in a stop ('chest' or 'back'), else ''. Rest days in between do not clear it. */
  function lastStop() {
    const t = todayKey(); let rested = false;
    for (const k of Object.keys(S.sessions).filter((x) => x < t && daysBetween(x, t) <= 30).sort().reverse()) {
      const s = S.sessions[k]; if (!s) continue;
      if (s.mode === 'stopped') { const kind = stopKind(s); if (kind !== 'rest') return kind; rested = true; } else if (trained(s)) break;
    }
    return rested ? 'back' : '';
  }
  function painUrgent(exId) {
    const s = session(), t = Date.now();
    keepCardio(); stopTimer(true);
    s.pain.push({ t, where: 'chest', what: 'urgent', ex: exId });
    s.mode = 'stopped'; s.stopAt = t; logEvent('stop_session', { where: 'chest', what: 'urgent', ex: exId });
    save(); buzz([200, 100, 200]);
    painDone(`<h2>Stop now and get help</h2>${urgentText()}<p class="small mute">Today's workout is closed. The sets you logged are saved.</p>`);
  }
  // the advice screen: OK, Back and Escape all do the same
  function painDone(html) {
    modal(html + '<button class="btn pri block" style="margin-top:10px" id="pok">OK</button>', (m) => {
      m.dataset.sticky = '1';
      const ok = () => { closeModal(); resumeTimer(); route(); };
      m.fpBack = ok; $('#pok', m).onclick = ok;
      const u = $('[data-x=urgent]', m); if (u) u.onclick = () => painUrgent(goEx || (exCtx && location.hash.startsWith('#/ex/') ? exCtx.exId : null));
    });
  }
  function painFlow() {
    // the exercise on screen: the exercise page, or the set screen of the guided workout
    let exId = location.hash.startsWith('#/ex/') ? decodeURIComponent(location.hash.split('/')[2]) : location.hash.startsWith('#/go') ? goEx : null;
    if (exId && !X[exId]) exId = null;
    pauseTimer();
    modal(`<h2>Something hurts</h2><button type="button" class="fp-urgent" data-x="urgent"><b>${URGENT_LABEL}</b><span>Stop and see what to do now</span></button><div class="small mute" style="margin:14px 0 10px">${exId ? 'During: <b>' + esc(X[exId].name) + '</b>' : 'Tell me where and what it feels like.'}</div>
      <h3>Where?</h3><div class="grid2" id="pwhere">${[['back', 'Lower back'], ['joint', 'A joint', 'Shoulder, knee'], ['neck', 'Neck'], ['muscle', 'In the muscle', 'The one I train']].map(([v, l, sub]) => `<button type="button" class="opt" data-w="${v}"><b>${l}</b>${sub ? `<span>${sub}</span>` : ''}</button>`).join('')}</div>
      <h3 style="margin-top:12px">What does it feel like?</h3><div class="grid2" id="pwhat">${[['sharp', 'Sharp or stabbing'], ['numb', 'Numb or tingling'], ['dull', 'Dull ache or tight'], ['burn', 'Burning']].map(([v, l]) => `<button type="button" class="opt" data-k="${v}"><b>${l}</b></button>`).join('')}</div>
      <div class="fp-boxfoot"><button type="button" class="btn grow" data-x="cancel">Cancel</button><button type="button" class="btn pri grow" data-x="go" disabled>Get advice</button></div>`, (m) => {
      m.dataset.sticky = '1';
      let where = null, what = null;
      const upd = () => { $$('[data-w]', m).forEach((b) => b.classList.toggle('badopt', b.dataset.w === where)); $$('[data-k]', m).forEach((b) => b.classList.toggle('badopt', b.dataset.k === what)); $('[data-x=go]', m).disabled = !(where && what); };
      $$('[data-w]', m).forEach((b) => (b.onclick = () => { where = b.dataset.w; upd(); }));
      $$('[data-k]', m).forEach((b) => (b.onclick = () => { what = b.dataset.k; upd(); }));
      const cancel = () => { closeModal(); resumeTimer(); };
      m.fpBack = cancel; $('[data-x=cancel]', m).onclick = cancel;
      $('[data-x=urgent]', m).onclick = () => painUrgent(exId);
      $('[data-x=go]', m).onclick = () => painResult(where, what, exId);
    });
  }
  function painResult(where, what, exId) {
    const s = session();
    s.pain.push({ t: Date.now(), where, what, ex: exId });
    const doctor = `<p><b>Recommendation: see a doctor or physiotherapist</b> if it's sharp, doesn't settle within a few days, or you have numbness, tingling or weakness. Get urgent help for numbness around the groin or any loss of bladder/bowel control.</p>`;
    let html;
    // Only a burn or a dull ache in the muscle being trained is normal training. A burn in the lower back, the neck or
    // a joint is treated like any other pain there.
    if (where === 'back') {
      keepCardio(); stopTimer(true);
      s.mode = 'stopped'; s.stopAt = Date.now(); logEvent('stop_session', { where, what, ex: exId });
      html = `<h2>Stop the whole session</h2><p>Lower-back pain means we end today's workout now. Don't push through it. That's how a small strain becomes a long one.</p><ul><li>Walk gently if it feels OK; avoid bending and lifting today.</li><li>Lie on your back with knees bent if that eases it.</li></ul>${doctor}`;
      buzz([200, 100, 200]); speak('pain');
    } else if (where !== 'muscle' || (what !== 'dull' && what !== 'burn')) {
      keepCardio(); stopTimer(true);
      if (exId) { s.stopExAt = Object.assign({}, s.stopExAt, { [exId]: Date.now() }); } if (exId) s.stopped[exId] = `Stopped: ${{ numb: 'numbness or tingling', dull: 'an ache', burn: 'burning' }[what] || 'sharp pain'} in ${{ joint: 'a joint', neck: 'the neck' }[where] || 'the muscle'}. Skip it for today.`;
      logEvent('stop_exercise', { where, what, ex: exId });
      buzz([200, 100, 200]); speak('pain');
      html = `<h2>Stop this exercise</h2><p>${what === 'numb' ? 'Numbness or tingling can mean a nerve is irritated.' : what === 'burn' ? `Burning in ${where === 'neck' ? 'the neck' : 'a joint'} is not normal training. It can mean something is irritated.` : where === 'neck' ? 'Neck pain is a signal to stop, not a challenge.' : 'Sharp or joint pain is a signal to stop, not a challenge.'} ${exId ? `<b>${esc(X[exId].name)}</b> is done for today.` : 'Stop what you were doing.'} You can carry on with other exercises only if they are completely pain-free.</p>${doctor}`;
    } else {
      html = `<h2>That sounds like normal training</h2><p>A muscle burn or mild ache in the muscle you're working is expected. Keep going carefully:</p><ul><li>${!exId || usesWeight(X[exId]) ? 'Drop the weight about 10 to 20%.' : isCardio(X[exId]) ? 'Slow down until you can talk easily.' : 'Do fewer reps, or a smaller range of movement.'}</li>${exId && isCardio(X[exId]) ? '' : '<li>Keep 2 to 3 reps in reserve.</li>'}<li>If it turns sharp, spreads, or you feel numbness, press this button again.</li></ul><p>Tight or painful chest, dizzy, or short of breath? That is not normal training. Stop now.</p><button type="button" class="fp-urgent" data-x="urgent"><b>${URGENT_LABEL}</b><span>Stop and see what to do now</span></button>`;
    }
    save();
    painDone(html);
  }

  // ---------------- mount: wire events ----------------
  // Fills exercise thumbnails inside root (default: the whole page). Already-filled thumbs are skipped,
  // so modules can call it again for a picker without doubling the animations.
  function mountThumbs(root) {
    $$('[data-thumb]', root || document).forEach((el) => {
      if (el.dataset.filled) return;
      const id = el.dataset.thumb, ex = X[id]; if (!ex) return;
      el.dataset.filled = '1';
      const vd = VIDS[id];
      const drawn = () => {
        const an = ex.altAnims ? Object.values(ex.altAnims)[0] : ex.anim; const v = an && (an.side || an.front);
        el.innerHTML = '';
        if (!v || !window.FPAnim) return;
        try { anims.push(new FPAnim.Animator(el, v, { tempo: ex.tempo, mini: true })); } catch (e) { /* a broken drawing must not break the screen */ }
      };
      if (!(vd && vd.poster)) { drawn(); return; }
      el.innerHTML = `<img src="${vd.poster}" alt="" loading="lazy">`;
      // no signal and not saved on this phone: the drawing instead of a broken picture
      const img = el.querySelector('img'); if (img) img.onerror = () => { if (el.isConnected !== false) drawn(); };
    });
  }
  function mountStage(exId) {
    const ex = X[exId]; const el = $('#stage'); if (!el) return;
    let cur = null, speed = 1;
    const pick = (key) => { if (key.startsWith('alt:')) { const an = ex.altAnims[key.slice(4)]; return an.side || an.front; } return ex.anim[key]; };
    const start = (key) => {
      if (cur) cur.destroy();
      $('.stage').classList.toggle('isvid', key === 'video'); const lg = $('.legend'); if (lg) lg.hidden = key === 'video';
      cur = key === 'video' ? new VideoDemo(el, VIDS[exId]) : new FPAnim.Animator(el, pick(key), { tempo: ex.tempo });
      const caps = $('#stagecaps'); if (caps) caps.innerHTML = key === 'video' ? '' : FPAnim.captions(pick(key)).map((t) => `<span>${esc(t)}</span>`).join('');
      cur.setSpeed(speed); anims.push(cur);
      if (key === 'video') {
        const mine = cur;
        cur.onFail = () => {
          if (cur !== mine) return;
          const drawn = ex.anim && (ex.anim.side ? 'side' : ex.anim.front ? 'front' : null);
          if (!drawn) return;
          toast(navigator.onLine === false ? 'No signal, so here is the drawing. The video needs signal the first time.' : 'The video did not load. Showing the drawing.');
          $$('#views button').forEach((x) => x.classList.toggle('on', x.dataset.view === drawn));
          start(drawn);
        };
      }
      const bar = $('#tbar'), lab = $('#tlabel'), cnt = $('#tcount');
      const tsum = $('#tsum'); if (tsum) tsum.textContent = cur.tl.cycle ? 'Steady rhythm' : 'Tempo · ' + cur.tl.steps.filter((x) => x.kind !== 'rest' && x.label).map((x) => `${x.label.toLowerCase()} ${x.d} s`).join(' · ');
      bar.innerHTML = cur.tl.cycle ? '<div style="flex:1"><i></i></div>' : cur.tl.steps.map((s) => `<div style="flex:${s.d}"><i></i></div>`).join('');
      cur.onTick = (st, tl) => {
        lab.textContent = st.step.label || '';
        cnt.textContent = tl.cycle ? '' : Math.max(1, Math.ceil(st.remain / 1));
        const segs = bar.children;
        for (let i = 0; i < segs.length; i++) segs[i].firstChild.style.width = (tl.cycle ? st.stepT * 100 : i < st.stepIdx ? 100 : i === st.stepIdx ? st.stepT * 100 : 0) + '%';
      };
      cur.onStep = (step) => { if (coachOn() && step.label) { beep(step.kind === 'up' ? 880 : step.kind === 'down' ? 520 : step.kind === 'hold' ? 700 : 400, 0.12); speak(cueFor(step), null, true); } };
    };
    const first = $('#views button');
    start(first && first.dataset.view ? first.dataset.view : ex.anim.side ? 'side' : 'front');
    $$('#views button[data-view]').forEach((b) => (b.onclick = () => { $$('#views button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); start(b.dataset.view); }));
    $$('[data-ctl]').forEach((b) => (b.onclick = () => {
      if (b.dataset.ctl === 'play') b.innerHTML = cur.toggle() ? I.pause : I.play;
      if (b.dataset.ctl === 'speed') { speed = speed === 1 ? 0.5 : 1; cur.setSpeed(speed); b.textContent = speed + '×'; }
      // the full tempo coach is Pro; the rest-timer voice stays free
      if (b.dataset.ctl === 'coach') { if (!isPro()) { paywall('coach'); return; } S.settings.coach = !S.settings.coach; save(); b.classList.toggle('on', S.settings.coach); audio(); preloadVoice(); if (S.settings.coach) { speak('coachon', 'Tempo coach on'); toast('Tempo coach on. Beeps and voice follow the demo.'); } }
    }));
  }
  // ---------- logging sets: shared by the exercise screen and the guided set screen ----------
  /** Weight stepper in display units: the exercise's step, never above the safety cap. */
  function stepWeight(ex, cur, d) {
    const at = Number(String(cur || 0).replace(',', '.')) || 0, st = wStep(ex);
    // in lb the buttons land on real weights: 13, then 15, then 17.5
    const to = units() === 'lb' ? (d > 0 ? Math.floor(at / st + 1e-6) + d : Math.ceil(at / st - 1e-6) + d) * st : at + d * st;
    let v = Math.max(0, Math.round(to * 100) / 100);
    const cap = capFor(ex);
    if (cap !== null && cap !== undefined && (toKg(v) || 0) > cap + 1e-6) { v = fromKg(cap) || 0; toast(`Safety cap: ${capText(cap)}. Raise it in Settings when ready.`); }
    return v;
  }
  /** The weight box was cleared: not the same as 0, which means "no weight" and is fine. */
  const noWeight = (ex, v) => usesWeight(ex) && !isCardio(ex) && typeof v === 'string' && !/\d/.test(v);
  // a number box on the set screen (data-gf) or the exercise screen (data-mi)
  const numberBox = (f) => $(`[data-gf=${f}]`) || $(`[data-mi=${f}]`);
  function askNumber(f, text) { const inp = numberBox(f); if (inp && inp.focus) inp.focus(); toast(text); }
  /** Show a number the app changed itself, so the screen and the saved set always say the same. */
  function showNumber(f, v) {
    const inp = $(`[data-gf=${f}]`); if (!inp) return;
    inp.value = v; const twin = inp.previousElementSibling; if (twin) twin.textContent = String(v);
  }
  // the timer button on the demo picture counts what the steppers say
  /** Save one set into the held session: edit the set with time oldT (found by its time, not its position:
   * a sync may have added sets from the other phone since the screen was drawn), or add a new one. */
  function logSet(s, exId, entry, oldT) {
    const list = s.sets[exId] = (s.sets[exId] || []).filter(Boolean);
    const at = oldT ? list.findIndex((x) => x && x.t === oldT) : -1;
    if (at >= 0) list[at] = entry; else list.push(entry);
    save();
    return list.length;
  }
  function failureModal(after, ex) {
    const w = !ex || usesWeight(ex), hold = !!ex && ex.type === 'time', easyId = ex && stepOf(ID_OF.get(ex), 'easier'), easier = easyId && fits(easyId, todayDay()) ? X[easyId] : null;
    modal(`<h2>Failure flagged</h2><p>Your plan says <b>never train to failure</b>. ${hold ? 'Stop every hold while you can still keep the position.' : 'Stop every set with about 2 reps left.'} Going to failure is what leaves you too sore to train for days.</p><ul><li>${w ? 'Next set: drop the weight about 10%, or stop 2 reps earlier.' : `Next set: stop ${hold ? 'a few seconds' : '2 reps'} earlier${easier ? `, or try the easier ${esc(shortName(easier))}` : ''}.`}</li><li>If anything hurts sharply, use the “Something hurts” button.</li></ul><button class="btn pri block" id="fok">Got it</button>`, (m) => { m.dataset.sticky = '1'; const ok = () => { closeModal(); if (after) after(); }; m.fpBack = ok; $('#fok', m).onclick = ok; });
  }
  function mountLog(exId, item) {
    const ex = X[exId], root = $('.fp-exlog'); if (!ex || !root) return;
    $$('[data-md]', root).forEach((b) => (b.onclick = () => {
      const f = b.dataset.mf, d = Number(b.dataset.md), inp = $(`[data-mi=${f}]`, root); if (!inp) return;
      if (f === 'w') inp.value = stepWeight(ex, inp.value, d);
      else inp.value = Math.max(0, Math.round((Number(String(inp.value || 0).replace(',', '.')) + d * (ex.type === 'time' ? 5 : 1)) * 100) / 100);
    }));
    // tap a logged set to change it (the steppers load it and the button says "Save set N"); tap it again to stop
    $$('[data-editset]', root).forEach((b) => (b.onclick = () => {
      const x = (session().sets[exId] || [])[Number(b.dataset.editset)]; if (!x) return;
      exEdit = exEdit && exEdit.exId === exId && exEdit.t === x.t ? null : { exId, t: x.t };
      route();
      const head = $('.fp-exhead'); if (head && head.scrollIntoView) head.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }));
  }
  /** "Log set" on the exercise screen: the numbers in the steppers, the safety cap, the effort sheet, then rest. */
  function exLog() {
    if (!exCtx || !X[exCtx.exId]) return;
    const exId = exCtx.exId, item = exCtx.item, ex = X[exId], s = session();
    const wIn = $('[data-mi=w]'), rIn = $('[data-mi=r]');
    if (wIn && noWeight(ex, wIn.value)) return askNumber('w', 'Enter the weight, or 0 for none');
    let w = wIn && usesWeight(ex) && !isCardio(ex) ? Math.max(0, toKg(wIn.value || 0) || 0) : 0;
    const r = Math.max(0, Number(String((rIn && rIn.value) || 0).replace(',', '.')) || 0);
    const cap = capFor(ex);
    if (cap !== null && cap !== undefined && w > cap) { w = cap; wIn.value = fromKg(cap) || 0; toast(`Capped at ${capText(cap)} for safety.`); }
    if (!r) return askNumber('r', isCardio(ex) ? 'Enter minutes first' : ex.type === 'time' ? 'Enter seconds first' : 'Enter reps first');
    if (isCardio(ex)) { checkNumbers(exId, 0, r, () => { logCardio(s, exId, r); toast('Cardio logged ✓'); route(); }); return; }
    const editing = exEdit && exEdit.exId === exId ? exEdit.t : 0, back = !!(editing && exEdit.back);
    const commit = (e) => {
      const doneN = logSet(s, exId, { w, r, e, t: Date.now() }, editing);
      exEdit = null;
      const n = planSets(ex, item);
      if (back) { toast('Set changed ✓', true); offGuard(() => window.history.back()); return; }
      route();
      if (editing) { toast('Set changed ✓'); return; }
      const rest = () => { if (doneN < n) startTimer(restOf(ex), 'Rest', { next: `Set ${doneN + 1} of ${n}` }); };
      if (e === 0) failureModal(rest, ex);
      else if (doneN < n) { rest(); speak('rest'); }
      else { toast(`${shortName(ex)} done ✓`); beep(1046, 0.15); setTimeout(() => beep(1318, 0.2), 140); speak('lastset'); }
    };
    // a stretch is not a hard set: no effort question
    checkNumbers(exId, w, r, () => { if (isStretch(ex)) commit(2); else effortSheet(commit, ex); });
  }
  /** Far outside the usual, so probably a slip (9999 kg, 100 for 10.0)? Used by both logging screens. */
  function oddNumbers(exId, w, r) {
    const ex = X[exId], max = isCardio(ex) ? 240 : ex.type === 'time' ? 600 : 100;
    if (r > max || w > 500) return true;
    const last = history(exId).reduce((a, h) => a.concat(h.sets), []).filter((x) => x && x.w > 0).pop();
    return !!last && w > last.w * 3 && w - last.w > 5;
  }
  function checkNumbers(exId, w, r, ok) {
    const ex = X[exId];
    if (!oddNumbers(exId, w, r)) { ok(); return; }
    const big = (n) => Number(n).toLocaleString();
    const what = `${w ? `${big(fromKg(w) || 0)} ${units()} × ` : ''}${big(r)}${isCardio(ex) ? ' min' : ex.type === 'time' ? ' s' : ''}`;
    modal(`<h2>Log ${esc(what)}?</h2><p>That is much more than usual, so it may be a typing slip.</p><div class="grid2"><button type="button" class="btn pri" data-x="no">Change it</button><button type="button" class="btn" data-x="yes">Yes, log it</button></div>`, (m) => {
      $('[data-x=no]', m).onclick = closeModal; $('[data-x=yes]', m).onclick = () => { closeModal(); ok(); };
    });
  }
  // weight stepper jump in display units: the exercise's kg increment, or a round lb jump
  function wStep(ex) {
    return units() === 'lb' ? lbStep(ex) : ex.inc || 1;
  }
  // a hold has no reps left, only time (the saved values stay the same)
  const HOLD_SUB = { 4: '15 s or more left', 2: '5 to 10 s left', 1: 'A few seconds left', 0: 'Could not hold on' };
  function effortSheet(cb, ex) {
    const hold = !!ex && ex.type === 'time';
    modal(`<h2>How hard was that set?</h2><div class="small mute" style="margin-bottom:10px">Aim for “Just right”: about ${hold ? '5 to 10 seconds' : '2 reps'} left in the tank.</div>
      <div class="grid2">${FP.effort.map((e) => `<button class="opt ${e.v === 0 ? 'badopt' : e.v === 2 ? 'fp-aim' : ''}" data-e="${e.v}"><b>${e.label}</b><span>${hold ? HOLD_SUB[e.v] : e.sub}</span></button>`).join('')}</div><button type="button" class="fp-textbtn fp-mid" data-x="no">Back to set</button>`, (m) => {
      const x = $('[data-x=no]', m); if (x) x.onclick = closeModal;
      $$('[data-e]', m).forEach((b) => (b.onclick = () => { closeModal(); cb(Number(b.dataset.e)); }));
    });
  }

  function mount(p, a, b) {
    mountThumbs($('#app'));
    const app = $('#app');
    if (p === 'lib') mountLibrary();
    // checklists
    $$('[data-check]', app).forEach((btn) => (btn.onclick = () => { const s = session(), k = btn.dataset.check; s.checks[k] = !s.checks[k]; if (!s.checks[k]) delete s.checks[k]; save(); if (s.checks[k]) buzz(20); route(); restoreScroll(); }));
    $$('[data-stretch]', app).forEach((btn) => (btn.onclick = () => {
      const k = btn.dataset.stretch, m = todayModel();
      const list = k[0] === 'w' ? m.warm : m.cool; const it = list && list.items[Number(k.slice(1))]; if (!it) return;
      startTimer(it.secs, it.name, { sides: sidesFrom(it.dose), onDone: () => { const s = session(); s.checks[k] = true; save(); route(); restoreScroll(); } });
    }));
    $$('[data-cardio]', app).forEach((btn) => (btn.onclick = () => { const mins = Number(btn.dataset.cardio); keepAwake(); const cid = p === 'ex' ? a : (todayModel().cardio || {}).ex; cardioTimer(cid, mins, { from: p === 'ex' ? 'ex' : 'day', i: exCtx && p === 'ex' ? Number(exCtx.idx) || 0 : 0 }); }));
    $$('[data-daily]', app).forEach((btn) => (btn.onclick = () => { const k = todayKey(); S.daily[k] = S.daily[k] || {}; S.daily[k][btn.dataset.daily] = !S.daily[k][btn.dataset.daily]; save(); route(); restoreScroll(); }));
    $$('[data-sore]', app).forEach((btn) => (btn.onclick = () => {
      const s = session(), v = Number(btn.dataset.sore); s.soreness = v; if (v === 5) { s.mode = 'light'; logEvent('light_day', { soreness: v }); }
      save(); route();
      keepAwake();
    }));
    $$('[data-rot]', app).forEach((btn) => (btn.onclick = () => { const slot = btn.dataset.rot, next = btn.dataset.next; logEvent('rotation', { slot, from: S.rot[slot] || null, to: next }); S.rot[slot] = next; S.rotStart[slot] = todayKey(); save(); toast('Swapped ✓'); route(); }));
    $$('[data-rotkeep]', app).forEach((btn) => (btn.onclick = () => { const slot = btn.dataset.rotkeep; S.rotStart[slot] = todayKey(); logEvent('rotation_keep', { slot }); save(); toast(`OK, I'll ask again in ${S.settings.rotWeeks} weeks`); route(); }));
    $$('[data-trial]', app).forEach((btn) => (btn.onclick = () => {
      const dow = curDow(), cu = S.custom[dow], keep = btn.dataset.trial === 'keep', kind = btn.dataset.kind, k = btn.dataset.k;
      if (kind === 'add') { const a = cu.adds[Number(k)]; logEvent('trial_' + (keep ? 'keep' : 'drop'), { dow, ex: a.ex }); if (keep) a.trialUntil = null; else cu.adds.splice(Number(k), 1); }
      else { const sw = cu.swaps[k]; logEvent('trial_' + (keep ? 'keep' : 'drop'), { dow, ex: sw.ex }); if (keep) sw.trialUntil = null; else delete cu.swaps[k]; }
      save(); toast(keep ? 'Kept ✓' : 'Dropped. Back to the original.'); route();
    }));
    $$('[data-sug]', app).forEach((btn) => (btn.onclick = () => {
      const dow = Number(btn.dataset.dow), sg = FP.suggestions[dow][Number(btn.dataset.idx)], act = btn.dataset.sug;
      if (act !== 'no' && !isPro()) { paywall('swaps'); return; }
      S.custom[dow] = S.custom[dow] || { adds: [], swaps: {} };
      const cu = S.custom[dow]; cu.adds = cu.adds || []; cu.swaps = cu.swaps || {};
      if (act === 'no') { S.sugHide[dow + ':' + sg.ex] = addDays(todayKey(), 28); logEvent('suggestion_not_now', { dow, ex: sg.ex }); save(); toast("OK, I won't suggest it for 4 weeks"); location.hash = '#/'; return; }
      const trialUntil = act === 'trial' ? addDays(todayKey(), 14) : null;
      if (sg.mode === 'swap') cu.swaps[sg.replaces] = { ex: sg.ex, since: todayKey(), trialUntil };
      else cu.adds.push({ ex: sg.ex, after: sg.after, sets: sg.sets || null, since: todayKey(), trialUntil });
      logEvent('suggestion_' + act, { dow, ex: sg.ex, mode: sg.mode });
      save(); toast(act === 'trial' ? 'Added for a 2-week trial ✓' : sg.mode === 'swap' ? 'Swapped ✓' : 'Added ✓'); location.hash = '#/';
    }));
    $$('[data-doday]', app).forEach((btn) => (btn.onclick = () => { pickPlanDay(Number(btn.dataset.doday)); location.hash = '#/'; }));
    $$('[data-act]', app).forEach((btn) => (btn.onclick = () => actions[btn.dataset.act] && actions[btn.dataset.act](btn)));
    // (i) buttons: the longer explanation in a small dialog
    $$('[data-info]', app).forEach((b) => (b.onclick = () => {
      const f = INFO[b.dataset.info]; if (!f) return;
      const [t, txt] = f();
      modal(`<h2>${esc(t)}</h2><p>${esc(txt)}</p><button type="button" class="btn pri block" id="infok">OK</button>`, (m) => { $('#infok', m).onclick = closeModal; });
    }));
    // Pro teasers: links and buttons that open the paywall for their feature instead
    $$('[data-pw]', app).forEach((el) => (el.onclick = (e) => { e.preventDefault(); paywall(el.dataset.pw); }));
    if (p === 'ex' && X[decodeURIComponent(a || '')]) mountStage(decodeURIComponent(a));
    if (p === 'sug') { const sg = (FP.suggestions[Number(a)] || [])[Number(b)]; if (sg) mountStage(sg.ex); }
    if (p === 'ex' && exCtx && X[exCtx.exId]) { mountLog(exCtx.exId, exCtx.item); keepAwake(); }
    if (p === 'go') mountGo();
    if (p === 'progress') { const sel = $('#exsel'); if (sel) sel.onchange = () => (location.hash = '#/progress/' + sel.value); $$('[data-bodyrow]').forEach((b) => (b.onclick = () => editBody(b.dataset.bodyrow))); }
    if (p === 'settings') { mountSettings(); checkAdmin(); }
    if (p === 'plans') tryMod('FPPlans', (P) => (a === 'new' || a === 'edit' ? P.mountBuilder(a === 'new' ? 'new' : decodeURIComponent(b || '')) : P.mountPlans()), null);
    if (p === 'profile') tryMod('FPProfile', (P) => P.mountProfile(), null);
    if (p === 'program') {
      tryMod('FPProgram', (P) => P.mountBuild(app), null);
      // "Update my plan": the answers are known, so the new plan opens at once (its Back button shows the answers)
      const make = a === 'new' && $('#fpg [data-g=build]', app);
      if (a === 'new') replaceHash('#/program');
      if (make) make.click();
    }
    if (p === 'support') tryMod('FPSupport', (P) => P.mountSupport(app), null);
    if (p === 'coach') tryMod('FPAI', (A) => A.mountCoach(), null);
    // weekly review cards (Today, Progress), wherever they were rendered
    tryMod('FPAI', (A) => A.mountReview(app), null);
    // energy check-in, targets card and calendar button, wherever they were rendered (no-ops elsewhere)
    tryMod('FPPersonal', (P) => { P.mountCheckin(app); P.mountTargets(app); P.mountCalendar(app); }, null);
    if (p === 'account') tryMod('FPAccount', (A) => A.mountAccount(), null);
    if (p === 'pro') tryMod('FPAccount', (A) => A.mountPro(), null);
    if (p === 'import') tryMod('FPAccount', (A) => A.mountImport(decodeURIComponent(a || '')), null);
    tryMod('FPAds', (A) => A.mountSlots(app), null);
  }
  let lastScroll = 0;
  window.addEventListener('scroll', () => (lastScroll = window.scrollY), { passive: true });
  function restoreScroll() { const y = lastScroll; requestAnimationFrame(() => window.scrollTo(0, y)); }
  // keep scroll position across re-renders of the same page
  const _route = route;
  const scrollOf = {};
  route = function () { const y = window.scrollY, h = location.hash; _route(); if (h === routeHash) window.scrollTo(0, y);
    else {
      // back from an exercise to the list it was opened from: land where you were, not at the top
      scrollOf[routeHash] = y;
      if (/^#\/ex\//.test(routeHash) && /^#\/(lib|day)/.test(h) && scrollOf[h]) window.scrollTo(0, scrollOf[h]);
    }
    routeHash = h; };
  let routeHash = null;

  // ---------------- "Train something else today" and harder or easier moves ----------------
  /** Use a day of the plan today (the workout picked for today only goes away; logged sets stay). */
  function pickPlanDay(dow) { if (session().day) setOwnDay(null); session().dow = dow; save(); }
  // the choices: the profile module's own lists when it has them ([key, label, ...] or { key, label })
  const MIX = {
    FOCUS: [['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['glutes', 'Glutes'], ['legs', 'Legs'], ['core', 'Belly and core']],
    PLACES: [['home', 'Home'], ['gym', 'Gym'], ['outdoors', 'Outdoors']],
    KIT: [['dumbbells', 'Dumbbells'], ['bench', 'Bench'], ['bands', 'Bands'], ['pullup_bar', 'Pull-up bar'], ['dip_bars', 'Dip bars'], ['bike', 'Bike'], ['treadmill', 'Treadmill'], ['rower', 'Rower'], ['rope', 'Skipping rope']],
    STYLES: [['weights', 'Weights'], ['calisthenics', 'Calisthenics'], ['cardio', 'Cardio'], ['mobility', 'Mobility']],
  };
  const MIX_MINUTES = [20, 30, 45, 60, 75];
  function mixList(name) {
    const keys = MIX[name].map((o) => o[0]);
    const raw = tryMod('FPProfile', (P) => P[name], null);
    const list = (Array.isArray(raw) ? raw : []).map((o) => (Array.isArray(o) ? [o[0], o[1]] : o && typeof o === 'object' ? [o.key || o.id, o.label || o.name] : null)).filter((o) => o && keys.includes(o[0]) && o[1]);
    return list.length === keys.length ? list : MIX[name];
  }
  /** The sheet's first answers, from the profile: today's place (gym on gym days), kit, styles, minutes and focus. */
  function mixStart() {
    const p = me(), dow = fromKey(todayKey()).getDay(), other = p.places.find((x) => x !== 'gym');
    const place = p.places.includes('gym') && other && Array.isArray(p.gymDays) && p.gymDays.length ? (p.gymDays.includes(dow) ? 'gym' : other) : p.places[0];
    const mins = Number(p.minutes) || 45;
    return { focus: (Array.isArray(p.focus) ? p.focus : []).slice(0, 3), place, kit: p.kit.slice(), styles: p.styles.slice(), minutes: MIX_MINUTES.reduce((b, m) => (Math.abs(m - mins) < Math.abs(b - mins) ? m : b)), variant: 0 };
  }
  /** One workout for these answers from the program builder, cleaned, or null when nothing fits. */
  function mixDay(o) {
    const dow = fromKey(todayKey()).getDay();
    const raw = tryMod('FPProgram', (P) => P.session(me(), { places: [o.place], kit: o.kit.slice(), styles: o.styles.slice(), focus: o.focus.slice(), minutes: o.minutes, variant: o.variant, dow }), null);
    return raw ? cleanOwn(Object.assign({}, raw, { place: PLACE_NAME[raw.place] ? raw.place : o.place }), dow) : null;
  }
  // the moves of a day as one key, to tell whether another version really is different
  const mixKey = (d) => (d ? d.items.map((it) => it.ex + (it.minutes || '')).join() + '|' + (d.cardio ? d.cardio.ex : '') : '');
  /** The next variant with other moves than day d, or -1 when these answers always give the same workout. */
  function mixOther(d, o) {
    if (!d) return -1;
    for (let v = 1; v <= 6; v++) { const x = mixDay(Object.assign({}, o, { variant: o.variant + v })); if (x && mixKey(x) !== mixKey(d)) return o.variant + v; }
    return -1;
  }
  /** What the pinned bottom of the sheet says: the workout, its moves with the cardio after them, and one line when the answers could not all be met. */
  function mixPreview(d, o) {
    if (!d) return '<p class="fp-note">Nothing fits these answers. Add a style, or something you have.</p>';
    const cardio = d.cardio && X[d.cardio.ex] ? d.cardio : null, only = d.items.every((it) => isCardio(X[it.ex]));
    const moves = d.items.map((it) => shortName(X[it.ex])).join(', ') + (cardio ? `, then ${shortName(X[cardio.ex])}, ${cardio.minutes} min` : '');
    const noCardio = o.styles.includes('cardio') && !only && !cardio && !d.items.some((it) => isCardio(X[it.ex]));
    const short = only && d.mins && o.minutes - d.mins >= 15;
    const line = noCardio ? `No room for cardio in ${o.minutes} minutes.` : short ? `${d.mins} minutes is enough ${me().level === 'new' ? 'while you are new to cardio' : 'for one cardio session'}.` : '';
    return `<div class="fp-label">${esc(d.name)}${d.mins ? ` · about ${d.mins} min` : ''}</div><p class="fp-note">${esc(moves)}</p>${line ? `<p class="fp-note fp-mixline">${esc(line)}</p>` : ''}`;
  }
  // the longer lines, above the pinned part. The belly line only when there is core work in the day.
  const isCore = (ex) => ex.g === 'core' || (!ex.g && /\bcore\b|\babs\b/i.test(ex.muscle || ''));
  function mixNotes(d, o) {
    if (!d) return '';
    const belly = o.focus.includes('core') && d.items.some((it) => isCore(X[it.ex])) && !/belly fat/i.test(d.note || '');
    return `${d.note ? `<p class="fp-note">${esc(d.note)}</p>` : ''}${belly ? '<p class="fp-note">Core work builds the muscle. Belly fat comes off the whole body, through food, steps and time.</p>' : ''}`;
  }
  function mixSheet() {
    const o = mixStart();
    const chips = (f, list, on) => `<div class="fpf-chips" role="group">${list.map(([k, l]) => `<button type="button" class="fpf-chip${on(k) ? ' on' : ''}" data-mx="${f}" data-v="${esc(k)}" aria-pressed="${on(k)}">${esc(l)}</button>`).join('')}</div>`;
    const has = (f) => (k) => o[f].includes(k);
    const kitText = () => { const l = mixList('KIT').filter(([k]) => o.kit.includes(k)).map(([, t], i) => (i ? t.toLowerCase() : t)); return l.length ? l.join(', ') : 'No kit'; };
    let day = mixDay(o), other = mixOther(day, o);
    modal(`<div class="fp-mixtop"><h2>Train something else today</h2><button type="button" class="fp-ic" data-mx-x aria-label="Close">${I.close}</button></div>
      <div class="small mute">For today only. Your plan stays the same${anyLogged(todayModel()) ? ', and the sets you logged stay saved' : ''}.</div>
      <h3>Focus (up to 3)</h3>${chips('focus', mixList('FOCUS'), has('focus'))}
      <h3>Style</h3>${chips('styles', mixList('STYLES'), has('styles'))}
      <h3>Minutes</h3>${chips('minutes', MIX_MINUTES.map((m) => [m, m]), (k) => k === o.minutes)}
      <h3>Where</h3>${chips('place', mixList('PLACES'), (k) => k === o.place)}
      <div data-mx-kit${o.place === 'gym' ? ' hidden' : ''}><div class="fp-mixkit"><span>What you have: <b data-mx-have>${esc(kitText())}</b></span><button type="button" class="fp-link" data-mx-change aria-expanded="false">Change</button></div>
        <div data-mx-chips hidden>${chips('kit', mixList('KIT'), has('kit'))}</div></div>
      <div data-mx-notes>${mixNotes(day, o)}</div>
      <div class="fp-mixfoot"><div class="fp-mixout" data-mx-out aria-live="polite">${mixPreview(day, o)}</div>
      <button type="button" class="fp-link" data-mx-other${other < 0 ? ' hidden' : ''}>Show other moves</button>
      <button type="button" class="btn pri block" data-mx-go${day ? '' : ' disabled'}>Start this workout</button></div>`, (m) => {
      const draw = () => {
        day = mixDay(o); other = mixOther(day, o);
        $$('[data-mx]', m).forEach((b) => { const f = b.dataset.mx, v = b.dataset.v, on = f === 'minutes' ? Number(v) === o.minutes : f === 'place' ? v === o.place : o[f].includes(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        const put = (sel, f) => { const e = $(sel, m); if (e) f(e); };
        put('[data-mx-kit]', (e) => { e.hidden = o.place === 'gym'; });
        put('[data-mx-have]', (e) => { e.textContent = kitText(); });
        put('[data-mx-notes]', (e) => { e.innerHTML = mixNotes(day, o); });
        put('[data-mx-out]', (e) => { e.innerHTML = mixPreview(day, o); });
        put('[data-mx-other]', (e) => { e.hidden = other < 0; });
        put('[data-mx-go]', (e) => { e.disabled = !day; });
      };
      $$('[data-mx]', m).forEach((b) => (b.onclick = () => {
        const f = b.dataset.mx, v = b.dataset.v;
        if (f === 'minutes') o.minutes = Number(v);
        else if (f === 'place') o.place = v;
        else if (o[f].includes(v)) { if (f === 'styles' && o.styles.length === 1) { toast('Keep at least one style'); return; } o[f] = o[f].filter((x) => x !== v); }
        else if (f === 'focus' && o.focus.length >= 3) { toast('Pick up to 3'); return; }
        else o[f] = o[f].concat(v);
        o.variant = 0;
        draw();
      }));
      const change = $('[data-mx-change]', m);
      if (change) change.onclick = () => { const c = $('[data-mx-chips]', m); c.hidden = !c.hidden; change.textContent = c.hidden ? 'Change' : 'Done'; change.setAttribute('aria-expanded', String(!c.hidden)); };
      $('[data-mx-other]', m).onclick = () => { if (other >= 0) { o.variant = other; draw(); } };
      $('[data-mx-x]', m).onclick = closeModal;
      $('[data-mx-go]', m).onclick = () => { if (!day) return; closeModal(); audio(); setOwnDay(day); go('#/go'); };
    });
  }
  /** The tip about a harder or easier move: see it, use it today, or change it in your own plan. Nothing happens without a tap. */
  function levelSheet(from, to, dir) {
    if (!X[from] || !X[to]) return;
    const act = tryMod('FPPlans', (P) => P.active(), null), key = act && act.kind === 'custom' ? String(act.id).replace(/^custom:/, '') : null;
    const plan = key && S.plans && S.plans.custom && S.plans.custom[key];
    const inPlan = !!plan && !ownDay() && Object.values(plan.days || {}).some((D) => D && Array.isArray(D.items) && D.items.some((it) => it && it.ex === from));
    modal(`<h2>${dir === 'harder' ? 'Try a harder version?' : 'Try an easier version?'}</h2>
      <p>${dir === 'harder' ? `You reached the top reps of <b>${esc(X[from].name)}</b> on every set, with some left.` : `The last two sessions of <b>${esc(X[from].name)}</b> were too hard to finish well.`} The next step is <b>${esc(X[to].name)}</b>.</p>
      <button type="button" class="btn pri block" data-lv="today">Use it today</button>
      ${inPlan ? '<button type="button" class="btn block" style="margin-top:8px" data-lv="plan">Use it in my plan from now on</button>' : ''}
      <a class="btn block" style="margin-top:8px" href="#/ex/${to}/v" data-lv="see">See how it is done</a>
      <button type="button" class="btn ghost block" style="margin-top:8px" data-lv="no">Not now</button>`, (m) => {
      $$('[data-lv]', m).forEach((b) => (b.onclick = () => { closeModal(); useLevel(b.dataset.lv, from, to); }));
    });
  }
  function useLevel(how, from, to) {
    if (how === 'see') return; // the link itself opens the exercise
    if (how === 'no') { S.sugHide['lvl:' + from] = addDays(todayKey(), 14); save(); route(); return; }
    // a new move brings its own reps, so the old range goes
    const swap = (it) => { const o = Object.assign({}, it, { ex: to }); delete o.reps; delete o.lighter; return o; };
    if (how === 'plan') {
      const key = String(tryMod('FPPlans', (P) => P.active().id, '')).replace(/^custom:/, ''), plan = S.plans && S.plans.custom && S.plans.custom[key];
      if (!plan) return;
      Object.values(plan.days).forEach((D) => { if (!D || !Array.isArray(D.items) || !fits(to, D) || D.items.some((it) => it && it.ex === to)) return; D.items = D.items.map((it) => (it && it.ex === from ? swap(it) : it)); });
      plan._u = S.plans._u = Date.now();
      G = null; save(); toast('Changed in your plan ✓');
    } else {
      const m = todayModel(), items = todayItems(m.dow);
      if (m.D.rest || !items.some((it) => it.ex === from)) return toast('That exercise is not in today’s workout');
      const day = cleanOwn(Object.assign({}, m.D, { items: items.map((it) => (it.ex === from ? swap(it) : it)) }), m.dow);
      if (!day) return;
      setOwnDay(day, true); toast('Changed for today ✓');
    }
    const h = location.hash || '';
    if (h.startsWith('#/ex/')) location.hash = '#/'; else route();
  }

  const actions = {
    // the summary was on the finish screen (#/go/done) already: save, a short chime, back to Today
    finish() {
      keepCardio(); stopTimer(true); // cardio still running in the slim bar counts too
      const s = session(); s.done = true; save();
      beep(784, 0.12); setTimeout(() => beep(988, 0.12), 120); setTimeout(() => beep(1318, 0.3), 240); setTimeout(() => speak('complete'), 600);
      toast('Workout saved ✓');
      G = null; go('#/');
    },
    allex() { todayAll = !todayAll; route(); },
    // the exercise screen's "Log set" (or "Save set N" while changing a logged set)
    logset() { exLog(); },
    exeditx() { const back = exEdit && exEdit.back; exEdit = null; if (back) window.history.back(); else route(); },
    // the hold timer for timed exercises on the exercise screen: when it ends the seconds are filled in
    exhold() {
      if (!exCtx || !X[exCtx.exId]) return;
      const ex = X[exCtx.exId], inp = $('[data-mi=r]'), secs = Math.max(5, Number(inp && inp.value) || repsOf(ex, exCtx.item)[1] || 30);
      startTimer(secs, `${ex.name} · hold`, { sides: ex.sides === true, onDone: (got) => { const i2 = $('[data-mi=r]'); if (i2) i2.value = got || secs; toast('Time! Now tap Log set.'); } });
    },
    godone() { goDone(); },
    gonext() { const m = todayModel(), i = G ? G.i : exCtx && Number(exCtx.idx) || 0, j = nextIdx(m, i); G = null; go(j < 0 ? '#/go/done' : '#/go/' + j); },
    goskip() { goSkip[todayKey()] = true; keepSteps(); route(); },
    gowarm() { goWarm[todayKey()] = 'done'; keepSteps(); route(); },
    gowarmskip() { goWarm[todayKey()] = 'done'; keepSteps(); route(); },
    govoice() {
      S.settings.voice = !S.settings.voice; save();
      if (S.settings.voice) { audio(); preloadVoice(); toast('Voice cues on'); } else { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* ignore */ } toast('Voice cues off'); }
      const b = $('[data-act=govoice]'); if (b) { b.innerHTML = S.settings.voice ? I.volOn : I.volOff; b.setAttribute('aria-pressed', S.settings.voice ? 'true' : 'false'); b.setAttribute('aria-label', 'Voice cues ' + (S.settings.voice ? 'on' : 'off')); }
    },
    // the hold timer (timed exercises) or the cardio timer on the set screen; when it ends the set is logged as on the exercise screen
    gotimer() {
      if (!G) return;
      const ex = X[G.exId], exId = G.exId, i = G.i;
      if (isCardio(ex)) {
        const mins = Math.max(1, Number(G.r) || 1);
        keepAwake();
        cardioTimer(exId, mins, { from: 'go', i, at: `#/go/${i}` });
        return;
      }
      const secs = Math.max(5, Number(G.r) || 30);
      startTimer(secs, `${ex.name} · hold`, { sides: ex.sides === true, onDone: (got) => { if (G && G.exId === exId) { G.r = got || secs; showNumber('r', G.r); if (!isStretch(ex)) toast('Time! How hard was it?'); goDone(); } } });
    },
    // the short form cues, without leaving the set
    goform() {
      if (!G || !X[G.exId]) return;
      const ex = X[G.exId], cues = (FP.cues && FP.cues[G.exId]) || ex.move.concat(ex.setup).slice(0, 3), care = cautionsFor(ex).slice(0, 2);
      modal(`<h2>${esc(shortName(ex))}</h2><ul class="fp-cues">${cues.map((c) => `<li>${esc(kgText(c))}</li>`).join('')}</ul><h3>Feel it in</h3><p>${esc(ex.feel)}</p>${care.length ? `<h3>Take care</h3><ul class="fp-care">${care.map((c) => `<li>${esc(c.t)}</li>`).join('')}</ul>` : ''}<div class="fp-boxfoot"><button type="button" class="btn pri block" data-x="no">Back to set</button></div>`, (m) => { $('[data-x=no]', m).onclick = closeModal; });
    },
    gojump() {
      const m = todayModel(), s = m.s;
      modal(`<h2>Exercises</h2><div class="fp-rows">${m.items.map((it, i) => `<button type="button" class="fp-row${itemDone(s, it) ? ' done' : ''}" data-goi="${i}"><span class="fp-num">${num2(i)}</span><span class="fp-nm">${esc(X[it.ex].name)}</span><span class="fp-meta">${itemDone(s, it) ? I.check + 'Done' : esc(doseText(X[it.ex], it))}</span></button>`).join('')}</div>
        <button type="button" class="btn ghost block" style="margin-top:8px" data-goi-x>Close</button>`, (mm) => {
        const x = $('[data-goi-x]', mm); if (x) x.onclick = closeModal;
        $$('[data-goi]', mm).forEach((b) => (b.onclick = () => { closeModal(); G = null; go('#/go/' + b.dataset.goi); }));
      });
    },
    unstop() {
      const resume = () => { const s = session(); s.mode = 'normal'; s.resumeAt = Date.now(); save(); route(); };
      if (stopKind(session()) !== 'chest') { resume(); return; }
      modal(`<h2>Tapped by mistake?</h2><p>Carry on only if you had no chest pain, dizziness or trouble breathing. If you did, do not train today, and see a doctor before you train again.</p><div class="fp-stack"><button type="button" class="btn pri block" data-x="no">Keep it stopped</button><button type="button" class="fp-textbtn" data-x="yes">It was a mistake, resume</button></div>`, (m) => {
        $('[data-x=no]', m).onclick = closeModal; $('[data-x=yes]', m).onclick = () => { closeModal(); resume(); };
      });
    },
    resttoday() { const s = session(); s.mode = 'stopped'; s.stopAt = Date.now(); logEvent('rest_today', {}); save(); route(); },
    resore() { const s = session(); s.soreness = null; save(); route(); restoreScroll(); },
    undoday() { if (ownDay()) setOwnDay(null); else pickPlanDay(fromKey(todayKey()).getDay()); if (location.hash.startsWith('#/day')) location.hash = '#/'; else route(); },
    mix() { mixSheet(); },
    level(btn) { levelSheet(btn.dataset.from, btn.dataset.to, btn.dataset.dir); },
    unlight() { const s = session(); s.mode = 'normal'; s.soreness = 4; save(); route(); },
    unstopEx() { const s = session(); delete s.stopped[exCtx.exId]; s.resumeExAt = Object.assign({}, s.resumeExAt, { [exCtx.exId]: Date.now() }); save(); route(); },
    pickday() {
      const days = planDays(), train = [1, 2, 3, 4, 5, 6, 0].filter((d) => days[d] && !days[d].rest);
      modal(`<h2>Which workout today?</h2><div class="small mute" style="margin-bottom:8px">Useful if you missed a day. Your plan order stays the same.</div>${train.map((d) => `<button class="opt" style="width:100%;margin:4px 0" data-pd="${d}"><b>${DAYN[d]} · ${esc(days[d].name)}</b><span>${esc(days[d].focus || '')}</span></button>`).join('')}<button class="btn ghost block" style="margin-top:6px" data-pd-x>Cancel</button>`, (m) => {
        const x = $('[data-pd-x]', m); if (x) x.onclick = closeModal;
        $$('[data-pd]', m).forEach((b) => (b.onclick = () => { pickPlanDay(Number(b.dataset.pd)); closeModal(); route(); }));
      });
    },
    body() {
      if (!isPro()) return paywall('body');
      const v = (id) => { const x = Number(String(($('#' + id) || {}).value || '').replace(',', '.')); return x > 0 ? x : null; };
      const bw = v('bw');
      const e = { date: todayKey(), weight: bw ? toKg(bw) : null, waist: v('bwaist'), chest: v('bchest'), arm: v('barm') };
      if (!e.weight && !e.waist && !e.chest && !e.arm) return toast('Enter at least one number');
      // add to today's entry: fields left empty keep what was saved earlier today (here or on another phone)
      const prev = S.body.find((b) => b && b.date === e.date) || {};
      const next = Object.assign({}, prev, { date: e.date, u: Date.now() });
      ['weight', 'waist', 'chest', 'arm'].forEach((f) => { if (e[f] !== null) next[f] = e[f]; else if (next[f] === undefined) next[f] = null; });
      checkBody(e, () => { putBody(next); toast('Saved ✓'); route(); });
    },
    export() {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = `formpilot-backup-${todayKey()}.json`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Backup created ✓');
    },
    restorePrev() {
      modal(`<h2>Go back to your earlier data?</h2><p>This puts back the workouts that were on this phone before the last import or restore. What is on this phone now is replaced.</p><div class="grid2"><button class="btn" id="pn">Cancel</button><button class="btn pri" id="py">Go back</button></div>`, (m) => {
        $('#pn', m).onclick = closeModal; $('#py', m).onclick = () => { closeModal(); tryMod('FPAccount', (A) => A.restorePrevious(), false); };
      });
    },
    movecode() {
      const v = String(($('#movecode') || {}).value || '').trim().replace(/^.*#\/import\//, '');
      if (!/^[A-Za-z0-9_-]{6,128}$/.test(v)) return toast('That move code is not complete. Copy it again from the old FormPilot.');
      location.hash = '#/import/' + encodeURIComponent(v);
    },
    reset() {
      const synced = !!tryMod('FPAccount', (A) => A.syncStatus().enabled, false);
      modal(`<h2>Erase everything on this phone?</h2><p>This deletes all workouts, sets and measurements on this phone. It cannot be undone. Export a backup first if you might want it.</p>${synced ? '<p class="small mute">Your cloud backup is not touched and will sync back to this phone. To remove it too, delete your account in Account.</p>' : ''}<div class="grid2"><button class="btn" id="rn">Cancel</button><button class="btn bad" id="ry">Erase</button></div>`, (m) => {
        $('#rn', m).onclick = closeModal; $('#ry', m).onclick = () => { erased = true; tryMod('FPAccount', (A) => A.forgetPhone(), null); tryMod('FPAI', (A) => A.forget(), null); try { ERASE.forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ } try { sessionStorage.removeItem('formpilot.setup'); } catch (e) { /* ignore */ } location.hash = '#/'; location.reload(); };
      });
    },
  };

  function mountSettings() {
    const sd = $('#sdate'); if (sd) sd.onchange = () => { if (sd.value) { S.startDate = sd.value; save(); toast(`Week ${week()} ✓`); route(); } };
    $$('[data-rest]').forEach((b) => (b.onclick = () => { S.settings.rest = Number(b.dataset.rest); save(); route(); }));
    $$('[data-rotw]').forEach((b) => (b.onclick = () => { S.settings.rotWeeks = Number(b.dataset.rotw); save(); route(); }));
    $$('[data-voice]').forEach((b) => (b.onclick = () => { S.settings.voice = b.dataset.voice === '1'; save(); route(); }));
    $$('[data-theme-pref]').forEach((b) => (b.onclick = () => { S.settings.theme = b.dataset.themePref; save(); applyTheme(); route(); }));
    $$('[data-cap]').forEach((inp) => (inp.onchange = () => {
      const k = inp.dataset.cap, v = Math.max(0, toKg(inp.value || 0) || 0);
      if (v > S.settings.caps[k]) logEvent('cap_raised', { cap: k, from: S.settings.caps[k], to: v });
      S.settings.caps[k] = v; save(); toast('Cap updated ✓');
    }));
    const imp = $('#imp');
    if (imp) imp.onchange = () => {
      const file = imp.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => importBackup(r.result);
      r.onerror = () => toast('Could not read that file');
      r.readAsText(file);
      imp.value = ''; // the same file can be picked again after Cancel
    };
  }

  // ---------------- backup import ----------------
  // what a copy of the data holds, in words: "17 workouts, last on Mon, 21 Dec"
  const workoutsIn = (st) => Object.keys((st && st.sessions) || {}).filter((k) => trained(st.sessions[k])).sort() /* every day with something in it: nothing may look empty here */;
  function holds(st) {
    const w = workoutsIn(st), body = bodyRows(st.body).length;
    const last = w.length ? fromKey(w[w.length - 1]).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return `<b>${w.length} workout${w.length === 1 ? '' : 's'}</b><span>${w.length ? `Last on ${esc(last)}` : 'Nothing logged'}${body ? ` · ${body} body entr${body === 1 ? 'y' : 'ies'}` : ''}</span>`;
  }
  /** Read a backup file: compare it with this phone, ask, then replace. A phone with nothing on it is not asked. */
  function importBackup(text) {
    let d;
    try { d = JSON.parse(text); if (!d || typeof d !== 'object' || !d.sessions || typeof d.sessions !== 'object') throw new Error('bad'); } catch (e) { toast('That file is not a FormPilot backup'); return; }
    // clean the file (no early-user flag from a file, valid dates and numbers only)
    d = tryMod('FPAccount', (A) => A.sanitizeState(d), d);
    const mine = workoutsIn(S).length, theirs = workoutsIn(d).length;
    if (!S.onboarded && !mine) { applyImport(d); return; }
    modal(`<h2>Replace what is on this phone?</h2>
      <div class="fp-compare"><div><small>This phone</small>${holds(S)}</div><div><small>The file</small>${holds(d)}</div></div>
      ${theirs < mine ? `<p class="fp-alert">The file has ${theirs ? 'fewer workouts than' : 'no workouts, and'} this phone${theirs ? '' : ` has ${mine}`}.</p>` : ''}
      <p>The file takes the place of your workouts, plan and settings here. You can undo it afterwards.</p>
      <div class="grid2"><button type="button" class="btn${theirs < mine ? ' pri' : ''}" data-x="no">Cancel</button><button type="button" class="btn ${theirs < mine ? 'bad' : 'pri'}" data-x="yes">Replace</button></div>`, (m) => {
      $('[data-x=no]', m).onclick = closeModal; $('[data-x=yes]', m).onclick = () => { closeModal(); applyImport(d); };
    });
  }
  function applyImport(d, noCopy) {
    // the spare copy is what Undo puts back: without it, ask once more
    if (!noCopy) {
      try { const cur = localStorage.getItem(KEY); if (cur) localStorage.setItem(KEY + '.bak', cur); } catch (e) {
        modal('<h2>This cannot be undone</h2><p>There is no room on this phone for a spare copy of what is here now. Export a backup first if you might want it back.</p><div class="grid2"><button type="button" class="btn pri" data-x="no">Cancel</button><button type="button" class="btn bad" data-x="yes">Replace anyway</button></div>', (m) => {
          $('[data-x=no]', m).onclick = closeModal; $('[data-x=yes]', m).onclick = () => { closeModal(); applyImport(d, true); };
        });
        return;
      }
    }
    const had = workoutsIn(S).length > 0;
    const keepEarly = S.grandfathered === true; // this phone's own flag stays
    S = Object.assign(defaults(), d);
    if (keepEarly) S.grandfathered = true;
    // the restored data replaces this phone's: the next sync combines it with the cloud copy instead of
    // reading missing sets as deletions
    tryMod('FPAccount', (A) => A.resetSyncBase(), null);
    S.settings = Object.assign(defaults().settings, S.settings || {});
    S.settings.caps = Object.assign(defaults().settings.caps, S.settings.caps || {});
    tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null);
    G = null; exEdit = null;
    save(); applyTheme(); route();
    if (!had || noCopy) { toast('Backup restored ✓'); return; }
    modal(`<h2>Backup restored</h2><p>This phone now has ${workoutsIn(S).length} workout${workoutsIn(S).length === 1 ? '' : 's'}. Not what you expected? Undo puts back what was here before. You can also do it later in Settings.</p><div class="grid2"><button type="button" class="btn" data-x="undo">Undo</button><button type="button" class="btn pri" data-x="ok">Keep it</button></div>`, (m) => {
      $('[data-x=ok]', m).onclick = closeModal;
      $('[data-x=undo]', m).onclick = () => { closeModal(); tryMod('FPAccount', (A) => A.restorePrevious(), false); };
    });
  }

  // ---------------- onboarding ----------------
  // New users get the profile quiz; users from before profiles silently get a matching profile.
  let onboardWaited = false;
  function onboarding() {
    if (S.onboarded) { tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null); return; }
    // Some screens must open for a first-time visitor without the quiz on top: help, prices, sign-in, import,
    // settings and the exercise library (the public pages link to them). Ask again once the person goes to a
    // screen that needs a plan, such as Today or Plan.
    const busyScreen = () => tryMod('FPProfile', (P) => P.opensBeforeSetup(location.hash), false);
    if (busyScreen()) {
      const again = () => { if (busyScreen()) return; window.removeEventListener('hashchange', again); onboarding(); };
      window.addEventListener('hashchange', again);
      return;
    }
    // Signed in on a new phone: fetch the cloud copy first. If this account already finished the
    // quiz on another phone, its profile and plan come over and the quiz is skipped.
    if (!onboardWaited && tryMod('FPAccount', (A) => !!A.user(), false)) {
      onboardWaited = true;
      const wait = Promise.resolve(tryMod('FPAccount', (A) => A.refresh(), null))
        .then(() => tryMod('FPAccount', (A) => (A.serverPro() ? A.syncNow() : null), null));
      Promise.race([wait, new Promise((r) => setTimeout(r, 8000))]).catch(() => { }).then(() => onboarding());
      return;
    }
    const started = tryMod('FPProfile', (P) => P.onboardingQuiz(() => { audio(); route(); }), false);
    if (started === false) legacyWelcome();
  }
  // fallback when the profile module is missing
  function legacyWelcome() {
    const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    modal(`<div class="celebrate">${markSvg(56)}</div><h2 style="text-align:center;margin-bottom:4px">Welcome to FormPilot</h2><p class="mute" style="text-align:center;margin-top:0">Your pocket personal trainer.</p>
      <ul class="small" style="padding-left:18px"><li>Opens on <b>today's workout</b>: warm-up, exercises, cardio, cool-down.</li><li>Every exercise has a <b>demo</b> with joint angles and tempo.</li>
      <li>Built around <b>protecting your lower back and neck</b>, with a gentle ramp-up: 2 sets in weeks 1 and 2.</li><li>Log sets, get rest timers, and watch your progress. <b>Works offline.</b></li></ul>
      <div class="warncard small"><b>Not medical advice.</b> This app is a training guide only. Stop and see a doctor if you have sharp or worrying pain, numbness or tingling.</div>
      <label class="f" for="ob-start">When did (or will) week 1 start?</label><select id="ob-start"><option value="${mondayOf(todayKey())}">This week (${niceDate(mondayOf(todayKey()))})</option><option value="${addDays(mondayOf(todayKey()), 7)}">Next Monday (${niceDate(addDays(mondayOf(todayKey()), 7))})</option><option value="${addDays(mondayOf(todayKey()), -7)}">Last week</option></select>
      ${standalone ? '' : `<div class="infocard small"><b>Install it:</b> in Safari tap <b>Share</b> → <b>Add to Home Screen</b>. It then opens full-screen like a real app and works without signal.</div>`}
      <button class="btn pri block" id="ob-go" style="margin-top:6px">I understand, let's train</button>`, (m) => {
      m.dataset.sticky = '1';
      $('#ob-go', m).onclick = () => { S.startDate = $('#ob-start', m).value; S.onboarded = true; save(); closeModal(); audio(); route(); };
    });
  }

  $('#hurt').onclick = painFlow;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  // date rollover while the app stays open
  let lastDay = todayKey();
  setInterval(() => { if (todayKey() !== lastDay) { lastDay = todayKey(); if (!/^#\/(ex|go)/.test(location.hash)) route(); } }, 60000);
  applyTheme();
  $('#themebtn').onclick = toggleTheme;
  // Modules read FPApp at call time, so it must exist before the first render.
  window.FPApp = {
    S: () => S, save, route: () => route(), modal, closeModal, holdBack, toast, esc, X, todayKey, mountThumbs, audio,
    planDays, isPro, paywall, painFlow, importBackup,
    usesWeight: (e) => { const ex = typeof e === 'string' ? X[e] : e; return !!ex && usesWeight(ex); },
    session: (k) => session(k), week, legacy, capsOn, limits,
    // pure-ish helpers, read by tests (tests/app-prefill.test.mjs)
    prefill: (exId, idx, item) => prefill(exId, idx, item), planSets: (ex, item) => planSets(typeof ex === 'string' ? X[ex] : ex, item),
    startText, bodyLog: { save: () => actions.body(), edit: (d) => editBody(d), rows: () => bodyRows() }, // read by tests (tests/crit-fixes.test.mjs)
    // the guided set screen, read by tests (tests/guided.test.mjs): what is on screen, the steppers, and Done with an effort answer
    guided: {
      state: () => (G ? { exId: G.exId, i: G.i, set: G.setIdx, w: G.wd, r: G.r } : null),
      step: (f, d) => goStep(f, d),
      set: (f, v) => { if (G) { if (f === 'w') G.wd = v; else G.r = v; } },
      done: (e) => goDone(e),
      timer: () => actions.gotimer(),
      finish: () => actions.finish(),
      warmDone: () => actions.gowarm(),
    },
    // today only, read by tests (tests/today-any.test.mjs): the sheet's answers, its workout, and switching
    today: {
      start: () => mixStart(), make: (o) => mixDay(Object.assign(mixStart(), o)), use: (d) => setOwnDay(d), back: () => actions.undoday(), day: (k) => ownDay(k), sheet: () => mixSheet(),
      level: (exId, item) => levelTip(exId, item, todayDay()), useLevel, phases: (exId, mins) => ivPhases(X[exId], mins),
    },
  };
  if (S.onboarded) tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null);
  // Google Play app first (it decides which Pro screens show), then the account, then the AI status
  tryMod('FPPlay', (P) => P.init(), null);
  tryMod('FPAccount', (A) => A.init(), null);
  tryMod('FPAI', (A) => A.refresh(), null);
  // signed in, out or Pro changed: the cached AI status (10 minutes) is out of date
  window.addEventListener('fpaccount:change', () => tryMod('FPAI', (A) => A.refresh(true), null));
  restoreSteps();
  route();
  if (onGuard()) guard = true; // reloaded with a dialog open: its extra history entry is still there
  onboarding();
  restoreRest();
  freeBack();
})();
