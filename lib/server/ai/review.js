// Weekly review: deterministic numbers and candidate adjustments (docs/PHASE3-SPEC.md section 6).
// Everything here is pure and computed on the server. The model only writes a short summary and
// picks at most 2 candidate ids; it never changes the numbers or the labels.
import { dayNum, keyOf } from './validate.js';

const DAY = 1;
const r2 = (n) => Math.round(n * 100) / 100;

/** A weight for labels in the user's units: kg rounded to 0.5 ("42.5 kg"), lb rounded ("94 lb"). */
export function fmtWeight(kg, units = 'kg') {
  if (units === 'lb') return `${Math.round(kg * 2.20462)} lb`;
  const v = Math.round(kg * 2) / 2;
  return `${Number.isInteger(v) ? v : v.toFixed(1)} kg`;
}

/** Top set of a list of [kg, reps]: heaviest, then most reps. */
function topSet(sets) {
  let best = null;
  for (const [kg, reps] of sets) if (!best || kg > best[0] || (kg === best[0] && reps > best[1])) best = [kg, reps];
  return best;
}

const better = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

/** Weekdays (0 = Sunday) that have a non-rest plan day with at least one item. */
function trainingDows(plan) {
  const out = new Set();
  for (const d of plan || []) if (!d.rest && d.items && d.items.length) out.add(d.dow);
  return out;
}

/** The plan item for an exercise (first occurrence), or null. */
function planItem(plan, id) {
  for (const d of plan || []) {
    if (d.rest) continue;
    for (const it of d.items || []) if (it.ex === id) return it;
  }
  return null;
}

const dowOf = (n) => new Date(n * 86400000).getUTCDay();
const hasSets = (s) => Object.keys(s.sets || {}).length > 0;
const isDone = (s) => s.done === true || hasSets(s);

/**
 * Stats and candidates from a validated ReviewInput (validate.js reviewInput).
 * @returns {{ stats, candidates, hasData: boolean }}
 */
