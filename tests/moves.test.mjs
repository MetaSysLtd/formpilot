// The new exercises (moves-*.js) match the agreed list, read well and can be drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LIST = JSON.parse(read('tests/fixtures-moves.json'));
const FILES = ['moves-strength.js', 'moves-upper.js', 'moves-lower.js', 'moves-cardio.js'];
const plain = (x) => JSON.parse(JSON.stringify(x));
function load(files) {
  const window = {};
  window.window = window;
  const ctx = vm.createContext({ window, console });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return window.FP;
}
const OLD = Object.keys(load(['data.js']).exercises);
const FP = load(['data.js', ...FILES]);
const X = FP.exercises;

test('every agreed exercise exists, with the agreed fields, and nothing else was added or replaced', () => {
  for (const row of LIST) {
    const ex = X[row.id];
    assert.ok(ex, `${row.id} is missing`);
    for (const k of ['name', 'g', 's', 'role', 'lvl', 'style']) assert.equal(ex[k], row[k], `${row.id}.${k}`);
    assert.deepEqual(plain(ex.needs), row.needs, `${row.id}.needs`);
    assert.deepEqual(plain(ex.avoid || []), row.avoid, `${row.id}.avoid`);
    assert.equal(ex.type, row.type, `${row.id}.type`);
    assert.equal(!!ex.lumbar, !!row.lumbar, `${row.id}.lumbar`);
    assert.equal(!!ex.sides, !!row.sides, `${row.id}.sides`);
    assert.equal(!!ex.iv, !!row.iv, `${row.id}.iv`);
  }
  assert.deepEqual(Object.keys(X).sort(), OLD.concat(LIST.map((r) => r.id)).sort());
});

test('the words are complete, plain and never hide a body limit', () => {
  const LIMIT = { lumbar: /lumbar alert/i, knees: /knee pain/i, shoulders: /shoulder pain/i, neck: /neck pain/i };
  for (const { id } of LIST) {
    const ex = X[id];
    for (const k of ['muscle', 'equip', 'feel', 'demo']) assert.ok(String(ex[k] || '').trim(), `${id}.${k}`);
    assert.ok(ex.setup.length && ex.move.length && ex.cautions.length, `${id} has setup, move and cautions`);
    assert.equal(FP.cues[id].length, 3, `${id} has three cues`);
    assert.ok(!/\u2014/.test(JSON.stringify([ex, FP.cues[id]])), `${id} has no em dash`);
    for (const [k, re] of Object.entries(LIMIT)) {
      if (ex.cautions.some((c) => re.test(c.t))) assert.ok(k === 'lumbar' ? ex.lumbar : ex.avoid.includes(k), `${id} says ${re} without the limit`);
    }
    if (ex.type === 'cardio') assert.ok(ex.minutes >= 5, `${id}.minutes`);
    else assert.ok(ex.sets >= 1 && ex.reps.length === 2 && ex.reps[1] >= ex.reps[0], `${id} sets and reps`);
    if (ex.iv) assert.ok(ex.iv.work >= 10 && ex.iv.rest >= 5 && ex.iv.workLabel && ex.iv.restLabel, `${id}.iv`);
    for (const k of ['easier', 'harder']) if (ex[k]) assert.ok(X[ex[k]], `${id}.${k} ${ex[k]}`);
  }
});

test('every drawing has frames the animator can use and keeps the body above the ground', () => {
  const view = (a) => a && (a.side || a.front || (a.frames ? a : null));
  for (const { id } of LIST) {
    const v = view(X[id].anim);
    assert.ok(v && Array.isArray(v.frames) && v.frames.length, `${id} has a drawing`);
    assert.ok(v.cycle || v.seq || v.labels || v.frames.length > 1, `${id} moves or is a labelled hold`);
    for (const f of v.frames) for (const k of ['hip', 'hand', 'hand2', 'foot', 'foot2']) {
      if (Array.isArray(f[k]) && f[k].length === 2) assert.ok(f[k][1] <= 252 && f[k].every(Number.isFinite), `${id} ${k} at ${f[k]}`);
    }
  }
});

test('warm-ups away from the gym need no bike, and the skill ladders use real exercises', () => {
  for (const k of ['home_upper', 'home_pull', 'home_lower', 'home_full', 'home_cardio', 'mobility', 'short_upper', 'short_lower']) {
    assert.ok(FP.warmups[k] && FP.warmups[k].mins && FP.warmups[k].items.length >= 3, k);
    assert.ok(!/bike|machine|treadmill/i.test(JSON.stringify(FP.warmups[k])), `${k} needs no machine`);
  }
  assert.ok(FP.cooldowns.mobility);
  for (const s of ['push_up', 'pull_up', 'dip', 'one_leg_squat']) {
    assert.ok(FP.skills[s].ladder.length >= 3, s);
    FP.skills[s].ladder.forEach((r) => assert.ok(X[r.ex], `${s}: ${r.ex}`));
  }
});

// ---------- the demo stage ----------
const css = (f) => read(f);
const eachView = (fn) => { for (const [id, ex] of Object.entries(X)) for (const a of ex.altAnims ? Object.values(ex.altAnims) : ex.anim ? [ex.anim] : []) for (const k of ['side', 'front']) if (a[k]) fn(id, a[k]); };
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const over = (a, b, o) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * o + parseInt(b.slice(i, i + 2), 16) * (1 - o)).toString(16).padStart(2, '0')).join('');
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('phase names stay short, so the chip never covers the person', () => {
  const win = {}; const ctx = vm.createContext({ window: win, console, performance });
  for (const f of ['anim.js', 'videos.js']) vm.runInContext(read(f), ctx, { filename: f });
  eachView((id, v) => { for (const s of win.FPAnim.buildTimeline(v).steps) assert.ok((s.label || '').length <= 12, `${id}: ${s.label}`); assert.ok((v.label || '').length <= 12, `${id}: ${v.label}`); });
  for (const [id, v] of Object.entries(win.FP_VIDEOS)) for (const s of v.steps) assert.ok(s[1].length <= 12, `${id} video: ${s[1]}`);
});

test('equipment stands out from the dark stage, at least 3 to 1', () => {
  const stages = [...css('workout.css').matchAll(/--eq: (#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);
  assert.equal(stages.length, 2, 'exercise page and guided set');
  for (const eq of stages) for (const bg of ['#2E3236', '#3B3C3F']) assert.ok(ratio(over(eq, bg, 0.86), bg) >= 3, `${eq} on ${bg}`);
  assert.match(read('anim.js'), /0\.86 \+ 0\.14 \* raw/, 'never fainter than 0.86');
});

test('the incline moves have a bench: a slanted pad behind the back and a flat seat under the hips', () => {
  for (const id of ['incline_db_press', 'incline_curl']) {
    const v = X[id].anim.side, hip = v.frames[0].hip;
    const pad = v.scene.find((s) => s.k === 'line' && s.w === 9), seat = v.scene.find((s) => s.k === 'rect');
    assert.ok(pad && Math.hypot(pad.a[0] - pad.b[0], pad.a[1] - pad.b[1]) > 100, `${id} pad reaches the head`);
    const [dx, dy] = [pad.b[0] - pad.a[0], pad.b[1] - pad.a[1]], off = Math.abs(dx * (pad.a[1] - hip[1]) - (pad.a[0] - hip[0]) * dy) / Math.hypot(dx, dy);
    assert.ok(off > 10 && off < 19, `${id} pad touches the back without hiding behind it: ${off}`);
    assert.ok(seat && seat.x < hip[0] + 5 && seat.x + seat.w > hip[0] && seat.y >= hip[1] + 8, `${id} seat`);
  }
});
