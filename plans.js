/* FormPilot plans: the active plan, ready-made plan switching and the custom plan builder.
   Sets window.FPPlans. Loaded after data.js and templates.js, before app.js.
   Touches window.FPApp, window.FPAccount and window.FPProfile only at call time and copes when any is missing. */
(function () {
  'use strict';

  const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const DEFAULT_ID = 'tpl:back_friendly_6';
  const FREE_DAYS = 4;     // free: up to 4 training days in a custom plan
  const FREE_CUSTOM = 1;   // free: 1 custom plan (the plan made in setup comes on top)
  const SETUP_KEY = 'setup'; // the plan made in setup: free at any number of days
  // small line icons, same stroke as the rest of the app
  const svgIc = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const IC = { x: svgIc('M7 7l10 10M17 7 7 17'), check: svgIc('M5 12.5 9.5 17 19 7.5'), plus: svgIc('M12 5.500v13M5.500 12h13'), up: svgIc('m6 15 6-6 6 6'), down: svgIc('m6 9 6 6 6-6') };
  const MAX_ITEMS = 12;    // per training day
  const DRAFT_KEY = 'formpilot.planDraft';
  const REST_NOTE = 'No lifting today. An easy 20 to 30 minute walk and a few minutes of stretching help you recover faster.';

  // exercise groups for the picker filter (explicit for the current library, regex fallback for new ones)
  const MUSCLES = [['all', 'All'], ['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['legs', 'Legs'], ['glutes', 'Glutes'], ['core', 'Core'], ['cardio', 'Cardio'], ['mobility', 'Mobility']];
  const EQUIPS = [['all', 'Any equipment'], ['home', 'Home friendly'], ['dumbbells', 'Dumbbells'], ['bodyweight', 'Bodyweight'], ['bands', 'Bands'], ['pullup_bar', 'Pull-up bar'], ['dip_bars', 'Dip bars'], ['machine', 'Machines'], ['cable', 'Cables']];
  const PLACES = ['gym', 'home', 'outdoors'];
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
  // dumbbell moves that also need a bench are not "home friendly"
  const NEEDS_BENCH = /bench/i;
  const PUSH = { chest_press_machine: 1, db_bench_press: 1, incline_db_press: 1, cable_crossover: 1, push_up: 1, db_shoulder_press: 1, triceps_pushdown: 1, overhead_triceps_ext: 1 };
  const PULL = { lat_pulldown: 1, neutral_pulldown: 1, floor_cable_row: 1, single_arm_row: 1, face_pull: 1, cable_reverse_fly: 1, rear_delt_fly: 1, db_curl: 1, hammer_curl: 1, incline_curl: 1 };

  // ---------------- small helpers ----------------
  const has = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // data.js text still has a few em dashes; user-facing copy must not, so soften them on display
  const undash = (s) => String(s == null ? '' : s).replace(/\s*\u2014\s*/g, ': ');
  const exText = (s) => esc(undash(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toInt = (v) => { const n = Math.round(Number(v)); return isFinite(n) ? n : 0; };
  // eslint-disable-next-line no-control-regex
  const cleanText = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  const APP = () => window.FPApp || null;
  const FPD = () => window.FP || { exercises: {}, days: {}, warmups: {}, cooldowns: {} };
  const EX = () => FPD().exercises || {};
  const TPL = () => (Array.isArray(window.FP_TEMPLATES) ? window.FP_TEMPLATES : []);
  function st() { const a = APP(); try { return a && typeof a.S === 'function' ? a.S() : null; } catch (e) { return null; } }
  function isPro() { try { return !!(window.FPAccount && typeof window.FPAccount.isPro === 'function' && window.FPAccount.isPro()); } catch (e) { return false; } }
  /** Static edition (config.js, no server yet): Pro is coming soon, so no "See Pro" buttons. */
  function staticEdition() { try { const c = window.FP_CONFIG; return !!c && typeof c.staticEdition === 'function' && c.staticEdition() === true; } catch (e) { return false; } }
  function paywall(key) {
    if (window.FPAccount && typeof window.FPAccount.paywall === 'function') { try { window.FPAccount.paywall(key); return; } catch (e) { /* fall through */ } }
    toast('This needs FormPilot Pro.');
  }
  function toast(t) {
    const a = APP();
    if (a && typeof a.toast === 'function') return a.toast(t);
    const el = document.getElementById('toast'); if (!el) return;
    el.textContent = t; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (el.hidden = true), 2600);
  }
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
  function rerouteApp() { const a = APP(); if (a && typeof a.route === 'function') a.route(); }
  // o: { title, body (trusted HTML, caller escapes), ok, cancel, danger, onOk }
  function confirmBox(o) {
    modal(`<h2>${esc(o.title)}</h2>${o.body ? `<p>${o.body}</p>` : ''}<div class="grid2" style="margin-top:12px"><button type="button" class="btn" data-x="no">${esc(o.cancel || 'Cancel')}</button><button type="button" class="btn ${o.danger ? 'bad' : 'pri'}" data-x="yes">${esc(o.ok)}</button></div>`, (m) => {
      const no = m.querySelector('[data-x=no]'), yes = m.querySelector('[data-x=yes]');
      const cancel = () => { closeModal(); if (o.onCancel) o.onCancel(); };
      m.fpBack = cancel; if (no) no.onclick = cancel;
      if (yes) { yes.onclick = () => { closeModal(); if (o.onOk) o.onOk(); }; try { yes.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
    });
  }
  function profile() { try { return window.FPProfile && typeof window.FPProfile.get === 'function' ? window.FPProfile.get() || null : null; } catch (e) { return null; } }
  function backLimit() { try { return !!(window.FPProfile && window.FPProfile.limits && window.FPProfile.limits().back); } catch (e) { return false; } }

  // ---------------- exercise classification (newer moves carry g, s, needs and style themselves) ----------------
  function muscleOf(id) {
    const ex = EX()[id];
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
  function equipOf(id) {
    const ex = EX()[id];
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
  // what this person has away from the gym; a pair of dumbbells when the profile does not say
  function homeKit() {
    const p = profile();
    const away = p && Array.isArray(p.places) && p.places.some((x) => x !== 'gym');
    return { kit: away && Array.isArray(p.kit) ? p.kit : ['dumbbells'], out: !!away && p.places.indexOf('outdoors') >= 0 };
  }
  /** Can be done without a gym, with the kit in the profile. */
  function homeFriendly(id, h) {
    const q = equipOf(id), ex = EX()[id];
    h = h || homeKit();
    if (ex && Array.isArray(ex.needs)) return !ex.needs.length || ex.needs.some((alt) => Array.isArray(alt) && alt.every((k) => h.kit.indexOf(k) >= 0 || (k === 'outdoors' && h.out)));
    if (q === 'bodyweight') return true;
    if (id === 'bike' || id === 'easy_cardio') return h.kit.indexOf('bike') >= 0;
    if (id === 'rowing_machine') return h.kit.indexOf('rower') >= 0;
    return q === 'dumbbells' && !!ex && h.kit.indexOf('dumbbells') >= 0 && (!NEEDS_BENCH.test(ex.equip || '') || h.kit.indexOf('bench') >= 0);
  }
  /** Home without a gym: the exercise picker opens on moves that work there. */
  function trainsAtHome(p) {
    if (!p) return false;
    if (Array.isArray(p.places) && p.places.length) return p.places.indexOf('gym') < 0;
    return p.equipment === 'home' || p.equipment === 'dumbbells';
  }
  const isPush = (id) => { const ex = EX()[id]; return !!PUSH[id] || (!!ex && (ex.g === 'chest' || (ex.g === 'shoulders' && ex.s === 'press') || (ex.g === 'arms' && ex.s === 'triceps'))); };
  const isPull = (id) => { const ex = EX()[id]; return !!PULL[id] || (!!ex && (ex.g === 'back' || (ex.g === 'shoulders' && ex.s === 'rear') || (ex.g === 'arms' && ex.s === 'biceps'))); };
  const repsOf = (it, ex) => (Array.isArray(it.reps) && it.reps.length === 2 ? it.reps : Array.isArray(ex.reps) ? ex.reps : [10, 12]);


  // ---------------- day helpers ----------------
  function restDay(d, note) {
    return { name: 'Rest', focus: d === 0 ? 'Recovery day' : 'Recovery between sessions', rest: true, items: [], cool: d === 0 ? 'sunday' : 'light', note: note || REST_NOTE };
  }
  // away from the gym the home warm-ups are used, when the library has them (same rules in program.js)
  function guessWarm(items, place) {
    const W = FPD().warmups;
    const c = { legs: 0, glutes: 0, back: 0, push: 0, cardio: 0, core: 0, mobility: 0 };
    items.forEach((it) => {
      const g = muscleOf(it.ex);
      if (g === 'chest' || g === 'shoulders' || g === 'arms') c.push++; else if (has(c, g)) c[g]++;
    });
    const upper = c.back + c.push, lower = c.legs + c.glutes, away = place === 'home' || place === 'outdoors';
    // the first big move decides when a day trains both halves: nobody squats after warming up the arms only
    const first = items.map((it) => muscleOf(it.ex)).find((g) => ['core', 'cardio', 'mobility'].indexOf(g) < 0);
    const legsFirst = first === 'legs' || first === 'glutes';
    let kind = 'upper';
    if (lower > 0 && (lower >= upper || legsFirst)) kind = c.glutes > c.legs ? 'glute' : 'lower';
    else if (c.back > c.push) kind = 'pull';
    else if (upper === 0) kind = c.mobility > c.core && !c.cardio && has(W, 'mobility') ? 'mobility' : 'cardio';
    if (!away || kind === 'mobility') return kind;
    const home = lower > 0 && upper > 0 && (legsFirst || Math.min(lower, upper) * 2 >= Math.max(lower, upper)) ? 'home_full' : { glute: 'home_lower', lower: 'home_lower', pull: 'home_pull', cardio: 'home_cardio' }[kind] || 'home_upper';
    return has(W, home) ? home : kind;
  }
  const coolFor = (warm) => ({ lower: 'lower', glute: 'lower', pull: 'pull', cardio: 'cardio', home_lower: 'lower', home_full: 'lower', home_pull: 'pull', home_cardio: 'cardio', short_lower: 'lower', mobility: 'mobility' }[warm] || 'upper');
  function cleanItem(it) {
    const X = EX();
    if (!it || typeof it !== 'object' || typeof it.ex !== 'string' || !has(X, it.ex)) return null;
    const ex = X[it.ex], o = { ex: it.ex };
    if (ex.type === 'cardio') { const m = toInt(it.minutes); if (m > 0) o.minutes = clamp(m, 1, 120); return o; }
    const s = toInt(it.sets); if (s > 0) o.sets = clamp(s, 1, 10);
    if (Array.isArray(it.reps) && it.reps.length === 2) {
      const lo = toInt(it.reps[0]), hi = toInt(it.reps[1]);
      if (lo > 0 && hi >= lo) o.reps = [Math.min(lo, 600), Math.min(hi, 600)];
    }
    // accessory flag (may be skipped on a low-energy day); kept only when strictly true
    if (it.acc === true) o.acc = true;
    return o;
  }
  /** True when any item in a plan's days carries an accessory flag. */
  function hasAccFlags(days) {
    if (!days || typeof days !== 'object') return false;
    return Object.keys(days).some((k) => { const D = days[k]; return !!D && Array.isArray(D.items) && D.items.some((it) => it && it.acc === true); });
  }
  function estimateMinutes(day) {
    const fp = FPD(), X = EX();
    if (!day || day.rest) return 0;
    let m = ((fp.warmups && fp.warmups[day.warm]) || {}).mins || 0;
    m += ((fp.cooldowns && fp.cooldowns[day.cool]) || {}).mins || 0;
    (day.items || []).forEach((it) => {
      const ex = X[it.ex]; if (!ex) return;
      if (ex.type === 'cardio') { m += it.minutes || ex.minutes || 10; return; }
      const sets = it.sets || ex.sets || 3;
      const top = repsOf(it, ex)[1] || 10;
      let work = ex.type === 'time' ? top : ex.amrap ? 40 : top * 4;
      if (ex.type === 'perSide' || (ex.type === 'time' && (ex.sides === true || /side plank/i.test(ex.name || '')))) work *= 2;
      m += (sets * (work + (ex.rest || 75))) / 60 + 1;
    });
    if (day.cardio) m += day.cardio.minutes || 0;
    return Math.max(5, Math.round(m / 5) * 5);
  }
  // turns any stored day into a safe Day in the FP.days shape (unknown exercise ids dropped, empty days become rest)
  function cleanDay(D, d) {
    const fp = FPD(), X = EX();
    if (!D || typeof D !== 'object' || D.rest) return restDay(d, D && typeof D === 'object' ? cleanText(D.note, 300) : '');
    const items = [], seen = {};
    (Array.isArray(D.items) ? D.items : []).forEach((it) => { const c = cleanItem(it); if (c && !seen[c.ex]) { seen[c.ex] = 1; items.push(c); } });
    if (!items.length) return restDay(d);
    const place = PLACES.indexOf(D.place) >= 0 ? D.place : '';
    const warm = has(fp.warmups, D.warm) ? D.warm : guessWarm(items, place);
    const day = { name: cleanText(D.name, 30) || 'Workout', focus: cleanText(D.focus, 40), mins: 0, warm, cool: has(fp.cooldowns, D.cool) ? D.cool : coolFor(warm), finisher: false, items };
    if (place) day.place = place;
    const c = D.cardio;
    if (c && typeof c === 'object' && has(X, c.ex) && X[c.ex].type === 'cardio') {
      day.cardio = { ex: c.ex, minutes: clamp(toInt(c.minutes) || 10, 1, 90), note: cleanText(c.note, 120) };
      if (c.optional) day.cardio.optional = true;
    }
    const note = cleanText(D.note, 300); if (note) day.note = note;
    day.mins = estimateMinutes(day);
    return day;
  }
  const isTraining = (D) => !!D && !D.rest && Array.isArray(D.items) && D.items.length > 0;
  function trainingDays(days) { return days ? WEEK.filter((k) => isTraining(days[k])) : []; }

  // ---------------- state ----------------
  function ensure() {
    const S = st(); if (!S) return null;
    let P = S.plans;
    if (!P || typeof P !== 'object' || Array.isArray(P)) P = S.plans = { active: DEFAULT_ID, custom: {}, _u: 0 };
    if (!P.custom || typeof P.custom !== 'object' || Array.isArray(P.custom)) P.custom = {};
    if (typeof P.active !== 'string' || !P.active) P.active = DEFAULT_ID;
    return P;
  }
  function persist() {
    const P = ensure(), a = APP(); if (!P || !a) return;
    P._u = Date.now();
    if (typeof a.save === 'function') a.save();
  }
  function parseRef(id) {
    id = String(id == null ? '' : id);
    if (id.indexOf('tpl:') === 0) return { kind: 'template', key: id.slice(4) };
    if (id.indexOf('custom:') === 0) return { kind: 'custom', key: id.slice(7) };
    if (TPL().some((t) => t.id === id)) return { kind: 'template', key: id };
    const P = ensure(); if (P && has(P.custom, id)) return { kind: 'custom', key: id };
    return null;
  }
  function resolve(id) {
    const r = parseRef(id); if (!r || !r.key) return null;
    if (r.kind === 'template') {
      const t = TPL().find((x) => x.id === r.key);
      return t && t.days ? { id: 'tpl:' + t.id, key: t.id, kind: 'template', name: t.name, days: t.days, tpl: t } : null;
    }
    const P = ensure(), c = P && has(P.custom, r.key) ? P.custom[r.key] : null;
    if (!c || typeof c !== 'object' || !c.days || typeof c.days !== 'object') return null;
    return { id: 'custom:' + r.key, key: r.key, kind: 'custom', name: cleanText(c.name, 40) || 'My plan', plan: c };
  }
  function customList() {
    const P = ensure(); if (!P) return [];
    return Object.keys(P.custom).map((k) => resolve('custom:' + k)).filter(Boolean)
      .sort((a, b) => (a.plan.createdAt || 0) - (b.plan.createdAt || 0) || (a.key < b.key ? -1 : 1));
  }
  const isSetup = (r) => !!r && r.kind === 'custom' && r.plan.setup === true;
  // plans built by hand (or with Build my program); the one from setup does not use up the free place
  const ownList = () => customList().filter((r) => !isSetup(r));
  function oldestCustomKey() { const l = ownList(); return l.length ? l[0].key : null; }
  function canCreateCustom() { return isPro() || ownList().length < FREE_CUSTOM; }
  // free training days for a plan that is being saved: a setup plan keeps the days it was made with
  function freeDaysFor(key) {
    const P = ensure(), r = P && has(P.custom, key) ? resolve('custom:' + key) : null;
    return isSetup(r) ? Math.max(FREE_DAYS, trainingDays(r.plan.days).length) : FREE_DAYS;
  }
  function firstTemplateChoice(P) { return P && typeof P.firstChoice === 'string' && P.firstChoice.indexOf('tpl:') === 0 && resolve(P.firstChoice) ? P.firstChoice : null; }
  // returns null when a free user may activate r, else the paywall feature key
  function gate(r) {
    if (!r || isPro()) return null;
    const P = ensure();
    if (r.kind === 'template') { const fc = firstTemplateChoice(P); return fc && fc !== r.id ? 'plans' : null; }
    if (isSetup(r)) return null;
    const tdays = trainingDays(r.plan.days).length;
    return tdays > FREE_DAYS || r.key !== oldestCustomKey() ? 'builder' : null;
  }

  let memo = { src: null, u: null, n: -1, v: null };
  function days() {
    const fp = FPD(), P = ensure();
    if (!P) return fp.days;
    const r = resolve(P.active);
    if (!r) return fp.days;
    if (r.kind === 'template') return r.days;
    const n = Object.keys(EX()).length;
    if (memo.src === r.plan.days && memo.u === r.plan._u && memo.n === n) return memo.v;
    const v = {};
    for (let d = 0; d < 7; d++) v[d] = cleanDay(r.plan.days[d], d);
    if (!trainingDays(v).length) return fp.days; // nothing usable: keep the app working on the original plan
    memo = { src: r.plan.days, u: r.plan._u, n, v };
    return v;
  }
  function active() {
    const P = ensure(), r = P && resolve(P.active);
    if (r) return { id: r.id, name: r.name, kind: r.kind };
    const t = TPL()[0];
    return { id: DEFAULT_ID, name: t ? t.name : 'Back-friendly beginner, 6 days', kind: 'template' };
  }
  function isLegacy() { return days() === FPD().days; }
  function activate(id) {
    const P = ensure(); if (!P) return false;
    const r = resolve(id);
    if (!r) { toast('That plan could not be found.'); return false; }
    if (r.id === P.active) return true;
    const g = gate(r);
    if (g) { paywall(g); return false; }
    if (r.kind === 'template' && !firstTemplateChoice(P)) P.firstChoice = r.id;
    P.active = r.id;
    persist();
    return true;
  }
  // { id, name, kind, days } for any plan id, days cleaned for custom plans
  function get(id) {
    const r = resolve(id); if (!r) return null;
    let dys = r.days;
    if (r.kind === 'custom') { dys = {}; for (let d = 0; d < 7; d++) dys[d] = cleanDay(r.plan.days[d], d); }
    return { id: r.id, name: r.name, kind: r.kind, days: dys };
  }
  /** The ready-made plan to go back to: the one picked first, else the one that fits the answers. */
  function fallbackActive(P) {
    const first = firstTemplateChoice(P); if (first) return first;
    try {
      const S = APP().S(), p = S.profile;
      const answered = p && (p._u || (S.onboarded && S.grandfathered === false));
      const id = answered && window.FPProfile && typeof window.FPProfile.recommend === 'function' ? 'tpl:' + window.FPProfile.recommend(p) : '';
      if (id && resolve(id)) return id;
    } catch (e) { /* no answers to go by */ }
    return DEFAULT_ID;
  }
  function remove(id) {
    const P = ensure(), r = resolve(id);
    if (!P || !r || r.kind !== 'custom') return false;
    const wasActive = P.active === r.id;
    delete P.custom[r.key];
    if (wasActive) P.active = fallbackActive(P);
    if (draft && draft.id === r.key) clearDraft();
    persist();
    return true;
  }

  /**
   * Store a plan made by FPProgram.generate() as a custom plan, with the same free limits as the builder.
   * opts.replaceKey replaces that custom plan in place (same key, keeps createdAt). Never activates.
   * opts.setup: made from the person's own answers when there is no setup plan yet. It becomes that plan, so it is
   * free at any number of days and does not take the free place for a plan built by hand.
   * Returns { ok: true, id: 'custom:<key>', key } or { ok: false, reason: 'free_days' | 'free_limit' | 'invalid' }.
   */
  function saveGenerated(result, opts) {
    opts = opts || {};
    const P = ensure();
    if (!P || !result || typeof result !== 'object' || !result.days || typeof result.days !== 'object') return { ok: false, reason: 'invalid' };
    const dys = {};
    for (let d = 0; d < 7; d++) dys[d] = cleanDay(result.days[d], d);
    const tcount = trainingDays(dys).length;
    if (!tcount) return { ok: false, reason: 'invalid' };
    const pro = isPro();
    const asSetup = opts.setup === true && !customList().some(isSetup);
    const rk = !asSetup && typeof opts.replaceKey === 'string' && has(P.custom, opts.replaceKey) ? opts.replaceKey : null;
    const prev = rk ? P.custom[rk] : null;
    const fromSetup = asSetup || (!!prev && prev.setup === true); // rebuilt from new answers: free at any number of days
    if (!pro && !fromSetup && tcount > FREE_DAYS) return { ok: false, reason: 'free_days' };
    if (!rk && !fromSetup && !pro && ownList().length >= FREE_CUSTOM) return { ok: false, reason: 'free_limit' };
    const key = asSetup ? SETUP_KEY : rk || newId();
    const now = Date.now();
    const meta = result.meta && typeof result.meta === 'object' ? result.meta : {};
    P.custom[key] = {
      id: key, name: cleanText(result.name, 40) || 'My program', days: dys,
      createdAt: (prev && prev.createdAt) || now, _u: now,
      gen: { v: 1, at: now, variant: Math.max(0, toInt(meta.variant)) },
    };
    if (fromSetup) P.custom[key].setup = true;
    if (draft && draft.id === key) clearDraft();
    if (!opts.quiet) persist(); // quiet: the first run saves everything itself, without edit times
    return { ok: true, id: 'custom:' + key, key };
  }
  /**
   * Store the plan made in setup (a FPProgram.generate() result) as custom:setup and make it the active plan.
   * Free at any number of days. Like the other first answers it carries no edit time (_u 0), so an account that
   * already has a plan from another phone keeps that one; making it again later stamps a real time.
   * Returns { ok: true, id: 'custom:setup', key: 'setup' } or { ok: false, reason: 'invalid' }.
   */
  function saveSetup(result) {
    const P = ensure();
    if (!P || !result || typeof result !== 'object' || !result.days || typeof result.days !== 'object') return { ok: false, reason: 'invalid' };
    const dys = {};
    for (let d = 0; d < 7; d++) dys[d] = cleanDay(result.days[d], d);
    if (!trainingDays(dys).length) return { ok: false, reason: 'invalid' };
    const now = Date.now(), prev = has(P.custom, SETUP_KEY) ? P.custom[SETUP_KEY] : null;
    const meta = result.meta && typeof result.meta === 'object' ? result.meta : {};
    P.custom[SETUP_KEY] = {
      id: SETUP_KEY, name: cleanText(result.name, 40) || 'My program', days: dys, setup: true,
      createdAt: (prev && prev.createdAt) || now, _u: prev ? now : 0,
      gen: { v: 1, at: now, variant: Math.max(0, toInt(meta.variant)) },
    };
    P.active = 'custom:' + SETUP_KEY;
    if (draft && draft.id === SETUP_KEY) clearDraft();
    const a = APP();
    if (prev) persist();
    else { if (!Number.isFinite(P._u)) P._u = 0; if (a && typeof a.save === 'function') a.save(); }
    return { ok: true, id: 'custom:' + SETUP_KEY, key: SETUP_KEY };
  }

  // ---------------- builder draft ----------------
  let draft = null;      // { key: 'new'|customId, id, name, days: {0..6: Day|null}, stash, sel, base, fresh, restored, err }
  let lastView = null;   // key of the builder last rendered, null after visiting another screen
  const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function toDraftDay(D, touched) {
    const c = cleanDay(D, 1);
    if (c.rest) return null;
    const o = { name: c.name, focus: c.focus, warm: c.warm, cool: c.cool, items: c.items, note: c.note || '', _wt: !!touched };
    if (c.cardio) o.cardio = c.cardio;
    if (c.place) o.place = c.place;
    return o;
  }
  function stripDay(D) {
    const o = { name: D.name, focus: D.focus, warm: D.warm, cool: D.cool, items: D.items.map((it) => Object.assign({}, it)) };
    if (D.cardio) o.cardio = Object.assign({}, D.cardio);
    if (D.note) o.note = D.note;
    if (D.place) o.place = D.place;
    return o;
  }
  function sig(d) { return JSON.stringify({ n: cleanText(d.name, 40), d: WEEK.map((k) => (d.days[k] ? stripDay(d.days[k]) : null)) }); }
  const isDirty = (d) => !!d && sig(d) !== d.base;
  function blankDraft(key, id) { return { key, id, name: '', days: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }, stash: {}, sel: 1, base: '', fresh: true, restored: false, err: '' }; }
  function storeDraft() {
    if (!draft) return;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ key: draft.key, id: draft.id, name: draft.name, days: draft.days, sel: draft.sel, base: draft.base })); } catch (e) { /* private mode or full: memory draft still works */ }
  }
  function clearDraft() { draft = null; try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }
  function readStoredDraft() {
    try {
      const o = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
      if (!o || typeof o !== 'object' || typeof o.key !== 'string' || typeof o.id !== 'string' || !o.days) return null;
      const d = blankDraft(o.key, o.id);
      d.name = cleanText(o.name, 40);
      WEEK.forEach((k) => {
        const D = o.days[k];
        if (!D || typeof D !== 'object') { d.days[k] = null; return; }
        // a training day the user switched on but has not filled yet must survive a reload
        d.days[k] = toDraftDay(D, !!D._wt) || { name: cleanText(D.name, 30) || 'Workout', focus: cleanText(D.focus, 40), warm: has(FPD().warmups, D.warm) ? D.warm : 'upper', cool: has(FPD().cooldowns, D.cool) ? D.cool : 'upper', items: [], note: cleanText(D.note, 300), _wt: !!D._wt };
      });
      d.sel = WEEK.indexOf(o.sel) >= 0 ? o.sel : 1;
      d.base = typeof o.base === 'string' ? o.base : '';
      d.fresh = false;
      return d;
    } catch (e) { return null; }
  }
  function draftFromPlan(key) {
    const P = ensure(), c = P && has(P.custom, key) ? P.custom[key] : null;
    if (!c || !c.days) return null;
    const d = blankDraft(key, key);
    d.name = cleanText(c.name, 40);
    WEEK.forEach((k) => { d.days[k] = toDraftDay(c.days[k], true); });
    const t = WEEK.find((k) => d.days[k]); d.sel = t === undefined ? 1 : t;
    d.base = sig(d);
    return d;
  }
  // returns the draft for key, or null when the plan does not exist
  function loadDraft(key) {
    if (draft && draft.key === key) {
      if (draft.fresh) draft.fresh = false;
      else if (lastView !== key && isDirty(draft)) draft.restored = true;
      return draft;
    }
    const stored = readStoredDraft();
    if (stored && stored.key === key && (key === 'new' || has((ensure() || {}).custom, key))) {
      draft = stored; draft.restored = isDirty(draft); return draft;
    }
    if (key === 'new') { draft = blankDraft('new', newId()); draft.fresh = false; draft.base = sig(draft); storeDraft(); return draft; }
    const d = draftFromPlan(key);
    if (!d) return null;
    draft = d; d.fresh = false; storeDraft();
    return draft;
  }
  function newDay() {
    const n = WEEK.filter((x) => draft && draft.days[x]).length;
    return { name: 'Workout ' + 'ABCDEFG'[clamp(n, 0, 6)], focus: '', warm: 'upper', cool: 'upper', items: [], note: '', _wt: false };
  }
  function startNew() {
    if (!canCreateCustom()) { paywall('builder'); return; }
    draft = blankDraft('new', newId()); draft.base = sig(draft); storeDraft();
    location.hash = '#/plans/new';
  }
  function copyTemplate(tplId) {
    const t = TPL().find((x) => x.id === tplId); if (!t) return;
    const pro = isPro();
    if (!pro && ownList().length >= FREE_CUSTOM) { paywall('builder'); return; }
    const train = trainingDays(t.days);
    if (!pro && train.length > FREE_DAYS) { paywall('builder'); return; }
    draft = blankDraft('new', newId());
    draft.base = sig(draft); // blank base, so the copy counts as unsaved
    draft.name = cleanText(t.name + ' (my copy)', 40);
    WEEK.forEach((k) => { draft.days[k] = isTraining(t.days[k]) ? toDraftDay(t.days[k], true) : null; });
    draft.sel = train.length ? train[0] : 1;
    storeDraft();
    location.hash = '#/plans/new';
  }

  // ---------------- shared bits of markup ----------------
  function weekStrip(dys) {
    const today = new Date().getDay(), on = trainingDays(dys);
    return `<div class="fpp-strip" aria-label="Training days: ${esc(on.map((k) => DAYF[k]).join(', ') || 'none')}">${WEEK.map((k) => `<span class="${on.indexOf(k) >= 0 ? 'on' : ''}${k === today ? ' today' : ''}" aria-hidden="true">${DAYN[k][0]}</span>`).join('')}</div>`;
  }
  function avgMins(dys) {
    const t = trainingDays(dys); if (!t.length) return 0;
    const sum = t.reduce((a, k) => a + (dys[k].mins || estimateMinutes(dys[k])), 0);
    return Math.round(sum / t.length / 5) * 5;
  }
  function daysPreview(dys) {
    const X = EX();
    return trainingDays(dys).map((k) => {
      const D = dys[k];
      return `<div class="fpp-pd"><div class="fpp-pd-h"><b>${DAYN[k]}</b> ${esc(D.name)}<span class="mute"> · about ${D.mins || estimateMinutes(D)} min</span></div><div class="small mute">${D.items.filter((i) => X[i.ex]).map((i) => exText(X[i.ex].name)).join(' · ')}</div></div>`;
    }).join('');
  }
  const LEVEL = { new: 'Beginner', returning: 'Coming back', some: 'Some experience' };
  const EQUIP_LABEL = { gym: 'Gym', dumbbells: 'Dumbbells at home', home: 'Home' };
  /** "Home, dumbbells" or "Gym": where a ready-made plan can be done. */
  function whereOf(t) {
    if (!Array.isArray(t.places) || !t.places.length) return EQUIP_LABEL[t.equipment] || t.equipment;
    const PL = { gym: 'gym', home: 'home', outdoors: 'outdoors' }, KL = { dumbbells: 'dumbbells', bench: 'bench', bands: 'bands', pullup_bar: 'pull-up bar', dip_bars: 'dip bars' };
    const s = t.places.map((x) => PL[x]).filter(Boolean).join(' or ') + (Array.isArray(t.kit) && t.kit.length ? ', ' + t.kit.map((k) => KL[k] || k).join(' and ') : '');
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  }

  // ---------------- PLANS SCREEN ----------------
  function viewPlans() {
    lastView = null;
    const P = ensure();
    if (!P) return `<div class="fpp"><h1>Plans</h1><div class="card">Plans are not available right now. Please reload the app.</div></div>`;
    const pro = isPro(), act = active(), actR = resolve(act.id);
    const actDays = actR ? (actR.kind === 'template' ? actR.days : days()) : FPD().days;
    const fc = firstTemplateChoice(P);
    let rec = null;
    try { const pf = profile(); if (pf && window.FPProfile.recommend) rec = window.FPProfile.recommendTag ? 'tpl:' + window.FPProfile.recommendTag(pf) : null; } catch (e) { rec = null; }

    let h = `<div class="fpp" id="fpp-plans"><div class="top"><a class="back" href="#/plan">Plan</a></div>
      <h1>Plans</h1><div class="mute">Switching keeps your logged workouts.</div>`;

    const d = draft || readStoredDraft();
    if (d && isDirty(d) && (d.key === 'new' || has(P.custom, d.key))) {
      h += `<div class="infocard small fpp-draftnote"><div><b>Unsaved changes</b> to ${esc(cleanText(d.name, 40) || 'a new plan')}.</div>
        <div class="row" style="margin-top:8px"><a class="btn sm pri" href="${d.key === 'new' ? '#/plans/new' : '#/plans/edit/' + encodeURIComponent(d.key)}">Keep editing</a><button type="button" class="btn sm ghost" data-a="draft-discard">Discard</button></div></div>`;
    }

    h += `<div class="card fpp-active"><div class="fpp-kicker">Your plan</div><h2>${esc(act.name)}</h2>
      ${weekStrip(actDays)}<div class="small mute">${trainingDays(actDays).length} training days a week · about ${avgMins(actDays)} min a session${act.kind === 'custom' ? (isSetup(actR) ? ' · made from your answers' : ' · built by you') : ''}</div>
      <div class="row" style="margin-top:4px"><a class="fp-link" href="#/plan">See this week</a>${act.kind === 'custom' && actR ? `<a class="fp-link" href="#/plans/edit/${encodeURIComponent(actR.key)}">Edit</a>` : ''}</div></div>`;

    h += `<h2>Ready-made plans</h2>`;
    TPL().forEach((t) => {
      const id = 'tpl:' + t.id, isAct = act.id === id;
      const locked = !pro && !isAct && fc && fc !== id;
      h += `<div class="card fpp-plan${isAct ? ' is-active' : ''}">
        <div class="row between" style="align-items:flex-start"><h3>${esc(t.name)}</h3>${isAct ? '<span class="chip good">Active</span>' : locked ? '<span class="chip acc">Pro</span>' : ''}</div>
        <div class="small mute fpp-meta">${rec === id ? '<b class="fpp-rec">Recommended</b> · ' : ''}${t.daysPerWeek} days · ${esc(whereOf(t))} · ${esc(LEVEL[t.level] || 'Beginner')}${t.backFriendly ? ' · Back-friendly' : ''}</div>
        <details class="fpp-prev"><summary>See the days</summary><p class="small fpp-blurb">${esc(t.blurb)}</p>${daysPreview(t.days)}</details>
        <div class="fpp-actions">${isAct ? '<button type="button" class="btn sm" disabled>Using this plan</button>' : `<button type="button" class="btn sm" data-a="use" data-id="${esc(id)}">Use this plan</button>`}<button type="button" class="btn sm ghost" data-a="copy" data-id="${esc(t.id)}">Copy and edit</button></div></div>`;
    });

    h += `<h2>My plans</h2>`;
    h += `<a class="card fpp-plan fpg-entry" href="#/program"><div class="row between" style="align-items:center"><div class="grow"><h3 style="margin:0">Build my program</h3><div class="small mute">Made from your answers: goals, places, days, kit and limits.</div></div><span class="chev" aria-hidden="true"></span></div></a>`;
    const mine = customList();
    if (!mine.length) h += `<div class="card small mute fpp-emptycard">You have not built a plan yet. Start from scratch, or tap "Copy and edit" on a ready-made plan to tweak it.</div>`;
    mine.forEach((r) => {
      const isAct = act.id === r.id, dys = r.plan.days, g = !isAct ? gate(r) : null;
      h += `<div class="card fpp-plan${isAct ? ' is-active' : ''}">
        <div class="row between" style="align-items:flex-start"><h3>${esc(r.name)}</h3>${isAct ? '<span class="chip good">Active</span>' : g ? '<span class="chip acc">Pro</span>' : ''}</div>
        <div class="small mute fpp-meta">${trainingDays(dys).length} training days a week</div>
        <div class="fpp-actions">${isAct ? '<button type="button" class="btn sm" disabled>Using this plan</button>' : `<button type="button" class="btn sm" data-a="use" data-id="${esc(r.id)}">Use this plan</button>`}<a class="btn sm" href="#/plans/edit/${encodeURIComponent(r.key)}">Edit</a><button type="button" class="btn sm ghost" data-a="del" data-id="${esc(r.id)}">Delete</button></div></div>`;
    });
    h += `<button type="button" class="btn block fpp-build" data-a="new">+ Build your own plan</button>`;
    if (!pro) h += `<div class="small mute fpp-freenote">Free: the plan made from your answers on any number of days, one ready-made plan, and one plan you build yourself with up to ${FREE_DAYS} training days. ${staticEdition() ? 'Switching plans any time and building more plans are coming soon with Pro.' : '<a href="#/pro">Pro</a> lets you switch any time and build as many plans as you like.'}</div>`;
    h += `</div>`;
    return h;
  }
  function askActivate(id) {
    const r = resolve(id);
    if (!r) { toast('That plan could not be found.'); return; }
    const g = gate(r);
    if (g) { paywall(g); return; }
    confirmBox({
      title: `Switch to ${r.name}?`,
      body: 'Your logged workouts and progress stay. The Today and Plan screens follow the new plan from now on.',
      ok: 'Switch plan',
      onOk: () => { if (activate(r.id)) { toast(`Now using ${r.name}`); rerouteApp(); } },
    });
  }
  function askDelete(id) {
    const r = resolve(id); if (!r || r.kind !== 'custom') return;
    const P = ensure(), wasActive = P && P.active === r.id;
    confirmBox({
      title: `Delete ${r.name}?`,
      body: 'This removes the plan only. Your logged workouts stay.' + (wasActive ? ` You are using this plan now, so you will go back to the ready-made plan <b>${esc((resolve(fallbackActive(P)) || active()).name)}</b>.` : ''),
      ok: 'Delete plan', danger: true,
      onOk: () => {
        if (!remove(r.id)) return;
        toast(wasActive ? `Deleted. Now using ${active().name}` : 'Plan deleted');
        if (/^#\/plans\/edit\//.test(location.hash)) location.hash = '#/plans'; else rerouteApp();
      },
    });
  }
  function mountPlans() {
    const root = document.getElementById('fpp-plans');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
      const a = b.dataset.a, id = b.dataset.id;
      if (a === 'use') askActivate(id);
      else if (a === 'copy') copyTemplate(id);
      else if (a === 'new') startNew();
      else if (a === 'del') askDelete(id);
      else if (a === 'draft-discard') confirmBox({ title: 'Discard unsaved changes?', body: 'Your saved plans stay as they are.', ok: 'Discard', danger: true, onOk: () => { clearDraft(); rerouteApp(); } });
    });
  }

  // ---------------- BUILDER ----------------
  function viewBuilder(id) {
    const key = id === 'new' || id === undefined || id === null || id === '' ? 'new' : String(id);
    const P = ensure();
    if (!P) return `<div class="fpp"><h1>Plan builder</h1><div class="card">Plans are not available right now. Please reload the app.</div></div>`;
    const top = `<div class="top"><a class="back" href="#/plans">Plans</a></div>`;
    if (key === 'new' && !canCreateCustom() && !(draft && draft.key === 'new' && draft.fresh)) {
      lastView = null;
      const mine = ownList()[0];
      const soon = staticEdition();
      return `<div class="fpp" id="fpp-b">${top}<h1>Build your own</h1><div class="card"><p>${soon ? 'Free accounts can have one plan of their own. You can edit it any time. More plans are coming soon with Pro.' : 'Free accounts can have one plan of their own. You can edit it any time, or go Pro to build as many as you like.'}</p>
        <div class="fpp-actions">${mine ? `<a class="btn sm" href="#/plans/edit/${encodeURIComponent(mine.key)}">Edit my plan</a>` : ''}${soon ? '' : '<button type="button" class="btn sm pri" data-a="paywall">See Pro</button>'}</div></div></div>`;
    }
    const d = loadDraft(key);
    if (!d) { lastView = null; return `<div class="fpp" id="fpp-b">${top}<h1>Plan not found</h1><div class="card">This plan may have been deleted on another device. <a href="#/plans">Back to plans</a></div></div>`; }
    lastView = key;
    return `<div class="fpp" id="fpp-b">${builderInner()}</div>`;
  }
  function builderInner() {
    const d = draft, pro = isPro(), fp = FPD();
    const tdays = WEEK.filter((k) => d.days[k]);
    const existing = d.key !== 'new';
    let h = `<div class="top"><a class="back" href="#/plans">Plans</a></div><h1>${existing ? 'Edit plan' : 'New plan'}</h1>`;
    if (d.restored) h += `<div class="infocard small"><div>You have unsaved changes from earlier. Carry on, or start over from the last saved version.</div><button type="button" class="btn sm" style="margin-top:8px" data-a="discard">Start over</button></div>`;
    h += `<label class="f" for="fpp-name">Plan name</label><input type="text" id="fpp-name" data-f="name" maxlength="40" placeholder="My plan" value="${esc(d.name)}" autocomplete="off" enterkeyhint="done">`;
    h += `<div class="section-h"><h2>Training days</h2><span class="chip${!pro && tdays.length >= freeDaysFor(d.id) ? ' warn' : ''}">${tdays.length} a week${!pro ? ` · free up to ${freeDaysFor(d.id)}` : ''}</span></div>`;
    h += `<div class="fpp-week" role="group" aria-label="Training days">${WEEK.map((k) => `<button type="button" class="fpp-wd${d.days[k] ? ' on' : ''}" data-a="toggle" data-d="${k}" aria-pressed="${d.days[k] ? 'true' : 'false'}" aria-label="${DAYF[k]}: ${d.days[k] ? 'training' : 'rest'}"><b>${DAYN[k]}</b><span>${d.days[k] ? 'Train' : 'Rest'}</span></button>`).join('')}</div>`;
    h += `<div class="small mute fpp-hint">Tap a day to switch it between training and rest. Beginners do well with 3 or 4 days and a rest day between hard sessions.</div>`;
    h += weekTips(tdays);
    if (!tdays.length) {
      h += `<div class="card fpp-emptycard small mute">Pick your training days above, then add exercises to each one.</div>`;
    } else {
      if (!d.days[d.sel]) d.sel = tdays[0];
      h += `<div class="fpp-tabs" role="tablist" aria-label="Edit day">${tdays.map((k) => `<button type="button" role="tab" class="fpp-tab${k === d.sel ? ' on' : ''}" aria-selected="${k === d.sel ? 'true' : 'false'}" data-a="sel" data-d="${k}"><b>${DAYN[k]}</b><small>${d.days[k].items.length ? d.days[k].items.length + ' ex' : 'empty'}</small></button>`).join('')}</div>`;
      h += dayEditor(d.sel, fp);
    }
    // the reason a plan was not saved sits in the bar with the button, so it is on screen wherever the page is scrolled
    h += `<div class="fpp-savebar${d.err ? ' has-err' : ''}">${d.err ? `<div class="fpp-saveerr" id="fpp-err" role="alert" tabindex="-1">${esc(d.err)}</div>` : ''}<button type="button" class="btn pri grow" data-a="save">Save plan</button>${isDirty(d) ? '<button type="button" class="btn ghost" data-a="discard">Discard</button>' : ''}${existing ? '<button type="button" class="btn ghost fpp-del" data-a="delete">Delete</button>' : ''}</div>`;
    return h;
  }
  function weekTips(tdays) {
    let push = 0, pull = 0, legs = 0;
    const X = EX();
    tdays.forEach((k) => draft.days[k].items.forEach((it) => {
      const ex = X[it.ex]; if (!ex) return;
      const s = it.sets || ex.sets || 3;
      if (isPush(it.ex)) push += s; if (isPull(it.ex)) pull += s;
      const g = muscleOf(it.ex); if (g === 'legs' || g === 'glutes') legs += s;
    }));
    const tips = [];
    if (push >= 6 && pull < push * 0.7) tips.push('Tip: add a pulling move (a row, pulldown or face pull). Balancing all that pushing helps posture and keeps shoulders happy.');
    if (tdays.length >= 2 && push + pull >= 6 && legs === 0) tips.push('Tip: there are no leg or glute exercises yet. Strong legs and glutes support your back and knees.');
    return tips.map((t) => `<div class="infocard small">${esc(t)}</div>`).join('');
  }
  // value + unit on two lines so the stepper fits two-up on a 320px phone
  function stepper(kind, i, value, unit, what) {
    return `<div class="step fpp-step"><button type="button" data-a="${kind}-" data-i="${i}" aria-label="Less ${what}">−</button><span class="fpp-val" aria-live="polite"><b>${esc(value)}</b><small>${esc(unit)}</small></span><button type="button" data-a="${kind}+" data-i="${i}" aria-label="More ${what}">+</button></div>`;
  }
  function itemRow(it, i, n) {
    const ex = EX()[it.ex]; if (!ex) return '';
    const name = exText(ex.name);
    let ctl;
    if (ex.type === 'cardio') ctl = stepper('min', i, String(it.minutes || ex.minutes || 10), 'minutes', 'minutes');
    else {
      const sets = it.sets || ex.sets || 3, r = repsOf(it, ex);
      ctl = stepper('sets', i, String(sets), sets === 1 ? 'set' : 'sets', 'sets');
      ctl += ex.amrap ? `<div class="fpp-fixed small mute">Reps: as many as you can, stop 2 early</div>`
        : stepper('reps', i, r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`, ex.type === 'time' ? (ex.sides === true ? 'sec each side' : 'seconds') : ex.type === 'perSide' ? 'reps per side' : 'reps', ex.type === 'time' ? 'seconds' : 'reps');
    }
    return `<div class="fpp-item">
      <div class="fpp-item-h"><div class="grow"><div class="nm"><span class="fpp-n">${i + 1}.</span> ${name}</div><div class="small mute">${exText(ex.muscle)}</div>${ex.lumbar ? '<span class="chip back">lower back</span>' : ''}</div>
        <div class="fpp-move"><button type="button" class="fpp-ib" data-a="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${name} up">${IC.up}</button><button type="button" class="fpp-ib" data-a="down" data-i="${i}" ${i === n - 1 ? 'disabled' : ''} aria-label="Move ${name} down">${IC.down}</button><button type="button" class="fpp-ib fpp-rm" data-a="rm" data-i="${i}" aria-label="Remove ${name}">${IC.x}</button></div></div>
      <div class="fpp-item-c">${ctl}</div></div>`;
  }
  function dayEditor(k, fp) {
    const D = draft.days[k], X = EX();
    const opt = (map, cur, skip) => Object.keys(map || {}).filter((w) => w === cur || w !== skip).map((w) => `<option value="${esc(w)}"${w === cur ? ' selected' : ''}>${exText(map[w].name)}</option>`).join('');
    const mins = D.items.length ? estimateMinutes(D) : 0;
    let h = `<div class="card fpp-day" role="tabpanel"><div class="row between"><h3 style="margin:0">${DAYF[k]}</h3>${mins ? `<span class="chip">About ${mins} min</span>` : ''}</div>
      <div class="grid2"><div><label class="f" for="fpp-dn">Day name</label><input type="text" id="fpp-dn" data-f="dname" maxlength="30" placeholder="Workout" value="${esc(D.name)}" autocomplete="off"></div>
      <div><label class="f" for="fpp-df">Focus</label><input type="text" id="fpp-df" data-f="dfocus" maxlength="40" placeholder="Optional" value="${esc(D.focus)}" autocomplete="off"></div></div>
      <div class="grid2 fpp-sel2"><div><label class="f" for="fpp-w">Warm-up</label><select id="fpp-w" data-f="warm">${opt(fp.warmups, D.warm)}</select></div>
      <div><label class="f" for="fpp-c">Cool-down</label><select id="fpp-c" data-f="cool">${opt(fp.cooldowns, D.cool, 'sunday')}</select></div></div>
      <div class="section-h"><h3 style="margin:0">Exercises</h3><span class="small mute">${D.items.length} of ${MAX_ITEMS}</span></div>`;
    if (!D.items.length) h += `<div class="fpp-emptyday small mute">No exercises yet. 4 to 7 exercises make a good beginner session.</div>`;
    h += D.items.map((it, i) => itemRow(it, i, D.items.length)).join('');
    h += `<button type="button" class="btn block fpp-add" data-a="add"${D.items.length >= MAX_ITEMS ? ' disabled' : ''}>+ Add exercise</button>`;
    const lumbar = D.items.filter((it) => X[it.ex] && X[it.ex].lumbar).length;
    if (lumbar > 2) h += `<div class="yellowcard small">${lumbar} exercises on this day load the lower back. Two or fewer per session is safer${backLimit() ? ', especially with your back limitation' : ' for beginners'}.</div>`;
    if (mins > 90) h += `<div class="yellowcard small">This session is about ${mins} minutes. Beginners usually get more from 45 to 75 focused minutes.</div>`;
    const cardioIds = Object.keys(X).filter((id) => X[id].type === 'cardio');
    h += `<label class="fpp-switch"><input type="checkbox" data-f="cardio"${D.cardio ? ' checked' : ''}><span><b>Cardio finish</b><small class="mute">Easy cardio after your exercises</small></span></label>`;
    if (D.cardio) {
      h += `<div class="grid2 fpp-cardio"><div><label class="f" for="fpp-cx">Type</label><select id="fpp-cx" data-f="cex">${cardioIds.map((id) => `<option value="${esc(id)}"${id === D.cardio.ex ? ' selected' : ''}>${exText(X[id].name)}</option>`).join('')}</select></div>
        <div><span class="f" aria-hidden="true">Length</span>${stepper('cmin', 0, String(D.cardio.minutes), 'minutes', 'cardio minutes')}</div></div>`;
    }
    h += `<label class="f" for="fpp-note">Note for this day (optional)</label><textarea id="fpp-note" class="fpp-note" data-f="dnote" maxlength="300" rows="2" placeholder="Anything to remember on this day">${esc(D.note || '')}</textarea></div>`;
    return h;
  }

  function autoWarm(D) { if (!D._wt && D.items.length) { D.warm = guessWarm(D.items, D.place || (trainsAtHome(profile()) ? 'home' : '')); D.cool = coolFor(D.warm); } }
  // the first cardio finish offered: a bike at the gym, else something the person can really do
  function finishCardio() {
    const ids = trainsAtHome(profile()) ? ['brisk_walk', 'bike', 'indoor_march'] : ['bike'], kit = homeKit();
    return ids.find((id) => has(EX(), id) && (id === 'bike' && !trainsAtHome(profile()) ? true : homeFriendly(id, kit))) || (has(EX(), 'bike') ? 'bike' : '');
  }
  function changed(rerender) { if (!draft) return; draft.err = ''; draft.restored = false; storeDraft(); if (rerender) renderBuilder(); }
  function renderBuilder(focusSel) {
    const root = document.getElementById('fpp-b'); if (!root || !draft) return;
    root.innerHTML = builderInner();
    if (focusSel) { const el = root.querySelector(focusSel); if (el && !el.disabled) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  }
  /** Redraw with the message in the save bar, focused, and bring the part to fix into view. */
  function showError(sel) {
    renderBuilder('#fpp-err');
    const root = document.getElementById('fpp-b'), el = root && root.querySelector(sel);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
  }
  function stepItem(D, kind, i, dir) {
    const it = D.items[i]; if (!it) return;
    const ex = EX()[it.ex]; if (!ex) return;
    if (kind === 'sets') {
      const v = clamp((it.sets || ex.sets || 3) + dir, 1, 6);
      if (v === ex.sets) delete it.sets; else it.sets = v;
    } else if (kind === 'reps') {
      const time = ex.type === 'time', step = time ? 5 : 1, min = time ? 5 : 1, max = time ? 180 : 30;
      const r = repsOf(it, ex), lo = r[0] + step * dir, hi = r[1] + step * dir;
      if (lo < min || hi > max) return;
      if (Array.isArray(ex.reps) && ex.reps[0] === lo && ex.reps[1] === hi) delete it.reps; else it.reps = [lo, hi];
    } else if (kind === 'min') {
      const m = it.minutes || ex.minutes || 10;
      const v = dir > 0 ? (m < 10 ? m + 1 : m + 5) : (m <= 10 ? m - 1 : m - 5);
      it.minutes = clamp(v, 1, 60);
    }
  }
  function saveDraft() {
    const d = draft, P = ensure(); if (!d || !P) return;
    d.name = cleanText(d.name, 40);
    const tdays = WEEK.filter((k) => d.days[k]);
    if (!tdays.length) { d.err = 'Pick at least one training day.'; showError('.fpp-week'); return; }
    const empty = tdays.find((k) => !d.days[k].items.length);
    if (empty !== undefined) { d.sel = empty; d.err = `Add at least one exercise to ${DAYF[empty]}, or make it a rest day.`; showError('.fpp-tabs'); return; }
    const pro = isPro(), isNew = !has(P.custom, d.id);
    if (!pro && tdays.length > freeDaysFor(d.id)) { paywall('builder'); return; }
    if (!pro && isNew && ownList().length >= FREE_CUSTOM) { paywall('builder'); return; }
    const prev = isNew ? null : P.custom[d.id];
    const plan = { id: d.id, name: d.name || 'My plan', days: {}, createdAt: (prev && prev.createdAt) || Date.now(), _u: Date.now() };
    for (let k = 0; k < 7; k++) plan.days[k] = d.days[k] ? cleanDay(stripDay(d.days[k]), k) : restDay(k);
    if (prev && prev.setup === true) plan.setup = true;
    P.custom[d.id] = plan;
    persist();
    const ref = 'custom:' + d.id, isAct = P.active === ref;
    clearDraft();
    location.hash = '#/plans';
    if (isAct) { toast('Plan saved'); return; }
    confirmBox({
      title: 'Plan saved',
      body: `Start using <b>${esc(plan.name)}</b> now? Your logged workouts stay either way.`,
      ok: 'Use it now', cancel: 'Not now',
      onOk: () => { if (activate(ref)) { toast(`Now using ${plan.name}`); rerouteApp(); } },
    });
  }
  function discard() {
    if (!draft) return;
    const key = draft.key;
    const go = () => { clearDraft(); if (!loadDraft(key)) { location.hash = '#/plans'; return; } lastView = key; renderBuilder(); window.scrollTo(0, 0); };
    if (isDirty(draft)) confirmBox({ title: 'Discard changes?', body: key === 'new' ? 'This clears the plan you are building.' : 'The plan goes back to how it was when you last saved it.', ok: 'Discard', danger: true, onOk: go });
    else go();
  }

  // ---------------- exercise picker ----------------
  const pick = { q: '', muscle: 'all', equip: 'all', init: false };
  function pickerMatches() {
    const X = EX(), toks = fold(pick.q).split(/\s+/).filter(Boolean), kit = homeKit();
    return Object.keys(X).filter((id) => {
      const ex = X[id];
      if (pick.muscle !== 'all' && muscleOf(id) !== pick.muscle) return false;
      if (pick.equip === 'home' ? !homeFriendly(id, kit) : pick.equip !== 'all' && equipOf(id) !== pick.equip) return false;
      if (!toks.length) return true;
      const hay = fold(`${ex.name} ${ex.muscle} ${ex.equip} ${id.replace(/_/g, ' ')}`);
      return toks.every((t) => hay.indexOf(t) >= 0);
    });
  }
  function initials(name) { return esc(String(name || '').replace(/\(.*?\)/g, '').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')); }
  function pickRow(id, inDay) {
    const ex = EX()[id];
    return `<button type="button" class="fpp-pick${inDay ? ' on' : ''}" data-add="${esc(id)}" aria-pressed="${inDay ? 'true' : 'false'}">
      <div class="thumb" data-thumb="${esc(id)}"><span class="fpp-ini">${initials(ex.name)}</span></div>
      <div class="grow"><div class="nm">${exText(ex.name)}</div><div class="small mute">${exText(ex.muscle)}</div><div class="small mute fpp-eq">${exText(ex.equip)}</div>${ex.lumbar ? '<span class="chip back">lower back</span>' : ''}</div>
      <span class="fpp-pk-st" aria-hidden="true">${inDay ? IC.check : IC.plus}</span></button>`;
  }
  function fillThumbs(root) {
    const a = APP();
    if (a && typeof a.mountThumbs === 'function') { try { a.mountThumbs(root); return; } catch (e) { /* fall back to posters */ } }
    const V = window.FP_VIDEOS || {};
    root.querySelectorAll('[data-thumb]').forEach((el) => { const v = V[el.dataset.thumb]; if (v && v.poster && !el.querySelector('img')) el.innerHTML = `<img src="${esc(v.poster)}" alt="" loading="lazy">`; });
  }
  function openPicker() {
    if (!draft || !draft.days[draft.sel]) return;
    if (!pick.init) {
      pick.init = true;
      const pf = profile();
      if (trainsAtHome(pf)) pick.equip = 'home';
    }
    const k = draft.sel;
    const chips = (list, cur, attr, label) => `<div class="fpp-fchips" role="group" aria-label="${label}">${list.map(([v, l]) => `<button type="button" class="fpp-fc${v === cur ? ' on' : ''}" data-${attr}="${v}" aria-pressed="${v === cur ? 'true' : 'false'}">${esc(l)}</button>`).join('')}</div>`;
    modal(`<div class="fpp-picker"><div class="fpp-pk-head">
        <div class="row between"><h2 style="margin:0">Add to ${DAYF[k]}</h2><button type="button" class="btn sm pri" data-pk="done">Done</button></div>
        <input type="search" class="fpp-search" data-pk="q" placeholder="Search exercises" value="${esc(pick.q)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search exercises">
        ${chips(MUSCLES, pick.muscle, 'm', 'Muscle group')}${chips(EQUIPS, pick.equip, 'q', 'Equipment')}
        <div class="small mute fpp-count" aria-live="polite"></div></div>
      <div class="fpp-pk-list"></div></div>`, (m) => {
      const list = m.querySelector('.fpp-pk-list'), count = m.querySelector('.fpp-count'), search = m.querySelector('[data-pk=q]');
      const D = () => (draft && draft.days[k]) || null;
      const renderList = () => {
        const day = D(); if (!day) { closeModal(); return; }
        const ids = pickerMatches(), inDay = {};
        day.items.forEach((it) => (inDay[it.ex] = 1));
        count.textContent = `${ids.length} ${ids.length === 1 ? 'exercise' : 'exercises'} · ${day.items.length} on ${DAYN[k]}`;
        list.innerHTML = ids.length ? ids.map((id) => pickRow(id, !!inDay[id])).join('')
          : `<div class="fpp-none small mute">No exercises match.<br><button type="button" class="btn sm" data-pk="clear" style="margin-top:8px">Clear filters</button></div>`;
        fillThumbs(list);
      };
      let qt;
      search.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { pick.q = search.value.slice(0, 60); renderList(); }, 120); });
      search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search.blur(); } });
      m.querySelector('.fpp-picker').addEventListener('click', (e) => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.pk === 'done') { closeModal(); return; }
        if (t.dataset.pk === 'clear') { pick.q = ''; pick.muscle = 'all'; pick.equip = 'all'; search.value = ''; syncChips(); renderList(); return; }
        if (t.dataset.m) { pick.muscle = t.dataset.m; syncChips(); renderList(); return; }
        if (t.dataset.q) { pick.equip = t.dataset.q; syncChips(); renderList(); return; }
        if (t.dataset.add) {
          const day = D(); if (!day) return;
          const id = t.dataset.add, at = day.items.findIndex((it) => it.ex === id);
          if (at >= 0) day.items.splice(at, 1);
          else if (day.items.length >= MAX_ITEMS) { toast(`Up to ${MAX_ITEMS} exercises per day`); return; }
          else if (has(EX(), id)) day.items.push({ ex: id });
          autoWarm(day);
          const on = at < 0;
          t.classList.toggle('on', on); t.setAttribute('aria-pressed', on ? 'true' : 'false');
          const s = t.querySelector('.fpp-pk-st'); if (s) s.innerHTML = on ? IC.check : IC.plus;
          count.textContent = count.textContent.replace(/· \d+ on/, `· ${day.items.length} on`);
          changed(true);
        }
      });
      function syncChips() {
        m.querySelectorAll('[data-m]').forEach((b) => { const on = b.dataset.m === pick.muscle; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        m.querySelectorAll('[data-q]').forEach((b) => { const on = b.dataset.q === pick.equip; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      renderList();
      m.querySelectorAll('.fpp-fchips .fpp-fc.on').forEach((b) => { const row = b.parentNode; row.scrollLeft = Math.max(0, b.offsetLeft - row.offsetLeft - 16); });
    });
  }

  function mountBuilder(id) {
    const root = document.getElementById('fpp-b');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';
    if (!draft && root.querySelector('[data-a=save]')) loadDraft(id === 'new' || !id ? 'new' : String(id));
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || !root.contains(b) || b.disabled) return;
      const a = b.dataset.a;
      if (a === 'paywall') { paywall('builder'); return; }
      if (!draft) return;
      const D = draft.days[draft.sel], i = toInt(b.dataset.i);
      if (a === 'toggle') {
        const k = toInt(b.dataset.d);
        if (draft.days[k]) { draft.stash[k] = draft.days[k]; draft.days[k] = null; }
        else {
          if (!isPro() && WEEK.filter((x) => draft.days[x]).length >= freeDaysFor(draft.id)) { paywall('builder'); return; }
          draft.days[k] = draft.stash[k] || newDay(); delete draft.stash[k]; draft.sel = k;
        }
        changed(false); renderBuilder(`[data-a=toggle][data-d="${k}"]`);
      } else if (a === 'sel') { draft.sel = toInt(b.dataset.d); renderBuilder(`[data-a=sel][data-d="${draft.sel}"]`); }
      else if (a === 'add') openPicker();
      else if (a === 'save') saveDraft();
      else if (a === 'discard') discard();
      else if (a === 'delete') askDelete('custom:' + draft.id);
      else if (D && (a === 'up' || a === 'down')) {
        const j = a === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= D.items.length) return;
        const t = D.items[i]; D.items[i] = D.items[j]; D.items[j] = t;
        changed(false); renderBuilder(`[data-a=${a}][data-i="${j}"]`);
      } else if (D && a === 'rm') {
        D.items.splice(i, 1); autoWarm(D);
        changed(false); renderBuilder(`[data-a=rm][data-i="${Math.min(i, D.items.length - 1)}"]`);
      } else if (D && /^(sets|reps|min)[+-]$/.test(a)) {
        stepItem(D, a.slice(0, -1), i, a.slice(-1) === '+' ? 1 : -1);
        changed(false); renderBuilder(`[data-a="${a}"][data-i="${i}"]`);
      } else if (D && D.cardio && (a === 'cmin+' || a === 'cmin-')) {
        D.cardio.minutes = clamp((D.cardio.minutes || 10) + (a === 'cmin+' ? 5 : -5), 5, 60);
        changed(false); renderBuilder(`[data-a="${a}"]`);
      }
    });
    root.addEventListener('input', (e) => {
      const f = e.target.dataset && e.target.dataset.f; if (!f || !draft) return;
      const D = draft.days[draft.sel], v = e.target.value;
      if (f === 'name') draft.name = v.slice(0, 40);
      else if (D && f === 'dname') D.name = v.slice(0, 30);
      else if (D && f === 'dfocus') D.focus = v.slice(0, 40);
      else if (D && f === 'dnote') D.note = v.slice(0, 300);
      else return;
      draft.err = ''; storeDraft();
    });
    root.addEventListener('change', (e) => {
      const f = e.target.dataset && e.target.dataset.f; if (!f || !draft) return;
      const D = draft.days[draft.sel]; if (!D) return;
      const fp = FPD(), v = e.target.value;
      if (f === 'warm' && has(fp.warmups, v)) { D.warm = v; D._wt = true; }
      else if (f === 'cool' && has(fp.cooldowns, v)) { D.cool = v; D._wt = true; }
      else if (f === 'cardio') {
        if (e.target.checked) D.cardio = D._cardio || { ex: finishCardio() || Object.keys(EX()).find((id) => EX()[id].type === 'cardio'), minutes: 10, note: '' };
        else { D._cardio = D.cardio; delete D.cardio; }
        if (D.cardio && !D.cardio.ex) delete D.cardio;
      } else if (f === 'cex' && D.cardio && has(EX(), v)) D.cardio.ex = v;
      else return;
      changed(true);
      const again = document.querySelector(`#fpp-b [data-f="${f}"]`); if (again) { try { again.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
    });
  }

  window.FPPlans = {
    // plan resolution (used by app.js)
    days, active, isLegacy, activate,
    // helpers
    get,
    templates: () => TPL().slice(),
    custom: () => customList().map((r) => (isSetup(r) ? { id: r.id, key: r.key, name: r.name, setup: true } : { id: r.id, key: r.key, name: r.name })),
    remove, canCreateCustom, estimateMinutes, trainingDays, muscleOf, equipOf,
    cleanDay, cleanItem, hasAccFlags, isTraining, restDay, guessWarm, coolFor,
    saveGenerated, saveSetup, homeFriendly,
    // views
    viewPlans, mountPlans, viewBuilder, mountBuilder,
    startNew, copyTemplate,
  };
})();