export function computeReview(input, today = input.today) {
  const t = dayNum(today);
  const ex = input.ex instanceof Map ? input.ex : new Map((input.ex || []).map((e) => [e.id, e]));
  const sessions = (input.sessions || []).filter((s) => dayNum(s.date) <= t).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const dows = trainingDows(input.plan);
  const usesWeight = (id) => !!ex.get(id)?.usesWeight;
  // Days before the user started are never planned or missed.
  const startN = input.startDate ? dayNum(input.startDate) : -Infinity;
  const plannedOn = (d) => d >= startN && dows.has(dowOf(d));

  // Weeks: W3, W2, W1, W0 (oldest first). W0 = today-6 .. today.
  const weeks = [];
  for (let w = 3; w >= 0; w--) {
    const end = t - w * 7;
    const start = end - 6;
    const inWin = sessions.filter((s) => dayNum(s.date) >= start && dayNum(s.date) <= end);
    const doneDates = new Set(inWin.filter(isDone).map((s) => s.date));
    let planned = 0;
    for (let d = start; d <= end; d += DAY) if (plannedOn(d)) planned += 1;
    let volume = 0;
    for (const s of inWin) {
      for (const [id, list] of Object.entries(s.sets || {})) {
        if (!usesWeight(id) || ex.get(id).timed) continue; // a carry logs seconds, not reps
        for (const [kg, reps] of list) volume += kg * reps;
      }
    }
    weeks.push({ start: keyOf(start), done: doneDates.size, planned, volumeKg: Math.round(volume) });
  }
  const w0 = weeks[3];
  const w1 = weeks[2];
  const volumeChangePct = w1.volumeKg > 0 ? Math.round(((w0.volumeKg - w1.volumeKg) / w1.volumeKg) * 100) : null;
  const volumeTrend = volumeChangePct === null ? null : volumeChangePct >= 5 ? 'up' : volumeChangePct <= -5 ? 'down' : 'flat';

  // Per exercise: its sessions in date order with the top set.
  const byEx = new Map();
  for (const s of sessions) {
    for (const [id, list] of Object.entries(s.sets || {})) {
      if (!list.length) continue;
      if (!byEx.has(id)) byEx.set(id, []);
      byEx.get(id).push({ date: s.date, sets: list, top: topSet(list) });
    }
  }

  // Best sets this week (W0), top 5 by kg; pr = beats every set of that exercise on an earlier date.
  const bestSets = [];
  for (const [id, list] of byEx) {
    if (!usesWeight(id)) continue;
    let best = null;
    for (const x of list) {
      if (dayNum(x.date) < t - 6) continue;
      if (!best || better(x.top, best.top)) best = x;
    }
    if (!best) continue;
    const earlier = list.filter((x) => x.date < best.date);
    const pr = earlier.length > 0 && earlier.every((x) => x.sets.every((st) => better(best.top, st)));
    bestSets.push({ ex: id, kg: best.top[0], reps: best.top[1], date: best.date, pr });
  }
  bestSets.sort((a, b) => b.kg - a.kg || b.reps - a.reps || (a.ex < b.ex ? -1 : 1));
  bestSets.splice(5);

  // Stalled: the last 3+ sessions have the same top kg and no more reps than the first of them.
  const stalled = [];
  for (const [id, list] of byEx) {
    if (!usesWeight(id) || list.length < 3) continue;
    const last = list[list.length - 1].top;
    if (!(last[0] > 0)) continue;
    let i = list.length - 1;
    while (i > 0 && list[i - 1].top[0] === last[0]) i -= 1;
    for (let from = i; list.length - from >= 3; from++) {
      const run = list.slice(from);
      if (run.every((x) => x.top[1] <= run[0].top[1])) {
        stalled.push({ ex: id, kg: last[0], reps: last[1], sessions: run.length });
        break;
      }
    }
  }

  // Skipped training weekdays in the last 14 days (today is not over yet, so it never counts).
  const doneDates = new Set(sessions.filter(isDone).map((s) => s.date));
  const skipped = new Set();
  for (let d = t - 13; d < t; d += DAY) if (plannedOn(d) && !doneDates.has(keyOf(d))) skipped.add(dowOf(d));
  const skippedDays = [...skipped].sort((a, b) => a - b);

  const energy = { low: 0, normal: 0, high: 0, unanswered: 0 };
  for (const s of sessions) {
    if (dayNum(s.date) < t - 13) continue;
    if (s.energy) energy[s.energy] += 1;
    else energy.unanswered += 1;
  }

  const stats = {
    from: keyOf(t - 27),
    to: today,
    thisWeek: { done: w0.done, planned: w0.planned },
    weeks,
    volumeChangePct,
    volumeTrend,
    bestSets,
    stalled,
    skippedDays,
    energy,
  };
  const hasData = sessions.some((s) => dayNum(s.date) >= t - 27 && isDone(s));
  const candidates = hasData ? buildCandidates(input, stats, byEx, ex, sessions, t) : [];
  return { stats, candidates, hasData };
}

/**
 * Safety signals from the log: exercises with a failed set (by date), exercises stopped with
 * Something hurts in the last 14 days, and whether the newest session was stopped.
 */
function safetySignals(sessions, t) {
  const failedOn = new Map();
  const painRecent = new Set();
  for (const s of sessions) {
    failedOn.set(s.date, new Set(s.failed || []));
    if (dayNum(s.date) >= t - 13) for (const id of s.pain || []) painRecent.add(id);
  }
  const last = sessions[sessions.length - 1];
  return { failedOn, painRecent, lastStopped: !!last && last.stopped === true };
}

