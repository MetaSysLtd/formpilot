// Input validation for /api/ai (docs/PHASE3-SPEC.md sections 5.2, 6.1 and 7.2).
// Rule: the request shape (message, history, text, input) is checked strictly and answers 400;
// inside CoachContext, ReviewInput and the model's ProgramFields every bad field is dropped
// silently. Only validated numbers, enums, exercise ids and exercise names ever reach the model:
// never names, emails, plan names, notes or other free text.
import { HttpError } from '../http.js';
import { cleanText } from './safety.js';

export const ID_RE = /^[a-z][a-z0-9_]{0,39}$/;
const NAME_RE = /^[\p{L}\p{N} ,.'()/&+:-]+$/u;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Old single-choice fields (phones that have not updated yet). The lists below replace them.
export const GOALS = ['muscle', 'fat_loss', 'recomp', 'strength', 'general'];
export const LEVELS = ['new', 'returning', 'some'];
export const EQUIPMENT = ['gym', 'dumbbells', 'home'];
// docs/ANYWHERE-SPEC.md section 1. ai.js holds the same lists (tests/ai-client.test.mjs compares them).
export const GOALS_NEW = ['muscle', 'strength', 'fat_loss', 'stamina', 'skill', 'mobility', 'posture', 'energy', 'stress', 'habit', 'general'];
export const SKILLS = ['push_up', 'pull_up', 'dip', 'one_leg_squat'];
export const STYLES = ['weights', 'calisthenics', 'cardio', 'mobility'];
export const PLACES = ['home', 'gym', 'outdoors'];
export const KIT = ['dumbbells', 'bench', 'bands', 'pullup_bar', 'dip_bars', 'bike', 'treadmill', 'rower', 'rope'];
export const DAYS_MIN = 2;
export const DAYS_MAX = 6;
export const LIMIT_KEYS = ['back', 'knees', 'shoulders', 'neck', 'wrists'];
export const FOCUS = ['chest', 'back', 'shoulders', 'arms', 'glutes', 'legs', 'core'];
export const GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core', 'cardio', 'mobility', 'other'];
/** Most exercises one request may describe (the library has 117). ai.js sends at most the same number. */
export const EX_MAX = 200;
/** Most reps, seconds (holds) or minutes (cardio) one logged set may hold. */
export const COUNT_MAX = 600;
const EX_TYPES = ['time', 'cardio', 'amrap', 'perSide'];
export const ENERGY_TODAY = ['low', 'normal', 'high'];
export const ENERGY_TYPICAL = ['low', 'medium', 'high'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const oneOf = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined);
const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);
const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
const numOrNull = (v, min, max) => (v === null ? null : num(v, min, max));
const r2 = (n) => Math.round(n * 100) / 100;

/** Drop keys whose value is undefined. */
function compact(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

// ---------------------------------------------------------------------------
// Request strings

/** A user string: trimmed, control chars stripped, min..max chars, else 400 `code`. */
export function userText(v, { min, max, code }) {
  if (typeof v !== 'string') throw new HttpError(400, code);
  const s = cleanText(v);
  if (s.length < min || s.length > max) throw new HttpError(400, code);
  return s;
}

/** Coach history: optional, at most 8 turns of { role: user|assistant, text <= 1000 }. */
export function history(v) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 8) throw new HttpError(400, 'invalid_history');
  return v.map((t) => {
    if (!isObj(t) || (t.role !== 'user' && t.role !== 'assistant') || typeof t.text !== 'string') throw new HttpError(400, 'invalid_history');
    const text = cleanText(t.text);
    if (text.length > 1000) throw new HttpError(400, 'invalid_history');
    return { role: t.role, text };
  });
}

// ---------------------------------------------------------------------------
// Exercise list (shared by CoachContext.ex and ReviewInput.ex)

function exName(v) {
  if (typeof v !== 'string') return null;
  const s = cleanText(v).replace(/\s+/g, ' ');
  if (!s || s.length > 60 || !NAME_RE.test(s)) return null;
  return s;
}

function exList(v, { review = false } = {}) {
  const out = new Map();
  if (!Array.isArray(v)) return out;
  for (const e of v.slice(0, EX_MAX)) {
    if (!isObj(e) || typeof e.id !== 'string' || !ID_RE.test(e.id) || out.has(e.id)) continue;
    const name = exName(e.name);
    if (!name) continue;
    const item = { id: e.id, name, group: oneOf(e.group, GROUPS) || 'other', ok: e.ok === true };
    const type = oneOf(e.type, EX_TYPES);
    if (type) item.type = type;
    if (review) {
      item.inc = num(e.inc, 0.5, 20) ?? 2.5;
      item.cap = num(e.cap, 0, 1000) ?? null;
      item.fixedSets = e.fixedSets === true;
      item.usesWeight = e.usesWeight === true;
      item.timed = e.timed === true;
    }
    out.set(e.id, item);
  }
  return out;
}

function reps(v) {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const lo = int(v[0], 1, 50);
  const hi = int(v[1], 1, 50);
  return lo !== undefined && hi !== undefined && lo <= hi ? [lo, hi] : undefined;
}

