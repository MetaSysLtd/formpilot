/* FormPilot accounts, Pro and cloud sync: window.FPAccount.
   - Account cache in localStorage `formpilot.acct`; sync bookkeeping in `formpilot.sync`.
   - Every network call is wrapped: offline or server errors never throw and never block a workout.
   - mergeState() is pure and also exported through module.exports so node tests can load it. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : null;

  const ACCT_KEY = 'formpilot.acct';
  const SYNC_KEY = 'formpilot.sync';
  const STATE_KEY = 'formpilot.v1';
  const BAK_KEY = 'formpilot.v1.bak';
  const PLAN_KEY = 'formpilot.pendingPlan';
  const IMPORT_KEY = 'formpilot.import';
  const MIGRATED_KEY = 'formpilot.migrated';
  const SIGNIN_KEY = 'formpilot.signin';
  const EDITS_KEY = 'formpilot.edits';     // per-field hashes of the last saved state (edit-time clocks)
  const BUYING_KEY = 'formpilot.buying';   // the plan sent to checkout (this tab only)
  const LINKED_KEY = 'formpilot.linked';   // account ids this phone agreed to back up to
  const LEGACY_HOST = 'metasysltd.github.io';
  const DEFAULT_APP_URL = 'https://formpilot.metasysltd.com';
  const MIN = 60000, DAY = 86400000;
  const GRACE = 30 * DAY;               // offline grace for a cached Pro entitlement
  const BASE_WINDOW = 60 * DAY;         // how far back the sync base tracks set ids (for edit and delete detection)
  const MAX_SYNC_BYTES = 1.5 * 1024 * 1024;
  const SYNC_DEBOUNCE = 4000;
  const ADULT = 18;                     // terms.html section 3
  const PLANS = ['yearly', 'monthly', 'lifetime'];

  /* =====================================================================
     Merge (pure functions, no DOM, safe to run in node)
     ===================================================================== */
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const has = (o, k) => isObj(o) && o[k] !== undefined;

  /** Canonical JSON (sorted keys) so equal data always gives the same string. */
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canon(x))).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return v === undefined ? 'null' : JSON.stringify(v);
  }
  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '.' + str.length;
  }

  // Keys with their own merge rule. Every other top-level key is "atomic": the side with the newer clock wins whole.
  const NOT_ATOMIC = new Set(['sessions', 'body', 'log', 'created', 'v', 'updatedAt', '_clk', 'onboarded', 'grandfathered']);
  const stampable = (state) => Object.keys(state).filter((k) => !NOT_ATOMIC.has(k));

  /** Last-change time of a top-level key: the object's own `_u` (profile, plans) or the sync clock `_clk[k]`. */
  function tsOf(side, k) {
    return Math.max(num(isObj(side[k]) ? side[k]._u : 0), num(isObj(side._clk) ? side._clk[k] : 0));
  }

  const setKey = (s) => (typeof s.t === 'number' ? 't:' + s.t : 'j:' + canon(s));

  /**
   * Merge one exercise's logged sets from two devices.
   * Rule: a set that exists on either side is kept. The only exception is a set this device had already
   * agreed with the server (in `base`) that one side has since removed or replaced while editing that day.
   * Without a base (first sync, or anything uncertain) it is a plain union, so a logged set is never lost.
   */
  function mergeSetList(L, R, opt) {
    L = arr(L).filter(isObj); R = arr(R).filter(isObj);
    const base = opt.base;
    const lKeys = new Set(L.map(setKey)), rKeys = new Set(R.map(setKey));
    const dropped = (k) => !!base && base.has(k) && ((opt.lMod && !lKeys.has(k)) || (opt.rMod && !rKeys.has(k)));
    const first = opt.preferRemote ? R : L, second = opt.preferRemote ? L : R;
    const out = [], seen = new Set(), extras = [];
    first.forEach((s) => { const k = setKey(s); if (seen.has(k) || dropped(k)) return; seen.add(k); out.push(clone(s)); });
    second.forEach((s) => { const k = setKey(s); if (seen.has(k) || dropped(k)) return; seen.add(k); extras.push(clone(s)); });
    // keep the preferred side's order (it is the set order on screen) and slot the other side's sets in by time
    extras.sort((a, b) => num(a.t) - num(b.t)).forEach((s) => {
      if (typeof s.t !== 'number') { out.push(s); return; }
      const i = out.findIndex((o) => typeof o.t === 'number' && o.t > s.t);
      if (i < 0) out.push(s); else out.splice(i, 0, s);
    });
    return out;
  }

  function unionBy(list, keyFn) {
    const seen = new Set(), out = [];
    list.forEach((x) => { if (x === undefined || x === null) return; const k = keyFn(x); if (seen.has(k)) return; seen.add(k); out.push(clone(x)); });
    return out;
  }

  /**
   * Merge the same day's session from two devices.
   * Scalar fields (soreness, mode, checks, stopped) follow the side edited last (higher `u`); with equal or
   * missing `u` they are combined. Logged sets and pain reports are always combined (see mergeSetList).
   */
  function mergeSession(l, r, base, baseTime) {
    if (!isObj(l)) return clone(r);
    if (!isObj(r)) return clone(l);
    const lu = num(l.u), ru = num(r.u);
    const newer = lu > ru ? l : ru > lu ? r : null;
    const other = newer === l ? r : l;
    const out = clone(newer || r);
    Object.keys(other).forEach((k) => { if (out[k] === undefined) out[k] = clone(other[k]); });

    const lMod = !!base && lu > baseTime, rMod = !!base && ru > baseTime;
    const ls = isObj(l.sets) ? l.sets : {}, rs = isObj(r.sets) ? r.sets : {};
    const sets = {};
    new Set([...Object.keys(ls), ...Object.keys(rs)]).forEach((ex) => {
      const L = arr(ls[ex]), R = arr(rs[ex]);
      const bs = base && Array.isArray(base[ex]) ? new Set(base[ex].map((t) => 't:' + t)) : null;
      const preferRemote = lu !== ru ? ru > lu : R.length > L.length;
      const list = mergeSetList(L, R, { base: bs, lMod, rMod, preferRemote });
      if (list.length || ex in (isObj((newer || r).sets) ? (newer || r).sets : {})) sets[ex] = list;
    });
    out.sets = sets;

    out.pain = unionBy([...arr(l.pain), ...arr(r.pain)], canon).sort((a, b) => num(a && a.t) - num(b && b.t));
    if (newer) {
      out.checks = clone(isObj(newer.checks) ? newer.checks : {});
      out.mode = newer.mode !== undefined ? newer.mode : other.mode;
      if (out.soreness === null || out.soreness === undefined) out.soreness = other.soreness === undefined ? null : other.soreness;
    } else {
      out.checks = Object.assign({}, clone(isObj(l.checks) ? l.checks : {}), clone(isObj(r.checks) ? r.checks : {}));
      if (r.soreness === null || r.soreness === undefined) out.soreness = l.soreness === undefined ? null : l.soreness;
    }
    mergeStops(out, l, r);
    out.done = !!(l.done || r.done);
    const u = Math.max(lu, ru);
    if (u) out.u = u; else delete out.u;
    return out;
  }

  /**
   * Safety first: a pain stop on either phone stays, unless that phone or the other one tapped
   * "resume" after the stop. Stop and resume times are kept per session (stopAt, resumeAt) and per
   * exercise (stopExAt, resumeExAt); the session's own edit time (u) never un-stops it.
   */
  function mergeStops(out, l, r) {
    const maxMap = (a, b) => { const o = {}; [a, b].forEach((m) => { if (isObj(m)) Object.keys(m).forEach((k) => { o[k] = Math.max(num(o[k]), num(m[k])); }); }); return o; };
    const backPain = (s) => arr(s.pain).filter((p) => isObj(p) && p.where === 'back').reduce((a, p) => Math.max(a, num(p.t)), 0);
    const stopTime = (s) => (s.mode === 'stopped' ? num(s.stopAt) || backPain(s) || num(s.u) || 1 : 0);
    const stopAt = Math.max(stopTime(l), stopTime(r)), resumeAt = Math.max(num(l.resumeAt), num(r.resumeAt));
    if (stopAt && stopAt >= resumeAt) out.mode = 'stopped';
    else if (out.mode === 'stopped') { const alt = [l, r].find((s) => s.mode !== 'stopped'); out.mode = alt && alt.mode !== undefined ? alt.mode : 'normal'; }
    const stopEx = maxMap(l.stopExAt, r.stopExAt), resumeEx = maxMap(l.resumeExAt, r.resumeExAt);
    const stopped = {};
    [l, r].forEach((s) => {
      if (!isObj(s.stopped)) return;
      Object.keys(s.stopped).forEach((ex) => {
        const st = num(stopEx[ex]) || (isObj(s.stopExAt) ? 0 : num(s.u)) || 1;
        if (num(resumeEx[ex]) > st) return; // resumed after the stop
        if (stopped[ex] === undefined) stopped[ex] = clone(s.stopped[ex]);
      });
    });
    out.stopped = stopped;
    if (stopAt) out.stopAt = stopAt; else delete out.stopAt;
    if (resumeAt) out.resumeAt = resumeAt; else delete out.resumeAt;
    if (Object.keys(stopEx).length) out.stopExAt = stopEx; else delete out.stopExAt;
    if (Object.keys(resumeEx).length) out.resumeExAt = resumeEx; else delete out.resumeExAt;
  }

  /** Body log: one entry per date; for the same date, each field takes the newer side's value when it has one. */
  function mergeBody(L, R, preferRemote) {
    const map = new Map();
    const lists = preferRemote ? [arr(L), arr(R)] : [arr(R), arr(L)]; // the second list wins ties
    lists.forEach((list) => list.forEach((e) => {
      if (!isObj(e)) return;
      const k = typeof e.date === 'string' ? 'd:' + e.date : 'j:' + canon(e);
      const prev = map.get(k);
      if (!prev) { map.set(k, clone(e)); return; }
      let lo = prev, hi = clone(e);
      if (num(prev.u) > num(e.u)) { lo = clone(e); hi = prev; }
      const m = Object.assign({}, lo);
      // the newer save (by its edit time u) wins field by field; a field it did not fill in keeps
      // the other phone's value, so weight on one phone and waist on the other both survive
      Object.keys(hi).forEach((f) => { if (hi[f] !== null && hi[f] !== undefined) m[f] = hi[f]; });
      map.set(k, m);
    }));
    return Array.from(map.values()).sort((a, b) => { const x = String(a.date || ''), y = String(b.date || ''); return x < y ? -1 : x > y ? 1 : 0; });
  }

  /** Event log: union where each distinct event appears as many times as the side that has it most. */
  function mergeLog(L, R) {
    const count = (list) => { const m = new Map(); list.forEach((e) => { const k = canon(e); m.set(k, (m.get(k) || 0) + 1); }); return m; };
    const lc = count(arr(L)), out = arr(L).map(clone), used = new Map();
    arr(R).forEach((e) => {
      const k = canon(e), n = (used.get(k) || 0) + 1; used.set(k, n);
      if (n > (lc.get(k) || 0)) out.push(clone(e));
    });
    return out.map((e, i) => ({ e, i })).sort((a, b) => {
      const x = String((isObj(a.e) && a.e.date) || ''), y = String((isObj(b.e) && b.e.date) || '');
      return x < y ? -1 : x > y ? 1 : a.i - b.i;
    }).map((o) => o.e);
  }

  /**
   * Keys merged field by field. Each field has its own clock, _clk['<key>.<field>'] (for the listed
   * nested objects one level deeper, e.g. 'settings.caps.leg_press', 'plans.custom.<id>'), stamped
   * when that field is edited (stampEdits). So a cap lowered on one phone and the theme switched on
   * the other both survive, and a plan built on one phone survives the other switching plans.
   * A field with no clock on a phone that already tracks fields for that key was not edited there
   * (time 0). A phone with no field clocks at all for the key falls back to the key's own clock.
   * A field missing on one side is only treated as deleted when that side has a newer deletion clock.
   */
  const FIELD_KEYS = { settings: ['caps'], plans: ['custom'], custom: [], rot: [], rotStart: [], sugHide: [] };
  const tracksFields = (side, k) => isObj(side._clk) && Object.keys(side._clk).some((x) => x.indexOf(k + '.') === 0);
  function mergeFields(k, path, L, R, local, remote, lTrack, rTrack, nested) {
    const out = {};
    const clk = (side, p) => (isObj(side._clk) ? num(side._clk[p]) : 0);
    new Set([...Object.keys(L), ...Object.keys(R)]).forEach((f) => {
      const p = path + '.' + f, lv = L[f], rv = R[f];
      if (path === 'plans' && f === '_u') { out._u = Math.max(num(L._u), num(R._u)); return; }
      if (nested.indexOf(f) >= 0 && isObj(lv) && isObj(rv)) { out[f] = mergeFields(k, p, lv, rv, local, remote, lTrack, rTrack, []); return; }
      const own = (v) => (path === 'plans.custom' && isObj(v) ? num(v._u) : 0);
      const lt = Math.max(clk(local, p), own(lv)) || (lTrack ? 0 : tsOf(local, k));
      const rt = Math.max(clk(remote, p), own(rv)) || (rTrack ? 0 : tsOf(remote, k));
      if (lv !== undefined && rv !== undefined) { out[f] = clone(rt >= lt ? rv : lv); return; }
      if (lv !== undefined) { if (clk(remote, p) > lt) return; out[f] = clone(lv); return; }
      if (rv !== undefined) { if (clk(local, p) > rt) return; out[f] = clone(rv); }
    });
    return out;
  }

  /**
   * A phone still on the version before the many-choice answers drops them when it saves the profile. When such a
   * profile wins, the answers it could not know stay, as long as the older answer they belong to was not changed there.
   */
  function keepNewAnswers(win, lose) {
    if (!isObj(win) || !isObj(lose) || win.goals || win.places || !(Array.isArray(lose.goals) || Array.isArray(lose.places))) return win;
    const oldDays = Math.min(6, Math.max(3, num(lose.daysPerWeek)));
    const oldMins = [30, 45, 60].reduce((b, m) => (Math.abs(m - num(lose.minutes)) < Math.abs(b - num(lose.minutes)) ? m : b), 30);
    const take = (same, keys) => { if (same) keys.forEach((k) => { if (lose[k] !== undefined) win[k] = clone(lose[k]); }); };
    take(win.goal === lose.goal, ['goals', 'skills', 'goalNote', 'goalDate']);
    take(win.equipment === lose.equipment, ['places', 'kit', 'styles']);
    take(win.daysPerWeek === oldDays, ['trainDays', 'gymDays', 'daysPerWeek']);
    take(win.minutes === oldMins, ['minutes']);
    return win;
  }

  /**
   * mergeState(local, remote, opts?) -> a new merged state. Inputs are never mutated.
   * opts.base: { [dateKey]: { [exId]: [t, ...] } } set ids this device last agreed with the server.
   * opts.baseTime: when that agreement happened (device clock). Both optional; without them merge is a union.
   */
  function mergeState(local, remote, opts) {
    opts = opts || {};
    if (!isObj(remote)) return clone(isObj(local) ? local : {});
    if (!isObj(local)) return clone(remote);
    const base = isObj(opts.base) ? opts.base : null, baseTime = num(opts.baseTime);
    const out = {};
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    const remoteNewer = num(remote.updatedAt) >= num(local.updatedAt);

    // sessions: per date
    const ls = isObj(local.sessions) ? local.sessions : {}, rs = isObj(remote.sessions) ? remote.sessions : {};
    const sessions = {};
    new Set([...Object.keys(ls), ...Object.keys(rs)]).forEach((d) => {
      if (isObj(ls[d]) && isObj(rs[d])) sessions[d] = mergeSession(ls[d], rs[d], base && isObj(base[d]) ? base[d] : null, baseTime);
      else sessions[d] = clone(isObj(ls[d]) ? ls[d] : rs[d]);
    });
    out.sessions = sessions;
    out.body = mergeBody(local.body, remote.body, remoteNewer);
    out.log = mergeLog(local.log, remote.log);

    const lc = isObj(local._clk) ? local._clk : {}, rc = isObj(remote._clk) ? remote._clk : {};
    const clk = {};
    new Set([...Object.keys(lc), ...Object.keys(rc)]).forEach((k) => { const t = Math.max(num(lc[k]), num(rc[k])); if (t) clk[k] = t; });

    keys.forEach((k) => {
      if (k === 'sessions' || k === 'body' || k === 'log' || k === '_clk') return;
      const lHas = local[k] !== undefined, rHas = remote[k] !== undefined;
      if (k === 'updatedAt') { out.updatedAt = Math.max(num(local.updatedAt), num(remote.updatedAt)); return; }
      if (k === 'v') { out.v = Math.max(num(local.v), num(remote.v)) || (rHas ? remote.v : local.v); return; }
      if (k === 'onboarded') { out.onboarded = !!(local.onboarded || remote.onboarded); return; }
      // early users keep Pro features on every phone they sync to (sync itself needs server Pro)
      if (k === 'grandfathered') { out.grandfathered = !!(local.grandfathered || remote.grandfathered); return; }
      if (k === 'created') {
        out.created = lHas && rHas && typeof local.created === 'string' && typeof remote.created === 'string'
          ? (local.created < remote.created ? local.created : remote.created) : clone(rHas ? remote.created : local.created);
        return;
      }
      const lt = tsOf(local, k), rt = tsOf(remote, k);
      // Ties go to the server copy, so a brand-new phone never overwrites real settings with its defaults.
      const useRemote = !rHas ? false : !lHas ? true : rt >= lt;
      if (FIELD_KEYS[k] && isObj(local[k]) && isObj(remote[k])) {
        out[k] = mergeFields(k, k, local[k], remote[k], local, remote, tracksFields(local, k), tracksFields(remote, k), FIELD_KEYS[k]);
        return;
      }
      if (k === 'daily' && isObj(local.daily) && isObj(remote.daily)) {
        const win = useRemote ? remote.daily : local.daily, lose = useRemote ? local.daily : remote.daily;
        out.daily = Object.assign(clone(lose), clone(win));
        return;
      }
      out[k] = clone(useRemote ? remote[k] : local[k]);
      if (k === 'profile') out[k] = keepNewAnswers(out[k], useRemote ? local[k] : remote[k]);
    });
    if (Object.keys(clk).length) out._clk = clk;
    return out;
  }

  /** Set ids per recent day, used as the three-way merge base. */
  function baseOf(state, now) {
    const out = {};
    const d = new Date((now || Date.now()) - BASE_WINDOW);
    const cut = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const ss = isObj(state && state.sessions) ? state.sessions : {};
    Object.keys(ss).forEach((day) => {
      if (day < cut || !isObj(ss[day]) || !isObj(ss[day].sets)) return;
      const m = {};
      Object.keys(ss[day].sets).forEach((ex) => {
        const ts = arr(ss[day].sets[ex]).filter((s) => isObj(s) && typeof s.t === 'number').map((s) => s.t);
        if (ts.length) m[ex] = ts;
      });
      if (Object.keys(m).length) out[day] = m;
    });
    return out;
  }
  const fpOf = (state) => { const o = {}; stampable(state).forEach((k) => { o[k] = hash(canon(state[k])); }); return o; };
  /** What may leave this phone. FormPilot is for adults: an age under 18 saved by an older version stays here. */
  const cloudCopy = (state) => {
    const p = isObj(state) && state.profile;
    return isObj(p) && num(p.age) > 0 && num(p.age) < ADULT ? Object.assign({}, state, { profile: Object.assign({}, p, { age: null }) }) : state;
  };
  const stripVolatile = (state) => { const o = Object.assign({}, state); delete o.updatedAt; return o; };
  const sameData = (a, b) => hash(canon(stripVolatile(a))) === hash(canon(stripVolatile(b)));

  /**
   * Give each changed top-level key a clock so the other phone can tell which edit is newer.
   * seed: the server is empty, so stamp every key that has no clock yet.
   * Otherwise only keys whose content changed since the last agreed fingerprint, and that differ from the
   * server copy (so values just pulled from the server are never re-claimed as local edits).
   * o.stampFp remembers what each key looked like when we stamped it, so an unpushed edit is not re-stamped
   * (pushed later in time) on every retry. It is mutated in place.
   */
  function stampClocks(state, fp, o) {
    o = o || {};
    if (!o.seed && !isObj(fp)) return [];
    const now = num(state.updatedAt) || Date.now();
    const stamped = [];
    stampable(state).forEach((k) => {
      if (o.skip && o.skip.has(k)) return;
      const clk = isObj(state._clk) ? num(state._clk[k]) : 0;
      // already stamped at edit time since the last agreed sync (stampEdits): keep the real edit time
      if (!o.seed && o.since && clk > o.since) return;
      let change;
      if (o.seed) change = !clk;
      else {
        const h = hash(canon(state[k]));
        change = fp[k] !== h && !(o.remote && has(o.remote, k) && hash(canon(o.remote[k])) === h) && !(o.stampFp && o.stampFp[k] === h && clk);
        if (change && o.stampFp) o.stampFp[k] = h;
      }
      if (!change) return;
      if (!isObj(state._clk)) state._clk = {};
      state._clk[k] = Math.max(now, clk + 1);
      stamped.push(k);
    });
    return stamped;
  }

  /** Write a merged state into the live state object without replacing objects the app may hold. */
  function applyInPlace(S, merged) {
    Object.keys(merged).forEach((k) => {
      if (k === 'sessions' && isObj(S.sessions) && isObj(merged.sessions)) {
        const ss = S.sessions, ms = merged.sessions;
        Object.keys(ms).forEach((d) => {
          const cur = ss[d], next = ms[d];
          if (!isObj(cur) || !isObj(next)) { ss[d] = next; return; }
          Object.keys(cur).forEach((f) => { if (!(f in next)) delete cur[f]; });
          Object.keys(next).forEach((f) => {
            if (f === 'sets' && isObj(cur.sets) && isObj(next.sets)) {
              Object.keys(cur.sets).forEach((ex) => { if (!(ex in next.sets)) delete cur.sets[ex]; });
              Object.assign(cur.sets, next.sets);
            } else cur[f] = next[f];
          });
        });
      } else S[k] = merged[k];
    });
  }

  /* =====================================================================
     Browser plumbing
     ===================================================================== */
  const app = () => (W && W.FPApp) || null;
  const nav = () => (W && W.navigator) || { onLine: true };
  const isOffline = () => nav().onLine === false;
  const isLegacyHost = () => !!(W && W.location && W.location.hostname === LEGACY_HOST);
  const cfg = () => (W && W.FP_CONFIG) || {};
  /** Static edition (config.js): no server yet, so no /api calls and no sign-in, Pro or move screens. */
  const staticEdition = () => { try { return typeof cfg().staticEdition === 'function' && cfg().staticEdition() === true; } catch (e) { return false; } };
  const COMING_SOON = 'Accounts, Pro and the AI coach are coming soon.';
  const appUrl = () => String(cfg().appUrl || DEFAULT_APP_URL).replace(/\/+$/, '');
  const apiBase = () => String(cfg().api || (isLegacyHost() ? appUrl() : '')).replace(/\/+$/, '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = (s) => { const A = app(); return A && typeof A.esc === 'function' ? A.esc(s) : escH(s); };

  function lsGet(k, fallback) {
    try { const v = W.localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function lsSet(k, v) {
    try { if (v === null || v === undefined) W.localStorage.removeItem(k); else W.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function ssGet(k) { try { const v = W.sessionStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) W.sessionStorage.removeItem(k); else W.sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  function toast(t) {
    const A = app();
    if (A && typeof A.toast === 'function') return A.toast(t);
    const el = W && W.document && W.document.getElementById('toast');
    if (!el) return;
    el.textContent = t; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }
  function modal(html, onMount) {
    const A = app();
    if (A && typeof A.modal === 'function') return A.modal(html, onMount);
    const m = W.document.getElementById('modal');
    if (!m) return;
    m.innerHTML = `<div class="box fade-in">${html}</div>`; m.hidden = false;
    m.onclick = (e) => { if (e.target === m && !m.dataset.sticky) closeModal(); };
    if (onMount) onMount(m);
  }
  function closeModal() {
    const A = app();
    if (A && typeof A.closeModal === 'function') return A.closeModal();
    const m = W.document.getElementById('modal');
    if (m) { m.hidden = true; m.innerHTML = ''; delete m.dataset.sticky; }
  }

  /** fetch wrapper: never throws. Returns { ok, status, data, offline, timeout }. */
  async function call(method, path, body, o) {
    o = o || {};
    if (staticEdition()) return { ok: false, status: 0, data: null, static: true };
    if (isOffline()) return { ok: false, status: 0, data: null, offline: true };
    if (typeof fetch !== 'function') return { ok: false, status: 0, data: null, offline: true };
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), o.timeout || 15000) : null;
    const headers = { Accept: 'application/json' };
    const init = { method, headers, credentials: o.credentials || 'same-origin', cache: 'no-store' };
    if (ctrl) init.signal = ctrl.signal;
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      headers['X-FP'] = '1';
      init.body = o.rawBody != null ? o.rawBody : JSON.stringify(body || {});
    }
    try {
      const res = await fetch(apiBase() + path, init);
      let data = null;
      if (o.blob) data = res.ok ? await res.blob() : null;
      else {
        const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
        if (ct.indexOf('json') >= 0) data = await res.json().catch(() => null);
      }
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null, offline: isOffline() || !(e && e.name === 'AbortError'), timeout: !!(e && e.name === 'AbortError') };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function errText(r, what) {
    const code = r && r.data && r.data.error;
    if (r.static) return COMING_SOON;
    if (r.offline) return 'You are offline. Try again when you have signal.';
    if (r.timeout) return 'The server took too long to answer. Try again.';
    if (r.status === 429) return 'Too many tries. Wait a few minutes and try again.';
    if (code === 'payments_not_configured') return 'Payments are not switched on yet. Please try again later.';
    if (code === 'email_not_configured') return 'Sign-in emails are not switched on yet. Please try again later.';
    if (r.status === 503) return 'The server is not ready yet. Please try again later.';
    if (code === 'founders_sold_out') return 'The founders deal has sold out. Yearly is the best value now.';
    if (r.status === 401) return 'Please sign in first.';
    if (r.status === 413) return 'That is more data than the server accepts. Export a backup file instead.';
    if (r.status >= 500) return 'Something went wrong on our side. Try again soon.';
    return what || 'That did not work. Try again.';
  }

  /* =====================================================================
     Account cache and entitlement
     ===================================================================== */
  const EMPTY_ENT = { pro: false, plan: null, status: null, until: null, cancelAtPeriodEnd: false };
  function normEnt(e) {
    if (!isObj(e)) return Object.assign({}, EMPTY_ENT);
    return { pro: e.pro === true, plan: e.plan || null, status: e.status || null, until: e.until || null, cancelAtPeriodEnd: e.cancelAtPeriodEnd === true };
  }
  /** Where a purchase was made: 'stripe' (the website) or 'play' (the Android app). */
  const normStore = (v) => (v === 'stripe' || v === 'play' ? v : null);
  /** Where the shown entitlement comes from (/api/me `store`): 'comp' | 'stripe' | 'play' | null. */
  const normSource = (v) => (v === 'comp' ? 'comp' : normStore(v));
  const PLAY_SKUS = ['pro_monthly', 'pro_yearly', 'pro_lifetime'];
  const normSku = (v) => (PLAY_SKUS.indexOf(v) >= 0 ? v : null);
  /** What the user pays for underneath any free Pro (from /api/me), or null. */
  function normPaid(p) {
    if (!isObj(p) || ['monthly', 'yearly', 'lifetime'].indexOf(p.plan) < 0) return null;
    return { plan: p.plan, status: p.status ? String(p.status) : null, until: p.until ? String(p.until) : null, willBill: p.willBill === true, store: normStore(p.store) };
  }
  function cache() {
    const c = W ? lsGet(ACCT_KEY, null) : null;
    if (!isObj(c)) return { user: null, entitlement: Object.assign({}, EMPTY_ENT), checkedAt: 0, foundersLeft: null, hasBilling: false, paid: null, admin: false, store: null, playSku: null };
    const u = isObj(c.user) ? c.user : null;
    return { user: u, entitlement: normEnt(c.entitlement), checkedAt: num(c.checkedAt), foundersLeft: typeof c.foundersLeft === 'number' ? c.foundersLeft : null, hasBilling: c.hasBilling === true, paid: normPaid(c.paid), admin: !!u && c.admin === true, store: u ? normSource(c.store) : null, playSku: u ? normSku(c.playSku) : null, lastUid: u && u.id ? String(u.id) : typeof c.lastUid === 'string' ? c.lastUid : null };
  }
  /** The AI chat and review on this phone belong to one person: gone on sign-out, deletion or a new account. */
  function forgetAi() { try { if (W.FPAI && typeof W.FPAI.forget === 'function') W.FPAI.forget(); } catch (e) { /* ignore */ } }
  /** The signed-in account is an admin (ADMIN_EMAILS). Ads never show for admins. */
  const isAdmin = () => cache().admin === true;
  const user = () => cache().user;
  const entitlement = () => cache().entitlement;
  /** Pro bought through an account and confirmed by the server (cached, 30 days offline grace).
   * Cloud sync, billing and checkout follow this, never isPro(). */
  function serverPro() {
    const c = cache();
    if (!c.entitlement || c.entitlement.pro !== true || !c.checkedAt) return false;
    const age = Date.now() - c.checkedAt;
    return age < GRACE && age > -DAY;
  }
  /** Early user: onboarded before Pro existed (profile.js sets S.grandfathered). Local Pro features stay on. */
  function grandfathered() {
    const A = app();
    try { const S = A && typeof A.S === 'function' ? A.S() : null; return !!(S && S.grandfathered === true); } catch (e) { return false; }
  }
  /** Local Pro features (coach, history, body log, swaps, plans, no ads): server Pro or an early user. */
  function isPro() { return serverPro() || grandfathered(); }
  const EARLY_NOTE = '<div class="infocard small fpa-early"><b>Early user:</b> Pro features are on for this phone. Cloud backup needs an account with Pro.</div>';

  const listeners = [];
  function notify() {
    const detail = { user: user(), pro: isPro(), serverPro: serverPro(), grandfathered: grandfathered(), entitlement: entitlement() };
    listeners.slice().forEach((fn) => { try { fn(detail); } catch (e) { /* listener errors are not ours */ } });
    try { if (W && typeof W.dispatchEvent === 'function' && typeof CustomEvent === 'function') W.dispatchEvent(new CustomEvent('fpaccount:change', { detail })); } catch (e) { /* old browsers */ }
    softRerender();
  }
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }

  /** Re-render screens that show account state, but never while someone is typing or mid-workout. */
  function softRerender(routes) {
    const A = app();
    if (!A || typeof A.route !== 'function' || !W.location) return;
    const h = W.location.hash || '';
    const re = routes || /^#\/(account|pro|settings)\b/;
    if (!re.test(h)) return;
    const ae = W.document && W.document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    const m = W.document && W.document.getElementById('modal');
    if (m && !m.hidden) return;
    A.route();
  }

  let refreshing = null;
  /** Refresh /api/me. Resolves true when the server answered. Network errors keep the cache. */
  function refresh() {
    if (!W || isLegacyHost() || staticEdition()) return Promise.resolve(false);
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const r = await call('GET', '/api/me');
      if (!r.ok || !isObj(r.data)) return false;
      const d = r.data, c = cache();
      const next = {
        user: isObj(d.user) && d.user.id ? { id: String(d.user.id), email: String(d.user.email || ''), name: d.user.name ? String(d.user.name) : '' } : null,
        entitlement: normEnt(d.entitlement),
        checkedAt: Date.now(),
        foundersLeft: typeof d.foundersLeft === 'number' ? d.foundersLeft : c.foundersLeft,
        hasBilling: d.hasBilling === true,
        paid: normPaid(d.paid),
        admin: d.admin === true,
        // missing when signed out (or from an older server): treated as null
        store: normSource(d.store),
        playSku: normSku(d.playSku),
      };
      next.lastUid = next.user ? next.user.id : c.lastUid || null;
      if (next.user && c.lastUid && c.lastUid !== next.user.id) forgetAi();
      const changed = canon([c.user, c.entitlement, c.foundersLeft, c.hasBilling, c.paid, c.store, c.playSku]) !== canon([next.user, next.entitlement, next.foundersLeft, next.hasBilling, next.paid, next.store, next.playSku]);
      // switching straight to another account starts sync bookkeeping over. Signing back in to the
      // same account keeps it (meta() ignores bookkeeping that belongs to a different account).
      if (c.user && next.user && c.user.id !== next.user.id) resetSyncMeta(next.user.id);
      lsSet(ACCT_KEY, next);
      // An admin's session cookie must never share a page with the ad script: if it already loaded
      // before sign-in, reload so it is gone.
      if (next.admin && W.FPAds && typeof W.FPAds.scriptLoaded === 'function' && W.FPAds.scriptLoaded() && W.location && typeof W.location.reload === 'function') { W.location.reload(); return true; }
      if (changed) notify();
      return true;
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  /* =====================================================================
     Hash flags (?signedin=1, ?signin=expired, ?checkout=success)
     Consumed as soon as this file loads so the app router never sees the query string.
     ===================================================================== */
  let flash = null; // { kind, at }
  let polling = false;
  function consumeHash() {
    if (!W || !W.location) return;
    const m = /^#\/account\?(.*)$/.exec(W.location.hash || '');
    if (!m) return;
    let q;
    try { q = new URLSearchParams(m[1]); } catch (e) { return; }
    if (q.get('signedin') === '1') flash = { kind: 'signedin', at: Date.now() };
    else if (q.get('signin') === 'expired') flash = { kind: 'expired', at: Date.now() };
    else if (q.get('checkout') === 'success') flash = { kind: 'checkout', at: Date.now() };
    try { W.history.replaceState(null, '', W.location.pathname + W.location.search + '#/account'); } catch (e) { W.location.hash = '#/account'; }
  }
  const flashKind = () => (flash && Date.now() - flash.at < 5 * MIN ? flash.kind : null);

  /* =====================================================================
     Sign in, sign out, checkout, portal, delete
     ===================================================================== */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /** Ask the server to email a sign-in link and 6-digit code. Resolves { ok, devLink?, devCode?, error? }. */
  async function signIn(email) {
    email = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, error: 'Enter a valid email address.' };
    const r = await call('POST', '/api/auth/start', { email });
    if (!r.ok) return { ok: false, error: errText(r, 'Could not send the link. Try again.') };
    const d = r.data || {};
    const sent = { email, at: Date.now(), devLink: typeof d.devLink === 'string' ? d.devLink : null, devCode: typeof d.devCode === 'string' && /^\d{6}$/.test(d.devCode) ? d.devCode : null };
    ssSet(SIGNIN_KEY, sent);
    return { ok: true, devLink: sent.devLink, devCode: sent.devCode };
  }

  /**
   * Sign in with the 6-digit code from the email. iPhone home-screen apps keep cookies apart from
   * Safari, so the link would sign in Safari instead of the app; typing the code works everywhere.
   * Resolves { ok, error? }. On success the account cache is refreshed from /api/me.
   */
  async function signInWithCode(email, code) {
    email = String(email || '').trim().toLowerCase();
    code = String(code == null ? '' : code).replace(/[\s-]/g, '');
    if (!EMAIL_RE.test(email)) return { ok: false, error: 'Enter your email again and send a new code.' };
    if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Enter the 6 digits from the email.' };
    const r = await call('POST', '/api/auth/code', { email, code });
    if (!r.ok) {
      if (r.data && r.data.error === 'invalid_code') return { ok: false, error: 'That code did not work. Check the digits, or send a new code. Codes stop working after 15 minutes or 5 wrong tries.' };
      return { ok: false, error: errText(r, 'Could not check the code. Try again.') };
    }
    ssSet(SIGNIN_KEY, null);
    flash = { kind: 'signedin', at: Date.now() };
    await refresh();
    if (user()) {
      toast(`Signed in as ${user().email}`);
      const plan = pendingPlan();
      if (plan && !serverPro()) { proPlan = plan; flash = null; W.location.hash = '#/pro'; }
      if (syncEligible()) syncNow();
    }
    return { ok: true };
  }

  /** Sign out on every device. Needs a connection because the session cookie is server-only. */
  async function signOut() {
    const r = await call('POST', '/api/auth/logout', {});
    if (!r.ok && r.status !== 401) { toast(errText(r, 'Could not sign out. Try again.')); return false; }
    lsSet(ACCT_KEY, { user: null, entitlement: Object.assign({}, EMPTY_ENT), checkedAt: Date.now(), foundersLeft: cache().foundersLeft });
    forgetAi();
    // sync bookkeeping stays: signing back in to the same account carries on from it
    ssSet(SIGNIN_KEY, null);
    flash = null;
    toast('Signed out. Your workouts are still on this phone.');
    notify();
    return true;
  }

  function setPendingPlan(plan) { lsSet(PLAN_KEY, plan ? { plan, at: Date.now() } : null); }
  function pendingPlan() { const p = W ? lsGet(PLAN_KEY, null) : null; return isObj(p) && PLANS.indexOf(p.plan) >= 0 && Date.now() - num(p.at) < 2 * 3600000 ? p.plan : null; }

  /** Start Stripe Checkout for 'monthly' | 'yearly' | 'lifetime'. Redirects on success.
   * Inside the Android app Pro is sold only through Google Play, so this hands over to FPPlay. */
  async function startCheckout(plan) {
    if (PLANS.indexOf(plan) < 0) plan = 'yearly';
    if (twa()) { const r = await W.FPPlay.purchase(plan); return !!(r && r.ok); }
    if (isOffline()) { toast('You are offline. Connect to the internet to go Pro.'); return false; }
    if (!user()) {
      setPendingPlan(plan);
      flash = { kind: 'needsignin', at: Date.now() };
      if (W.location.hash !== '#/account') W.location.hash = '#/account'; else softRerender();
      return false;
    }
    const r = await call('POST', '/api/billing/checkout', { plan });
    if (r.ok && r.data && typeof r.data.url === 'string' && /^https:\/\//.test(r.data.url)) {
      setPendingPlan(null);
      ssSet(BUYING_KEY, plan);
      W.location.assign(r.data.url);
      return true;
    }
    if (r.status === 401) { await refresh(); setPendingPlan(plan); flash = { kind: 'needsignin', at: Date.now() }; W.location.hash = '#/account'; return false; }
    if (r.data && r.data.error === 'founders_sold_out') { const c = cache(); c.foundersLeft = 0; lsSet(ACCT_KEY, c); softRerender(/^#\/pro\b/); }
    if (r.data && (r.data.error === 'already_pro' || r.data.error === 'already_subscribed')) {
      setPendingPlan(null);
      await refresh();
      toast(r.data.error === 'already_pro' ? 'You already have Pro.' : 'You already have a Pro subscription. Use Manage billing to change it.');
      softRerender(/^#\/(pro|account)\b/);
      return false;
    }
    toast(errText(r, 'Could not open checkout. Try again.'));
    return false;
  }

  /** Open the Stripe billing portal (cancel, change card, receipts). */
  async function openPortal() {
    if (isOffline()) { toast('You are offline. Billing needs a connection.'); return false; }
    if (twa()) { toast('You bought Pro on our website, so it is managed there.'); return false; }
    const r = await call('POST', '/api/billing/portal', {});
    if (r.ok && r.data && typeof r.data.url === 'string' && /^https:\/\//.test(r.data.url)) { W.location.assign(r.data.url); return true; }
    if (r.status === 401) { await refresh(); toast('Please sign in again.'); return false; }
    if (r.status === 409 || r.status === 404 || r.status === 400) {
      toast('There is no billing account yet.');
      if (r.status === 409) { const c = cache(); c.hasBilling = false; lsSet(ACCT_KEY, c); softRerender(); }
      return false;
    }
    toast(errText(r, 'Could not open billing. Try again.'));
    return false;
  }

  /** Delete the account after two confirmations. Resolves true when deleted. */
  function deleteAccount() {
    return new Promise((resolve) => {
      if (!user()) { toast('You are not signed in.'); resolve(false); return; }
      if (isOffline()) { toast('You are offline. Deleting your account needs a connection.'); resolve(false); return; }
      const c0 = cache(), ent = c0.entitlement;
      // Warn about what they pay for, even when free Pro is what the app shows.
      const paidPlan = c0.paid ? c0.paid.plan : ent.plan === 'comp' ? null : ent.plan;
      const viaPlay = c0.paid ? c0.paid.store === 'play' : c0.store === 'play';
      const lost = (paidPlan === 'monthly' || paidPlan === 'yearly' ? (viaPlay ? '<li>your Google Play subscription stops renewing (manage it in Google Play)</li>' : '<li>your Pro subscription, which is cancelled right away</li>') : paidPlan === 'lifetime' ? '<li>your founders lifetime Pro, which cannot be bought back once the founders seats are gone</li>' : '')
        + (ent.plan === 'comp' ? '<li>your free Pro on this account (it comes back if you sign up again with the same email)</li>' : '');
      modal(`<div class="fpa"><h2>Delete your account?</h2>
        <p>This permanently deletes from our server:</p>
        <ul class="small"><li>your account and email address</li><li>your cloud backup of workouts</li>${lost}</ul>
        <p class="small mute">Workouts on this phone stay here. You can erase them separately in Settings.</p>
        <div class="grid2"><button class="btn" data-fpa-d="no">Keep my account</button><button class="btn bad" data-fpa-d="next">Continue</button></div></div>`, (m) => {
        m.dataset.sticky = '1';
        m.fpBack = () => { closeModal(); resolve(false); };
        m.querySelector('[data-fpa-d=no]').onclick = m.fpBack;
        m.querySelector('[data-fpa-d=next]').onclick = () => step2();
      });
      function step2() {
        modal(`<div class="fpa"><h2>Are you sure?</h2><p class="small">This cannot be undone. Type <b>DELETE</b> to confirm.</p>
          <input type="text" class="fpa-input" id="fpa-del" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Type DELETE to confirm">
          <div class="fpa-err small" id="fpa-del-err" role="alert" hidden></div>
          <div class="grid2" style="margin-top:10px"><button class="btn" data-fpa-d="no">Cancel</button><button class="btn bad" data-fpa-d="yes" disabled>Delete for good</button></div></div>`, (m) => {
          m.dataset.sticky = '1';
          const inp = m.querySelector('#fpa-del'), yes = m.querySelector('[data-fpa-d=yes]'), err = m.querySelector('#fpa-del-err');
          inp.oninput = () => { yes.disabled = inp.value.trim().toUpperCase() !== 'DELETE'; };
          try { inp.focus(); } catch (e) { /* ignore */ }
          let busy = false;
          m.fpBack = () => { if (busy) return true; closeModal(); resolve(false); }; // Back waits while the server is deleting
          m.querySelector('[data-fpa-d=no]').onclick = m.fpBack;
          yes.onclick = async () => {
            busy = true;
            yes.disabled = true; yes.textContent = 'Deleting...';
            const r = await call('DELETE', '/api/account', {}, { timeout: 30000 });
            if (r.status === 401) {
              // signed out from another phone: nothing was deleted, so never say it was
              closeModal();
              await refresh();
              toast('You were signed out, so nothing was deleted. Sign in again to delete your account.');
              resolve(false);
              return;
            }
            if (!r.ok) {
              err.textContent = errText(r, 'Could not delete your account. Nothing was deleted. Try again.'); err.hidden = false;
              busy = false; yes.disabled = false; yes.textContent = 'Delete for good';
              return;
            }
            const gone = user();
            lsSet(ACCT_KEY, { user: null, entitlement: Object.assign({}, EMPTY_ENT), checkedAt: Date.now(), foundersLeft: cache().foundersLeft });
            resetSyncMeta(null);
            if (gone) setLinked(gone.id, false);
            forgetAi();
            closeModal();
            toast('Your account has been deleted.');
            notify();
            resolve(true);
          };
        });
      }
    });
  }

  /** Download everything the server holds for this user. */
  async function exportCloud() {
    if (isOffline()) { toast('You are offline. Try again when you have signal.'); return false; }
    const r = await call('GET', '/api/export', null, { blob: true, timeout: 30000 });
    if (!r.ok || !r.data) { toast(r.status === 401 ? 'Please sign in again.' : errText(r, 'Could not export. Try again.')); return false; }
    const url = URL.createObjectURL(r.data), a = W.document.createElement('a');
    const d = new Date();
    a.href = url; a.download = `formpilot-cloud-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    W.document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Cloud data downloaded');
    return true;
  }

  /* =====================================================================
     Sync
     ===================================================================== */
  function freshMeta(uid) { return { uid: uid || null, rev: 0, base: null, baseTime: 0, fp: null, stampFp: {}, syncedAt: 0, dirty: false, err: null }; }
  function meta() {
    const u = user(), uid = u ? u.id : null;
    const m = W ? lsGet(SYNC_KEY, null) : null;
    if (!isObj(m) || m.uid !== uid) return freshMeta(uid);
    return Object.assign(freshMeta(uid), m);
  }
  function saveMeta(m) { if (!forgotten) lsSet(SYNC_KEY, m); }
  function resetSyncMeta(uid) { lsSet(SYNC_KEY, uid ? freshMeta(uid) : null); }

  let syncTimer = null, retryTimer = null, retryMs = 0, syncing = null, rerun = false, applying = false, gen = 0, tooBigWarned = false;

  /**
   * This phone's workouts are only combined with an account the person agreed to. A sign-in link
   * opened on someone else's phone (or a link from someone else) must not upload that phone's
   * workouts into a stranger's account. Agreed: the account id is in formpilot.linked, or this phone
   * already synced with it, or the phone has no workouts yet (nothing to combine).
   */
  function linkedIds() { const l = W ? lsGet(LINKED_KEY, []) : []; return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; }
  function setLinked(uid, on) {
    if (!uid) return;
    // one account at a time: once this phone's workouts were combined with another account, going back to the
    // first one asks again (or one person's workouts would end up in the other's backup)
    lsSet(LINKED_KEY, on ? [uid] : linkedIds().filter((x) => x !== uid));
  }
  function hasLocalWorkouts() {
    const A = app();
    try {
      const S = A && typeof A.S === 'function' ? A.S() : null;
      if (!S) return false;
      return summarize(S).days > 0 || summarize(S).body > 0;
    } catch (e) { return false; }
  }
  function linkOk() {
    const u = user();
    if (!u) return false;
    if (linkedIds().indexOf(u.id) >= 0) return true;
    const m = W ? lsGet(SYNC_KEY, null) : null;
    if (isObj(m) && m.uid === u.id && num(m.syncedAt) > 0) return true;
    return !hasLocalWorkouts();
  }
  /** Signed in with server Pro, but this phone has not agreed to combine its workouts yet. */
  const needsLinkConsent = () => !!(W && !isLegacyHost() && !staticEdition() && user() && serverPro() && !linkOk());
  let forgotten = false; // "Erase everything" was tapped: no sync and no writes until the reload
  function forgetPhone() { forgotten = true; clearTimeout(syncTimer); clearTimeout(retryTimer); syncTimer = retryTimer = null; }
  const syncEligible = () => !!(W && !forgotten && !isLegacyHost() && !staticEdition() && user() && serverPro() && linkOk());

  /** Save the app state without kicking off another sync (our own writes). */
  function saveQuiet() {
    const A = app();
    if (forgotten || !A || typeof A.save !== 'function') return;
    applying = true;
    try { A.save({ fromSync: true }); } finally { applying = false; }
    // what sync wrote is not a local edit: remember it as the new starting point
    try { if (typeof A.S === 'function') stampEdits(A.S(), true); } catch (e) { /* ignore */ }
  }

  /**
   * Edit-time clocks: after every save, give each top-level key (and each field of the keys merged
   * field by field) that changed since the last save a clock of now. So the clock says when the
   * person made the change, not when the phone next got signal, and an old offline edit does not
   * beat a newer edit on the other phone. quiet: just record the current state (sync's own writes).
   * The first call on a phone only records, so defaults on a fresh install never count as edits.
   */
  function editHashes(S) {
    const o = {};
    stampable(S).forEach((k) => {
      o[k] = hash(canon(S[k]));
      const nested = FIELD_KEYS[k];
      if (!nested || !isObj(S[k])) return;
      Object.keys(S[k]).forEach((f) => {
        if (k === 'plans' && f === '_u') return;
        const v = S[k][f];
        if (nested.indexOf(f) >= 0 && isObj(v)) Object.keys(v).forEach((g) => { o[k + '.' + f + '.' + g] = hash(canon(v[g])); });
        else o[k + '.' + f] = hash(canon(v));
      });
    });
    return o;
  }
  function stampEdits(S, quiet) {
    if (!W || forgotten || !isObj(S)) return false;
    const prev = lsGet(EDITS_KEY, null), cur = editHashes(S), now = Date.now();
    let any = false;
    if (!quiet && isObj(prev)) {
      new Set([...Object.keys(prev), ...Object.keys(cur)]).forEach((p) => {
        if (prev[p] === cur[p]) return;
        if (!isObj(S._clk)) S._clk = {};
        S._clk[p] = Math.max(now, num(S._clk[p]) + 1);
        any = true;
      });
    }
    lsSet(EDITS_KEY, cur);
    return any;
  }

  /** Debounced sync. Integration calls this after every save(). */
  function scheduleSync(delay) {
    if (applying) return;
    const A = app();
    try { if (A && typeof A.S === 'function' && stampEdits(A.S())) saveQuiet(); } catch (e) { /* never block a save */ }
    if (!syncEligible()) return;
    gen++;
    const m = meta();
    if (!m.dirty) { m.dirty = true; saveMeta(m); }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncTimer = null; syncNow(); }, delay == null ? SYNC_DEBOUNCE : delay);
  }

  /** Pull, merge, push. Resolves { ok, reason?, changed? }. Never throws. */
  function syncNow() {
    if (!syncEligible()) return Promise.resolve({ ok: false, reason: user() ? 'not_pro' : 'signed_out' });
    if (syncing) { rerun = true; return syncing; }
    clearTimeout(syncTimer); syncTimer = null;
    clearTimeout(retryTimer); retryTimer = null;
    syncing = doSync().catch((e) => ({ ok: false, reason: 'error', error: String(e && e.message || e) })).then((res) => {
      syncing = null;
      if (res.ok) retryMs = 0;
      if (rerun) { rerun = false; if (meta().dirty) scheduleSync(1000); }
      else if (!res.ok && res.retry && meta().dirty && !isOffline()) {
        retryMs = Math.min(Math.max(retryMs * 2, 15000), 5 * MIN);
        retryTimer = setTimeout(() => { retryTimer = null; syncNow(); }, retryMs);
      }
      try { if (W && typeof W.dispatchEvent === 'function' && typeof CustomEvent === 'function') W.dispatchEvent(new CustomEvent('fpaccount:sync', { detail: res })); } catch (e) { /* ignore */ }
      softRerender(/^#\/account\b/);
      return res;
    });
    return syncing;
  }

  async function doSync() {
    const A = app();
    if (!A || typeof A.S !== 'function') return { ok: false, reason: 'no_app' };
    if (isOffline()) return { ok: false, reason: 'offline' };
    const S = A.S();
    const m0 = meta();
    const stamped = new Set(stampClocks(S, m0.fp, { stampFp: m0.stampFp, since: m0.baseTime }));
    if (stamped.size) { saveMeta(m0); saveQuiet(); }
    const g = await call('GET', '/api/sync', null, { timeout: 30000 });
    if (!g.ok) return failed(g);
    return reconcile(num(g.data && g.data.rev), g.data && isObj(g.data.state) ? g.data.state : null, 0, stamped);
  }

  async function reconcile(remoteRev, remoteState, attempt, stamped) {
    const A = app(), S = A.S(), m = meta();
    let changed = false;
    if (!remoteState) {
      if (stampClocks(S, null, { seed: true }).length) saveQuiet();
    } else {
      // The base is only trusted when the server moved forward from the revision we agreed on.
      const baseOk = !!m.base && m.rev > 0 && remoteRev >= m.rev;
      const merged = mergeState(S, remoteState, baseOk ? { base: m.base, baseTime: m.baseTime } : null);
      // the cloud copy never holds an age under 18 (cloudCopy), so an empty one there does not clear it here: the safety notes need it
      const young = cloudCopy(S) !== S ? S.profile.age : null;
      if (young && isObj(merged.profile) && merged.profile.age == null) merged.profile.age = young;
      if (!sameData(S, merged)) { applyInPlace(S, merged); changed = true; }
      // a local edit made while the request was in flight still deserves a clock
      const late = stampClocks(S, m.fp, { remote: remoteState, skip: stamped, stampFp: m.stampFp, since: m.baseTime });
      if (late.length) saveMeta(m);
      if (changed || late.length) saveQuiet();
    }
    const now = Date.now();
    if (remoteState && sameData(cloudCopy(S), remoteState)) {
      agree(remoteRev, baseOf(S, now), fpOf(S), now, false);
      return done({ ok: true, changed });
    }
    const startGen = gen;
    const body = JSON.stringify({ baseRev: remoteRev, state: cloudCopy(S) });
    if (body.length > MAX_SYNC_BYTES) {
      const mm = meta(); mm.err = 'too_big'; saveMeta(mm);
      if (!tooBigWarned) { tooBigWarned = true; toast('Your data is too big for cloud backup. Export a backup file in Settings.'); }
      return done({ ok: false, reason: 'too_big', changed });
    }
    const pushedBase = baseOf(S, now), pushedFp = fpOf(S);
    const p = await call('PUT', '/api/sync', null, { rawBody: body, timeout: 30000 });
    if (p.ok) {
      const rev = num(p.data && p.data.rev) || remoteRev + 1;
      agree(rev, pushedBase, pushedFp, now, gen !== startGen);
      return done({ ok: true, changed, pushed: true });
    }
    if (p.status === 409 && attempt === 0 && p.data) {
      return reconcile(num(p.data.rev), isObj(p.data.state) ? p.data.state : null, 1, stamped).then((r) => { r.changed = r.changed || changed; return r; });
    }
    return failed(p, changed);
  }

  function agree(rev, base, fp, at, stillDirty) {
    const m = meta();
    m.rev = rev; m.base = base; m.baseTime = at; m.fp = fp; m.stampFp = {}; m.syncedAt = Date.now(); m.err = null; m.dirty = !!stillDirty;
    saveMeta(m);
    if (m.uid && linkedIds().some((x) => x !== m.uid)) lsSet(LINKED_KEY, linkedIds().filter((x) => x === m.uid));
  }
  function done(res) {
    if (res.changed) {
      try { if (W && typeof W.dispatchEvent === 'function' && typeof CustomEvent === 'function') W.dispatchEvent(new CustomEvent('fpaccount:merged')); } catch (e) { /* ignore */ }
      // refresh read-only screens; never the workout screens (route() scrolls to the top)
      softRerender(/^#\/(plan|progress|settings|plans|profile|lib)\b/);
    }
    return res;
  }
  function failed(r, changed) {
    const m = meta();
    if (r.status === 401 || r.status === 402) {
      m.err = r.status === 401 ? 'signed_out' : 'not_pro'; saveMeta(m);
      refresh();
      return done({ ok: false, reason: m.err, changed: !!changed });
    }
    m.err = r.offline ? 'offline' : 'failed'; saveMeta(m);
    return done({ ok: false, reason: m.err, retry: !r.offline, changed: !!changed });
  }

  function syncStatus() {
    const m = meta();
    return { enabled: syncEligible(), syncing: !!syncing, syncedAt: m.syncedAt || 0, dirty: !!m.dirty, error: m.err || null, rev: m.rev };
  }

  /* =====================================================================
     Paywall
     ===================================================================== */
  const FEATURES = {
    plans: { title: 'Switch between plans', body: 'Free includes one ready-made plan. Pro lets you switch to any plan whenever you like. Your history always stays.', points: ['Every ready-made plan', 'Switch any time', 'All your logged workouts carry over'] },
    builder: { title: 'Build more plans', body: 'Free lets you build one plan with up to 4 training days. Pro removes the limits.', points: ['Unlimited custom plans', 'Up to 6 training days a week', 'Mix your plans with the ready-made ones'] },
    coach: { title: 'Full voice coach', body: 'The recorded coach counts the tempo of every rep with you, so you can keep your eyes off the screen. The rest timer voice stays free.', points: ['Tempo cues on every rep', 'Matches each exercise demo', 'Works offline'] },
    history: { title: 'Your full history', body: 'Free shows your last 4 weeks. Pro shows every workout you have logged, with charts. Older workouts are still saved on this phone either way.', points: ['Every workout, all time', 'Volume and weight charts', 'Older workouts stay on this phone either way'] },
    body: { title: 'Body measurements', body: 'Track bodyweight, waist, chest and arm and see how they change over time.', points: ['Simple weekly log', 'See how each one changes', 'Stays on your phone'] },
    progression: { title: 'Smart weight suggestions', body: 'Pro tells you when you are ready to add weight, based on your last sessions. It never goes past your safety caps.', points: ['Clear next-weight tips', 'Respects your weight caps', 'Small, safe jumps'] },
    swaps: { title: 'Exercise swaps and suggestions', body: 'Swap an exercise for a similar one when a machine is busy, and get suggestions to keep training fresh.', points: ['On the back-friendly 6-day plan', 'Same muscles, new exercise', 'Try it for a week, then decide'] },
    targets: { title: 'Daily food and water targets', body: 'Pro estimates how much to eat and drink each day for your goal, from your height, weight and training days.', points: ['Calories for your goal', 'Protein and water', 'Updates when your weight changes'] },
    sync: { title: 'Cloud backup and sync', body: 'Back up your workouts automatically and use FormPilot on more than one phone.', points: ['Automatic backup when online', 'Same data on every phone', 'Nothing lost if you change phones'] },
    ai: { title: 'AI coach', body: 'Ask your coach questions about your training, get a short weekly review of your progress, and describe a program in your own words. Replies are generated by DeepSeek AI and can be wrong.', points: ['Answers about your plan and lifts', 'A weekly review with one-tap changes', 'Build a program from plain words'] },
  };

  /** Show the Pro modal for a feature key. */
  function paywall(featureKey) {
    const f = FEATURES[featureKey] || { title: 'A Pro feature', body: 'This is part of FormPilot Pro.', points: [] };
    if (staticEdition()) {
      modal(`<div class="fpa fpa-paywall" data-feature="${esc(featureKey || '')}"><h2>${esc(f.title)}</h2><p>${esc(f.body)}</p>
        <p class="small mute">This is part of FormPilot Pro, which is coming soon. Safety features are always free.</p>
        <button class="btn block" data-fpa-pw="close">OK</button></div>`, (m) => { m.querySelector('[data-fpa-pw=close]').onclick = closeModal; });
      return;
    }
    modal(`<div class="fpa fpa-paywall" data-feature="${esc(featureKey || '')}">
      <div class="fpa-kicker">FormPilot Pro</div>
      <h2>${esc(f.title)}</h2>
      <p>${esc(f.body)}</p>
      ${f.points.length ? `<ul class="fpa-ticks">${f.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      <p class="small mute">${twa() ? 'Safety features are always free.' : '$19.99/year or $2.99/month, with a 7-day free trial for new subscribers. Safety features are always free.'}</p>
      <div class="grid2"><button class="btn" data-fpa-pw="close">Not now</button><button class="btn pri" data-fpa-pw="go">See Pro</button></div></div>`, (m) => {
      m.querySelector('[data-fpa-pw=close]').onclick = closeModal;
      m.querySelector('[data-fpa-pw=go]').onclick = () => { closeModal(); W.location.hash = '#/pro'; };
    });
  }
  /** true when Pro; otherwise opens the paywall for that feature and returns false. */
  function requirePro(featureKey) { if (isPro()) return true; paywall(featureKey); return false; }

  /* =====================================================================
     Views
     ===================================================================== */
  function fmtDate(v, utc) {
    const d = new Date(v);
    const o = { day: 'numeric', month: 'short', year: 'numeric' };
    if (utc) o.timeZone = 'UTC';
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, o);
  }
  function relTime(ms) {
    if (!ms) return 'never';
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 45) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return m === 1 ? '1 minute ago' : `${m} minutes ago`;
    const h = Math.round(m / 60); if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
    const d = Math.round(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`;
  }
  const PLAN_NAME = { monthly: 'Pro monthly', yearly: 'Pro yearly', lifetime: 'Pro for life (founders deal)', comp: 'Pro, on the house' };

  /* ---------- Google Play (the Android app) ---------- */
  /** Running inside the Android app (FPPlay, PHASE3-SPEC 10). Pro is then sold only through Google Play:
   * no Stripe buttons, no web prices, no "buy on the website". */
  function twa() {
    const P = W && W.FPPlay;
    try { return !!(P && typeof P.isTwa === 'function' && typeof P.purchase === 'function' && P.isTwa()); } catch (e) { return false; }
  }
  const PLAY_PACKAGE = 'com.metasysltd.formpilot';
  function playManageUrl(sku) {
    const P = W && W.FPPlay;
    if (P && typeof P.manageUrl === 'function') { try { return P.manageUrl(sku); } catch (e) { /* fall through */ } }
    const base = 'https://play.google.com/store/account/subscriptions';
    return sku && sku !== 'pro_lifetime' ? `${base}?sku=${encodeURIComponent(sku)}&package=${PLAY_PACKAGE}` : `${base}?package=${PLAY_PACKAGE}`;
  }
  const playManageHtml = (sku) => `<a class="btn block" href="${esc(playManageUrl(sku))}" target="_blank" rel="noopener">Manage or cancel in Google Play</a>`;
  /** The plan bought through Google Play, shown or underneath free Pro: 'monthly' | 'yearly' | 'lifetime' | null. */
  function playPlanOf(c) {
    if (c.store === 'play' && ['monthly', 'yearly', 'lifetime'].indexOf(c.entitlement.plan) >= 0) return c.entitlement.plan;
    if (c.paid && c.paid.store === 'play') return c.paid.plan;
    return null;
  }
  const playSkuOf = (c, plan) => c.playSku || (plan ? 'pro_' + plan : null);
  /** Pro (or a subscription underneath free Pro) bought on the website. */
  const stripeBought = (c) => c.store === 'stripe' || !!(c.paid && c.paid.store === 'stripe');
  const WEB_MANAGED = 'You bought Pro on our website, so it is managed there.';

  function planStatusHtml(ent, stale, paid, c) {
    c = c || cache();
    const inTwa = twa();
    const viaPlay = c.store === 'play';
    if (!ent.pro || stale) {
      const ended = ent.status === 'canceled' || ent.status === 'unpaid' || ent.status === 'incomplete_expired';
      return `<div class="fpa-line"><b>Free</b>${ended ? '<div class="small mute">Your Pro subscription has ended.</div>' : ''}${stale && ent.pro ? '<div class="small mute">Connect to the internet so we can confirm your Pro.</div>' : ''}</div>`;
    }
    // Free Pro end dates are the end of a day in UTC (set on the admin page): show that same day.
    const until = ent.until ? fmtDate(ent.until, ent.plan === 'comp') : '';
    let sub = '';
    if (ent.plan === 'comp' && paid && paid.willBill) {
      // Free Pro on top of a subscription that still charges: say so plainly.
      const when = paid.until ? fmtDate(paid.until) : '';
      const playBill = paid.store === 'play';
      const kind = inTwa || playBill ? (paid.plan === 'monthly' ? 'monthly' : 'yearly') : paid.plan === 'monthly' ? '$2.99/month' : '$19.99/year';
      const what = paid.status === 'trialing' ? `Your free trial still turns into a paid ${kind} plan${when ? ` on ${when}` : ''}` : `Your paid ${paid.plan === 'monthly' ? 'monthly' : 'yearly'} subscription is still active${when ? ` and renews on ${when}` : ''}`;
      const how = playBill ? 'Cancel it in Google Play if you do not need it.' : inTwa ? 'It is managed on our website, so cancel it there if you do not need it.' : 'Open Manage billing to cancel it if you do not need it.';
      return `<div class="fpa-line"><b>${esc(PLAN_NAME.comp)}</b><div class="small mute">${esc(until ? `Free Pro until ${until}.` : 'Free Pro, no end date.')}</div></div>`
        + `<div class="yellowcard small"><b>You are still being charged.</b> ${esc(what)}. ${esc(how)}</div>`
        + (playBill && paid.plan !== 'lifetime' ? `<div style="margin-top:8px">${playManageHtml(playSkuOf(c, paid.plan))}</div>` : '');
    }
    if (ent.plan === 'lifetime') sub = 'No renewal needed.';
    else if (ent.plan === 'comp') sub = until ? `Free Pro until ${until}.` : 'No renewal needed.';
    else if (ent.cancelAtPeriodEnd) sub = until ? `Pro ends on ${until}. You will not be charged again.` : 'Pro ends at the end of this period. You will not be charged again.';
    else if (ent.status === 'trialing') sub = !until ? 'Free trial.' : inTwa || viaPlay ? `Free trial until ${until}. After that it renews unless you cancel.` : `Free trial until ${until}. After that you pay ${ent.plan === 'monthly' ? '$2.99/month' : '$19.99/year'} unless you cancel.`;
    else if (ent.status === 'past_due') sub = until ? `Pro until ${until}.` : '';
    else if (until) sub = `Paid through ${until}.`;
    const name = (PLAN_NAME[ent.plan] || 'Pro') + (viaPlay && ent.plan !== 'comp' ? ' (Google Play)' : '');
    let h = `<div class="fpa-line"><b>${esc(name)}</b>${sub ? `<div class="small mute">${esc(sub)}</div>` : ''}</div>`;
    if (ent.status === 'past_due') {
      if (viaPlay) h += `<div class="yellowcard small"><b>Your last payment did not go through.</b> Update your payment method in Google Play to keep Pro.<div style="margin-top:8px">${playManageHtml(playSkuOf(c, ent.plan))}</div></div>`;
      else if (inTwa) h += `<div class="yellowcard small"><b>Your last payment did not go through.</b> ${esc(WEB_MANAGED)}</div>`;
      else h += `<div class="yellowcard small"><b>Your last payment did not go through.</b> Update your card in Manage billing to keep Pro.</div>`;
    }
    return h;
  }

  function flashHtml() {
    const k = flashKind();
    if (k === 'signedin') return `<div class="infocard small fade-in"><b>You are signed in.</b>${serverPro() ? ' Your Pro is active on this phone.' : ''}</div>`;
    if (k === 'expired') return `<div class="warncard small fade-in"><b>That sign-in link has expired or was already used.</b> Enter your email below to get a new one.</div>`;
    if (k === 'needsignin') return `<div class="infocard small fade-in"><b>Sign in first.</b> After you sign in we will take you back to pick your plan.</div>`;
    if (k === 'checkout') {
      if (serverPro()) return `<div class="infocard small fade-in"><b>Welcome to Pro.</b> Thank you for supporting FormPilot.</div>`;
      if (polling) return `<div class="infocard small fade-in"><span class="fpa-spin" aria-hidden="true"></span> <b>Confirming your payment...</b> This takes a few seconds.</div>`;
      return `<div class="yellowcard small fade-in"><b>Payment received.</b> Pro can take a minute to switch on.<div style="margin-top:8px"><button class="btn sm" data-fpa="recheck">Check again</button></div></div>`;
    }
    return '';
  }

  function signedOutHtml() {
    const sent = ssGet(SIGNIN_KEY);
    let h = '';
    if (isObj(sent) && sent.email && Date.now() - num(sent.at) < 15 * MIN) {
      const wait = Math.max(0, 30 - Math.round((Date.now() - num(sent.at)) / 1000));
      h += `<div class="card fpa-sent">
        <h3>Check your email</h3>
        <p class="small">We sent a sign-in link and a code to <b>${esc(sent.email)}</b>. Both work for 15 minutes.</p>
        <form data-fpa-form="code" class="fpa-code-form" novalidate>
          <label class="f" for="fpa-code">Check your email for a 6-digit code. On iPhone, type the code here instead of tapping the link.</label>
          <input type="text" id="fpa-code" class="fpa-input fpa-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="7" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="123456" aria-describedby="fpa-code-err">
          <div class="fpa-err small" id="fpa-code-err" role="alert" hidden></div>
          <button class="btn pri block" type="submit" style="margin-top:10px" ${isOffline() ? 'disabled' : ''}>Sign in</button>
        </form>
        <p class="small mute">Nothing there? Check your spam folder.</p>
        ${sent.devCode ? `<p class="small mute">Development code: <b>${esc(sent.devCode)}</b></p>` : ''}
        ${sent.devLink ? `<a class="btn block" href="${esc(sent.devLink)}">Open sign-in link (development only)</a>` : ''}
        <div class="grid2" style="margin-top:8px"><button class="btn sm" data-fpa="resend" ${wait ? `disabled data-wait="${wait}"` : ''}>${wait ? `Send again in ${wait}s` : 'Send again'}</button><button class="btn sm ghost" data-fpa="change-email">Use a different email</button></div>
      </div>`;
    } else {
      h += `<div class="card">
        <h3>Sign in or create an account</h3>
        <p class="small mute" style="margin-top:0">No password needed. We email you a link and a 6-digit code that sign you in.</p>
        <form data-fpa-form="signin" novalidate>
          <label class="f" for="fpa-email">Email</label>
          <input type="email" id="fpa-email" class="fpa-input" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="254" placeholder="you@example.com" value="${esc(isObj(sent) ? sent.email || '' : '')}">
          <div class="fpa-err small" id="fpa-email-err" role="alert" hidden></div>
          <button class="btn pri block" type="submit" style="margin-top:10px" ${isOffline() ? 'disabled' : ''}>Email me a sign-in code</button>
        </form>
      </div>`;
    }
    h += `<div class="card"><h3>What an account gives you</h3>
      <ul class="fpa-ticks small"><li>Go Pro and keep it on every phone you sign in on</li><li>Cloud backup and sync of your workouts (Pro)</li><li>Restore your purchase if you change phones</li></ul>
      <p class="small mute" style="margin-bottom:0">You can keep using FormPilot without an account. Your workouts stay on this phone.</p></div>`;
    return h;
  }

  function signedInHtml(c) {
    const ent = c.entitlement, pro = serverPro(), stale = ent.pro && !pro, early = !pro && grandfathered();
    const st = syncStatus();
    let h = `<div class="card"><div class="row between"><div class="grow"><div class="small mute">Signed in as</div><b class="fpa-email">${esc(c.user.email)}</b></div><span class="chip ${pro || early ? 'acc' : ''}">${pro ? 'Pro' : early ? 'Early user' : 'Free'}</span></div></div>`;
    const inTwa = twa(), playPlan = playPlanOf(c), playSub = playPlan === 'monthly' || playPlan === 'yearly';
    // Stripe's billing portal: on the website only, and not for Pro that comes from Google Play
    const billing = !inTwa && (c.hasBilling || (pro && ent.plan !== 'comp' && c.store !== 'play'));
    const stripeLifetime = ent.plan === 'lifetime' && c.store !== 'play';
    h += `<div class="card"><h3>Your plan</h3>${planStatusHtml(ent, stale, c.paid, c)}
      ${billing ? `<button class="btn block" data-fpa="portal" style="margin-top:10px">${stripeLifetime ? 'Receipts and billing' : 'Manage billing'}</button><div class="small mute" style="margin-top:6px">${stripeLifetime ? 'See your receipt and payment details.' : 'Change plan, update your card or cancel. Cancel any time in Settings.'}</div>` : ''}
      ${playSub && !(ent.status === 'past_due' && c.store === 'play') && !(ent.plan === 'comp' && c.paid && c.paid.willBill) ? `<div style="margin-top:10px">${playManageHtml(playSkuOf(c, playPlan))}</div><div class="small mute" style="margin-top:6px">Change plan or cancel any time in Google Play.</div>` : ''}
      ${inTwa && pro && !playPlan && stripeBought(c) && !(ent.plan === 'comp' && c.paid && c.paid.willBill) ? `<div class="small mute" style="margin-top:10px">${esc(WEB_MANAGED)}</div>` : ''}
      ${pro && (ent.plan === 'monthly' || ent.plan === 'yearly') && c.foundersLeft > 0 ? `<a class="btn sm ghost block" href="#/pro" style="margin-top:8px">${inTwa ? 'Switch to founders lifetime' : 'Switch to founders lifetime ($39 once)'}</a>` : ''}
      ${!pro ? `<a class="btn pri block" href="#/pro" style="margin-top:10px">See Pro</a>` : ''}</div>`;
    if (inTwa) {
      h += `<div class="card"><h3>Google Play purchases</h3><div class="small mute">Bought Pro in this app on another phone, or after reinstalling? Restore it here.</div>
        <button class="btn block" data-fpa="play-restore" style="margin-top:10px" ${isOffline() ? 'disabled' : ''}>Restore Google Play purchases</button></div>`;
    }
    if (needsLinkConsent()) {
      h += `<div class="yellowcard fpa-link"><h3>Back up this phone's workouts?</h3>
        <p class="small">Combine the workouts on this phone with the account <b>${esc(c.user.email)}</b>? They will back up to it and mix with workouts from other phones on this account.</p>
        <p class="small mute">If this is not your account, choose No. Nothing is uploaded.</p>
        <div class="grid2"><button class="btn" data-fpa="link-no">No, sign out</button><button class="btn pri" data-fpa="link-yes">Yes, combine</button></div></div>`;
    }
    if (early) h += EARLY_NOTE;
    if (pro && !needsLinkConsent()) {
      const errLine = st.error === 'offline' ? 'Waiting for signal to back up.' : st.error === 'too_big' ? 'Your data is too big for cloud backup. Export a backup file in Settings.' : st.error ? 'The last backup did not finish. It will try again.' : '';
      h += `<div class="card"><h3>Cloud backup</h3>
        <div class="small">On. Your workouts back up automatically when you have signal.</div>
        <div class="small mute" style="margin-top:4px" data-fpa-synced>${st.syncing ? 'Syncing...' : st.syncedAt ? `Last synced ${esc(relTime(st.syncedAt))}` : 'Not synced yet'}${st.dirty && !st.syncing && st.syncedAt ? '. New changes waiting.' : ''}</div>
        ${errLine ? `<div class="small" style="color:var(--warn);margin-top:4px">${esc(errLine)}</div>` : ''}
        <button class="btn block" data-fpa="sync" style="margin-top:10px" ${isOffline() || st.syncing ? 'disabled' : ''}>Sync now</button></div>`;
    } else {
      h += `<div class="card"><h3>Cloud backup</h3><div class="small mute">Back up your workouts and use them on more than one phone. Part of Pro.</div></div>`;
    }
    h += `<div class="card"><h3>Your data</h3><div class="small mute">Download a copy of everything stored in your account.</div>
      <button class="btn block" data-fpa="export" style="margin-top:10px" ${isOffline() ? 'disabled' : ''}>Export my cloud data</button></div>`;
    h += `<div class="grid2"><button class="btn" data-fpa="signout" ${isOffline() ? 'disabled' : ''}>Sign out</button><button class="btn ghost fpa-danger" data-fpa="delete" ${isOffline() ? 'disabled' : ''}>Delete account</button></div>`;
    if (c.checkedAt) h += `<p class="small mute fpa-center">Account checked ${esc(relTime(c.checkedAt))}</p>`;
    return h;
  }

  /** #/account and #/pro in the static edition: one calm line, nothing that needs the server. */
  function comingSoonHtml(title) {
    return `<div class="fpa"><h1>${esc(title)}</h1>${grandfathered() ? '<div class="infocard small fpa-early"><b>Early user:</b> Pro features are on for this phone.</div>' : ''}
      <div class="card"><p style="margin-top:0">${esc(COMING_SOON)}</p><p class="small mute" style="margin-bottom:0">Everything else works now, and your workouts are saved on this phone. Use Export backup in Settings now and then so nothing is lost.</p></div></div>`;
  }

  /** #/account */
  function viewAccount() {
    if (staticEdition()) return comingSoonHtml('Account');
    const c = cache();
    let h = `<h1>Account</h1>${flashHtml()}`;
    if (isOffline()) h += `<div class="yellowcard small"><b>You are offline.</b> Your workouts keep saving on this phone. Account changes need a connection.</div>`;
    if (!c.user && grandfathered()) h += EARLY_NOTE;
    h += c.user ? signedInHtml(c) : signedOutHtml();
    return `<div class="fpa">${h}</div>`;
  }

  let proPlan = null;
  /** #/pro */
  function viewPro() {
    if (staticEdition()) return comingSoonHtml('FormPilot Pro');
    const c = cache(), pro = serverPro(), left = c.foundersLeft;
    if (!proPlan) proPlan = pendingPlan() || 'yearly';
    if (proPlan === 'lifetime' && left === 0) proPlan = 'yearly';
    const rows = [
      ['Ready-made plans', '1 active plan', 'All plans, switch any time'],
      ['Build your own plan', '1 plan, up to 4 days', 'Unlimited plans and days'],
      ['Video demos, set logging, rest timer', 'Yes', 'Yes'],
      ['Pain button and safety limits', 'Yes', 'Yes'],
      ['Recorded voice coach', 'Rest timer only', 'Full tempo coach'],
      ['Progress history', 'Last 4 weeks', 'Everything, plus body log'],
      ['Smart weight suggestions', 'No', 'Yes'],
      ['Exercise swaps and suggestions (back-friendly 6-day plan)', 'No', 'Yes'],
      ['Cloud backup and sync', 'No', 'Yes'],
      ['Ads', 'Small banner, never mid-workout', 'None'],
    ];
    if (aiEnabled()) rows.splice(rows.length - 2, 0, ['AI coach (DeepSeek)', 'No', 'Yes']);
    const inTwa = twa(), playPlan = playPlanOf(c);
    let h = `<h1>FormPilot Pro</h1><p class="mute" style="margin-top:2px">The full coach, every plan, and your history backed up. Safety features stay free for everyone.</p>`;
    if (!pro && grandfathered()) h += EARLY_NOTE;
    const upgrade = pro && (c.entitlement.plan === 'monthly' || c.entitlement.plan === 'yearly') && left > 0;
    if (pro) {
      let manage = '';
      const ent = c.entitlement, comp = ent.plan === 'comp';
      const chargedUnderComp = comp && c.paid && c.paid.willBill; // planStatusHtml already says how to cancel
      if ((playPlan === 'monthly' || playPlan === 'yearly') && !chargedUnderComp && !(ent.status === 'past_due' && c.store === 'play')) manage = `<div style="margin-top:10px">${playManageHtml(playSkuOf(c, playPlan))}</div>`;
      else if (inTwa) manage = !playPlan && !comp && stripeBought(c) ? `<p class="small mute" style="margin:10px 0 0">${esc(WEB_MANAGED)}</p>` : '';
      else if (c.hasBilling || (!comp && c.store !== 'play')) manage = '<button class="btn block" data-fpa="portal" style="margin-top:10px">Manage billing</button>';
      h += `<div class="infocard"><h3>You have Pro</h3>${planStatusHtml(ent, false, c.paid, c)}${manage}</div>`;
    }
    if (upgrade && inTwa) {
      // the Google Play price fills in when it loads (mountPro); the card stays hidden without it
      h += `<div class="card" data-fpplay-lifetime hidden><h3>Pay once instead</h3><p class="small" data-fpplay-lt-text></p>
        <button class="btn pri block" data-fpa="play-lifetime" ${isOffline() ? 'disabled' : ''}>Buy lifetime with Google Play</button></div>`;
    } else if (upgrade) {
      h += `<div class="card"><h3>Pay once instead</h3><p class="small">Switch to the founders lifetime deal for $39 once. Only ${left} left. Your subscription stops renewing and you keep Pro for as long as FormPilot runs.</p>
        <button class="btn pri block" data-fpa="lifetime" ${isOffline() ? 'disabled' : ''}>Buy lifetime for $39 once</button></div>`;
    }
    // the plans and the button come first; what each one includes is right under them
    const compare = `<h2>Free and Pro compared</h2><div class="card fpa-table-wrap"><table class="fpa-table"><thead><tr><th></th><th>Free</th><th class="fpa-pro-col">Pro</th></tr></thead><tbody>
      ${rows.map(([a, f, p]) => `<tr><td>${esc(a)}</td><td class="mute">${esc(f)}</td><td class="fpa-pro-col">${esc(p)}</td></tr>`).join('')}</tbody></table></div>`;
    if (pro) h += compare;
    if (!pro && inTwa) {
      // Android app: Google Play prices, subscription terms, buy and restore (play.js)
      h += W.FPPlay.plansHtml({ signedIn: !!c.user, foundersLeft: left, pro: false });
      if (!c.user) h += '<p class="small mute fpa-center">Already have Pro? <a href="#/account">Sign in to restore it</a>.</p>';
    } else if (!pro) {
      const soldOut = left === 0;
      h += `<div class="fpa-plans" role="radiogroup" aria-label="Choose a plan">
        ${planOpt('yearly', 'Yearly', '$19.99/year', 'Works out to $1.67 a month', 'Best value')}
        ${planOpt('monthly', 'Monthly', '$2.99/month', 'Billed every month')}
        ${planOpt('lifetime', 'Founders lifetime', '$39 once', soldOut ? 'Sold out' : typeof left === 'number' ? `Only ${left} left at this price. Pro for as long as FormPilot runs.` : 'For the first 200 buyers. Pro for as long as FormPilot runs.', null, soldOut)}
      </div>
      <p class="small mute fpa-center" data-fpa-trial>${proPlan === 'lifetime' ? 'One payment. No subscription.' : 'New subscribers get a 7-day free trial. Cancel any time in Settings.'}</p>
      <button class="btn pri block" data-fpa="checkout" ${isOffline() ? 'disabled' : ''}>${esc(ctaLabel())}</button>
      ${isOffline() ? '<p class="small fpa-center" style="color:var(--warn)">You are offline. Connect to the internet to go Pro.</p>' : ''}
      ${!c.user ? '<p class="small mute fpa-center">Already have Pro? <a href="#/account">Sign in to restore it</a>.</p>' : ''}
      <p class="small mute fpa-center">Payments are handled by Stripe. FormPilot never sees your card number.</p>`;
    }
    if (!pro) h += compare;
    return `<div class="fpa fpa-pro">${h}</div>`;
  }
  /** The AI coach is switched on on the server (FPAI status). */
  function aiEnabled() { const A = W && W.FPAI; try { return !!(A && typeof A.enabled === 'function' && A.enabled()); } catch (e) { return false; } }
  function planOpt(id, name, price, sub, badge, disabled) {
    const on = proPlan === id && !disabled;
    return `<button type="button" class="fpa-plan${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-plan="${id}" ${disabled ? 'disabled' : ''}>
      ${badge ? `<span class="fpa-badge">${esc(badge)}</span>` : ''}<b>${esc(name)}</b><span class="fpa-price">${esc(price)}</span><span class="small mute">${esc(sub)}</span></button>`;
  }
  function ctaLabel() {
    // not signed in yet: the trial is for new subscribers, the line above the button says so
    if (!user()) return proPlan === 'lifetime' ? 'Continue' : 'Start 7-day free trial';
    return proPlan === 'lifetime' ? 'Buy for $39 once' : proPlan === 'monthly' ? 'Go Pro for $2.99/month' : 'Go Pro for $19.99/year';
  }

  /* ---------- migration from the old address ---------- */
  /** HTML for the "new home" card. Empty everywhere except the old github.io address. */
  function maybeMigrateBanner() {
    if (!isLegacyHost() || staticEdition()) return '';
    const done = W ? lsGet(MIGRATED_KEY, null) : null;
    if (isObj(done)) {
      return `<div class="infocard fpa fpa-migrate"><h3>FormPilot has a new home</h3>
        <p class="small">You moved your workouts on ${esc(fmtDate(done.at))}. Open FormPilot at its new address and add it to your home screen.</p>
        <a class="btn pri block" href="${esc(appUrl())}/">Open the new FormPilot</a>
        <button class="btn sm ghost block" data-fpa="migrate" style="margin-top:6px">Move my workouts again</button></div>`;
    }
    return `<div class="infocard fpa fpa-migrate"><h3>FormPilot has a new home</h3>
      <p class="small">FormPilot now lives at <b>${esc(appUrl().replace(/^https?:\/\//, ''))}</b>. Move your workouts there in one tap, then add the new address to your home screen.</p>
      <button class="btn pri block" data-fpa="migrate">Move my workouts</button>
      <p class="small mute" style="margin-bottom:0">Your workouts also stay here. No signal? Use Export backup in Settings and import the file there.</p></div>`;
  }

  async function migrate(btn) {
    const A = app();
    if (!A) return;
    if (isOffline()) { toast('You are offline. Connect to the internet to move your workouts.'); return; }
    const label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Moving...'; }
    const body = JSON.stringify({ state: cloudCopy(A.S()) });
    if (body.length > MAX_SYNC_BYTES) {
      toast('Too much data to move this way. Use Export backup in Settings instead.');
      if (btn) { btn.disabled = false; btn.textContent = label; }
      return;
    }
    const r = await call('POST', '/api/migrate', null, { rawBody: body, credentials: 'omit', timeout: 30000 });
    if (r.ok && r.data && typeof r.data.code === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(r.data.code)) {
      lsSet(MIGRATED_KEY, { at: Date.now() });
      W.location.href = `${appUrl()}/#/import/${encodeURIComponent(r.data.code)}`;
      return;
    }
    toast(errText(r, 'Could not move your workouts. Try again, or use Export backup in Settings.'));
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }

  /* ---------- import (#/import/<code>) ---------- */
  function summarize(st) {
    const ss = isObj(st && st.sessions) ? st.sessions : {};
    let days = 0, sets = 0, last = null;
    Object.keys(ss).forEach((k) => {
      const s = ss[k]; if (!isObj(s)) return;
      const n = Object.values(isObj(s.sets) ? s.sets : {}).reduce((a, l) => a + arr(l).filter(Boolean).length, 0);
      if (n || s.done) { days++; sets += n; if (!last || k > last) last = k; }
    });
    return { days, sets, last, body: arr(st && st.body).length };
  }
  function niceDay(k) {
    if (!k) return '';
    const [y, m, d] = k.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return isNaN(dt.getTime()) ? k : dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  const validCode = (code) => typeof code === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(code);

  function viewImport(code) {
    if (staticEdition()) return `<div class="fpa"><h1>Bring your workouts over</h1><div class="card">Moving workouts with a code is coming soon. For now, use Export backup on the other phone and Import in Settings here.</div></div>`;
    return `<div class="fpa"><h1>Bring your workouts over</h1>
      <div id="fpa-import" class="card" aria-live="polite">${validCode(code) ? '<span class="fpa-spin" aria-hidden="true"></span> Loading your workouts...' : 'This link is not complete. Go back to the old FormPilot and tap Move my workouts again.'}</div></div>`;
  }

  /** iPhone Safari tab (not the home-screen app): the two keep separate storage. */
  function iosBrowserTab() {
    try {
      const n = W.navigator || {};
      const ios = /iPhone|iPad|iPod/.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
      const standalone = n.standalone === true || (W.matchMedia && W.matchMedia('(display-mode: standalone)').matches);
      return ios && !standalone;
    } catch (e) { return false; }
  }

  async function mountImport(code) {
    if (staticEdition()) return;
    const box = W.document.getElementById('fpa-import');
    if (!box || !validCode(code)) return;
    let st = null;
    const pend = lsGet(IMPORT_KEY, null);
    if (isObj(pend) && pend.code === code && isObj(pend.state) && Date.now() - num(pend.at) < 2 * DAY) st = pend.state;
    // On iPhone the move link opens in Safari, whose storage is not the home-screen app's. Fetching here
    // would use up the one-time code in the wrong place, so show the code to paste into the app instead.
    if (!st && iosBrowserTab() && !lsGet('formpilot.importHere', false)) {
      box.innerHTML = `<h3>Use this code in the FormPilot app</h3>
        <p class="small">On iPhone, the home-screen app keeps its own data. Open FormPilot from your home screen, go to Settings, and paste this move code:</p>
        <div class="fpa-code-show"><b style="word-break:break-all">${esc(code)}</b></div>
        <div class="grid2" style="margin-top:10px"><button class="btn" data-fpa-i="copy">Copy code</button><button class="btn" data-fpa-i="here">Import in Safari instead</button></div>
        <p class="small mute">The code works once, for 48 hours.</p>`;
      box.querySelector('[data-fpa-i=copy]').onclick = () => {
        try { W.navigator.clipboard.writeText(code).then(() => toast('Code copied'), () => toast('Select the code and copy it')); } catch (e) { toast('Select the code and copy it'); }
      };
      box.querySelector('[data-fpa-i=here]').onclick = () => { lsSet('formpilot.importHere', true); box.innerHTML = '<span class="fpa-spin" aria-hidden="true"></span> Loading your workouts...'; mountImport(code); };
      return;
    }
    if (!st) {
      if (isOffline()) { box.innerHTML = '<b>You are offline.</b><p class="small mute">Connect to the internet, then open this page again. Your link stays valid for 48 hours.</p><button class="btn block" data-fpa-i="retry">Try again</button>'; bindRetry(); return; }
      const r = await call('GET', '/api/migrate?code=' + encodeURIComponent(code));
      // the server hands the data out only once: keep it before anything else, even if the user left the page
      if (r.ok && r.data && isObj(r.data.state)) lsSet(IMPORT_KEY, { code, state: r.data.state, at: Date.now() });
      if (!W.document.body.contains(box)) return; // user navigated away; the copy waits for next time
      if (!r.ok || !r.data || !isObj(r.data.state)) {
        if (r.status === 404 || r.status === 410) box.innerHTML = '<b>This link has expired or was already used.</b><p class="small mute">Open the old FormPilot address and tap Move my workouts again. Or export a backup there and import the file in Settings here.</p><a class="btn block" href="#/">Go to today</a>';
        else { box.innerHTML = `<b>Could not load your workouts.</b><p class="small mute">${esc(errText(r))}</p><button class="btn block" data-fpa-i="retry">Try again</button>`; bindRetry(); }
        return;
      }
      st = r.data.state;
    }
    if (!isObj(st.sessions)) { box.innerHTML = '<b>That data does not look like FormPilot workouts.</b><a class="btn block" href="#/" style="margin-top:8px">Go to today</a>'; return; }
    const inc = summarize(st);
    const A = app(), local = A ? A.S() : lsGet(STATE_KEY, {});
    const cur = summarize(local);
    const combine = cur.days > 0;
    box.innerHTML = `<h3>Ready to import</h3>
      <div class="fpa-stats"><div><b>${inc.days}</b><span>days logged</span></div><div><b>${inc.sets}</b><span>sets</span></div><div><b>${inc.body}</b><span>body entries</span></div></div>
      <p class="small">${inc.last ? `Last workout: <b>${esc(niceDay(inc.last))}</b>` : 'No workouts logged yet.'}</p>
      ${combine ? `<div class="yellowcard small">This phone already has <b>${cur.days}</b> logged ${cur.days === 1 ? 'day' : 'days'}. Both will be combined, so nothing is lost. A backup copy of this phone's data is kept too.</div>` : '<p class="small mute">Your workouts are added to this phone. A backup copy of what was here is kept, and Settings has a button to go back to it.</p>'}
      <div class="grid2" style="margin-top:10px"><a class="btn" href="#/">Not now</a><button class="btn pri" data-fpa-i="go">Import</button></div>`;
    box.querySelector('[data-fpa-i=go]').onclick = () => confirmImport(st, combine);
    function bindRetry() { const b = box.querySelector('[data-fpa-i=retry]'); if (b) b.onclick = () => { box.innerHTML = '<span class="fpa-spin" aria-hidden="true"></span> Loading your workouts...'; mountImport(code); }; }
  }

  function confirmImport(incoming, combine) {
    const A = app();
    let curRaw = null;
    try { curRaw = W.localStorage.getItem(STATE_KEY); } catch (e) { /* ignore */ }
    if (curRaw) {
      try { W.localStorage.setItem(BAK_KEY, curRaw); } catch (e) { toast('Not enough space for a backup copy. Export a backup in Settings first.'); return; }
    }
    let local = {};
    try { local = A ? A.S() : (curRaw ? JSON.parse(curRaw) : {}); } catch (e) { local = {}; }
    // always combine: a phone with settings, plans or a profile but no logged days keeps them
    // where the imported copy has nothing newer. combine only changes the wording on screen.
    void combine;
    const next = mergeState(local, sanitizeState(incoming));
    next.updatedAt = Date.now();
    next.onboarded = next.onboarded || !!(local && local.onboarded) || summarize(next).days > 0;
    try { W.localStorage.setItem(STATE_KEY, JSON.stringify(next)); } catch (e) { toast('Not enough space on this phone to import.'); return; }
    lsSet(IMPORT_KEY, null);
    resetSyncBase();
    // reload so the app starts cleanly from the imported data (and fills in any newer defaults)
    try { W.history.replaceState(null, '', W.location.pathname + W.location.search + '#/'); } catch (e) { /* ignore */ }
    W.location.reload();
  }

  /**
   * Clean up workout data from outside this phone (a file, the move code, a backup) before it is
   * saved: no early-user flag (only this phone's own onboarding sets it), a valid start date,
   * and only finite numbers in sets. Used by imports in account.js and app.js.
   */
  function sanitizeState(st) {
    const o = isObj(st) ? clone(st) : {};
    delete o.grandfathered;
    if (o.startDate !== undefined && !(typeof o.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.startDate))) delete o.startDate;
    if (!isObj(o.sessions)) o.sessions = {};
    Object.keys(o.sessions).forEach((d) => {
      const s = o.sessions[d];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !isObj(s)) { delete o.sessions[d]; return; }
      if (!isObj(s.sets)) s.sets = {};
      Object.keys(s.sets).forEach((ex) => {
        s.sets[ex] = arr(s.sets[ex]).filter(isObj).map((x) => {
          const y = {};
          Object.keys(x).forEach((f) => { const v = x[f]; if (typeof v === 'number' ? isFinite(v) : typeof v === 'string' ? v.length <= 40 : typeof v === 'boolean') y[f] = v; });
          return y;
        });
      });
      if (!isObj(s.stopped)) s.stopped = {};
      Object.keys(s.stopped).forEach((ex) => { if (typeof s.stopped[ex] !== 'string') s.stopped[ex] = 'Stopped'; else s.stopped[ex] = s.stopped[ex].slice(0, 200); });
      if (!Array.isArray(s.pain)) s.pain = [];
      // energy check-in (personal.js): only known values survive. null / false mean "cleared on
      // purpose" and must be kept, so the newer side's cleared answer wins in mergeSession.
      if (s.energy !== undefined && s.energy !== null && !['low', 'normal', 'high'].includes(s.energy)) delete s.energy;
      if (s.sleep !== undefined && s.sleep !== null && !(typeof s.sleep === 'number' && isFinite(s.sleep) && s.sleep >= 3 && s.sleep <= 12)) delete s.sleep;
      if (s.extra !== undefined && s.extra !== true && s.extra !== false) delete s.extra;
    });
    if (o.body !== undefined) o.body = arr(o.body).filter(isObj).map((e) => { const y = {}; Object.keys(e).forEach((f) => { const v = e[f]; if (v === null || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.length <= 20)) y[f] = v; }); return y; });
    if (isObj(o.settings) && o.settings.rest !== undefined && !(typeof o.settings.rest === 'number' && isFinite(o.settings.rest))) delete o.settings.rest;
    if (isObj(o.settings) && o.settings.rotWeeks !== undefined && !(typeof o.settings.rotWeeks === 'number' && isFinite(o.settings.rotWeeks))) delete o.settings.rotWeeks;
    if (o.aiAdj !== undefined) { const a = cleanAiAdj(o.aiAdj); if (a) o.aiAdj = a; else delete o.aiAdj; }
    return o;
  }

  /**
   * Weekly review adjustments (S.aiAdj, PHASE3-SPEC 6.5), checked before outside data is saved:
   * { w: { [exId]: { kg, from, until, id } }, s: { [exId]: { delta: -1, from, until, id } },
   *   deload: { from, until, id } | null, _u }. Anything else is dropped. One atomic sync key, stamped by _u.
   */
  const AI_ID_RE = /^[a-z][a-z0-9_]{0,39}$/;
  const AI_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function cleanAiAdj(v) {
    if (!isObj(v)) return null;
    const span = (e) => isObj(e) && AI_DATE_RE.test(String(e.from)) && AI_DATE_RE.test(String(e.until)) && e.from <= e.until && typeof e.id === 'string' && AI_ID_RE.test(e.id);
    const out = { w: {}, s: {}, deload: null };
    if (isObj(v.w)) Object.keys(v.w).forEach((ex) => {
      const e = v.w[ex];
      if (AI_ID_RE.test(ex) && span(e) && typeof e.kg === 'number' && isFinite(e.kg) && e.kg >= 0 && e.kg <= 1000) out.w[ex] = { kg: e.kg, from: e.from, until: e.until, id: e.id };
    });
    if (isObj(v.s)) Object.keys(v.s).forEach((ex) => {
      const e = v.s[ex];
      if (AI_ID_RE.test(ex) && span(e) && e.delta === -1) out.s[ex] = { delta: -1, from: e.from, until: e.until, id: e.id };
    });
    if (span(v.deload)) out.deload = { from: v.deload.from, until: v.deload.until, id: v.deload.id };
    if (typeof v._u === 'number' && isFinite(v._u) && v._u > 0) out._u = v._u;
    return out;
  }

  /** After this phone's data was replaced from outside (import, restore), stop trusting the old sync base,
   * so the next sync combines with the cloud copy instead of reading the change as deletions. */
  function resetSyncBase() {
    const m = W ? lsGet(SYNC_KEY, null) : null;
    if (isObj(m)) { m.base = null; m.baseTime = 0; m.fp = null; m.stampFp = {}; m.dirty = true; lsSet(SYNC_KEY, m); }
    lsSet(EDITS_KEY, null);
  }

  /** Put back the copy kept before the last import. Resolves true when done (the page reloads). */
  function hasPreviousData() { try { return !!W.localStorage.getItem(BAK_KEY); } catch (e) { return false; } }
  function restorePrevious() {
    let raw = null;
    try { raw = W.localStorage.getItem(BAK_KEY); } catch (e) { /* ignore */ }
    if (!raw) { toast('There is no earlier copy on this phone.'); return false; }
    let st;
    try { st = JSON.parse(raw); } catch (e) { toast('The earlier copy could not be read.'); return false; }
    if (!isObj(st)) { toast('The earlier copy could not be read.'); return false; }
    st.updatedAt = Date.now();
    try { W.localStorage.setItem(STATE_KEY, JSON.stringify(st)); } catch (e) { toast('Not enough space on this phone.'); return false; }
    resetSyncBase();
    try { W.history.replaceState(null, '', W.location.pathname + W.location.search + '#/settings'); } catch (e) { /* ignore */ }
    W.location.reload();
    return true;
  }

  /* ---------- mounts ---------- */
  function q(sel, root) { return (root || W.document).querySelector(sel); }
  function qa(sel, root) { return Array.from((root || W.document).querySelectorAll(sel)); }
  function busy(btn, text) { if (!btn) return () => { }; const t = btn.textContent; btn.disabled = true; btn.textContent = text; return () => { btn.disabled = false; btn.textContent = t; }; }

  let resendTick = null;
  function mountAccount() {
    const root = q('#app') || W.document;
    const form = q('[data-fpa-form=signin]', root);
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const inp = q('#fpa-email', form), err = q('#fpa-email-err', form), btn = q('button[type=submit]', form);
        err.hidden = true;
        const undo = busy(btn, 'Sending...');
        const r = await signIn(inp.value);
        undo();
        if (!r.ok) { err.textContent = r.error; err.hidden = false; try { inp.focus(); } catch (x) { /* ignore */ } return; }
        flash = null;
        rerender();
        setTimeout(() => { const c = q('#fpa-code'); if (c) try { c.focus(); } catch (x) { /* ignore */ } }, 0);
      };
    }
    const codeForm = q('[data-fpa-form=code]', root);
    if (codeForm) {
      const inp = q('#fpa-code', codeForm), err = q('#fpa-code-err', codeForm), btn = q('button[type=submit]', codeForm);
      let checking = false;
      const submit = async () => {
        if (checking) return;
        const sent = ssGet(SIGNIN_KEY);
        if (!isObj(sent) || !sent.email) return rerender();
        err.hidden = true;
        checking = true;
        const undo = busy(btn, 'Checking...');
        const r = await signInWithCode(sent.email, inp.value);
        checking = false;
        undo();
        if (!r.ok) { err.textContent = r.error; err.hidden = false; try { inp.focus(); inp.select(); } catch (x) { /* ignore */ } return; }
        try { inp.blur(); } catch (x) { /* ignore */ }
        rerender();
      };
      codeForm.onsubmit = (e) => { e.preventDefault(); submit(); };
      // keep digits only; send as soon as all 6 are in (iOS fills the code from Mail in one go)
      inp.oninput = () => {
        const v = inp.value.replace(/\D/g, '').slice(0, 6);
        if (v !== inp.value) inp.value = v;
        if (v.length === 6) submit();
      };
    }
    const resend = q('[data-fpa=resend]', root);
    if (resend) {
      clearInterval(resendTick);
      if (resend.dataset.wait) {
        let w = Number(resend.dataset.wait);
        resendTick = setInterval(() => {
          if (!W.document.body.contains(resend)) { clearInterval(resendTick); return; }
          w -= 1;
          if (w <= 0) { clearInterval(resendTick); resend.disabled = false; resend.textContent = 'Send again'; } else resend.textContent = `Send again in ${w}s`;
        }, 1000);
      }
      resend.onclick = async () => {
        const sent = ssGet(SIGNIN_KEY); if (!isObj(sent)) return rerender();
        const undo = busy(resend, 'Sending...');
        const r = await signIn(sent.email);
        undo();
        if (!r.ok) toast(r.error); else { toast('Sent again'); rerender(); }
      };
    }
    const change = q('[data-fpa=change-email]', root);
    if (change) change.onclick = () => { const s = ssGet(SIGNIN_KEY); ssSet(SIGNIN_KEY, isObj(s) ? { email: s.email, at: 0 } : null); rerender(); setTimeout(() => { const i = q('#fpa-email'); if (i) try { i.focus(); i.select(); } catch (x) { /* ignore */ } }, 0); };
    bind(root, 'portal', (b) => { const undo = busy(b, 'Opening...'); openPortal().then((ok) => { if (!ok) undo(); }); });
    bind(root, 'sync', async (b) => {
      const undo = busy(b, 'Syncing...');
      const r = await syncNow();
      undo();
      if (r.ok) toast(r.changed ? 'Synced. Changes from your other phone are in.' : 'All backed up');
      else if (r.reason === 'offline') toast('You are offline. It will sync when you have signal.');
      else if (r.reason === 'not_pro') toast('Cloud backup is part of Pro.');
      else if (r.reason === 'signed_out') toast('Please sign in again.');
      else if (r.reason !== 'too_big') toast('Sync did not finish. It will try again shortly.');
      rerender();
    });
    bind(root, 'export', (b) => { const undo = busy(b, 'Preparing...'); exportCloud().then(undo); });
    bind(root, 'signout', async (b) => { const undo = busy(b, 'Signing out...'); const ok = await signOut(); if (!ok) undo(); else rerender(); });
    bind(root, 'delete', () => { deleteAccount().then((ok) => { if (ok) rerender(); }); });
    bind(root, 'link-yes', (b) => { const u = user(); if (!u) return rerender(); setLinked(u.id, true); const undo = busy(b, 'Combining...'); syncNow().then((r) => { undo(); toast(r.ok ? 'Combined and backed up' : 'Saved. It will back up when it can.'); rerender(); }); });
    bind(root, 'link-no', async (b) => { const undo = busy(b, 'Signing out...'); const ok = await signOut(); if (!ok) undo(); else rerender(); });
    bind(root, 'play-restore', async (b) => {
      if (!twa()) return;
      const undo = busy(b, 'Checking Google Play...');
      await W.FPPlay.restore();
      undo(); rerender();
    });
    bind(root, 'recheck', async (b) => { const undo = busy(b, 'Checking...'); await refresh(); undo(); if (serverPro()) { toast('You are Pro now. Thank you!'); syncNow(); } else toast('Not showing yet. Give it a minute and check again.'); rerender(); });
  }
  function mountPro() {
    const root = q('#app') || W.document;
    qa('[data-plan]', root).forEach((b) => {
      b.onclick = () => {
        if (b.disabled) return;
        proPlan = b.dataset.plan;
        qa('[data-plan]', root).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        const cta = q('[data-fpa=checkout]', root); if (cta) cta.textContent = ctaLabel();
        const tr = q('[data-fpa-trial]', root); if (tr) tr.textContent = proPlan === 'lifetime' ? 'One payment. No subscription.' : 'New subscribers get a 7-day free trial. Cancel any time in Settings.';
      };
    });
    bind(root, 'checkout', (b) => { const undo = busy(b, 'Opening checkout...'); startCheckout(proPlan || 'yearly').then((ok) => { if (!ok) undo(); }); });
    bind(root, 'lifetime', (b) => { const undo = busy(b, 'Opening checkout...'); startCheckout('lifetime').then((ok) => { if (!ok) undo(); }); });
    bind(root, 'portal', (b) => { const undo = busy(b, 'Opening...'); openPortal().then((ok) => { if (!ok) undo(); }); });
    if (twa()) {
      W.FPPlay.mountPlans(root);
      bind(root, 'play-lifetime', async (b) => { const undo = busy(b, 'Opening Google Play...'); await W.FPPlay.purchase('lifetime'); undo(); });
      const lt = q('[data-fpplay-lifetime]', root);
      if (lt) {
        Promise.resolve(W.FPPlay.details()).then((d) => {
          const it = d && d.ok && d.items ? d.items.lifetime : null;
          if (!it || !it.price || !W.document.body.contains(lt)) return;
          const left = cache().foundersLeft;
          const t = q('[data-fpplay-lt-text]', lt);
          if (t) t.textContent = `Switch to the founders lifetime deal for ${it.price} once. No subscription.${typeof left === 'number' ? ` Only ${left} left.` : ''} Your subscription stops renewing and you keep Pro for as long as FormPilot runs.`;
          lt.hidden = false;
        }).catch(() => { /* no Google Play prices: the card stays hidden */ });
      }
    }
  }
  function bind(root, act, fn) { qa(`[data-fpa="${act}"]`, root).forEach((b) => { b.onclick = (e) => { e.preventDefault(); fn(b); }; }); }
  function rerender() { const A = app(); if (A && typeof A.route === 'function') A.route(); }

  /* =====================================================================
     init
     ===================================================================== */
  let inited = false;
  function init() {
    if (inited || !W) return;
    inited = true;
    consumeHash();
    // the migration banner button works wherever integration places the banner
    W.document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-fpa="migrate"]') : null;
      if (b) { e.preventDefault(); migrate(b); }
    });
    if (isLegacyHost() || staticEdition()) return; // the old address only talks to /api/migrate; the static edition to nothing
    W.addEventListener('online', () => { refresh().then(() => { if (syncEligible() && (meta().dirty || Date.now() - meta().syncedAt > 2 * MIN)) syncNow(); }); softRerender(); });
    W.addEventListener('offline', () => softRerender());
    W.document.addEventListener('visibilitychange', () => {
      if (W.document.visibilityState === 'hidden') { if (syncTimer && syncEligible()) syncNow(); }
      else if (syncEligible() && Date.now() - meta().syncedAt > 2 * MIN) syncNow();
    });
    afterLoad();
  }
  async function afterLoad() {
    const kind = flashKind();
    if (kind === 'checkout') polling = true; // show "Confirming your payment" straight away
    const ok = await refresh();
    if (kind === 'signedin') {
      ssSet(SIGNIN_KEY, null);
      if (ok && user()) {
        toast(`Signed in as ${user().email}`);
        const plan = pendingPlan();
        if (plan && !serverPro()) { proPlan = plan; flash = null; W.location.hash = '#/pro'; }
      }
    }
    if (kind === 'checkout') {
      // someone already Pro who bought another plan (monthly to lifetime): wait for that plan, not just any Pro
      const want = ssGet(BUYING_KEY); ssSet(BUYING_KEY, null);
      const arrived = () => serverPro() && (PLANS.indexOf(want) < 0 || entitlement().plan === want || (cache().paid || {}).plan === want);
      if (!arrived() && ok) {
        softRerender();
        for (let i = 0; i < 8 && !arrived(); i++) { await sleep(i < 3 ? 2000 : 4000); await refresh(); }
      }
      polling = false;
      if (serverPro()) { setPendingPlan(null); toast('You are Pro now. Thank you!'); }
      softRerender();
    }
    if (syncEligible()) syncNow();
  }

  consumeHash();

  const api = {
    init, refresh, isPro, serverPro, grandfathered, isAdmin, user, entitlement, onChange,
    signIn, signInWithCode, signOut, startCheckout, openPortal, deleteAccount, exportCloud,
    scheduleSync, syncNow, syncStatus, mergeState, sanitizeState, resetSyncBase, forgetPhone, hasPreviousData, restorePrevious, stampEdits,
    paywall, requirePro, FEATURES: Object.keys(FEATURES),
    viewAccount, viewPro, viewImport, mountAccount, mountPro, mountImport,
    maybeMigrateBanner,
  };
  if (W) W.FPAccount = api;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = { mergeState, sanitizeState, cleanAiAdj, _internal: { mergeFields, mergeStops, mergeSetList, mergeSession, mergeBody, mergeLog, baseOf, fpOf, stampClocks, applyInPlace, canon, sameData } };
  }
})();
