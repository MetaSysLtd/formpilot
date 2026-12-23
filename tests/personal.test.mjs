// Tests for personal.js: energy check-in rules, applying them to today's items, time of day, the calendar
// file and daily targets. The browser IIFE is loaded with node:vm after data.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

function load(extra = {}) {
  const window = Object.assign({ document: { getElementById: () => null } }, extra);
  window.window = window;
  const ctx = { window, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  for (const f of ['data.js', 'templates.js', 'profile.js', 'personal.js']) vm.runInContext(read(f), ctx, { filename: f });
  return window;
}
const W = load();
const P = W.FPPersonal, FP = W.FP, X = FP.exercises;
const adjust = (o) => plain(P.adjust(o));
const EM = /—/;

// ---------------- adjust ----------------
test('stopped sessions and recovery days stay as the app already handles them', () => {
  for (const o of [{ mode: 'stopped', energy: 'high' }, { soreness: 5, energy: 'low' }, { mode: 'light' }]) {
    const a = adjust(o);
    assert.equal(a.level, 'recovery');
    assert.equal(a.dropLastSet, false); assert.equal(a.skipAccessories, false); assert.equal(a.offerExtra, false);
    assert.equal(a.cardioFactor, 1); assert.deepEqual(a.notes, []);
  }
});

test('low energy drops the last set, skips extras, halves cardio and skips the finisher', () => {
  const a = adjust({ energy: 'low', soreness: 1, week: 5 });
  assert.equal(a.level, 'low');
  assert.equal(a.dropLastSet, true); assert.equal(a.skipAccessories, true); assert.equal(a.cardioFactor, 0.5); assert.equal(a.skipFinisher, true);
  assert.equal(a.offerExtra, false);
  assert.ok(a.notes[0].startsWith('Low energy today.'));
});

test('high energy offers an extra set only when sore 1 or 2, week 3+, slept 6+ and no pain', () => {
  for (const s of [1, 2]) {
    const a = adjust({ energy: 'high', soreness: s, week: 3, sleep: 7 });
    assert.equal(a.level, 'high'); assert.equal(a.offerExtra, true);
  }
  assert.equal(adjust({ energy: 'high', soreness: 1, week: 4 }).offerExtra, true, 'sleep unknown is fine');
  const blocked = [
    [{ soreness: 3, week: 5 }, 'you are sore'],
    [{ soreness: 1, week: 2 }, 'it is your first two weeks'],
    [{ soreness: 1, week: 5, sleep: 5 }, 'you slept less than 6 hours'],
    [{ soreness: 2, week: 5, pain: true }, 'you reported pain today'],
  ];
  for (const [o, why] of blocked) {
    const a = adjust(Object.assign({ energy: 'high' }, o));
    assert.equal(a.offerExtra, false, why);
    assert.equal(a.level, 'normal');
    assert.ok(a.notes.includes(`You feel good, but ${why}, so we kept today as planned.`), why);
  }
  assert.equal(adjust({ energy: 'high', week: 5 }).offerExtra, false, 'soreness not answered yet');
});

test('soreness 4 blocks the extra set and skips the finisher; short sleep adds its note to any energy', () => {
  const a = adjust({ energy: 'high', soreness: 4, week: 6, sleep: 8 });
  assert.equal(a.offerExtra, false); assert.equal(a.skipFinisher, true); assert.equal(a.level, 'normal');
  const n = adjust({ energy: 'normal', soreness: 4, week: 6 });
  assert.equal(n.skipFinisher, true); assert.equal(n.offerExtra, false);
  for (const energy of ['low', 'normal', 'high', undefined]) {
    assert.ok(adjust({ energy, soreness: 1, week: 5, sleep: 5 }).notes.includes('Short on sleep: keep the weights steady today.'), String(energy));
  }
  assert.ok(!adjust({ energy: 'normal', soreness: 1, week: 5, sleep: 6 }).notes.length);
});

test('the more cautious signal wins when energy and soreness disagree', () => {
  assert.equal(adjust({ energy: 'high', soreness: 5 }).level, 'recovery');
  assert.equal(adjust({ energy: 'low', soreness: 1, week: 9 }).level, 'low');
  assert.equal(adjust({ energy: 'high', soreness: 4, week: 9 }).offerExtra, false);
  assert.equal(adjust({ energy: 'low', soreness: 4, week: 9 }).skipAccessories, true);
});

// ---------------- applyToItems ----------------
const flagged = [
  { ex: 'chest_press_machine', sets: 3 }, { ex: 'lat_pulldown', sets: 3 }, { ex: 'leg_press', sets: 3 },
  { ex: 'db_curl', sets: 2, acc: true }, { ex: 'triceps_pushdown', sets: 2, acc: true }, { ex: 'calf_raise', acc: true },
];
test('low energy removes accessories, keeps at least 3 strength moves, never goes below 1 set, never mutates', () => {
  const input = plain(flagged);
  const before = JSON.stringify(input);
  const r = P.applyToItems(input, P.adjust({ energy: 'low', soreness: 1, week: 4 }), { X, hasAccFlags: true });
  assert.equal(JSON.stringify(input), before, 'input untouched');
  assert.deepEqual(plain(r.items).map((i) => i.ex), ['chest_press_machine', 'lat_pulldown', 'leg_press']);
  assert.deepEqual(plain(r.skipped), ['db_curl', 'triceps_pushdown', 'calf_raise']);
  r.items.forEach((it) => { assert.equal(it.setsDelta, -1); assert.ok((it.sets || X[it.ex].sets) + it.setsDelta >= 1); });
  assert.notEqual(r.items[0], input[0], 'new objects');

  // only 3 moves and one is an accessory: nothing is skipped
  const few = [{ ex: 'leg_press' }, { ex: 'db_curl', acc: true }, { ex: 'plank' }];
  const f = P.applyToItems(few, P.adjust({ energy: 'low' }), { X });
  assert.equal(f.items.length, 3); assert.deepEqual(plain(f.skipped), []);

  // a 1-set move is never cut to 0
  const one = P.applyToItems([{ ex: 'leg_press', sets: 1 }, { ex: 'plank' }, { ex: 'dead_bug' }], P.adjust({ energy: 'low' }), { X });
  assert.equal(one.items[0].setsDelta, undefined);
});

test('plans without accessory flags (the original plan) use the known accessory list', () => {
  const day = FP.days[1].items;
  const r = P.applyToItems(day, P.adjust({ energy: 'low' }), { X, hasAccFlags: false });
  const strength = r.items.filter((it) => X[it.ex].type !== 'cardio');
  assert.ok(strength.length >= 3);
  r.skipped.forEach((id) => assert.ok(P.LEGACY_ACC.includes(id), id));
  assert.equal(P.isAccessory({ ex: 'db_curl' }, X, false), true);
  assert.equal(P.isAccessory({ ex: 'db_curl' }, X, true), false, 'flagged plans only skip flagged items');
  assert.equal(P.isAccessory({ ex: 'leg_press', acc: true }, X, true), true);
});

test('the extra set skips capped, lower-back (with a back limit), fixed and amrap moves', () => {
  const adj = P.adjust({ energy: 'high', soreness: 1, week: 5 });
  const items = [{ ex: 'leg_press' }, { ex: 'floor_cable_row' }, { ex: 'calf_raise' }, { ex: 'push_up' }, { ex: 'db_curl' }, { ex: 'chest_press_machine' }, { ex: 'lat_pulldown' }];
  const r = P.applyToItems(items, adj, { X, extraAccepted: true, backLimit: true, capsOn: true });
  assert.deepEqual(plain(r.items).filter((i) => i.setsDelta === 1).map((i) => i.ex), ['db_curl', 'chest_press_machine']);
  assert.equal(r.cardioExtra, 0);
  // without a back limit or caps the first two eligible moves get it
  const r2 = P.applyToItems(items, adj, { X, extraAccepted: true, backLimit: false, capsOn: false });
  assert.deepEqual(plain(r2.items).filter((i) => i.setsDelta === 1).map((i) => i.ex), ['leg_press', 'floor_cable_row']);
  // not accepted: nothing changes
  assert.ok(P.applyToItems(items, adj, { X }).items.every((i) => i.setsDelta === undefined));
  // nothing eligible: 5 more cardio minutes instead
  const none = P.applyToItems([{ ex: 'calf_raise' }, { ex: 'push_up' }, { ex: 'leg_press' }], adj, { X, extraAccepted: true, capsOn: true });
  assert.equal(none.cardioExtra, 5);
  assert.deepEqual(plain(P.cardioFor(10, adj, none)), { minutes: 15, optional: false });
  assert.deepEqual(plain(P.cardioFor(15, P.adjust({ energy: 'low' }), null)), { minutes: 10, optional: true });
  assert.deepEqual(plain(P.cardioFor(5, P.adjust({ energy: 'low' }), null)), { minutes: 5, optional: true });
});

test('recovery leaves items as they are (copies)', () => {
  const r = P.applyToItems(flagged, P.adjust({ soreness: 5 }), { X });
  assert.deepEqual(plain(r.items), plain(flagged));
});

// ---------------- time of day ----------------
test('early warm-up appends one item and 3 minutes without touching FP.warmups', () => {
  const orig = JSON.stringify(FP.warmups);
  const w = P.warmup(FP.warmups.upper, 'early');
  assert.equal(w.items.length, FP.warmups.upper.items.length + 1);
  assert.equal(w.mins, FP.warmups.upper.mins + 3);
  assert.equal(w.items[w.items.length - 1].name, 'Early start: 3 more easy minutes');
  assert.equal(w.items[w.items.length - 1].secs, 180);
  assert.deepEqual(plain(w.items.slice(0, -1)), plain(FP.warmups.upper.items), 'existing items keep their index');
  assert.equal(JSON.stringify(FP.warmups), orig);
  for (const slot of ['morning', 'midday', 'afternoon', 'evening', 'late', null]) assert.equal(P.warmup(FP.warmups.upper, slot), FP.warmups.upper);
});

test('slotTime and fmtTime', () => {
  assert.equal(P.slotTime({ trainTime: 'early' }), '06:00');
  assert.equal(P.slotTime({ trainTime: 'late' }), '20:30');
  assert.equal(P.slotTime({ trainTime: 'evening', trainAt: '19:15' }), '19:15');
  assert.equal(P.slotTime({}), null);
  assert.equal(P.slotTime({ trainAt: '25:00' }), null);
  assert.equal(P.fmtTime('18:30'), '6:30 pm');
  assert.equal(P.fmtTime('06:00'), '6:00 am');
  assert.equal(P.fmtTime('00:15'), '12:15 am');
  assert.equal(P.fmtTime('12:00'), '12:00 pm');
  assert.equal(P.fmtTime('nope'), '');
});

test('planned label and late tip follow the profile', () => {
  const mk = (profile) => load({ FPApp: { S: () => ({ onboarded: true, profile }), save() {} } }).FPPersonal;
  assert.equal(mk({ trainTime: 'early' }).plannedLabel(), 'Planned for 6:00 am');
  assert.equal(mk({}).plannedLabel(), '');
  assert.match(mk({ trainTime: 'late' }).lateTip(), /Training late/);
  assert.match(mk({ trainTime: 'evening', trainAt: '19:30' }).lateTip(), /Training late/);
  assert.equal(mk({ trainTime: 'evening' }).lateTip(), '');
  assert.ok(!EM.test(mk({ trainTime: 'late' }).lateTip()));
});

// ---------------- calendar ----------------
const unfold = (ics) => ics.replace(/\r\n /g, '');
function events(ics) {
  return unfold(ics).split('BEGIN:VEVENT').slice(1).map((block) => {
    const o = {};
    block.split('\r\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i); if (!(k in o)) o[k] = l.slice(i + 1); } });
    return o;
  });
}
test('buildIcs: CRLF, one weekly event per training day at the right weekday and time', () => {
  const days = W.FP_TEMPLATES.find((t) => t.id === 'upper_lower_4').days; // Mon, Tue, Thu, Fri
  const now = new Date(2026, 11, 10, 9, 0, 0); // Thursday 10 Dec 2026, 9:00 local
  const ics = P.buildIcs({ days, time: '18:30', minutes: 60, planName: 'Upper/lower, 4 days', now, uidSeed: 'abc123' });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MetaSys//FormPilot//EN\r\nCALSCALE:GREGORIAN\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'every line ends with CRLF');
  const ev = events(ics);
  assert.equal(ev.length, 4);
  assert.deepEqual(ev.map((e) => e.RRULE), ['FREQ=WEEKLY;BYDAY=MO', 'FREQ=WEEKLY;BYDAY=TU', 'FREQ=WEEKLY;BYDAY=TH', 'FREQ=WEEKLY;BYDAY=FR']);
  // next matching dates: Mon 14, Tue 15, Thu 10 (today, 18:30 has not passed), Fri 11
  assert.deepEqual(ev.map((e) => e.DTSTART), ['20261214T183000', '20261215T183000', '20261210T183000', '20261211T183000']);
  assert.deepEqual(ev.map((e) => e.UID), [1, 2, 4, 5].map((d) => `fp-${d}-abc123@formpilot.metasysltd.com`));
  ev.forEach((e) => { assert.match(e.DURATION, /^PT\d+M$/); assert.match(e.DTSTAMP, /^\d{8}T\d{6}Z$/); assert.match(e.SUMMARY, /^FormPilot: /); });
  assert.equal(ev[0].SUMMARY, 'FormPilot: Upper A');
  assert.equal(ev[0].DURATION, `PT${days[1].mins}M`);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 4);
  assert.match(ics, /TRIGGER:-PT30M\r\nACTION:DISPLAY/);
  // stable UIDs: building again later gives the same ids
  const again = events(P.buildIcs({ days, time: '18:30', now: new Date(2027, 0, 3, 7), uidSeed: 'abc123' }));
  assert.deepEqual(again.map((e) => e.UID), ev.map((e) => e.UID));
});

test('buildIcs: a time that already passed today moves to next week; no time gives no file', () => {
  const days = W.FP_TEMPLATES.find((t) => t.id === 'full_body_3').days; // Mon, Wed, Fri
  const now = new Date(2026, 11, 14, 19, 0, 0); // Monday 19:00
  const ev = events(P.buildIcs({ days, time: '06:00', now, uidSeed: 's' }));
  assert.deepEqual(ev.map((e) => e.DTSTART), ['20261221T060000', '20261216T060000', '20261218T060000']);
  assert.equal(P.buildIcs({ days, time: null, now }), '');
});

test('buildIcs: text is escaped and lines fold at 75 octets without splitting characters', () => {
  const long = 'Chest; back, and shoulders \\ arms ' + 'é'.repeat(60) + ' 💪 end';
  const days = { 0: { rest: true, items: [] }, 1: { name: 'Push, day', focus: long, mins: 50, items: [{ ex: 'push_up' }] }, 2: { rest: true }, 3: { rest: true }, 4: { rest: true }, 5: { rest: true }, 6: { rest: true } };
  const ics = P.buildIcs({ days, time: '07:00', now: new Date(2026, 11, 10), uidSeed: 'x' });
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `line of ${Buffer.byteLength(line, 'utf8')} octets`);
  const ev = events(ics)[0];
  assert.equal(ev.SUMMARY, 'FormPilot: Push\\, day');
  assert.ok(ev.DESCRIPTION.startsWith('Chest\\; back\\, and shoulders \\\\ arms '));
  assert.ok(ev.DESCRIPTION.includes('💪'), 'emoji survives folding');
  assert.ok(!ics.includes('�'));
});