function plan(v, ex) {
  if (!Array.isArray(v)) return undefined;
  const out = [];
  const seen = new Set();
  for (const d of v.slice(0, 7)) {
    if (!isObj(d)) continue;
    const dow = int(d.dow, 0, 6);
    if (dow === undefined || seen.has(dow)) continue;
    seen.add(dow);
    const items = [];
    if (Array.isArray(d.items)) {
      for (const it of d.items.slice(0, 12)) {
        if (!isObj(it) || typeof it.ex !== 'string' || !ex.has(it.ex)) continue;
        items.push(compact({ ex: it.ex, sets: int(it.sets, 1, 10), reps: reps(it.reps), minutes: int(it.minutes, 1, 180) }));
      }
    }
    out.push(compact({ dow, rest: d.rest === true, place: oneOf(d.place, PLACES), items }));
  }
  return out;
}

function limits(v) {
  if (!isObj(v)) return undefined;
  const out = {};
  for (const k of LIMIT_KEYS) if (v[k] === true) out[k] = true;
  return out;
}

/** Unique values from `list` in the order given, at most `max`; undefined when it is not an array. */
function pickList(v, list, max) {
  if (!Array.isArray(v)) return undefined;
  const out = [];
  for (const x of v) if (typeof x === 'string' && list.includes(x) && !out.includes(x)) out.push(x);
  return out.slice(0, max);
}
const focusList = (v) => pickList(v, FOCUS, 3);
const notEmpty = (list) => (list && list.length ? list : undefined);

/** Weekdays (0 = Sunday), unique and Monday first; undefined unless there are min..max of them. */
function weekdays(v, min, max) {
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return out.length >= min && out.length <= max ? out : undefined;
}

/** The "how you train" lists shared by the coach context and the plain-words fields. */
function trainingLists(v) {
  const goals = notEmpty(pickList(v.goals, GOALS_NEW, 3));
  return {
    goals,
    skills: notEmpty(pickList(v.skills, SKILLS, 2)),
    styles: notEmpty(pickList(v.styles, STYLES, 4)),
    places: notEmpty(pickList(v.places, PLACES, 3)),
    // an empty list is kept: it means "no equipment"
    kit: pickList(v.kit, KIT, KIT.length),
    trainDays: weekdays(v.trainDays, DAYS_MIN, DAYS_MAX),
  };
}

// ---------------------------------------------------------------------------
// CoachContext (5.2)

/** Validated CoachContext; 400 invalid_context when it is not an object. Bad fields are dropped. */
export function coachContext(v) {
  if (!isObj(v)) throw new HttpError(400, 'invalid_context');
  const ex = exList(v.ex);
  const recent = [];
  if (Array.isArray(v.recent)) {
    for (const r of v.recent.slice(0, 25)) {
      if (!isObj(r) || typeof r.ex !== 'string' || !ex.has(r.ex)) continue;
      recent.push(
        compact({
          ex: r.ex,
          sessions: int(r.sessions, 0, 60),
          lastKg: num(r.lastKg, 0, 1000),
          lastReps: int(r.lastReps, 0, COUNT_MAX),
          bestKg: num(r.bestKg, 0, 1000),
          bestReps: int(r.bestReps, 0, COUNT_MAX),
          trend: r.trend === null ? null : oneOf(r.trend, ['up', 'flat', 'down']),
        }),
      );
    }
  }
  let sessions;
  if (isObj(v.sessions)) {
    sessions = compact({ done4w: int(v.sessions.done4w, 0, 60), planned4w: int(v.sessions.planned4w, 0, 60) });
    if (!Object.keys(sessions).length) sessions = undefined;
  }
  const ctx = compact({
    ...trainingLists(v),
    goal: oneOf(v.goal, GOALS),
    level: oneOf(v.level, LEVELS),
    daysPerWeek: int(v.daysPerWeek, DAYS_MIN, DAYS_MAX),
    minutes: int(v.minutes, 20, 120),
    equipment: oneOf(v.equipment, EQUIPMENT),
    limits: limits(v.limits),
    focus: focusList(v.focus),
    energyToday: v.energyToday === null ? null : oneOf(v.energyToday, ENERGY_TODAY),
    typicalEnergy: oneOf(v.typicalEnergy, ENERGY_TYPICAL),
    age: v.age === null ? null : int(v.age, 18, 90), // adults only (terms.html): a younger age is dropped
    sex: v.sex === null ? null : oneOf(v.sex, ['male', 'female']),
    heightCm: numOrNull(v.heightCm, 120, 230),
    weightKg: numOrNull(v.weightKg, 30, 300),
    units: oneOf(v.units, ['kg', 'lb']),
    week: int(v.week, 1, 520),
    plan: plan(v.plan, ex),
    recent: recent.length ? recent : undefined,
    sessions,
  });
  ctx.ex = [...ex.values()];
  return ctx;
}

/** The allowed exercise ids (entries with ok: true). */
export const allowedIds = (ctx) => new Set((ctx.ex || []).filter((e) => e.ok).map((e) => e.id));

// ---------------------------------------------------------------------------
// ReviewInput (6.1)

