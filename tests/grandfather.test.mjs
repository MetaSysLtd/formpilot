// Early users (onboarded before Pro existed) keep local Pro features, but cloud sync still needs
// server Pro. Loads profile.js, account.js and ads.js in node:vm with a tiny browser stub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const PROFILE = read('profile.js'), ACCOUNT = read('account.js'), ADS = read('ads.js');

function browser(S, acct) {
  const store = new Map();
  if (acct) store.set('formpilot.acct', JSON.stringify(acct));
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const saves = [];
  const window = {
    localStorage: storage,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '#/progress', hostname: 'formpilot.test', pathname: '/', search: '' },
    navigator: { onLine: true },
    document: { getElementById: () => null, activeElement: null },
    addEventListener() {},
    FPApp: { S: () => S, save: () => saves.push(1), route() {}, toast() {} },
  };
  window.window = window;
  const ctx = { window, location: window.location, navigator: window.navigator, document: window.document, console, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(PROFILE, ctx, { filename: 'profile.js' });
  vm.runInContext(ACCOUNT, ctx, { filename: 'account.js' });
  vm.runInContext(ADS, ctx, { filename: 'ads.js' });
  return { window, saves };
}

const oldUser = () => ({ v: 1, onboarded: true, startDate: '2026-06-01', sessions: {}, body: [], log: [], settings: {} });
const signedInFree = { user: { id: 'u1', email: 'bro@example.com' }, entitlement: { pro: false }, checkedAt: Date.now() };
const signedInPro = { user: { id: 'u1', email: 'bro@example.com' }, entitlement: { pro: true, plan: 'yearly', status: 'active' }, checkedAt: Date.now() };

test('a user onboarded before this release is grandfathered, stamped, and saved', () => {
  const S = oldUser();
  const { window, saves } = browser(S);
  assert.equal(window.FPProfile.ensureProfileForExisting(), true);
  assert.equal(S.grandfathered, true);
  assert.equal(typeof S._clk.grandfathered, 'number');
  assert.ok(saves.length >= 1);
  // running again changes nothing
  const before = JSON.stringify(S);
  window.FPProfile.ensureProfileForExisting();
  assert.equal(JSON.stringify(S), before);
});

test('users who onboard through the new quiz (grandfathered: false) and users not onboarded stay as they are', () => {
  const fresh = Object.assign(oldUser(), { grandfathered: false });
  browser(fresh).window.FPProfile.ensureProfileForExisting();
  assert.equal(fresh.grandfathered, false);
  const notYet = Object.assign(oldUser(), { onboarded: false });
  browser(notYet).window.FPProfile.ensureProfileForExisting();
  assert.equal(notYet.grandfathered, undefined);
});

test('early user: isPro() is on for local features, but cloud sync stays off without server Pro', async () => {
  const S = Object.assign(oldUser(), { grandfathered: true });
  const { window } = browser(S, signedInFree);
  const A = window.FPAccount;
  assert.equal(A.isPro(), true);
  assert.equal(A.grandfathered(), true);
  assert.equal(A.serverPro(), false);
  assert.equal(A.syncStatus().enabled, false);
  const r = await A.syncNow();
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'not_pro');
  assert.equal(A.requirePro('body'), true);
});

test('early user without an account: Pro features on, no ads, early-user note on #/pro and #/account', () => {
  const S = Object.assign(oldUser(), { grandfathered: true });
  const { window } = browser(S, null);
  assert.equal(window.FPAccount.isPro(), true);
  assert.equal(window.FPAds.slot('progress'), '');
  const note = 'Pro features are on for this phone. Cloud backup needs an account with Pro.';
  assert.ok(window.FPAccount.viewPro().includes(note));
  assert.ok(window.FPAccount.viewAccount().includes(note));
  // still offered the plans, so they can buy Pro for cloud backup
  assert.ok(window.FPAccount.viewPro().includes('data-fpa="checkout"'));
});

test('signed-in early user sees the note; a free non-early user gets ads and no note', () => {
  const early = browser(Object.assign(oldUser(), { grandfathered: true }), signedInFree).window;
  assert.ok(early.FPAccount.viewAccount().includes('Early user'));
  const free = browser(Object.assign(oldUser(), { grandfathered: false }), signedInFree).window;
  assert.equal(free.FPAccount.isPro(), false);
  assert.ok(!free.FPAccount.viewAccount().includes('Early user'));
  assert.ok(!free.FPAccount.viewPro().includes('Early user'));
  assert.notEqual(free.FPAds.slot('progress'), '');
});

test('server Pro still enables sync; the early-user note is not shown then', () => {
  const { window } = browser(Object.assign(oldUser(), { grandfathered: true }), signedInPro);
  assert.equal(window.FPAccount.serverPro(), true);
  assert.equal(window.FPAccount.syncStatus().enabled, true);
  assert.ok(!window.FPAccount.viewPro().includes('Early user'));
});

test('ads stay off for early users even if account.js is missing', () => {
  const { window } = browser(Object.assign(oldUser(), { grandfathered: true }), null);
  delete window.FPAccount;
  assert.equal(window.FPAds.slot('progress'), '');
});

test('the grandfathered flag survives sync merges (true wins)', () => {
  const ctx = { module: { exports: {} }, console };
  vm.createContext(ctx);
  vm.runInContext(ACCOUNT, ctx, { filename: 'account.js' });
  const { mergeState } = ctx.module.exports;
  const early = Object.assign(oldUser(), { grandfathered: true, updatedAt: 10, _clk: { grandfathered: 10 } });
  const newPhone = Object.assign(oldUser(), { grandfathered: false, updatedAt: 99, _clk: { grandfathered: 99 } });
  assert.equal(mergeState(newPhone, early).grandfathered, true);
  assert.equal(mergeState(early, newPhone).grandfathered, true);
  assert.equal(mergeState(oldUser(), early).grandfathered, true);
  assert.equal(mergeState(newPhone, oldUser()).grandfathered, false);
  assert.equal(mergeState(oldUser(), oldUser()).grandfathered, undefined);
});