// ---------------- targets ----------------
test('targets: male 30 y, 180 cm, 80 kg, 3 days, build muscle', () => {
  const t = plain(P.targets({ sex: 'male', age: 30, heightCm: 180, goal: 'muscle' }, { weightKg: 80, trainingDays: 3 }));
  assert.equal(t.bmr, 1780);
  assert.equal(t.calories, 2690);
  assert.equal(t.proteinG, 130);
  assert.equal(t.waterL, 2.8);
  assert.equal(t.under18, false);
  assert.ok(t.notes.includes('Add about 0.5 L on training days.'));
});

test('targets: sex offsets, goals, activity, floor, missing data and under 18', () => {
  const base = { age: 30, heightCm: 180, goal: 'general' };
  const bmr = (sex) => P.targets(Object.assign({}, base, { sex }), { weightKg: 80, trainingDays: 0 }).bmr;
  assert.equal(bmr('male'), 1780);
  assert.equal(bmr('female'), 1780 - 5 - 161);
  assert.equal(bmr(null), 1780 - 5 - 78);
  // activity table by training days
  const cal = (d) => P.targets(Object.assign({}, base, { sex: 'male' }), { weightKg: 80, trainingDays: d }).tdee;
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(cal), [1.2, 1.2, 1.3, 1.375, 1.45, 1.55, 1.65, 1.65].map((f) => Math.round(1780 * f)));
  // fat loss: 0.8 factor and 2.0 g/kg protein, never below BMR or 1200
  const fl = P.targets({ sex: 'male', age: 30, heightCm: 180, goal: 'fat_loss' }, { weightKg: 80, trainingDays: 3 });
  assert.equal(fl.calories, Math.round(Math.max(1780 * 1.375 * 0.8, 1780, 1200) / 10) * 10);
  assert.equal(fl.proteinG, 160);
  const small = P.targets({ sex: 'female', age: 60, heightCm: 150, goal: 'fat_loss' }, { weightKg: 40, trainingDays: 0 });
  assert.equal(small.calories, 1200, 'never below 1200');
  const lowBmr = P.targets({ sex: 'female', age: 40, heightCm: 160, goal: 'fat_loss' }, { weightKg: 60, trainingDays: 0 });
  assert.equal(lowBmr.calories, Math.round(lowBmr.bmr / 10) * 10, 'never below BMR');
  assert.equal(P.targets({ goal: 'recomp', heightCm: 170 }, { weightKg: 70 }).proteinG, 140);
  // missing data
  assert.equal(P.targets({ age: 30, sex: 'male' }, { weightKg: 80 }), null, 'no height');
  assert.equal(P.targets({ age: 30, heightCm: 180 }, {}), null, 'no weight');
  const noAge = P.targets({ heightCm: 180, sex: 'male' }, { weightKg: 80, trainingDays: 3 });
  assert.equal(noAge.bmr, 1780, 'age 30 is used');
  assert.ok(noAge.notes.includes('Add your age for a better estimate.'));
  const kid = plain(P.targets({ age: 16, heightCm: 170, sex: 'male' }, { weightKg: 60 }));
  assert.equal(kid.under18, true); assert.equal(kid.calories, null); assert.equal(kid.proteinG, 95); assert.equal(kid.waterL, 2.1);
  assert.ok(kid.notes.includes('We do not give calorie targets for under 18s.'));
  // daysPerWeek is used when the plan gives no training days
  assert.equal(P.targets({ sex: 'male', age: 30, heightCm: 180, daysPerWeek: 5 }, { weightKg: 80 }).tdee, Math.round(1780 * 1.55));
});