const dayNum = (key) => Math.round(Date.parse(`${key}T00:00:00Z`) / 86400000);
export const keyOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

function validDate(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v ? v : null;
}

/**
 * Validated ReviewInput. 400 invalid_input when it is not an object or `today` is not a real date
 * within 2 days of the server's UTC date. Everything else is dropped when invalid or over its limit.
 */
export function reviewInput(v, now = new Date()) {
  if (!isObj(v)) throw new HttpError(400, 'invalid_input');
  const today = validDate(v.today);
  if (!today) throw new HttpError(400, 'invalid_input');
  const t = dayNum(today);
  const server = dayNum(now.toISOString().slice(0, 10));
  if (Math.abs(t - server) > 2) throw new HttpError(400, 'invalid_input');
  const ex = exList(v.ex, { review: true });
  const sessions = [];
  if (Array.isArray(v.sessions)) {
    for (const s of v.sessions.slice(0, 35)) {
      if (!isObj(s)) continue;
      const date = validDate(s.date);
      if (!date) continue;
      const d = dayNum(date);
      if (d < t - 34 || d > t) continue;
      const sets = {};
      if (isObj(s.sets)) {
        for (const id of Object.keys(s.sets).slice(0, 15)) {
          if (!ex.has(id) || !Array.isArray(s.sets[id])) continue;
          const list = [];
          for (const x of s.sets[id].slice(0, 10)) {
            if (!Array.isArray(x) || x.length < 2) continue;
            const kg = num(x[0], 0, 1000);
            const rp = num(x[1], 0, COUNT_MAX);
            if (kg === undefined || rp === undefined || rp <= 0) continue;
            list.push([r2(kg), Math.round(rp)]);
          }
          if (list.length) sets[id] = list;
        }
      }
      // exercise ids with a set logged as failed, and exercises stopped with Something hurts
      const ids = (v) => (Array.isArray(v) ? [...new Set(v.slice(0, 15).filter((id) => typeof id === 'string' && ex.has(id)))] : []);
      sessions.push({
        date,
        energy: oneOf(s.energy, ENERGY_TODAY) || null,
        soreness: int(s.soreness, 1, 5) ?? null,
        done: s.done === true,
        stopped: s.stopped === true,
        sets,
        failed: ids(s.failed),
        pain: ids(s.pain),
      });
    }
  }
  sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // optional: the day the user started (planned and missed days count only from then)
  const start = validDate(v.startDate);
  return {
    today,
    startDate: start && start <= today ? start : null,
    week: int(v.week, 1, 520) ?? null,
    units: oneOf(v.units, ['kg', 'lb']) || 'kg',
    goals: notEmpty(pickList(v.goals, GOALS_NEW, 3)) || null,
    goal: oneOf(v.goal, GOALS) || null,
    level: oneOf(v.level, LEVELS) || null,
    plan: plan(v.plan, ex) || [],
    sessions,
    ex,
  };
}

export { dayNum };

// ---------------------------------------------------------------------------
// ProgramFields (7.2): the only keys the plain-words parse may return.

export const FIELD_KEYS = ['goals', 'skills', 'level', 'daysPerWeek', 'trainDays', 'gymDays', 'minutes', 'styles', 'places', 'kit', 'limits', 'focus', 'energy', 'goal', 'equipment'];

/**
 * Strict filter of a model's JSON into ProgramFields. Any other key, type or range is dropped. The old
 * goal and equipment keys still pass, but only when the new list (goals, places) is missing.
 */
export function programFields(o) {
  if (!isObj(o)) return {};
  const t = trainingLists(o);
  const lim = limits(o.limits);
  return compact({
    ...t,
    level: oneOf(o.level, LEVELS),
    // named weekdays say how many days it is
    daysPerWeek: t.trainDays ? undefined : int(o.daysPerWeek, DAYS_MIN, DAYS_MAX),
    gymDays: weekdays(o.gymDays, 1, DAYS_MAX),
    minutes: int(o.minutes, 20, 120),
    limits: lim && Object.keys(lim).length ? lim : undefined,
    focus: notEmpty(focusList(o.focus)),
    energy: oneOf(o.energy, ENERGY_TYPICAL),
    goal: t.goals ? undefined : oneOf(o.goal, GOALS),
    equipment: t.places ? undefined : oneOf(o.equipment, EQUIPMENT),
  });
}

/**
 * The same fields plus the old single goal, equipment and day count, worked out from the new lists: a phone still on
 * the version before those lists reads only the old ones. The app of today ignores them next to the lists.
 */
export function withOldFields(f) {
  const o = { ...f }, has = (list, k) => Array.isArray(list) && list.includes(k);
  if (f.goals) o.goal = has(f.goals, 'muscle') && has(f.goals, 'fat_loss') ? 'recomp' : f.goals.find((g) => GOALS.includes(g)) || 'general';
  if (f.places) o.equipment = has(f.places, 'gym') ? 'gym' : has(f.kit, 'dumbbells') ? 'dumbbells' : 'home';
  if (f.trainDays) o.daysPerWeek = f.trainDays.length;
  return o;
}