function buildCandidates(input, stats, byEx, ex, sessions = [], t = dayNum(input.today)) {
  const safety = safetySignals(sessions, t);
  const units = input.units === 'lb' ? 'lb' : 'kg';
  const out = [];
  const used = new Set();
  const nameOf = (id) => ex.get(id)?.name || id;
  const eligible = (id) => {
    const e = ex.get(id);
    return !!e && e.ok && !used.has(id);
  };

  // 1. Deload
  const lowEnergyDown = stats.volumeTrend === 'down' && stats.energy.low >= 2;
  if ((input.week || 0) >= 6 && (stats.stalled.length >= 3 || lowEnergyDown)) {
    out.push({
      kind: 'deload',
      ex: null,
      kg: null,
      deltaKg: null,
      sets: null,
      days: 7,
      label: 'Take an easier week: one set less on each exercise and about 10% lighter weights for 7 days.',
      why:
        stats.stalled.length >= 3
          ? `${stats.stalled.length} lifts have stayed at the same weight for 3 or more sessions.`
          : `Your volume is down ${Math.abs(stats.volumeChangePct)}% on last week and you felt low on energy ${stats.energy.low} times.`,
    });
  }

  // 2. Add weight (at most 3). Never right after a stopped session, a failed set in the last 2
  // sessions of that exercise, or a Something hurts stop on it in the last 14 days.
  let adds = 0;
  for (const [id, e] of ex) {
    if (adds >= 3 || safety.lastStopped) break;
    if (!eligible(id) || !e.usesWeight || e.fixedSets || safety.painRecent.has(id)) continue;
    const list = byEx.get(id);
    if (!list || list.length < 2) continue;
    if (list.slice(-2).some((x) => safety.failedOn.get(x.date)?.has(id))) continue;
    const it = planItem(input.plan, id);
    const top = it?.reps ? it.reps[1] : 12;
    const want = it?.sets || 2;
    const lastTwo = list.slice(-2);
    if (!lastTwo.every((x) => x.sets.length >= want && x.sets.every(([, rp]) => rp >= top))) continue;
    const lastKg = lastTwo[1].top[0];
    const kg = r2(lastKg + e.inc);
    if (e.cap !== null && e.cap !== undefined && kg > e.cap) continue;
    used.add(id);
    adds += 1;
    out.push({
      kind: 'add_weight',
      ex: id,
      kg,
      deltaKg: e.inc,
      sets: null,
      days: 14,
      label: `Add ${fmtWeight(e.inc, units)} to ${nameOf(id)} next time (${fmtWeight(kg, units)}).`,
      why: `You reached ${top} reps on every set in your last 2 sessions at ${fmtWeight(lastKg, units)}.`,
    });
  }

  // 3. Repeat weight (not for an exercise stopped with Something hurts in the last 14 days)
  for (const [id, e] of ex) {
    if (!eligible(id) || !e.usesWeight || safety.painRecent.has(id)) continue;
    const list = byEx.get(id);
    if (!list || !list.length) continue;
    const it = planItem(input.plan, id);
    const lo = it?.reps ? it.reps[0] : 8;
    const last = list[list.length - 1];
    const low = last.sets.find(([, rp]) => rp < lo);
    if (!low) continue;
    used.add(id);
    out.push({
      kind: 'repeat_weight',
      ex: id,
      kg: last.top[0],
      deltaKg: 0,
      sets: null,
      days: 14,
      label: `Stay at ${fmtWeight(last.top[0], units)} on ${nameOf(id)} until every set reaches ${lo} reps.`,
      why: `In your last session one set had ${low[1]} reps, below your target of ${lo}.`,
    });
  }

  // 4. Drop a set
  for (const s of stats.stalled) {
    if (!eligible(s.ex)) continue;
    const it = planItem(input.plan, s.ex);
    if (!it || !(it.sets >= 3)) continue;
    used.add(s.ex);
    out.push({
      kind: 'drop_set',
      ex: s.ex,
      kg: null,
      deltaKg: null,
      sets: -1,
      days: 7,
      label: `Do one set less of ${nameOf(s.ex)} for a week and push the other sets.`,
      why: `${nameOf(s.ex)} has stayed at ${fmtWeight(s.kg, units)} for ${s.sessions} sessions.`,
    });
  }

  return out.slice(0, 6).map((c, i) => ({ id: `c${i + 1}`, ...c }));
}

export const NO_DATA_SUMMARY = 'No workouts logged in the last 4 weeks yet. Log a few sessions and check back.';

/** The templated summary used whenever the model is not (or cannot be) used. */
export function templatedSummary(input, stats, candidates, hasData = true) {
  if (!hasData) return NO_DATA_SUMMARY;
  const units = input.units === 'lb' ? 'lb' : 'kg';
  const ex = input.ex instanceof Map ? input.ex : new Map((input.ex || []).map((e) => [e.id, e]));
  const parts = [`You trained ${stats.thisWeek.done} of ${stats.thisWeek.planned} planned days in the last 7 days.`];
  if (stats.volumeTrend === 'up') parts.push(`Your training volume is up ${Math.abs(stats.volumeChangePct)}% on last week.`);
  else if (stats.volumeTrend === 'down') parts.push(`Your training volume is down ${Math.abs(stats.volumeChangePct)}% on last week.`);
  else if (stats.volumeTrend === 'flat') parts.push('Your training volume is about the same as last week.');
  const pr = stats.bestSets.find((b) => b.pr);
  if (pr) parts.push(`New best: ${ex.get(pr.ex)?.name || pr.ex} ${fmtWeight(pr.kg, units)} x ${pr.reps}.`);
  if (candidates.length) parts.push('Tap a suggestion below to use it.');
  return parts.join(' ');
}