test('targets with a weight typed in lb match the same weight in kg', () => {
  const Wlb = load({ FPApp: { S: () => ({ onboarded: true, profile: { units: 'lb' } }), save() {} } });
  const kg = Wlb.FPProfile.toKg(176.37); // what the profile stores for 176.37 lb
  assert.ok(Math.abs(kg - 80) < 0.01);
  const a = P.targets({ sex: 'male', age: 30, heightCm: 180, goal: 'muscle' }, { weightKg: kg, trainingDays: 3 });
  const b = P.targets({ sex: 'male', age: 30, heightCm: 180, goal: 'muscle' }, { weightKg: 80, trainingDays: 3 });
  assert.deepEqual(plain(a), plain(b));
  assert.equal(Wlb.FPProfile.fmtW(4.5), '10 lb');
});

test('weightKg uses the newest of the profile weight and the body log (ties go to the log)', () => {
  const st = (pw, at, body) => ({ profile: { weightKg: pw, weightAt: at }, body });
  assert.equal(P.weightKg(st(80, '2026-12-01', [{ date: '2026-11-20', weight: 82 }])), 80);
  assert.equal(P.weightKg(st(80, '2026-12-01', [{ date: '2026-12-05', weight: 79 }, { date: '2026-11-01', weight: 85 }])), 79);
  assert.equal(P.weightKg(st(80, '2026-12-01', [{ date: '2026-12-01', weight: 78 }])), 78, 'tie goes to the body log');
  assert.equal(P.weightKg(st(80, null, [{ date: '2026-01-01', weight: 90 }])), 90, 'an undated profile weight is older');
  assert.equal(P.weightKg(st(null, null, [{ date: '2026-12-01', weight: null, waist: 80 }])), null);
  assert.equal(P.weightKg(st(81.5, '2026-12-01', [])), 81.5);
  assert.equal(P.weightKg({}), null);
});

