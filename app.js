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
  const todayKey = () => keyOf(new Date());
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);
  const mondayOf = (k) => { const d = fromKey(k); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return keyOf(d); };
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
  /** Save state. opts.fromSync: account.js writing merged data (no stamps, no new sync). */
  function save(opts) {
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
  const attended = (s) => s && (s.done || Object.values(s.sets || {}).some((a) => a && a.length) || Object.keys(s.checks || {}).length > 2);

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
    let m = (item && item.minutes) || ex.minutes || 10;
    if (ex.minutesWeeklyAdd) m = Math.min(ex.minutesMax || 99, m + ex.minutesWeeklyAdd * (week() - 1));
    return m;
  }
  const isCardio = (ex) => ex.type === 'cardio';
  const usesWeight = (ex) => ex.start !== null && ex.start !== undefined;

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
  const kgText = (t) => (units() !== 'lb' ? String(t) : String(t).replace(/(\d+(?:\.\d+)?)(\s*[–-]\s*(\d+(?:\.\d+)?))?\s*kg\b/g, (m, a, r, b) => {
    const lb = (x) => Math.round(Number(x) * 2.20462);
    return b ? `${lb(a)}–${lb(b)} lb` : `${lb(a)} lb`;
  }));
  // the "Capped at" note shows the person's real cap, and only when caps apply to them
  function cautionsFor(ex) {
    const cap = capFor(ex);
    return ex.cautions.map((c) => {
      if (!/^Capped at /.test(c.t)) return Object.assign({}, c, { t: kgText(c.t) });
      if (cap === null || cap === undefined) return null;
      return Object.assign({}, c, { t: `Capped at ${capText(cap)} until you raise it in Settings.` });
    }).filter(Boolean);
  }
  function roundTo(w, step) { return Math.round(w / step) * step; }
  function defaultWeight(exId, item) {
    const ex = X[exId];
    if (!usesWeight(ex)) return 0;
    if (item && item.lighter) {
      const mon = history(exId, todayKey()).filter((h) => fromKey(h.date).getDay() === 1).pop();
      if (mon) { const top = Math.max(...mon.sets.map((s) => s.w || 0)); if (top) return roundTo(top * item.lighter, ex.inc || 2.5); }
    }
    let w = ex.start;
    if (ex.week2Start && week() >= 2) w = ex.week2Start;
    return w;
  }
  function prefill(exId, idx, item) {
    const ex = X[exId];
    const prev = history(exId, todayKey()).pop();
    const lastSet = prev && (prev.sets[idx] || prev.sets[prev.sets.length - 1]);
    let w = lastSet ? lastSet.w : defaultWeight(exId, item);
    if (item && item.lighter && !lastSet) w = defaultWeight(exId, item);
    let r = lastSet ? lastSet.r : (ex.amrap ? 10 : repsOf(ex, item)[0] || 10);
    // weekly review: a chosen weight for the next workout of this exercise, or an easier week (10% lighter
    // than the last weight from before it, rounded down to the exercise's step; FPAI.reviewWeight). The
    // safety cap below still wins.
    const adj = usesWeight(ex) ? aiAdj(exId) : null;
    if (adj) w = tryMod('FPAI', (A) => A.reviewWeight(w, ex.inc || 2.5, prev ? prev.date : null, adj), w);
    const cap = capFor(ex); if (cap !== null && cap !== undefined && w > cap) w = cap;
    return { w, r };
  }
  function progression(exId, item) {
    const ex = X[exId]; if (!usesWeight(ex) || ex.amrap || isCardio(ex)) return null;
    const h = history(exId, todayKey()).slice(-2);
    if (h.length < 2) return null;
    const top = repsOf(ex, item)[1];
    const hit = h.every((s) => s.sets.length >= planSetsFor(s.date, ex, item) && s.sets.every((x) => x.r >= top && x.e !== 0));
    if (!hit) return null;
    const lastW = Math.max(...h[1].sets.map((s) => s.w || 0));
    const next = Math.round((lastW + (ex.inc || 1)) * 100) / 100;
    const cap = capFor(ex);
    if (cap !== null && cap !== undefined && next > cap) return { capped: true, cap, lastW };
    return { next, lastW };
  }
  function planSetsFor(dateKey, ex, item) {
    const base = (item && item.sets) || ex.sets || 3;
    if (ex.fixedSets) return base;
    const wk = Math.max(1, Math.floor(daysBetween(S.startDate, dateKey) / 7) + 1);
    return wk <= 2 ? Math.min(2, base) : base;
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
    if (/BRACE/.test(L)) return 'brace';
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
  function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600); }
  function modal(html, onMount) {
    const m = $('#modal'); m.innerHTML = `<div class="box fade-in">${html}</div>`; m.hidden = false;
    m.onclick = (e) => { if (e.target === m && !m.dataset.sticky) closeModal(); };
    if (onMount) onMount(m);
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; delete m.dataset.sticky; }

  // ---------------- timers (rest + stretch) ----------------
  let timer = null;
  function startTimer(secs, title, opts) {
    opts = opts || {};
    stopTimer(true);
    audio(); preloadVoice();
    timer = { end: Date.now() + secs * 1000, total: secs, title, sides: opts.sides ? 2 : 1, side: 1, next: opts.next || '', onDone: opts.onDone };
    const sh = $('#sheet'); sh.hidden = false; document.body.classList.add('sheet-open');
    renderTimer(); timer.iv = setInterval(tickTimer, 250);
  }
  function renderTimer() {
    if (!timer) return;
    const left = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
    const C = 2 * Math.PI * 38, frac = left / timer.total;
    const mm = Math.floor(left / 60), ss = pad(left % 60);
    $('#sheet').innerHTML = `<div class="timer">
      <svg class="ringt" viewBox="0 0 92 92"><circle class="bgc" cx="46" cy="46" r="38"/><circle class="fgc" cx="46" cy="46" r="38" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/><text x="46" y="54">${mm}:${ss}</text></svg>
      <div class="grow"><div class="small mute">${esc(timer.sides > 1 ? `Side ${timer.side} of 2` : 'Timer')}</div><h3 style="margin:2px 0 4px">${esc(timer.title)}</h3>
      ${timer.next ? `<div class="small mute">Next: ${esc(timer.next)}</div>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-t="-15">−15s</button><button class="btn sm" data-t="15">+15s</button><button class="btn sm pri" data-t="skip">Done</button></div></div></div>`;
    $$('#sheet [data-t]').forEach((b) => (b.onclick = () => {
      const v = b.dataset.t;
      if (v === 'skip') return stopTimer();
      timer.end += Number(v) * 1000; timer.total = Math.max(timer.total + Number(v), 5); renderTimer();
    }));
  }
  function tickTimer() {
    if (!timer) return;
    const left = (timer.end - Date.now()) / 1000;
    if (timer.total >= 30 && left <= 10.2 && left > 9 && !timer.t10) { timer.t10 = 1; speak('ten', 'Ten seconds'); }
    if (left <= 3.2 && left > 0 && !timer['b' + Math.ceil(left)]) { timer['b' + Math.ceil(left)] = 1; beep(660, 0.08, 0.15); }
    if (left <= 0) {
      if (timer.side < timer.sides) { timer.side++; timer.end = Date.now() + timer.total * 1000; ['b1', 'b2', 'b3', 't10'].forEach((k) => delete timer[k]); beep(990, 0.25); speak('switch', 'Switch sides'); buzz([80, 60, 80]); renderTimer(); return; }
      beep(990, 0.3); setTimeout(() => beep(1320, 0.35), 180); buzz([120, 80, 120]);
      speak(timer.next ? 'go' : 'time', timer.next ? 'Rest over. ' + timer.next : 'Time');
      const cb = timer.onDone; stopTimer(); if (cb) cb();
      return;
    }
    renderTimer();
  }
  function stopTimer(silent) { if (timer && timer.iv) clearInterval(timer.iv); timer = null; const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; document.body.classList.remove('sheet-open'); void silent; }
  const sidesFrom = (dose) => /side/i.test(dose || '');

  // ---------------- wake lock ----------------
  let wl = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => (wl = null)); } } catch (e) { } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && location.hash.startsWith('#/ex')) keepAwake(); if (document.visibilityState === 'visible' && timer) tickTimer(); });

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
    const tc = $('#themecolor'); if (tc) tc.content = light ? '#ecf0f3' : '#11171a';
    const b = $('#themebtn'); if (b) b.innerHTML = light ? MOON : SUN;
  }
  if (mqLight && mqLight.addEventListener) mqLight.addEventListener('change', applyTheme);
  function toggleTheme() { S.settings.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; save(); applyTheme(); if (location.hash.startsWith('#/settings')) route(); }

  // bottom tab for each route
  const TAB_OF = { plan: 'plan', plans: 'plan', day: 'plan', lib: 'plan', progress: 'progress', settings: 'settings', account: 'settings', pro: 'settings', profile: 'settings', support: 'settings', program: 'plan', coach: 'today' };
  const unavailable = (what) => `<h1>${esc(what)}</h1><div class="card">This part of FormPilot did not load. Check your connection and reload the app.</div>`;
  // a module view; a missing or failing module shows a friendly card instead of a blank screen
  const modView = (n, what, fn) => tryMod(n, fn, null) || unavailable(what);
  const backTo = (href, label) => `<div class="top"><a class="back" href="${href}">‹ ${esc(label)}</a></div>`;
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
    $('#hurt').hidden = !(p === '' || p === 'ex' || p === 'coach') || (!!dayOf(curDow()).rest && p === '');
    // room under the page so the floating pain button never covers the last buttons
    document.body.classList.toggle('hurt-on', !$('#hurt').hidden);
    const app = $('#app');
    let html;
    if (p === 'ex') html = viewExercise(decodeURIComponent(a || ''), b);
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
    app.innerHTML = html;
    window.scrollTo(0, 0);
    mount(p, a, b);
  }
  window.addEventListener('hashchange', () => route());
  // "Back" on a preview goes back in history when there is somewhere to go (no javascript: URL, which the CSP blocks)
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[data-back]') : null;
    if (a && history.length > 1) { e.preventDefault(); history.back(); }
  });
  // sets from the other phone arrived while a workout screen is open: redraw it in place
  window.addEventListener('fpaccount:merged', () => {
    if (!/^#\/(ex|$)|^#?$/.test(location.hash || '#/')) return;
    const ae = document.activeElement, m = document.getElementById('modal');
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    if (m && !m.hidden) return;
    const y = window.scrollY; route(); requestAnimationFrame(() => window.scrollTo(0, y));
  });
  const curDow = () => { const s = peekSession(); return s ? s.dow : new Date().getDay(); };

  // ---------------- TODAY ----------------
  function ringSvg(pct) {
    const C = 2 * Math.PI * 26;
    return `<svg class="ring" viewBox="0 0 64 64"><defs><linearGradient id="rg"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>
      <circle class="bgc" cx="32" cy="32" r="26"/><circle class="fgc" cx="32" cy="32" r="26" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 32 32)"/>
      <text x="32" y="37">${Math.round(pct * 100)}%</text></svg>`;
  }
  // ---------------- personal day (FPPersonal: energy check-in, time of day, targets) ----------------
  const trainSlot = () => tryMod('FPProfile', (P) => (P.get() || {}).trainTime || null, null);
  function energyAdj(s) {
    return tryMod('FPPersonal', (P) => P.adjust({ energy: s.energy, sleep: s.sleep, soreness: s.soreness, week: week(), pain: Array.isArray(s.pain) && s.pain.length > 0, mode: s.mode }), null);
  }
  // One adjusted list for Today, the exercise screen and progress. Without FPPersonal the plan is used as is.
  function adjustItems(items, adj, s, hasFinishCardio) {
    if (!adj || !items.length) return { items, skipped: [], cardioExtra: 0 };
    const hasAcc = !!tryMod('FPPlans', (P) => P.hasAccFlags(planDays()), false);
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
  function todayModel() {
    const k = todayKey(), s = session(k), dow = s.dow, D = dayOf(dow);
    const light = s.mode === 'light';
    const adj = light || D.rest ? null : energyAdj(s);
    const applied = adjustItems(light ? [] : dayItems(dow), adj, s, !!(D.cardio && X[D.cardio.ex]));
    const items = applied.items;
    const baseWarm = light ? null : FP.warmups[D.warm];
    const warm = baseWarm ? tryMod('FPPersonal', (P) => P.warmup(baseWarm, trainSlot()), null) || baseWarm : baseWarm;
    const cool = light ? FP.cooldowns.light : FP.cooldowns[D.cool] || (D.rest ? FP.cooldowns.sunday : null);
    let cardio = light ? { ex: 'bike', minutes: 20, note: 'Very easy, level 2 to 3. Recovery only.' } : D.cardio && X[D.cardio.ex] ? D.cardio : null;
    if (cardio && adj && !light) {
      const c = tryMod('FPPersonal', (P) => P.cardioFor(cardio.minutes, adj, applied), null);
      if (c && c.minutes && c.minutes !== cardio.minutes) cardio = Object.assign({}, cardio, { minutes: c.minutes, minutesMax: undefined, optional: cardio.optional || c.optional });
    }
    return { k, s, dow, D, items, warm, cool, cardio, light, adj, skipped: applied.skipped || [] };
  }
  function progressOf(m) {
    let total = 0, done = 0;
    const c = m.s.checks;
    if (m.warm) m.warm.items.forEach((_, i) => { total++; if (c['w' + i]) done++; });
    m.items.forEach((it) => {
      const ex = X[it.ex];
      if (isCardio(ex)) { total++; if (c['c_' + it.ex] || (m.s.sets[it.ex] || []).length) done++; return; }
      const n = planSets(ex, it); total += n; done += Math.min(n, (m.s.sets[it.ex] || []).length + (m.s.stopped[it.ex] ? n : 0));
    });
    if (m.cardio) { total++; if (c.cardio) done++; }
    if (m.cool) m.cool.items.forEach((_, i) => { total++; if (c['k' + i]) done++; });
    return total ? done / total : 0;
  }
  function checklist(list, prefix, s, title) {
    if (!list) return '';
    const doneN = list.items.filter((_, i) => s.checks[prefix + i]).length;
    return `<div class="section-h"><h2>${esc(title)} <span class="mute small">· ${esc(list.name)}${list.mins ? ` · ${list.mins} min` : ''}</span></h2><span class="chip ${doneN === list.items.length ? 'good' : ''}">${doneN}/${list.items.length}</span></div>
    <div class="card tight">${list.items.map((w, i) => `<div class="check ${s.checks[prefix + i] ? 'done' : ''}">
      <button class="tick ${s.checks[prefix + i] ? 'on' : ''}" data-check="${prefix + i}" aria-label="Tick">✓</button>
      <div class="grow"><div class="nm"><b>${esc(w.name)}</b> <span class="mute">· ${esc(w.dose)}</span></div>${w.tip ? `<div class="tip">${esc(w.tip)}</div>` : ''}</div>
      ${w.secs ? `<button class="btn sm tbtn" data-stretch="${prefix + i}">${w.secs >= 60 ? Math.round(w.secs / 60) + ' min' : w.secs + 's'} ▶</button>` : ''}
    </div>`).join('')}</div>`;
  }
  function exCard(it, s, i) {
    const ex = X[it.ex];
    const logged = (s.sets[it.ex] || []).length;
    let meta, pct;
    if (isCardio(ex)) { const m = cardioMinutes(ex, it); meta = `${m}${ex.minutesMax && !ex.minutesWeeklyAdd && !it.dayMinutes ? '–' + ex.minutesMax : ''} min${it.dayMinutes ? ' · optional today' : ''}`; pct = s.checks['c_' + it.ex] || logged ? 1 : 0; }
    else {
      const n = planSets(ex, it);
      const unit = ex.type === 'time' ? ' s' : ex.type === 'perSide' ? '/side' : '';
      const reps = ex.amrap ? '2 short of max' : repsText(ex, it) + unit;
      const p = usesWeight(ex) ? prefill(it.ex, 0, it) : null;
      meta = `${n} × ${reps}${p && p.w ? ` · ${fmtW(p.w)}${ex.each ? ' each' : ''}` : (p ? ' · bodyweight' : '')}`;
      pct = Math.min(1, logged / n);
    }
    const stopped = s.stopped[it.ex];
    return `<a class="ex ${pct >= 1 || stopped ? 'done' : ''}" href="#/ex/${it.ex}/${i}">
      <div class="thumb" data-thumb="${it.ex}"></div>
      <div class="grow"><div class="nm">${esc(ex.name)}</div><div class="meta">${esc(meta)}</div>
        <div class="row wrap" style="gap:4px;margin-top:5px">${ex.lumbar ? lumbarChip() : ''}${it.added ? '<span class="chip acc">added by you</span>' : ''}${it.swap ? '<span class="chip acc">swapped by you</span>' : ''}${(it.added && it.added.trialUntil) || (it.swap && it.swap.trialUntil) ? '<span class="chip warn">trial</span>' : ''}${it.rotated ? '<span class="chip">rotation</span>' : ''}${it.setsDelta > 0 ? '<span class="chip good">+1 set today</span>' : ''}${!isCardio(ex) && aiAdj(it.ex) ? '<span class="chip acc">from your review</span>' : ''}${stopped ? '<span class="chip back">stopped</span>' : ''}${pct >= 1 ? '<span class="chip good">✓ done</span>' : ''}</div></div>
      <span class="chev">›</span><div class="bar" style="width:${pct * 100}%"></div></a>`;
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
  function viewToday() {
    const m = todayModel(), { s, D, dow } = m;
    const pct = progressOf(m);
    const planned = D.rest ? '' : tryMod('FPPersonal', (P) => P.plannedLabel(), '') || '';
    let h = migrateBanner() + `<div class="hero row between"><div><div class="kicker">${DAYF[new Date().getDay()]}${dow !== new Date().getDay() ? ` · doing ${DAYN[dow]}` : ''} · Week ${week()}${planned ? ` · ${esc(planned)}` : ''}</div>
      <h1>${esc(D.name)}</h1><div class="mute">${esc(subline(D.focus, todayMins(m)))}</div></div>${D.rest ? '' : ringSvg(pct)}</div>`;

    if (D.rest) return h + viewRest(m);

    if (s.mode === 'stopped') {
      h += `<div class="warncard"><h3>⛔ Session stopped</h3><p>You reported lower-back pain, so today's session is over. Rest, avoid bending and lifting, and use gentle movement only if it feels better.</p>
      <p><b>See a doctor or physiotherapist</b> if the pain is sharp, does not ease within a few days, spreads down a leg, or comes with numbness, tingling or weakness. Seek urgent care for loss of bladder or bowel control.</p>
      <button class="btn sm" data-act="unstop">I was wrong, resume the session</button></div>`;
      return h;
    }

    if (s.soreness === null) {
      h += `<div class="card fade-in"><h3>How sore are you today?</h3><div class="small mute" style="margin-bottom:10px">Be honest. This protects you from another week of sore, can't-walk days.</div>
      <div class="sore">${[['😀', 'None'], ['🙂', 'A little'], ['😐', 'Moderate'], ['😣', 'Very sore'], ['🦽', 'Hurts to walk']].map((x, i) => `<button data-sore="${i + 1}"><span>${x[0]}</span>${x[1]}</button>`).join('')}</div></div>`;
    } else if (m.light) {
      h += `<div class="yellowcard"><h3>🛌 Switched to a recovery day</h3><div class="small">Soreness that limits walking means your muscles are still repairing. Today: an easy bike ride and gentle stretching only. Normal training resumes when walking feels normal.</div>
      <button class="btn sm" style="margin-top:8px" data-act="unlight">Undo, train normally</button></div>`;
    } else if (s.soreness === 4) {
      h += `<div class="yellowcard small"><b>Very sore today:</b> go about 20% lighter, skip the finisher, and stop any exercise that makes it worse.</div>`;
    }
    // energy check-in (free): its notes show in one small yellow card below it
    if (!m.light) {
      h += tryMod('FPPersonal', (P) => P.checkinCard(s, { notes: false }), '') || '';
      const notes = m.adj ? tryMod('FPPersonal', (P) => P.notesFor(m.adj, m), null) || m.adj.notes || [] : [];
      if (notes.length && s.energy) h += `<div class="yellowcard small fpe-notes">${notes.map((n) => `<div>${esc(n)}</div>`).join('')}</div>`;
    }
    h += aiTile();

    // rotation + trial prompts (the original plan's own features)
    if (legacy()) h += rotationCards(dow) + trialCards(dow);
    if (D.note && !m.light) h += `<div class="infocard small">${esc(D.note)}</div>`;

    h += checklist(m.warm, 'w', s, 'Warm-up');
    if (m.items.length) {
      // the chip says what today really uses: a low-energy day in weeks 1 and 2 is 1 set
      const setsChip = week() > 2 ? '' : m.adj && m.adj.dropLastSet ? 'Low energy: 1 set today' : 'Weeks 1 and 2: 2 sets';
      h += `<div class="section-h"><h2>Exercises</h2>${setsChip ? `<span class="chip">${esc(setsChip)}</span>` : ''}</div>`;
      h += m.items.map((it, i) => exCard(it, s, i)).join('');
      if (m.skipped.length) h += `<div class="small mute fpe-skipped">Skipped today: ${esc(m.skipped.map((id) => (X[id] ? X[id].name : id)).join(', '))}</div>`;
    }
    if (!m.light && legacy()) h += suggestionBlock(dow);
    if (m.cardio) {
      const ex = X[m.cardio.ex];
      h += `<div class="section-h"><h2>Cardio finish</h2></div><div class="card tight"><div class="check ${s.checks.cardio ? 'done' : ''}">
        <button class="tick ${s.checks.cardio ? 'on' : ''}" data-check="cardio">✓</button>
        <div class="grow"><div class="nm"><b>${esc(ex.name)}</b> <span class="mute">· ${m.cardio.minutes}${m.cardio.minutesMax ? '–' + m.cardio.minutesMax : ''} min${m.cardio.optional ? ' · optional' : ''}</span></div><div class="tip">${esc(m.cardio.note || '')}</div></div>
        <button class="btn sm tbtn" data-cardio="${m.cardio.minutes}">${m.cardio.minutes}m ▶</button></div></div>`;
    }
    if (!m.light && legacy() && FP.finisherDays.includes(dow) && s.soreness !== 4 && !(m.adj && m.adj.skipFinisher) && X[FP.finisher]) {
      const fw = X[FP.finisher];
      h += `<div class="section-h"><h2>Optional finisher</h2></div>
      <a class="ex" href="#/ex/${FP.finisher}/f"><div class="thumb" data-thumb="${FP.finisher}"></div><div class="grow"><div class="nm">${esc(fw.name)}</div><div class="meta">3 rounds · 30–40 s · ${fmtW(prefill(FP.finisher, 0).w)} each hand</div><div class="row" style="gap:4px;margin-top:5px"><span class="chip">optional · 2–3× a week</span>${(s.sets[FP.finisher] || []).length ? '<span class="chip good">✓ logged</span>' : ''}</div></div><span class="chev">›</span></a>`;
    }
    h += checklist(m.cool, 'k', s, 'Cool-down');
    h += tryMod('FPPersonal', (P) => P.lateTip(), '') || '';
    h += dailyHabits();
    h += aiReview('today');
    h += tryMod('FPPersonal', (P) => P.targetsCard('today'), '') || '';
    h += `<div style="margin-top:18px">${s.done ? `<div class="infocard"><b>✓ Workout finished.</b> <span class="mute">Nice work. Recovery starts now.</span></div>` : `<button class="btn pri block" data-act="finish">Finish workout</button>`}</div>`;
    h += `<p class="small mute" style="margin-top:16px">Not medical advice. Stop and see a doctor if you have worrying pain.</p>`;
    return h;
  }
  // the next training day after today in the active plan
  function nextTraining(fromDow) {
    const days = planDays();
    for (let i = 1; i <= 7; i++) { const d = (fromDow + i) % 7; if (days[d] && !days[d].rest) return { d, D: days[d], inDays: i }; }
    return null;
  }
  function viewRest(m) {
    const nx = nextTraining(new Date().getDay());
    return `<div class="card"><div class="celebrate">🌙</div><p>${esc(m.D.note || 'Rest day. An easy walk and a few minutes of stretching help you recover.')}</p></div>
      ${aiTile()}
      ${checklist(m.cool, 'k', m.s, 'Optional stretch')}
      ${dailyHabits()}
      ${aiReview('today')}
      ${tryMod('FPPersonal', (P) => P.targetsCard('today'), '') || ''}
      ${nx ? `<div class="section-h"><h2>${nx.inDays === 1 ? 'Tomorrow' : 'Next workout'}</h2></div><a class="daytile" href="#/day/${nx.d}"><div class="d">${DAYN[nx.d]}</div><div class="grow"><b>${esc(nx.D.name)}</b><div class="small mute">${esc(nx.D.focus)}</div></div><span class="chev">›</span></a>
      <button class="btn block" style="margin-top:10px" data-act="pickday">Missed a day? Do a different workout today</button>` : ''}`;
  }
  const lumbarChip = () => '<span class="chip back">⚠ lower back</span>';
  // AI coach entry points (FPAI): empty when the module is missing or AI is not configured on the server
  const aiTile = () => tryMod('FPAI', (A) => A.coachTile(), '') || '';
  const aiReview = (placement) => tryMod('FPAI', (A) => A.reviewCard(placement), '') || '';
  function dailyHabits() {
    const d = S.daily[todayKey()] || {};
    return `<div class="section-h"><h2>Daily basics</h2></div><div class="row wrap" style="gap:8px">${FP.daily.map((x) => `<button class="btn sm ${d[x.id] ? 'pri' : ''}" data-daily="${x.id}">${d[x.id] ? '✓ ' : ''}${esc(x.name)}</button>`).join('')}</div>`;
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
    return rotationDue(dow).map((r) => `<div class="infocard fade-in"><div class="small mute" style="font-weight:700;letter-spacing:.06em">🔄 TIME FOR A CHANGE · every ${esc(S.settings.rotWeeks)} weeks</div>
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
    return `<details class="sugcard"><summary class="row between"><div><b>💡 Suggested for today</b> <span class="small mute">· ${list.length} optional idea${list.length > 1 ? 's' : ''}</span>${pro ? '' : ' <span class="chip acc">Pro</span>'}</div><span class="chev">▾</span></summary>
      <div class="small mute" style="margin:8px 0">${esc(FP.suggestNote)}</div>
      ${list.map((sg) => `<a class="ex" href="#/sug/${dow}/${sg.idx}"${pro ? '' : ' data-pw="swaps"'}><div class="thumb" data-thumb="${sg.ex}"></div><div class="grow"><div class="nm">${esc(X[sg.ex].name)}</div><div class="meta">${sg.mode === 'swap' ? 'Swap for ' + esc(X[sg.replaces].name) : 'Add after ' + esc(X[sg.after] ? X[sg.after].name : 'main lifts')}</div><div class="row wrap" style="gap:4px;margin-top:4px">${X[sg.ex].ifAvailable ? '<span class="chip warn">if available</span>' : ''}${X[sg.ex].lumbar ? '<span class="chip back">⚠ lower back</span>' : ''}</div></div><span class="chev">›</span></a>`).join('')}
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
  function stageHtml(ex) {
    const views = [];
    if (ex.altAnims) Object.keys(ex.altAnims).forEach((k) => views.push(['alt:' + k, k]));
    else { if (ex.anim.side) views.push(['side', 'Side']); if (ex.anim.front) views.push(['front', 'Front']); }
    const vid = VIDS[Object.keys(X).find((k) => X[k] === ex)];
    if (vid) { views.unshift(['video', 'Video']); views.forEach((v) => { if (v[0] === 'side' || v[0] === 'front') v[1] += ' angles'; }); }
    return `<div class="stage${vid ? ' hasvid' : ''}"><div class="svgw" id="stage"></div>
      <div class="ctrls"><div class="seg" id="views">${views.length > 1 ? views.map((v, i) => `<button data-view="${v[0]}" class="${i === 0 ? 'on' : ''}">${v[1]}</button>`).join('') : `<button class="on">${views[0][1]} view</button>`}</div>
      <div class="seg"><button data-ctl="play" aria-label="Pause or play">❚❚</button><button data-ctl="speed" aria-label="Speed">1×</button><button data-ctl="coach" class="${coachOn() ? 'on' : ''}" aria-label="Voice coach">🔊 Coach</button></div></div>
      <div class="tempo"><div class="lab"><div><div class="small mute" id="tsum">Tempo</div><div class="big" id="tlabel">&nbsp;</div></div><div class="cnt" id="tcount"></div></div><div class="tbar" id="tbar"></div></div></div>
      <div class="legend"><span class="chip"><i style="background:var(--hot)"></i> feel it here</span><span class="chip"><i style="background:var(--good)"></i> neutral spine / target angle</span><span class="chip"><i style="background:var(--warn)"></i> live joint angle</span><span class="chip"><i style="background:#60a5fa"></i> path / reference</span><span class="chip"><i style="background:var(--mute);opacity:.4"></i> ghost = end position</span></div>`;
  }
  function detailHtml(ex) {
    return `<div class="card det">
      <h3>📐 Setup & angles</h3><ul>${ex.setup.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>🎬 Movement & tempo</h3><ul>${ex.move.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3>🔥 You should feel it in</h3><p style="margin:4px 0">${esc(ex.feel)}</p>
      <h3>⚠️ Cautions</h3><ul class="caut">${cautionsFor(ex).map((c) => `<li class="${c.back ? 'back' : ''}">${esc(c.t)}</li>`).join('')}</ul>
      <a class="btn sm" style="margin-top:10px" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.demo || ex.name + ' proper form')}">▶ Watch a real demo video</a>
    </div>`;
  }
  function viewExercise(exId, idx) {
    const ex = X[exId];
    if (!ex) return `<p>Exercise not found. <a href="#/">Back</a></p>`;
    const preview = idx === 'v';
    const item = findItem(exId, idx);
    const s = session();
    exCtx = { exId, item, idx };
    const backLumbar = ex.cautions.filter((c) => c.back);
    let h = `<div class="top"><a class="back" href="${preview ? '#/lib' : '#/'}"${preview ? ' data-back="1"' : ''}>‹ ${preview ? 'Back' : 'Today'}</a></div>
      <h1 style="font-size:24px">${esc(ex.name)}</h1><div class="mute small" style="margin-bottom:8px">${esc(ex.muscle)} · ${esc(ex.equip)}</div>`;
    // full alert when the profile protects the lower back, a chip otherwise (the cautions below always list it)
    if (ex.lumbar && !preview) {
      h += limits().back
        ? `<div class="warncard"><h3>⚠ Lower-back alert: read before your first set</h3><ul>${backLumbar.map((c) => `<li>${esc(c.t)}</li>`).join('')}</ul><div class="small mute" style="margin-top:6px">Stop the moment your lower back rounds, arches or tightens. Use the “Something hurts” button if anything feels wrong.</div></div>`
        : `<div class="row wrap" style="gap:6px;margin:0 0 10px">${lumbarChip()}<span class="small mute">Loads the lower back. See the cautions below.</span></div>`;
    }
    h += stageHtml(ex);
    if (!preview) h += logHtml(exId, item, s);
    h += detailHtml(ex);
    const ch = chainOf(exId);
    if (ch) h += `<div class="card small"><b>🔄 Rotation family:</b> ${ch.ids.map((i) => (i === exId ? `<b>${esc(X[i].name)}</b>` : `<a href="#/ex/${i}/v">${esc(X[i].name)}</a>`)).join(' → ')}<div class="mute">The app suggests a swap every ${esc(S.settings.rotWeeks)} weeks for variety and joint health.</div></div>`;
    const hist = visHistory(exId).slice(-4).reverse();
    h += aiTile();
    if (hist.length) h += `<div class="card"><h3>History</h3><table><tr><th>Date</th><th>Sets${usesWeight(ex) ? ` (${units()} × reps)` : ''}</th></tr>${hist.map((x) => `<tr><td>${niceDate(x.date)}</td><td>${x.sets.map((st) => (isCardio(ex) ? `${esc(st.r)} min` : `${st.w ? esc(fmtW(st.w, { unit: false })) + '×' : ''}${esc(st.r)}`)).join(', ')}</td></tr>`).join('')}</table><a class="small" href="#/progress/${exId}">See chart ›</a></div>`;
    return h;
  }
  function logHtml(exId, item, s) {
    const ex = X[exId];
    if (s.mode === 'stopped') return `<div class="warncard"><b>Session stopped</b> after lower-back pain. No more sets today.</div>`;
    if (s.stopped[exId]) return `<div class="warncard"><h3>⛔ Exercise stopped</h3><div class="small">${esc(s.stopped[exId])}</div><button class="btn sm" style="margin-top:8px" data-act="unstopEx">Resume this exercise</button></div>`;
    const logged = s.sets[exId] || [];
    if (isCardio(ex)) {
      const mins = cardioMinutes(ex, item);
      const l = logged[0];
      return `<div class="card"><div class="row between"><h3 style="margin:0">Today: ${mins}${ex.minutesMax && !ex.minutesWeeklyAdd ? '–' + ex.minutesMax : ''} min</h3>${ex.minutesWeeklyAdd ? `<span class="chip">+${ex.minutesWeeklyAdd} min/week, max ${ex.minutesMax}</span>` : ''}</div>
        <div class="row" style="margin-top:10px"><button class="btn pri grow" data-cardio="${mins}">Start ${mins}-min timer</button></div>
        <div class="setrow ${l ? 'logged' : ''}" data-i="0" style="grid-template-columns:1fr 52px"><div class="step"><button data-d="-1">−</button><input inputmode="decimal" data-f="r" value="${esc(l ? l.r : mins)}"><small>min</small><button data-d="1">+</button></div><button class="go" data-log="0">${l ? '✓' : '✓'}</button></div>
        ${l ? '<div class="small mute">Logged. Nice and easy does it.</div>' : ''}</div>`;
    }
    const n = planSets(ex, item);
    const prog = progression(exId, item);
    const cap = capFor(ex);
    const unit = ex.type === 'time' ? 'sec' : ex.type === 'perSide' ? 'reps/side' : 'reps';
    const target = ex.amrap ? '2 reps short of max' : `${repsText(ex, item)} ${unit}`;
    const w = usesWeight(ex);
    let h = `<div class="card"><div class="row between wrap"><h3 style="margin:0">${n} ${n === 1 ? 'set' : 'sets'} × ${esc(target)}</h3><span class="chip">${week() <= 2 && !ex.fixedSets ? 'Week ' + week() + ': 2 sets' : 'Rest ' + esc(ex.rest || S.settings.rest) + ' s'}</span></div>`;
    if (ex.startNote && !history(exId).length) h += `<div class="small mute" style="margin-top:4px">Starting weight: ${esc(kgText(ex.startNote))}</div>`;
    if (item && item.lighter) h += `<div class="small mute" style="margin-top:4px">About 10% lighter than Monday, slow and controlled.</div>`;
    const adj = aiAdj(exId);
    if (adj) {
      const what = adj.deload ? 'An easier week: one set less and about 10% lighter.'
        : typeof adj.kg === 'number' && w ? `Use ${fmtW(cap !== null && cap !== undefined && adj.kg > cap ? cap : adj.kg)} today${adj.setsDelta ? ', with one set less' : ''}.` : adj.setsDelta ? 'One set less this week. Push the other sets.' : '';
      if (what) h += `<div class="infocard small" style="margin:8px 0 0"><b>From your weekly review:</b> ${esc(what)}</div>`;
    }
    if (prog && prog.next) {
      h += isPro()
        ? `<div class="infocard small" style="margin:8px 0 0">📈 <b>Ready to progress:</b> you hit the top of the range on every set two sessions in a row. Try <b>${esc(fmtW(prog.next))}</b> (smallest jump). Same rules: 2 reps in reserve.</div>`
        : `<button class="btn sm ghost fp-teaser" style="margin-top:8px" data-pw="progression">📈 You may be ready to add weight <span class="chip acc">Pro</span></button>`;
    }
    if (prog && prog.capped) h += `<div class="yellowcard small" style="margin:8px 0 0">You're at your safety cap of <b>${esc(fmtW(prog.cap))}</b>. Stay here until you raise the cap yourself in Settings.</div>`;
    if (cap !== null && cap !== undefined) h += `<div class="small mute" style="margin-top:4px">🔒 Safety cap: ${esc(capText(cap))} (change in Settings)</div>`;
    h += `<div class="hdr" style="margin-top:10px"><span>Set</span><span>${w ? units() + (ex.each ? ' each' : '') : ''}</span><span>${unit}</span><span></span></div><div class="sets">`;
    for (let i = 0; i < n; i++) {
      const l = logged[i];
      const p = l || prefill(exId, i, item);
      const eff = l ? FP.effort.find((e) => e.v === l.e) : null;
      h += `<div class="setrow ${l ? 'logged' : ''}" data-i="${i}" data-t="${l && typeof l.t === 'number' ? l.t : ''}"><div class="n">${i + 1}</div>
        ${w ? `<div class="step"><button data-d="-1" data-f2="w" aria-label="Less weight">−</button><input inputmode="decimal" data-f="w" aria-label="Weight in ${units()}" value="${esc(fromKg(p.w) || 0)}"><button data-d="1" data-f2="w" aria-label="More weight">+</button></div>` : `<div class="mute small" style="text-align:center">bodyweight</div>`}
        <div class="step"><button data-d="-1" data-f2="r" aria-label="Fewer reps">−</button><input inputmode="numeric" data-f="r" aria-label="${ex.type === 'time' ? 'Seconds' : 'Reps'}, set ${i + 1}" value="${esc(p.r)}">${ex.type === 'time' ? `<button data-stopwatch="${i}" title="timer" aria-label="Start the hold timer">⏱</button>` : `<button data-d="1" data-f2="r" aria-label="More reps">+</button>`}</div>
        <div><button class="go" data-log="${i}">${l ? '✓' : '✓'}</button>${eff ? `<span class="eff">${esc(eff.label)}</span>` : ''}</div></div>`;
    }
    h += `</div>`;
    if (logged.length > n) h += `<div class="small mute">+${logged.length - n} extra set(s) logged.</div>`;
    if (logged.some((x) => x.e === 0)) h += `<div class="warncard small" style="margin-top:8px"><b>Failure reported.</b> Next time drop the weight or stop 2 reps earlier. Training to failure leads to the kind of soreness that stops you training.</div>`;
    h += `<div class="small mute" style="margin-top:8px">Stop every set with ~2 reps still in the tank. After each set you'll rate the effort and the rest timer starts.</div></div>`;
    return h;
  }
  function viewSuggestion(dow, idx) {
    const sg = (FP.suggestions[dow] || [])[idx];
    if (!sg) return `<p>Suggestion not found. <a href="#/">Back</a></p>`;
    const ex = X[sg.ex];
    const unit = ex.type === 'time' ? 's' : ex.type === 'perSide' ? '/side' : '';
    return `<div class="top"><a class="back" href="#/">‹ Today</a></div>
      <div class="kicker" style="color:var(--acc);font-weight:700;font-size:12px;letter-spacing:.1em">OPTIONAL SUGGESTION · ${DAYF[dow].toUpperCase()}</div>
      <h1 style="font-size:24px">${esc(ex.name)}</h1><div class="mute small">${esc(ex.muscle)} · ${esc(ex.equip)}</div>
      <div class="infocard"><b>Why it's suggested:</b> ${esc(sg.why)}
        <div class="small" style="margin-top:6px"><b>${sg.mode === 'swap' ? 'Swap' : 'Add'}:</b> ${sg.mode === 'swap' ? `replaces ${esc(X[sg.replaces].name)}` : `added after ${esc(X[sg.after].name)}, before the cardio finish`} · <b>${sg.sets || ex.sets} × ${repsText(ex)}${unit}</b>${usesWeight(ex) && ex.start ? ` · start ${esc(ex.startNote ? kgText(ex.startNote) : fmtW(ex.start))}` : ''}</div></div>
      ${stageHtml(ex)}${detailHtml(ex)}
      <div class="small mute" style="margin:8px 0">${esc(FP.suggestNote)}</div>
      ${isPro() ? '' : '<div class="infocard small">Swaps and suggestions are part of FormPilot Pro. You can still watch the demo and read the form guide.</div>'}
      <div class="grid2"><button class="btn pri" data-sug="accept" data-dow="${dow}" data-idx="${idx}">${sg.mode === 'swap' ? 'Swap' : 'Add to this day'}</button><button class="btn" data-sug="trial" data-dow="${dow}" data-idx="${idx}">Trial for 2 weeks</button></div>
      <button class="btn ghost block" style="margin-top:8px" data-sug="no" data-dow="${dow}" data-idx="${idx}">Not now</button>`;
  }

  // ---------------- PLAN ----------------
  function viewPlan() {
    const t = new Date().getDay(), days = planDays(), leg = legacy();
    const act = tryMod('FPPlans', (P) => P.active(), null);
    const nTrain = [0, 1, 2, 3, 4, 5, 6].filter((d) => days[d] && !days[d].rest).length;
    let h = `<h1>Your plan</h1><div class="mute">${act ? esc(act.name) + ' · ' : ''}${leg ? '6-day split · every muscle twice a week' : `${nTrain} training days a week`} · Week ${week()}</div>`;
    if (mod('FPPlans')) h += `<a class="btn sm" style="margin:10px 0 2px" href="#/plans">Change plan or build your own</a>`;
    [1, 2, 3, 4, 5, 6, 0].forEach((d) => {
      const D = days[d] || FP.days[d], items = dayItems(d);
      h += `<a class="daytile ${d === t ? 'today' : ''}" href="#/day/${d}"><div class="d">${DAYN[d]}</div><div class="grow"><b>${esc(D.name)}</b>${D.focus ? ` <span class="small mute">· ${esc(D.focus)}</span>` : ''}<div class="small mute">${D.rest ? 'Rest, walk, stretch' : items.map((i) => esc(X[i.ex].name)).join(' · ')}</div></div><span class="chev">›</span></a>`;
    });
    h += `<a class="btn block" style="margin-top:12px" href="#/lib">📚 Exercise library (${Object.keys(X).length} animated demos)</a>`;
    const caps = S.settings.caps;
    h += `<div class="card small"><h3>Rules for every day</h3><ul style="padding-left:18px;margin:0">
      <li>Weeks 1 and 2: only 2 sets per exercise. Week 3 onward: the full sets.</li><li>Stop every set with 2 reps in the tank. Never train to failure.</li>
      <li>Add the smallest jump only after hitting the top rep range on every set, 2 sessions in a row.</li>${capsOn() ? `<li>Leg caps: press ${esc(capText(caps.leg_press))} · extension ${esc(capText(caps.leg_extension))} · curl ${esc(capText(caps.leg_curl))}.</li>` : ''}
      <li>No deadlifts or heavy barbell work until someone has checked your form in person.</li><li>Muscle burn is fine. Sharp joint pain, numbness or tingling: stop that exercise.</li>
      <li>Rest 60 to 90 s. Tempo about 2 s up, 1 s squeeze, 3 s down. Breathe out on effort.</li><li>Daily: 3 L water, 8 to 10k steps, 7 to 8 h sleep.</li></ul></div>`;
    return h + adSlot('plan');
  }
  function viewDayPreview(d) {
    const D = planDays()[d]; if (!D) return `${backTo('#/plan', 'Plan')}<p>That day was not found.</p>`;
    const items = dayItems(d), s = peekSession();
    let h = `<div class="top"><a class="back" href="#/plan">‹ Plan</a></div><div class="kicker" style="color:var(--acc);font-weight:700;font-size:12px;letter-spacing:.1em">${DAYF[d].toUpperCase()}</div><h1>${esc(D.name)}</h1><div class="mute">${esc(subline(D.focus, D.mins))}</div>`;
    if (D.note) h += `<div class="infocard small">${esc(D.note)}</div>`;
    if (D.warm && FP.warmups[D.warm]) h += `<h2>${esc(FP.warmups[D.warm].name)}</h2><div class="card tight small">${FP.warmups[D.warm].items.map((w) => `<div class="check"><div class="grow"><b>${esc(w.name)}</b> · ${esc(w.dose)}</div></div>`).join('')}</div>`;
    if (items.length) h += `<h2>Exercises</h2>` + items.map((it) => `<a class="ex" href="#/ex/${it.ex}/v"><div class="thumb" data-thumb="${it.ex}"></div><div class="grow"><div class="nm">${esc(X[it.ex].name)}</div><div class="meta">${esc(X[it.ex].muscle)}</div>${X[it.ex].lumbar ? lumbarChip() : ''}</div><span class="chev">›</span></a>`).join('');
    if (D.cardio && X[D.cardio.ex]) h += `<h2>Cardio finish</h2><div class="card small">${esc(X[D.cardio.ex].name)} · ${D.cardio.minutes}${D.cardio.minutesMax ? '–' + D.cardio.minutesMax : ''} min. ${esc(D.cardio.note || '')}</div>`;
    if (D.cool && FP.cooldowns[D.cool]) h += `<h2>${esc(FP.cooldowns[D.cool].name)}</h2><div class="card tight small">${FP.cooldowns[D.cool].items.map((w) => `<div class="check"><div class="grow"><b>${esc(w.name)}</b> · ${esc(w.dose)}</div></div>`).join('')}</div>`;
    if (!D.rest && (!s || s.dow !== d)) h += `<button class="btn pri block" style="margin-top:14px" data-doday="${d}">Do this workout today instead</button>`;
    return h;
  }
  function viewLibrary() {
    return `<div class="top"><a class="back" href="#/plan">‹ Plan</a></div><h1>Exercise library</h1><div class="mute">Tap any exercise for the animated demo and full form guide.</div>` +
      Object.entries(X).map(([id, ex]) => `<a class="ex" href="#/ex/${id}/v"><div class="thumb" data-thumb="${id}"></div><div class="grow"><div class="nm">${esc(ex.name)}</div><div class="meta">${esc(ex.muscle)}</div>${ex.lumbar ? lumbarChip() : ''}</div><span class="chev">›</span></a>`).join('') + adSlot('library');
  }

  // ---------------- PROGRESS ----------------
  function lineChart(pts, opts) {
    opts = opts || {};
    const W = 320, H = opts.h || 150, P = { l: 30, r: 10, t: 12, b: 22 };
    if (!pts.length) return `<div class="mute small">No data yet.</div>`;
    const ys = pts.map((p) => p.y).concat(opts.y2 ? pts.map((p) => p.y2 || 0) : []);
    let lo = Math.min(...ys), hi = Math.max(...ys); if (lo === hi) { lo -= 1; hi += 1; }
    const pad2 = (hi - lo) * 0.15; lo -= pad2; hi += pad2;
    const X2 = (i) => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (pts.length - 1));
    const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X2(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    const path2 = opts.y2 ? pts.map((p, i) => `${i ? 'L' : 'M'}${X2(i).toFixed(1)},${Y(p.y2).toFixed(1)}`).join('') : '';
    const ticks = [lo + pad2, (lo + hi) / 2, hi - pad2];
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${ticks.map((t) => `<line class="ax" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="2" y="${Y(t) + 3}">${Math.round(t * 10) / 10}</text>`).join('')}
      ${path2 ? `<path class="ln2" d="${path2}"/>` : ''}<path class="ln" d="${path}"/>${pts.map((p, i) => `<circle class="dot" cx="${X2(i)}" cy="${Y(p.y)}" r="3"/>`).join('')}
      <text x="${P.l}" y="${H - 6}">${esc(pts[0].x)}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${esc(pts[pts.length - 1].x)}</text></svg></div>`;
  }
  function barChart(pts) {
    const W = 320, H = 140, P = { l: 6, r: 6, t: 14, b: 22 };
    const hi = Math.max(1, ...pts.map((p) => p.y));
    const bw = (W - P.l - P.r) / pts.length;
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${pts.map((p, i) => { const h = (p.y / hi) * (H - P.t - P.b); return `<rect class="bar" x="${P.l + i * bw + 4}" y="${H - P.b - h}" width="${bw - 8}" height="${Math.max(h, 1)}" rx="4" opacity="${i === pts.length - 1 ? 1 : 0.55}"/><text x="${P.l + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>${p.y ? `<text x="${P.l + i * bw + bw / 2}" y="${H - P.b - h - 3}" text-anchor="middle">${p.y >= 1000 ? (p.y / 1000).toFixed(1) + 'k' : Math.round(p.y)}</text>` : ''}`; }).join('')}</svg></div>`;
  }
  // rest days of the active plan never break the streak; training on one still counts
  function streak() {
    const days = planDays();
    let k = todayKey(), n = 0;
    if (!attended(peekSession(k))) k = addDays(k, -1);
    for (let i = 0; i < 400; i++) {
      const D = days[fromKey(k).getDay()];
      if (attended(S.sessions[k])) n++;
      else if (!(D && D.rest)) break;
      k = addDays(k, -1);
      if (k < S.created && k < S.startDate) break;
    }
    return n;
  }
  function volumeOf(s) { let v = 0; Object.entries(s.sets || {}).forEach(([id, arr]) => { if (X[id] && !isCardio(X[id])) arr.forEach((x) => (v += (x.w || 0) * (x.r || 0) * (X[id].each ? 2 : 1))); }); return v; }
  function viewProgress(sel) {
    const pro = isPro(), from = histFrom(), days = planDays();
    const keys = Object.keys(S.sessions).sort();
    const att = keys.filter((k) => attended(S.sessions[k]));
    const mon = mondayOf(todayKey());
    const thisWeek = att.filter((k) => k >= mon).length;
    const perWeek = [0, 1, 2, 3, 4, 5, 6].filter((d) => days[d] && !days[d].rest).length || 6;
    const nWeeks = pro ? 8 : 4;
    const weeks = []; for (let i = nWeeks - 1; i >= 0; i--) { const ws = addDays(mon, -7 * i); const we = addDays(ws, 7); let v = 0; keys.filter((k) => k >= ws && k < we).forEach((k) => (v += volumeOf(S.sessions[k]))); weeks.push({ x: i ? '-' + i + 'w' : 'now', y: wv(v) }); }
    const heatWeeks = pro ? 12 : 4;
    let heat = ''; const start = addDays(mon, -7 * (heatWeeks - 1));
    for (let i = 0; i < heatWeeks * 7; i++) { const k = addDays(start, i); const s = S.sessions[k]; const D = days[fromKey(k).getDay()]; const cls = k > todayKey() ? '' : attended(s) ? (s.done ? 'l2' : 'l1') : D && D.rest ? 'rest' : ''; heat += `<i class="${cls}" title="${k}"></i>`; }
    // heat is column-major starting Monday: rows Mon..Sun
    const exIds = Object.keys(X).filter((id) => visHistory(id).length);
    sel = sel && X[sel] && exIds.includes(sel) ? sel : exIds[0];
    let exChart = '<div class="mute small">Log a few sets and your charts appear here.</div>';
    if (sel) {
      const ex = X[sel], hist = visHistory(sel);
      if (isCardio(ex)) exChart = lineChart(hist.map((hh) => ({ x: hh.date.slice(5), y: hh.sets.reduce((a, b) => a + (b.r || 0), 0) })));
      else {
        exChart = `<div class="small mute">${usesWeight(ex) ? `Top weight (${units()}), solid · ` : ''}Best reps, dashed</div>` +
          lineChart(hist.map((hh) => ({ x: hh.date.slice(5), y: usesWeight(ex) ? fromKg(Math.max(...hh.sets.map((x) => x.w || 0))) || 0 : Math.max(...hh.sets.map((x) => x.r || 0)), y2: Math.max(...hh.sets.map((x) => x.r || 0)) })), { y2: usesWeight(ex) });
        exChart += `<table style="margin-top:8px"><tr><th>Date</th><th>Sets</th><th>Volume (${units()})</th></tr>${hist.slice(-6).reverse().map((hh) => `<tr><td>${niceDate(hh.date)}</td><td>${hh.sets.map((x) => esc((x.w ? fmtW(x.w, { unit: false }) + '×' : '') + x.r) + (x.e === 0 ? '⚠' : '')).join(', ')}</td><td>${Math.round(wv(hh.sets.reduce((a, x) => a + (x.w || 0) * (x.r || 0), 0)))}</td></tr>`).join('')}</table>`;
      }
    }
    const older = !pro && keys.some((k) => k < from && attended(S.sessions[k]));
    let h = `<h1>Progress</h1><div class="mute">Week ${week()} of your plan</div>${aiReview('progress')}
      <div class="tiles" style="margin-top:12px"><div class="tile"><b>🔥 ${streak()}</b><span>training-day streak (rest days don't break it)</span></div><div class="tile"><b>${thisWeek}/${perWeek}</b><span>workouts this week</span></div>
      <div class="tile"><b>${att.length}</b><span>total workouts</span></div><div class="tile"><b>${Math.round(weeks[weeks.length - 1].y).toLocaleString()}</b><span>${units()} lifted this week</span></div></div>
      <h2>Attendance · last ${heatWeeks} weeks</h2><div class="card"><div class="heat">${heat}</div><div class="small mute" style="margin-top:6px">Rows: Mon to Sun. Bright = finished, dim = partly done, dashed = rest day.</div></div>
      <h2>Weekly volume (${units()} × reps)</h2><div class="card">${barChart(weeks)}</div>
      <h2>Exercise history</h2><div class="card"><select id="exsel" aria-label="Exercise">${exIds.length ? exIds.map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(X[id].name)}</option>`).join('') : '<option>No exercises logged yet</option>'}</select><div style="margin-top:10px">${exChart}</div></div>`;
    const soon = staticEdition();
    if (older) h += `<div class="infocard small"><b>Showing your last 4 weeks.</b> Your older workouts are still saved on this phone. ${soon ? 'Full history with charts is coming soon with Pro.</div>' : 'Pro shows your full history with charts.<div style="margin-top:8px"><button class="btn sm" data-pw="history">See full history</button></div></div>'}`;
    h += `<h2>Body</h2>`;
    if (!pro) {
      h += `<div class="card"><div class="row between"><div class="grow"><b>Body measurements</b><div class="small mute">Track bodyweight, waist, chest and arm over time.${S.body.length ? ' Your saved entries are kept on this phone.' : ''}${soon ? ' Coming soon with Pro.' : ''}</div></div><span class="chip acc">Pro</span></div>
        ${soon ? '' : '<button class="btn block" style="margin-top:10px" data-pw="body">See what Pro adds</button>'}</div>`;
    } else {
      const body = S.body.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
      const u = units();
      h += `<div class="card"><div class="grid2"><div><label class="f" for="bw">Bodyweight (${u})</label><input type="number" inputmode="decimal" id="bw" step="0.1"></div><div><label class="f" for="bwaist">Waist (cm)</label><input type="number" inputmode="decimal" id="bwaist" step="0.5"></div>
      <div><label class="f" for="bchest">Chest (cm)</label><input type="number" inputmode="decimal" id="bchest" step="0.5"></div><div><label class="f" for="barm">Arm (cm)</label><input type="number" inputmode="decimal" id="barm" step="0.5"></div></div>
      <button class="btn pri block" style="margin-top:10px" data-act="body">Save today's measurements</button>
      ${body.length ? `<div style="margin-top:12px" class="small mute">Bodyweight</div>${lineChart(body.filter((b) => b.weight).map((b) => ({ x: b.date.slice(5), y: fromKg(b.weight) || 0 })))}
      ${body.some((b) => b.waist) ? `<div class="small mute">Waist</div>${lineChart(body.filter((b) => b.waist).map((b) => ({ x: b.date.slice(5), y: b.waist })))}` : ''}
      <table><tr><th>Date</th><th>${u}</th><th>Waist</th><th>Chest</th><th>Arm</th></tr>${body.slice(-8).reverse().map((b) => `<tr><td>${niceDate(b.date)}</td><td>${b.weight ? esc(fmtW(b.weight, { unit: false })) : ''}</td><td>${esc(b.waist || '')}</td><td>${esc(b.chest || '')}</td><td>${esc(b.arm || '')}</td></tr>`).join('')}</table>` : ''}</div>`;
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
        : `<div class="grid2" style="margin-top:10px"><a class="btn pri" href="#/pro">Go Pro</a><a class="btn" href="#/account">${u ? 'Account' : 'Sign in'}</a></div><div class="small mute" style="margin-top:8px">Pro adds the full voice coach, every plan, full history and cloud backup. Safety features are always free.</div>`}</div>`;
  }
  function viewSettings() {
    const st = S.settings, u = units();
    const act = tryMod('FPPlans', (P) => P.active(), null);
    const sync = tryMod('FPAccount', (A) => A.syncStatus(), null);
    const synced = !!(sync && sync.enabled);
    const lastSync = synced && sync.syncedAt ? ` Last backup: ${new Date(sync.syncedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : '';
    return `${migrateBanner()}<h1>Settings</h1>
      ${accountCard()}
      ${mod('FPProfile') ? `<a class="daytile" href="#/profile"><div class="d" aria-hidden="true">👤</div><div class="grow"><b>Profile</b><div class="small mute">Units, experience, goals and limitations</div></div><span class="chev">›</span></a>` : ''}
      ${mod('FPPlans') ? `<a class="daytile" href="#/plans"><div class="d" aria-hidden="true">🗓</div><div class="grow"><b>Plans</b><div class="small mute">${act ? 'Now: ' + esc(act.name) : 'Ready-made plans and your own'}</div></div><span class="chev">›</span></a>` : ''}
      ${aiTile()}
      <a class="daytile" href="#/support"><div class="d" aria-hidden="true">💬</div><div class="grow"><b>Help and support</b><div class="small mute">Common questions, or send us a message</div></div><span class="chev">›</span></a>
      ${adminState.is ? `<a class="daytile" href="admin"><div class="d" aria-hidden="true">🛠</div><div class="grow"><b>Admin</b><div class="small mute">Users, free Pro and the support inbox</div></div><span class="chev">›</span></a>` : ''}
      <div class="card"><h3>Program</h3><label class="f" for="sdate">Week 1 started on (Monday)</label><input type="date" id="sdate" value="${esc(S.startDate)}">
      <div class="small mute" style="margin-top:6px">You're in week ${week()}. Weeks 1 and 2 use 2 sets per exercise.</div>
      <label class="f">Default rest between sets</label><div class="seg" id="restseg">${[60, 75, 90].map((v) => `<button data-rest="${v}" class="${st.rest === v ? 'on' : ''}">${v}s</button>`).join('')}</div>
      ${legacy() ? `<label class="f">Suggest exercise rotation every</label><div class="seg">${[4, 5, 6].map((v) => `<button data-rotw="${v}" class="${st.rotWeeks === v ? 'on' : ''}">${v} weeks</button>`).join('')}</div>` : ''}
      <label class="f">Appearance</label><div class="seg">${[['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button data-theme-pref="${v}" class="${(st.theme || 'system') === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="f">Voice cues (rest timer${isPro() ? ' and tempo coach' : ''})</label><div class="seg">${[['1', 'On'], ['0', 'Off']].map(([v, l]) => `<button data-voice="${v}" class="${(st.voice ? '1' : '0') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="card"><h3>🔒 Leg weight caps</h3><div class="small mute">${capsOn() ? "Safety limits for your legs. The app won't suggest going above these until you raise them here yourself." : 'Off, because your profile has no lower-back or knee limits. Turn one on in your <a href="#/profile">profile</a> to use these caps.'}</div>
      ${Object.entries(FP.caps).map(([k, c]) => `<label class="f" for="cap-${k}">${esc(c.label)}: max ${u}</label><input type="number" inputmode="decimal" step="${u === 'lb' ? 5 : 2.5}" id="cap-${k}" data-cap="${k}" value="${esc(fromKg(st.caps[k]) || 0)}">`).join('')}</div>
      <div class="card"><h3>Your data</h3><div class="small mute">${synced ? `Saved on this phone and backed up to your account automatically.${lastSync}` : 'Everything is stored only on this phone. Export a backup now and then so nothing is lost.'}</div>
      <div class="grid2" style="margin-top:10px"><button class="btn" data-act="export">⬇ Export backup</button><label class="btn" style="cursor:pointer">⬆ Import<input type="file" accept="application/json,.json" id="imp" hidden></label></div>
      ${tryMod('FPAccount', (A) => A.hasPreviousData(), false) ? '<button class="btn sm block" style="margin-top:8px" data-act="restorePrev">Go back to the data from before the last import</button>' : ''}
      ${staticEdition() ? '' : `<label class="f" for="movecode">Moving from the old FormPilot address? Paste your move code</label>
      <div class="row" style="gap:6px"><input type="text" id="movecode" class="grow" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="128" placeholder="Move code"><button class="btn sm" data-act="movecode">Bring over</button></div>`}
      <button class="btn ghost block fp-danger" style="margin-top:8px" data-act="reset">Erase all data on this phone</button></div>
      <div class="card"><h3>📲 Install on iPhone</h3><ol class="small" style="padding-left:18px;margin:6px 0"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (square with an arrow).</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open FormPilot from your home screen. It works offline at the gym.</li></ol></div>
      <div class="card small mute"><h3 style="color:var(--text)">Disclaimer</h3>FormPilot is a training guide, not medical advice. It does not diagnose or treat anything. Stop and see a doctor or physiotherapist if you have sharp, worrying or lasting pain, or numbness or tingling.</div>
      <p class="small mute" style="text-align:center">FormPilot by MetaSys · <a href="#/support">Help</a> · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></p>`;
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
  function painFlow() {
    const exId = location.hash.startsWith('#/ex/') ? decodeURIComponent(location.hash.split('/')[2]) : null;
    modal(`<h2>🩹 Something hurts</h2><div class="small mute" style="margin-bottom:10px">${exId ? 'During: <b>' + esc(X[exId].name) + '</b>' : 'Tell me where and what it feels like.'}</div>
      <h3>Where?</h3><div class="grid2" id="pwhere">${[['back', 'Lower back'], ['joint', 'A joint (knee, shoulder, elbow, wrist, hip)'], ['neck', 'Neck'], ['muscle', 'In the muscle I’m training']].map(([v, l]) => `<button class="opt" data-w="${v}"><b>${l}</b></button>`).join('')}</div>
      <h3 style="margin-top:12px">What does it feel like?</h3><div class="grid2" id="pwhat">${[['sharp', 'Sharp / stabbing'], ['numb', 'Numbness or tingling'], ['dull', 'Dull ache or tight'], ['burn', 'Muscle burn']].map(([v, l]) => `<button class="opt" data-k="${v}"><b>${l}</b></button>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="btn ghost grow" data-x="cancel">Cancel</button><button class="btn pri grow" data-x="go" disabled>Get advice</button></div>`, (m) => {
      let where = null, what = null;
      const upd = () => { $$('[data-w]', m).forEach((b) => b.classList.toggle('badopt', b.dataset.w === where)); $$('[data-k]', m).forEach((b) => b.classList.toggle('badopt', b.dataset.k === what)); $('[data-x=go]', m).disabled = !(where && what); };
      $$('[data-w]', m).forEach((b) => (b.onclick = () => { where = b.dataset.w; upd(); }));
      $$('[data-k]', m).forEach((b) => (b.onclick = () => { what = b.dataset.k; upd(); }));
      $('[data-x=cancel]', m).onclick = closeModal;
      $('[data-x=go]', m).onclick = () => painResult(where, what, exId);
    });
  }
  function painResult(where, what, exId) {
    const s = session();
    s.pain.push({ t: Date.now(), where, what, ex: exId });
    const doctor = `<p><b>Recommendation: see a doctor or physiotherapist</b> if it's sharp, doesn't settle within a few days, or you have numbness, tingling or weakness. Get urgent help for numbness around the groin or any loss of bladder/bowel control.</p>`;
    let html;
    if (where === 'back' && what !== 'burn') {
      s.mode = 'stopped'; s.stopAt = Date.now(); logEvent('stop_session', { where, what, ex: exId });
      html = `<h2>⛔ Stop the whole session</h2><p>Lower-back pain means we end today's workout now. Don't push through it. That's how a small strain becomes a long one.</p><ul><li>Walk gently if it feels OK; avoid bending and lifting today.</li><li>Lie on your back with knees bent if that eases it.</li></ul>${doctor}`;
      buzz([200, 100, 200]); speak('pain');
    } else if (what === 'sharp' || what === 'numb' || (where === 'joint' && what !== 'burn') || where === 'neck' && what !== 'burn') {
      if (exId) { s.stopExAt = Object.assign({}, s.stopExAt, { [exId]: Date.now() }); } if (exId) s.stopped[exId] = `Stopped: ${what === 'numb' ? 'numbness/tingling' : what + ' pain'} in ${where === 'joint' ? 'a joint' : where}. Skip it for today.`;
      logEvent('stop_exercise', { where, what, ex: exId });
      buzz([200, 100, 200]); speak('pain');
      html = `<h2>✋ Stop this exercise</h2><p>${what === 'numb' ? 'Numbness or tingling can mean a nerve is irritated.' : 'Sharp or joint pain is a signal to stop, not a challenge.'} ${exId ? `<b>${esc(X[exId].name)}</b> is done for today.` : 'Stop what you were doing.'} You can carry on with other exercises only if they are completely pain-free.</p>${doctor}`;
    } else {
      html = `<h2>👍 That sounds like normal training</h2><p>A muscle burn or mild ache in the muscle you're working is expected. Keep going carefully:</p><ul><li>Drop the weight about 10–20%.</li><li>Keep 2–3 reps in reserve.</li><li>If it turns sharp, spreads, or you feel numbness, press this button again.</li></ul>`;
    }
    save();
    modal(html + `<button class="btn pri block" style="margin-top:10px" id="pok">OK</button>`, (m) => { m.dataset.sticky = '1'; $('#pok', m).onclick = () => { closeModal(); route(); }; });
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
      if (vd && vd.poster) { el.innerHTML = `<img src="${vd.poster}" alt="" loading="lazy">`; return; }
      const an = ex.altAnims ? Object.values(ex.altAnims)[0] : ex.anim; const v = an && (an.side || an.front);
      if (!v || !window.FPAnim) return;
      el.innerHTML = '';
      try { anims.push(new FPAnim.Animator(el, v, { tempo: ex.tempo, mini: true })); } catch (e) { /* a broken drawing must not break the screen */ }
    });
  }
  function mountStage(exId) {
    const ex = X[exId]; const el = $('#stage'); if (!el) return;
    let cur = null, speed = 1;
    const pick = (key) => { if (key.startsWith('alt:')) { const an = ex.altAnims[key.slice(4)]; return an.side || an.front; } return ex.anim[key]; };
    const start = (key) => {
      if (cur) cur.destroy();
      $('.stage').classList.toggle('isvid', key === 'video'); $('.legend') && ($('.legend').hidden = key === 'video');
      cur = key === 'video' ? new VideoDemo(el, VIDS[exId]) : new FPAnim.Animator(el, pick(key), { tempo: ex.tempo }); cur.setSpeed(speed); anims.push(cur);
      if (key === 'video') {
        const mine = cur;
        cur.onFail = () => {
          if (cur !== mine) return;
          const drawn = ex.anim && (ex.anim.side ? 'side' : ex.anim.front ? 'front' : null);
          if (!drawn) return;
          toast(navigator.onLine === false ? 'The video needs signal the first time. Showing the drawing.' : 'The video did not load. Showing the drawing.');
          $$('#views button').forEach((x) => x.classList.toggle('on', x.dataset.view === drawn));
          start(drawn);
        };
      }
      const bar = $('#tbar'), lab = $('#tlabel'), cnt = $('#tcount');
      $('#tsum').textContent = cur.tl.cycle ? 'Steady rhythm' : 'Tempo · ' + cur.tl.steps.filter((x) => x.kind !== 'rest' && x.label).map((x) => `${x.label.toLowerCase()} ${x.d} s`).join(' · ');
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
      if (b.dataset.ctl === 'play') b.textContent = cur.toggle() ? '❚❚' : '▶';
      if (b.dataset.ctl === 'speed') { speed = speed === 1 ? 0.5 : 1; cur.setSpeed(speed); b.textContent = speed + '×'; }
      // the full tempo coach is Pro; the rest-timer voice stays free
      if (b.dataset.ctl === 'coach') { if (!isPro()) { paywall('coach'); return; } S.settings.coach = !S.settings.coach; save(); b.classList.toggle('on', S.settings.coach); audio(); preloadVoice(); if (S.settings.coach) { speak('coachon', 'Tempo coach on'); toast('Tempo coach on. Beeps and voice follow the demo.'); } }
    }));
  }
  function mountLog(exId, item) {
    const ex = X[exId];
    $$('.setrow').forEach((row) => {
      const i = Number(row.dataset.i);
      $$('[data-d]', row).forEach((b) => (b.onclick = () => {
        const f = b.dataset.f2 || 'r', inp = $(`[data-f=${f}]`, row);
        const stepv = f === 'w' ? wStep(ex) : 1;
        let v = Math.max(0, Math.round((Number(String(inp.value || 0).replace(',', '.')) + Number(b.dataset.d) * stepv) * 100) / 100);
        const cap = capFor(ex);
        if (f === 'w' && cap !== null && cap !== undefined && (toKg(v) || 0) > cap + 1e-6) { v = fromKg(cap) || 0; toast(`Safety cap: ${capText(cap)}. Raise it in Settings when ready.`); }
        inp.value = v;
      }));
      const sw = $('[data-stopwatch]', row);
      if (sw) sw.onclick = () => {
        const tgt = repsOf(ex, item)[1] || 30;
        startTimer(tgt, `${ex.name} · hold`, { onDone: () => { $('[data-f=r]', row).value = tgt; toast('Time! Now tap ✓ to log it.'); } });
      };
      $('[data-log]', row).onclick = () => {
        const s = session();
        const wIn = $('[data-f=w]', row), rv = $('[data-f=r]', row);
        let w = wIn ? Math.max(0, toKg(wIn.value || 0) || 0) : 0; const r = Math.max(0, Number(String(rv.value || 0).replace(',', '.')) || 0);
        const cap = capFor(ex);
        if (cap !== null && cap !== undefined && w > cap) { w = cap; toast(`Capped at ${capText(cap)} for safety.`); }
        if (!r) return toast(isCardio(ex) ? 'Enter minutes first' : 'Enter reps first');
        if (isCardio(ex)) { s.sets[exId] = [{ w: 0, r, e: 2, t: Date.now() }]; s.checks['c_' + exId] = true; save(); toast('Cardio logged ✓'); route(); return; }
        effortSheet((e) => {
          // edit the set this row showed (found by its time, not its position: a sync may have
          // added sets from the other phone since the screen was drawn), or add a new one
          const list = s.sets[exId] = (s.sets[exId] || []).filter(Boolean);
          const oldT = Number(row.dataset.t) || 0, at = oldT ? list.findIndex((x) => x && x.t === oldT) : -1;
          const entry = { w, r, e, t: Date.now() };
          if (at >= 0) list[at] = entry; else list.push(entry);
          save();
          const n = planSets(ex, item);
          const doneN = s.sets[exId].length;
          route();
          if (e === 0) {
            modal(`<h2>⚠ Failure flagged</h2><p>Your plan says <b>never train to failure</b>. Stop every set with about 2 reps left. Going to failure is what leaves you too sore to train for days.</p><ul><li>Next set: drop the weight about 10%, or stop 2 reps earlier.</li><li>If anything hurts sharply, use the “Something hurts” button.</li></ul><button class="btn pri block" id="fok">Got it</button>`, (m) => { $('#fok', m).onclick = () => { closeModal(); if (doneN < n) startTimer(ex.rest || S.settings.rest, 'Rest', { next: `Set ${doneN + 1} of ${n}` }); }; });
          } else if (doneN < n) {
            startTimer(ex.rest || S.settings.rest, 'Rest', { next: `Set ${doneN + 1} of ${n}` }); speak('rest');
          } else { toast(`${ex.name} done ✓`); beep(1046, 0.15); setTimeout(() => beep(1318, 0.2), 140); speak('lastset'); }
        });
      };
    });
  }
  // weight stepper jump in display units: the exercise's kg increment, or a round lb jump
  function wStep(ex) {
    const inc = ex.inc || 1;
    return units() === 'lb' ? Math.max(1, Math.round((inc * 2.20462) / 2.5) * 2.5) : inc;
  }
  function effortSheet(cb) {
    modal(`<h2>How hard was that set?</h2><div class="small mute" style="margin-bottom:10px">Aim for “Just right”: about 2 reps left in the tank.</div>
      <div class="grid2">${FP.effort.map((e) => `<button class="opt ${e.v === 0 ? 'badopt' : ''}" data-e="${e.v}"><b>${e.label}</b><span>${e.sub}</span></button>`).join('')}</div>`, (m) => {
      $$('[data-e]', m).forEach((b) => (b.onclick = () => { closeModal(); cb(Number(b.dataset.e)); }));
    });
  }

  function mount(p, a, b) {
    mountThumbs($('#app'));
    const app = $('#app');
    // checklists
    $$('[data-check]', app).forEach((btn) => (btn.onclick = () => { const s = session(), k = btn.dataset.check; s.checks[k] = !s.checks[k]; if (!s.checks[k]) delete s.checks[k]; save(); if (s.checks[k]) buzz(20); route(); restoreScroll(); }));
    $$('[data-stretch]', app).forEach((btn) => (btn.onclick = () => {
      const k = btn.dataset.stretch, m = todayModel();
      const list = k[0] === 'w' ? m.warm : m.cool; const it = list && list.items[Number(k.slice(1))]; if (!it) return;
      startTimer(it.secs, it.name, { sides: sidesFrom(it.dose), onDone: () => { const s = session(); s.checks[k] = true; save(); route(); restoreScroll(); } });
    }));
    $$('[data-cardio]', app).forEach((btn) => (btn.onclick = () => { const mins = Number(btn.dataset.cardio); keepAwake(); startTimer(mins * 60, 'Cardio', { onDone: () => { const s = session(); if (p === 'ex') { s.sets[a] = [{ w: 0, r: mins, e: 2, t: Date.now() }]; s.checks['c_' + a] = true; } else s.checks.cardio = true; save(); route(); } }); }));
    $$('[data-daily]', app).forEach((btn) => (btn.onclick = () => { const k = todayKey(); S.daily[k] = S.daily[k] || {}; S.daily[k][btn.dataset.daily] = !S.daily[k][btn.dataset.daily]; save(); route(); restoreScroll(); }));
    $$('[data-sore]', app).forEach((btn) => (btn.onclick = () => {
      const s = session(), v = Number(btn.dataset.sore); s.soreness = v; if (v === 5) { s.mode = 'light'; logEvent('light_day', { soreness: v }); }
      save(); route();
      if (v === 5) toast('Switched to a recovery day 🛌'); else if (v <= 2) toast("Let's go 💪"); keepAwake();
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
    $$('[data-doday]', app).forEach((btn) => (btn.onclick = () => { const s = session(); s.dow = Number(btn.dataset.doday); save(); location.hash = '#/'; }));
    $$('[data-act]', app).forEach((btn) => (btn.onclick = () => actions[btn.dataset.act] && actions[btn.dataset.act](btn)));
    // Pro teasers: links and buttons that open the paywall for their feature instead
    $$('[data-pw]', app).forEach((el) => (el.onclick = (e) => { e.preventDefault(); paywall(el.dataset.pw); }));
    if (p === 'ex' && X[decodeURIComponent(a || '')]) mountStage(decodeURIComponent(a));
    if (p === 'sug') { const sg = (FP.suggestions[Number(a)] || [])[Number(b)]; if (sg) mountStage(sg.ex); }
    if (p === 'ex' && exCtx && X[exCtx.exId]) { mountLog(exCtx.exId, exCtx.item); keepAwake(); }
    if (p === 'progress') { const sel = $('#exsel'); if (sel) sel.onchange = () => (location.hash = '#/progress/' + sel.value); }
    if (p === 'settings') { mountSettings(); checkAdmin(); }
    if (p === 'plans') tryMod('FPPlans', (P) => (a === 'new' || a === 'edit' ? P.mountBuilder(a === 'new' ? 'new' : decodeURIComponent(b || '')) : P.mountPlans()), null);
    if (p === 'profile') tryMod('FPProfile', (P) => P.mountProfile(), null);
    if (p === 'program') tryMod('FPProgram', (P) => P.mountBuild(app), null);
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
  route = function () { const y = window.scrollY, h = location.hash; _route(); if (h === routeHash) window.scrollTo(0, y); routeHash = h; };
  let routeHash = null;

  const actions = {
    finish() {
      const m = todayModel(); const s = m.s; s.done = true; save();
      const sets = Object.values(s.sets).reduce((a, x) => a + x.length, 0);
      beep(784, 0.12); setTimeout(() => beep(988, 0.12), 120); setTimeout(() => beep(1318, 0.3), 240); setTimeout(() => speak('complete'), 600);
      modal(`<div class="celebrate">🏆</div><h2 style="text-align:center">Workout complete!</h2>
        <div class="tiles"><div class="tile"><b>${sets}</b><span>sets logged</span></div><div class="tile"><b>${Math.round(wv(volumeOf(s))).toLocaleString()}</b><span>${units()} moved</span></div><div class="tile"><b>🔥 ${streak()}</b><span>day streak</span></div><div class="tile"><b>${Math.round(progressOf(m) * 100)}%</b><span>of today's plan</span></div></div>
        <p class="small mute">Now: water, protein, and 7 to 8 hours of sleep. That's where the progress actually happens.</p><button class="btn pri block" id="dok">Done</button>`, (mm) => { $('#dok', mm).onclick = () => { closeModal(); route(); }; });
    },
    unstop() { const s = session(); s.mode = 'normal'; s.resumeAt = Date.now(); save(); route(); },
    unlight() { const s = session(); s.mode = 'normal'; s.soreness = 4; save(); route(); },
    unstopEx() { const s = session(); delete s.stopped[exCtx.exId]; s.resumeExAt = Object.assign({}, s.resumeExAt, { [exCtx.exId]: Date.now() }); save(); route(); },
    pickday() {
      const days = planDays(), train = [1, 2, 3, 4, 5, 6, 0].filter((d) => days[d] && !days[d].rest);
      modal(`<h2>Which workout today?</h2><div class="small mute" style="margin-bottom:8px">Useful if you missed a day. Your plan order stays the same.</div>${train.map((d) => `<button class="opt" style="width:100%;margin:4px 0" data-pd="${d}"><b>${DAYN[d]} · ${esc(days[d].name)}</b><span>${esc(days[d].focus || '')}</span></button>`).join('')}<button class="btn ghost block" style="margin-top:6px" data-pd-x>Cancel</button>`, (m) => {
        const x = $('[data-pd-x]', m); if (x) x.onclick = closeModal;
        $$('[data-pd]', m).forEach((b) => (b.onclick = () => { const s = session(); s.dow = Number(b.dataset.pd); save(); closeModal(); route(); }));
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
      S.body = S.body.filter((b) => b.date !== e.date); S.body.push(next); save(); toast('Saved ✓'); route();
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
        $('#rn', m).onclick = closeModal; $('#ry', m).onclick = () => { try { localStorage.removeItem(KEY); localStorage.removeItem('formpilot.sync'); } catch (e) { /* ignore */ } location.hash = '#/'; location.reload(); };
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
      const f = imp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        let d;
        try { d = JSON.parse(r.result); if (!d || typeof d !== 'object' || !d.sessions || typeof d.sessions !== 'object') throw new Error('bad'); } catch (e) { toast('That file is not a FormPilot backup'); return; }
        try { const cur = localStorage.getItem(KEY); if (cur) localStorage.setItem(KEY + '.bak', cur); } catch (e) { /* no room for a spare copy */ }
        // clean the file (no early-user flag from a file, valid dates and numbers only); this phone's own flag stays
        const keepEarly = S.grandfathered === true;
        d = tryMod('FPAccount', (A) => A.sanitizeState(d), d);
        S = Object.assign(defaults(), d);
        if (keepEarly) S.grandfathered = true;
        // the restored data replaces this phone's: the next sync combines it with the cloud copy instead of
        // reading missing sets as deletions
        tryMod('FPAccount', (A) => A.resetSyncBase(), null);
        S.settings = Object.assign(defaults().settings, S.settings || {});
        S.settings.caps = Object.assign(defaults().settings.caps, S.settings.caps || {});
        tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null);
        save(); toast('Backup restored ✓'); route();
      };
      r.onerror = () => toast('Could not read that file');
      r.readAsText(f);
    };
  }

  // ---------------- onboarding ----------------
  // New users get the profile quiz; users from before profiles silently get a matching profile.
  let onboardWaited = false;
  function onboarding() {
    if (S.onboarded) { tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null); return; }
    // Bringing workouts over or signing in: do not cover that screen with the quiz. Ask again once
    // the person leaves it (an import reloads the app with the imported data anyway).
    const busyScreen = () => /^#\/(import|account)\b/.test(location.hash || '');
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
    modal(`<div class="celebrate">🏋️</div><h2 style="text-align:center;margin-bottom:4px">Welcome to FormPilot</h2><p class="mute" style="text-align:center;margin-top:0">Your pocket personal trainer.</p>
      <ul class="small" style="padding-left:18px"><li>Opens on <b>today's workout</b>: warm-up, exercises, cardio, cool-down.</li><li>Every exercise has a <b>demo</b> with joint angles and tempo.</li>
      <li>Built around <b>protecting your lower back and neck</b>, with a gentle ramp-up: 2 sets in weeks 1 and 2.</li><li>Log sets, get rest timers, and watch your progress. <b>Works offline.</b></li></ul>
      <div class="warncard small"><b>Not medical advice.</b> This app is a training guide only. Stop and see a doctor if you have sharp or worrying pain, numbness or tingling.</div>
      <label class="f" for="ob-start">When did (or will) week 1 start?</label><select id="ob-start"><option value="${mondayOf(todayKey())}">This week (${niceDate(mondayOf(todayKey()))})</option><option value="${addDays(mondayOf(todayKey()), 7)}">Next Monday (${niceDate(addDays(mondayOf(todayKey()), 7))})</option><option value="${addDays(mondayOf(todayKey()), -7)}">Last week</option></select>
      ${standalone ? '' : `<div class="infocard small"><b>📲 Install it:</b> in Safari tap <b>Share</b> → <b>Add to Home Screen</b>. It then opens full-screen like a real app and works at the gym without signal.</div>`}
      <button class="btn pri block" id="ob-go" style="margin-top:6px">I understand, let's train</button>`, (m) => {
      m.dataset.sticky = '1';
      $('#ob-go', m).onclick = () => { S.startDate = $('#ob-start', m).value; S.onboarded = true; save(); closeModal(); audio(); route(); };
    });
  }

  $('#hurt').onclick = painFlow;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  // date rollover while the app stays open
  let lastDay = todayKey();
  setInterval(() => { if (todayKey() !== lastDay) { lastDay = todayKey(); if (!location.hash.startsWith('#/ex')) route(); } }, 60000);
  applyTheme();
  $('#themebtn').onclick = toggleTheme;
  // Modules read FPApp at call time, so it must exist before the first render.
  window.FPApp = {
    S: () => S, save, route: () => route(), modal, closeModal, toast, esc, X, todayKey, mountThumbs, audio,
    planDays, isPro, paywall, painFlow,
    usesWeight: (e) => { const ex = typeof e === 'string' ? X[e] : e; return !!ex && usesWeight(ex); },
    session: (k) => session(k), week, legacy, capsOn, limits,
    // pure-ish helpers, read by tests (tests/app-prefill.test.mjs)
    prefill: (exId, idx, item) => prefill(exId, idx, item), planSets: (ex, item) => planSets(typeof ex === 'string' ? X[ex] : ex, item),
  };
  if (S.onboarded) tryMod('FPProfile', (P) => P.ensureProfileForExisting(), null);
  // Google Play app first (it decides which Pro screens show), then the account, then the AI status
  tryMod('FPPlay', (P) => P.init(), null);
  tryMod('FPAccount', (A) => A.init(), null);
  tryMod('FPAI', (A) => A.refresh(), null);
  // signed in, out or Pro changed: the cached AI status (10 minutes) is out of date
  window.addEventListener('fpaccount:change', () => tryMod('FPAI', (A) => A.refresh(true), null));
  route();
  onboarding();
})();
