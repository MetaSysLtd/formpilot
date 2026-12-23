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