test('targets card: Pro sees estimates, free sees a locked row on Profile only, missing data hides it on Today', () => {
  const S = { onboarded: true, profile: { goal: 'muscle', sex: 'male', age: 30, heightCm: 180, weightKg: 80, weightAt: '2026-12-01', goalWeightKg: 75.5, daysPerWeek: 3 }, body: [] };
  const mk = (pro, state) => load({ FPApp: { S: () => state, save() {} }, FPAccount: { isPro: () => pro } }).FPPersonal;
  const pro = mk(true, S);
  const html = pro.targetsCard('today');
  assert.match(html, /Daily targets \(estimates\)/);
  assert.match(html, /2,690/);
  assert.match(html, /130 g/);
  assert.match(html, /4\.5 kg to go/);
  assert.match(html, /not medical advice/);
  assert.ok(!EM.test(html));
  const free = mk(false, S);
  assert.equal(free.targetsCard('today'), '');
  assert.match(free.targetsCard('profile'), /data-fpe-pw="targets"/);
  const empty = mk(true, { onboarded: true, profile: { goal: 'muscle' }, body: [] });
  assert.equal(empty.targetsCard('today'), '');
  assert.match(empty.targetsCard('profile'), /Add your height and weight/);
});

test('check-in card: asks first, then a one-line summary; hidden on stopped and recovery days', () => {
  const S = { onboarded: true, startDate: '2026-01-05', profile: {}, sessions: {} };
  const p = load({ FPApp: { S: () => S, save() {}, week: () => 5, todayKey: () => '2026-12-10' } }).FPPersonal;
  const ask = p.checkinCard({ soreness: 1, mode: 'normal', pain: [] });
  assert.match(ask, /How is your energy today\?/);
  assert.equal((ask.match(/data-fpe-energy=/g) || []).length, 3);
  assert.equal((ask.match(/data-fpe-sleep=/g) || []).length, 5);
  assert.equal(p.checkinCard({ mode: 'stopped' }), '');
  assert.equal(p.checkinCard({ soreness: 5, mode: 'light' }), '');
  const high = p.checkinCard({ soreness: 1, mode: 'normal', pain: [], energy: 'high', sleep: 8 });
  assert.match(high, /Energy: High · sleep 8 h/);
  assert.match(high, /data-fpe-extra="on"/);
  assert.match(high, /data-fpe-change/);
  const taken = p.checkinCard({ soreness: 1, mode: 'normal', pain: [], energy: 'high', extra: true });
  assert.match(taken, /Extra set added/);
  const low = p.checkinCard({ soreness: 2, mode: 'normal', pain: [], energy: 'low' });
  assert.match(low, /Low energy today/);
  assert.ok(!/Low energy today/.test(p.checkinCard({ soreness: 2, mode: 'normal', pain: [], energy: 'low' }, { notes: false })));
  [ask, high, taken, low].forEach((h) => assert.ok(!EM.test(h)));
});

test('no em dashes in personal.js or program.js user-facing strings', () => {
  for (const f of ['personal.js', 'program.js', 'style.css']) assert.ok(!EM.test(read(f)), f);
});

test('an underweight or under-18 loss goal shows a caution instead of a countdown, and no deficit', () => {
  const P = load({}).FPPersonal;
  // 180 cm, goal 48 kg: BMI about 14.8
  assert.match(P.goalCaution({ heightCm: 180, weightKg: 60, goalWeightKg: 48, age: 30 }), /below a healthy weight/);
  assert.match(P.goalCaution({ heightCm: 180, weightKg: 75, goalWeightKg: 70, age: 16 }), /Under 18/);
  assert.equal(P.goalCaution({ heightCm: 180, weightKg: 80, goalWeightKg: 75, age: 30 }), '');
  assert.equal(P.goalCaution({ heightCm: 180, weightKg: 70, goalWeightKg: 75, age: 16 }), '', 'gaining is fine for teens');
  // already underweight: no fat-loss deficit
  const low = P.targets({ goal: 'fat_loss', sex: 'male', age: 30, heightCm: 180, weightKg: 58, daysPerWeek: 3 });
  assert.ok(low.calories >= Math.round(low.tdee / 10) * 10 - 10, 'no deficit when underweight');
  assert.ok(low.notes.some((n) => /already low for your height/.test(n)));

  const S = { onboarded: true, profile: { goal: 'fat_loss', sex: 'male', age: 17, heightCm: 180, weightKg: 60, weightAt: '2026-12-01', goalWeightKg: 48, daysPerWeek: 3 }, body: [] };
  const pro = load({ FPApp: { S: () => S, save() {} }, FPAccount: { isPro: () => true } }).FPPersonal;
  const html = pro.targetsCard('today');
  assert.ok(!/to go/.test(html), 'no countdown chip');
  assert.match(html, /below a healthy weight/);
  assert.ok(!EM.test(html));
});

test('goals: eating less is only for someone who picked fat loss', () => {
  const body = { sex: 'male', age: 30, heightCm: 180 }, at = { weightKg: 80, trainingDays: 3 };
  const keep = P.targets(Object.assign({ goal: 'general' }, body), at);
  for (const g of ['stamina', 'skill', 'mobility', 'posture', 'energy', 'stress', 'habit', 'general']) {
    assert.equal(P.eatingGoal({ goals: [g], goal: 'general' }), 'general');
    // even when an old single answer that no longer counts is still on the profile
    const t = P.targets(Object.assign({ goals: [g], goal: 'fat_loss' }, body), at);
    assert.equal(t.calories, keep.calories, g); assert.equal(t.proteinG, keep.proteinG, g);
  }
  assert.equal(P.eatingGoal({ goals: ['muscle', 'fat_loss'] }), 'recomp');
  assert.equal(P.eatingGoal({ goals: ['stamina', 'fat_loss'] }), 'fat_loss');
  assert.equal(P.eatingGoal({ goals: ['mobility', 'strength'] }), 'strength');
  assert.equal(P.eatingGoal({ goal: 'recomp' }), 'recomp', 'an old profile keeps its goal');
  assert.equal(P.eatingGoal({ goal: 'nonsense' }), 'general');
  assert.equal(P.eatingGoal(null), 'general');
});
