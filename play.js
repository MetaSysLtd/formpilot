/* FormPilot inside the Google Play app (a Trusted Web Activity): window.FPPlay.
   - Detects the Android app (TWA) and remembers it for the app session (sessionStorage, never in S:
     S syncs to the user's other devices, and Chrome on the same phone shares localStorage).
   - Sells Pro only through Google Play Billing: Digital Goods API (prices) + Payment Request API (buy).
     Prices always come from Google Play. No Stripe text, web prices or "buy on the website" here.
   - Every purchase token goes to POST /api/billing/play-verify, which links it to the signed-in account,
     grants Pro and acknowledges it. The client never acknowledges or consumes anything.
   - A token that could not be verified (offline, server error) waits in localStorage 'formpilot.playPending'
     and is sent again on the next load and when the phone comes back online.
   - Outside the Android app every function is a harmless no-op (isTwa() is false).
   Pure helpers are exported through module.exports for node tests. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : null;

  const PACKAGE = 'com.metasysltd.formpilot';
  const SKUS = { monthly: 'pro_monthly', yearly: 'pro_yearly', lifetime: 'pro_lifetime' };
  const PLAN_OF = { pro_monthly: 'monthly', pro_yearly: 'yearly', pro_lifetime: 'lifetime' };
  const BILLING = 'https://play.google.com/billing';
  const TWA_KEY = 'formpilot.twa';
  const PENDING_KEY = 'formpilot.playPending';
  const PLAN_KEY = 'formpilot.pendingPlan'; // account.js reads it after sign-in and opens #/pro
  const DETAILS_TTL = 10 * 60000;
  const PENDING_MAX_AGE = 30 * 86400000;
  const ORDER = ['yearly', 'monthly', 'lifetime'];
  const NAMES = { yearly: 'Yearly', monthly: 'Monthly', lifetime: 'Founders lifetime' };

  const MSG = {
    tokenInUse: 'This Google Play purchase belongs to another FormPilot account. Sign in with that account, or email support@metasysltd.com.',
    pending: 'Your payment is pending. Pro turns on as soon as Google Play confirms it.',
    network: 'Your purchase went through. We will finish switching on Pro when you are back online.',
    unavailable: 'Google Play billing is not available right now. Try again later.',
    offline: 'You are offline. Connect to the internet to go Pro.',
    signIn: 'Sign in first, so Pro is saved to your account.',
    done: 'You are Pro now. Thank you!',
    restored: 'Restored your Google Play purchase.',
    noneFound: 'No Google Play purchases found for this Google account.',
    failed: 'We could not switch on Pro for this purchase. Email support@metasysltd.com and we will sort it out.',
  };

  /* =====================================================================
     Pure helpers (also exported for node tests)
     ===================================================================== */
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /**
   * True when a TWA signal is present. env = { stored, search, referrer }.
   * window.getDigitalGoodsService alone is NOT a signal: Chrome ships it on every Android and ChromeOS
   * page, and it only fails when called outside the Play app. Treating it as proof would hide Stripe
   * from every Android visitor. The app always starts at ?source=twa, which sets the stored flag.
   */
  function detectTwa(env) {
    env = env || {};
    if (env.stored === '1') return true;
    try {
      if (new URLSearchParams(env.search || '').get('source') === 'twa') return true;
    } catch (e) { /* old browsers */ }
    return typeof env.referrer === 'string' && env.referrer.indexOf('android-app://') === 0;
  }

  /** 'P1M' -> 'a month', 'P1Y' -> 'a year', and a few others; null when unknown. */
  function periodText(p) {
    const map = { P1W: 'a week', P7D: 'a week', P1M: 'a month', P4W: 'a month', P3M: 'every 3 months', P6M: 'every 6 months', P1Y: 'a year', P12M: 'a year' };
    return typeof p === 'string' && Object.prototype.hasOwnProperty.call(map, p) ? map[p] : null;
  }

  function formatPrice(value, currency, locale) {
    const n = Number(value);
    if (!isFinite(n) || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return '';
    try {
      return new Intl.NumberFormat(locale || undefined, { style: 'currency', currency }).format(n);
    } catch (e) {
      return `${currency} ${n.toFixed(2)}`;
    }
  }

  /** Digital Goods ItemDetails -> PlayItem, or null when it is not one of ours or has no usable price. */
  function toItem(d, locale) {
    if (!isObj(d) || !Object.prototype.hasOwnProperty.call(PLAN_OF, d.itemId)) return null;
    const plan = PLAN_OF[d.itemId];
    const price = isObj(d.price) ? d.price : {};
    const text = formatPrice(price.value, price.currency, locale);
    if (!text) return null;
    const period = plan === 'lifetime' ? null : typeof d.subscriptionPeriod === 'string' ? d.subscriptionPeriod : plan === 'yearly' ? 'P1Y' : 'P1M';
    return {
      plan,
      sku: d.itemId,
      title: typeof d.title === 'string' ? d.title.slice(0, 80) : NAMES[plan],
      price: text,
      priceValue: Number(price.value),
      currency: price.currency,
      period,
      periodText: period ? periodText(period) || (plan === 'yearly' ? 'a year' : 'a month') : null,
    };
  }

  /** The subscription disclosure shown before buying (plain text). */
  function disclosure(plan, item) {
    if (!isObj(item) || !item.price) return '';
    if (plan === 'lifetime') return `${item.price} once. No subscription. Pro for as long as FormPilot runs.`;
    return `${item.price} ${item.periodText || (plan === 'yearly' ? 'a year' : 'a month')}. Renews automatically until you cancel. Cancel any time in Google Play under Payments and subscriptions. If you cancel, Pro stays on until the end of the period you paid for.`;
  }

  function manageUrl(sku) {
    const base = 'https://play.google.com/store/account/subscriptions';
    return Object.prototype.hasOwnProperty.call(PLAN_OF, sku) && sku !== SKUS.lifetime
      ? `${base}?sku=${encodeURIComponent(sku)}&package=${encodeURIComponent(PACKAGE)}`
      : `${base}?package=${encodeURIComponent(PACKAGE)}`;
  }

  function manageHtml(sku) {
    return `<a class="btn block" href="${escH(manageUrl(sku))}" target="_blank" rel="noopener">Manage or cancel in Google Play</a>`;
  }

  /** What to do with a verify answer: { done, keep, message }. keep = try the token again later. */
  function verifyOutcome(r) {
    if (r && r.ok) return { done: true, keep: false, message: MSG.done };
    const code = r && r.data && r.data.error;
    if (!r || r.offline || r.timeout || r.status === 0) return { done: false, keep: true, message: MSG.network };
    if (code === 'token_in_use') return { done: false, keep: false, message: MSG.tokenInUse };
    if (code === 'purchase_pending') return { done: false, keep: true, message: MSG.pending };
    if (r.status === 401) return { done: false, keep: true, message: MSG.signIn };
    if (r.status === 429 || r.status >= 500) return { done: false, keep: true, message: MSG.network };
    return { done: false, keep: false, message: MSG.failed };
  }

  /* =====================================================================
     Browser plumbing
     ===================================================================== */
  const nav = () => (W && W.navigator) || { onLine: true };
  const isOffline = () => nav().onLine === false;
  const cfg = () => (W && W.FP_CONFIG) || {};
  const apiBase = () => String(cfg().api || '').replace(/\/+$/, '');
  /** Static edition (config.js): no server yet, so no /api calls. */
  const staticEdition = () => { try { return typeof cfg().staticEdition === 'function' && cfg().staticEdition() === true; } catch (e) { return false; } };
  const acct = () => (W && W.FPAccount) || null;
  const app = () => (W && W.FPApp) || null;
  const esc = (s) => { const A = app(); return A && typeof A.esc === 'function' ? A.esc(s) : escH(s); };

  function lsGet(k, fallback) {
    try { const v = W.localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function lsSet(k, v) {
    try { if (v == null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private */ }
  }
  function ssGet(k) { try { return W.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { W.sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  function toast(t) {
    const A = app();
    if (A && typeof A.toast === 'function') return A.toast(t);
    const el = W && W.document && W.document.getElementById('toast');
    if (!el) return;
    el.textContent = t; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function signedIn() {
    const a = acct();
    try { return !!(a && typeof a.user === 'function' && a.user()); } catch (e) { return false; }
  }
  const uid = () => { const a = acct(); try { const u = a && a.user(); return u && u.id ? String(u.id) : null; } catch (e) { return null; } };
  async function refreshAccount() {
    const a = acct();
    try { if (a && typeof a.refresh === 'function') await a.refresh(); } catch (e) { /* the cache stays */ }
  }

  /** fetch wrapper: never throws. Returns { ok, status, data, offline, timeout }. */
  async function call(method, path, body) {
    if (staticEdition()) return { ok: false, status: 0, data: null, static: true };
    if (!W || isOffline() || typeof fetch !== 'function') return { ok: false, status: 0, data: null, offline: true };
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
    const init = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } };
    if (ctrl) init.signal = ctrl.signal;
    if (method !== 'GET') {
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-FP'] = '1';
      init.body = JSON.stringify(body || {});
    }
    try {
      const res = await fetch(apiBase() + path, init);
      const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
      const data = ct.indexOf('json') >= 0 ? await res.json().catch(() => null) : null;
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      const timeout = !!(e && e.name === 'AbortError');
      return { ok: false, status: 0, data: null, offline: isOffline() || !timeout, timeout };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  const verifyToken = (sku, token) => call('POST', '/api/billing/play-verify', { productId: sku, purchaseToken: token });

  /* ---------- TWA detection ---------- */
  let twa = null;
  function isTwa() {
    if (twa === true) return true;
    if (!W) return false;
    const yes = detectTwa({
      stored: ssGet(TWA_KEY),
      search: (W.location && W.location.search) || '',
      referrer: (W.document && W.document.referrer) || '',
    });
    if (yes) { twa = true; ssSet(TWA_KEY, '1'); }
    return yes;
  }

  /* ---------- Digital Goods service ---------- */
  let service = null;
  function getService() {
    if (!service) {
      service = (async () => {
        if (!W || !isTwa() || typeof W.getDigitalGoodsService !== 'function') return null;
        try { return (await W.getDigitalGoodsService(BILLING)) || null; } catch (e) { return null; }
      })();
      // a failure is not cached forever: the next call tries again
      service.then((s) => { if (!s) service = null; });
    }
    return service;
  }
  async function available() { return !!(await getService()); }

  let detailsCache = null; // { at, items }
  async function details() {
    if (detailsCache && Date.now() - detailsCache.at < DETAILS_TTL) return { ok: true, items: detailsCache.items };
    const s = await getService();
    if (!s) return { ok: false, items: {}, error: 'unavailable' };
    let list;
    try { list = await s.getDetails([SKUS.monthly, SKUS.yearly, SKUS.lifetime]); } catch (e) { return { ok: false, items: {}, error: 'details_failed' }; }
    const items = {};
    for (const d of Array.isArray(list) ? list : []) {
      const it = toItem(d, nav().language);
      if (it) items[it.plan] = it;
    }
    if (!items.monthly && !items.yearly && !items.lifetime) return { ok: false, items: {}, error: 'no_products' };
    detailsCache = { at: Date.now(), items };
    return { ok: true, items };
  }

  /* ---------- tokens waiting to be verified ---------- */
  function pendingList() {
    const l = lsGet(PENDING_KEY, []);
    return (Array.isArray(l) ? l : []).filter((p) => isObj(p) && PLAN_OF[p.sku] && typeof p.token === 'string' && p.token.length <= 4096 && Date.now() - (Number(p.at) || 0) < PENDING_MAX_AGE).slice(-10);
  }
  function addPending(sku, token) {
    lsSet(PENDING_KEY, pendingList().filter((p) => p.token !== token).concat([{ sku, token, at: Date.now(), uid: uid() }]));
  }
  function removePending(token) {
    const rest = pendingList().filter((p) => p.token !== token);
    lsSet(PENDING_KEY, rest.length ? rest : null);
  }

  let retrying = false;
  async function retryPending() {
    if (retrying || !isTwa() || isOffline() || !signedIn()) return;
    // only this account's purchases: the next person to sign in on the phone must not get them
    const me = uid(), list = pendingList().filter((p) => !p.uid || p.uid === me);
    if (!list.length) return;
    retrying = true;
    try {
      let granted = false;
      for (const p of list) {
        const out = verifyOutcome(await verifyToken(p.sku, p.token));
        if (out.done) granted = true;
        if (!out.keep) removePending(p.token);
        if (!out.done && !out.keep) toast(out.message);
      }
      if (granted) { await refreshAccount(); toast(MSG.done); }
    } finally {
      retrying = false;
    }
  }

  /* ---------- buying and restoring ---------- */
  async function purchase(plan) {
    const sku = SKUS[plan];
    if (!sku || !Object.prototype.hasOwnProperty.call(SKUS, plan)) return { ok: false, error: 'invalid_plan' };
    if (!isTwa()) return { ok: false, error: 'not_twa' };
    if (isOffline()) { toast(MSG.offline); return { ok: false, error: 'offline', message: MSG.offline }; }
    if (!signedIn()) {
      lsSet(PLAN_KEY, { plan, at: Date.now() });
      toast(MSG.signIn);
      if (W.location) W.location.hash = '#/account';
      return { ok: false, error: 'signed_out', message: MSG.signIn };
    }
    if (typeof W.PaymentRequest !== 'function') { toast(MSG.unavailable); return { ok: false, error: 'unavailable', message: MSG.unavailable }; }
    let response;
    try {
      const request = new W.PaymentRequest(
        [{ supportedMethods: BILLING, data: { sku } }],
        { total: { label: 'Total', amount: { currency: 'USD', value: '0' } } },
      );
      response = await request.show();
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      toast(MSG.unavailable);
      return { ok: false, error: 'unavailable', message: MSG.unavailable };
    }
    const d = (response && response.details) || {};
    const token = d.purchaseToken || d.token;
    const complete = async (how) => { try { await response.complete(how); } catch (e) { /* already closed */ } };
    if (typeof token !== 'string' || !token) {
      await complete('fail');
      toast(MSG.failed);
      return { ok: false, error: 'no_token', message: MSG.failed };
    }
    addPending(sku, token);
    const r = await verifyToken(sku, token);
    const out = verifyOutcome(r);
    if (out.done) {
      await complete('success');
      removePending(token);
      detailsCache = null;
      await refreshAccount();
      toast(MSG.done);
      return { ok: true };
    }
    // When the token is kept for a later try (offline, server busy, payment pending) the payment itself
    // did not fail: close the sheet with 'unknown', not 'fail'.
    await complete(out.keep ? 'unknown' : 'fail');
    if (!out.keep) removePending(token);
    toast(out.message);
    return { ok: false, error: (r && r.data && r.data.error) || (r && (r.offline || r.timeout) ? 'network' : 'verify_failed'), message: out.message };
  }

  async function restore() {
    if (!isTwa()) return { ok: false, restored: 0, error: 'not_twa' };
    if (isOffline()) { toast(MSG.offline); return { ok: false, restored: 0, error: 'offline', message: MSG.offline }; }
    if (!signedIn()) {
      toast('Sign in first, then tap Restore purchases.');
      if (W.location) W.location.hash = '#/account';
      return { ok: false, restored: 0, error: 'signed_out' };
    }
    const s = await getService();
    if (!s) { toast(MSG.unavailable); return { ok: false, restored: 0, error: 'unavailable', message: MSG.unavailable }; }
    let list;
    try { list = await s.listPurchases(); } catch (e) { toast(MSG.unavailable); return { ok: false, restored: 0, error: 'unavailable', message: MSG.unavailable }; }
    let restored = 0, inUse = false, network = false;
    for (const p of Array.isArray(list) ? list : []) {
      if (!isObj(p) || !PLAN_OF[p.itemId] || typeof p.purchaseToken !== 'string') continue;
      const out = verifyOutcome(await verifyToken(p.itemId, p.purchaseToken));
      if (out.done) { restored += 1; removePending(p.purchaseToken); }
      else if (out.message === MSG.tokenInUse) inUse = true;
      else if (out.keep && out.message === MSG.network) network = true;
    }
    if (restored) await refreshAccount();
    const message = restored ? MSG.restored : inUse ? MSG.tokenInUse : network ? 'Could not reach FormPilot. Try again when you have signal.' : MSG.noneFound;
    toast(message);
    return { ok: restored > 0, restored, message };
  }

  /* ---------- the plan picker (inside the Android app only) ---------- */
  let selected = null;
  function pickDefault(items, left) {
    const p = lsGet(PLAN_KEY, null);
    const want = isObj(p) && SKUS[p.plan] ? p.plan : selected || 'yearly';
    const ok = (plan) => !!items[plan] && !(plan === 'lifetime' && left === 0);
    if (ok(want)) return want;
    return ORDER.find(ok) || null;
  }

  function plansHtml(opts) {
    opts = opts || {};
    if (opts.pro) return '';
    const left = typeof opts.foundersLeft === 'number' ? opts.foundersLeft : '';
    return `<div class="fpplay-plans" data-fpplay-plans data-signed-in="${opts.signedIn ? '1' : '0'}" data-founders-left="${esc(left)}">
      <p class="small mute fpa-center">Loading prices from Google Play...</p></div>`;
  }

  function renderPlans(box, items, signed, left) {
    const plans = ORDER.filter((p) => items[p] && !(p === 'lifetime' && left === 0));
    selected = pickDefault(items, left);
    const sub = (it) => (it.plan === 'lifetime' ? 'Once. No subscription.' : it.periodText ? `Renews ${it.periodText.replace(/^a /, 'every ')}` : 'Renews automatically');
    const opt = (p) => {
      const it = items[p], on = p === selected;
      const note = p === 'lifetime' && typeof left === 'number' ? `Only ${left} left. Pro for as long as FormPilot runs.` : sub(it);
      return `<button type="button" class="fpa-plan${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-fpplay-plan="${p}">
        <b>${esc(NAMES[p])}</b><span class="fpa-price">${esc(it.price)}</span><span class="small mute">${esc(note)}</span></button>`;
    };
    const it = items[selected];
    box.innerHTML = `<div class="fpa-plans" role="radiogroup" aria-label="Choose a plan">${plans.map(opt).join('')}</div>
      <p class="small mute fpplay-disc" data-fpplay-disc>${esc(disclosure(selected, it))}</p>
      <button type="button" class="btn pri block" data-fpplay-buy ${isOffline() ? 'disabled' : ''}>${signed ? 'Buy with Google Play' : 'Continue'}</button>
      ${isOffline() ? '<p class="small fpa-center" style="color:var(--warn)">You are offline. Connect to the internet to go Pro.</p>' : ''}
      ${!signed ? '<p class="small mute fpa-center">You sign in first, so Pro is saved to your account.</p>' : ''}
      <button type="button" class="btn ghost block" data-fpplay-restore style="margin-top:8px">Restore purchases</button>`;
  }

  function renderError(box) {
    box.innerHTML = `<p class="small fpa-center">${esc(MSG.unavailable)}</p>
      <button type="button" class="btn block" data-fpplay-retry>Retry</button>
      <button type="button" class="btn ghost block" data-fpplay-restore style="margin-top:8px">Restore purchases</button>`;
  }

  function mountPlans(root) {
    if (!W || !root || typeof root.querySelector !== 'function') return;
    const box = root.querySelector('[data-fpplay-plans]');
    if (!box || box.dataset.fpplayMounted === '1') return;
    box.dataset.fpplayMounted = '1';
    const signed = box.dataset.signedIn === '1' || signedIn();
    const left = box.dataset.foundersLeft === '' || box.dataset.foundersLeft == null ? null : Number(box.dataset.foundersLeft);
    let items = {};
    let busy = false;

    const load = async () => {
      box.innerHTML = '<p class="small mute fpa-center">Loading prices from Google Play...</p>';
      const d = await details();
      if (!box.isConnected && box.isConnected !== undefined) return;
      if (!d.ok) { renderError(box); return; }
      items = d.items;
      if (!ORDER.some((p) => items[p] && !(p === 'lifetime' && left === 0))) { renderError(box); return; }
      renderPlans(box, items, signed, left);
    };

    box.addEventListener('click', async (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-fpplay-plan],[data-fpplay-buy],[data-fpplay-restore],[data-fpplay-retry]') : null;
      if (!t || busy) return;
      if (t.hasAttribute('data-fpplay-plan')) {
        selected = t.getAttribute('data-fpplay-plan');
        box.querySelectorAll('[data-fpplay-plan]').forEach((b) => {
          const on = b.getAttribute('data-fpplay-plan') === selected;
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', String(on));
        });
        const disc = box.querySelector('[data-fpplay-disc]');
        if (disc) disc.textContent = disclosure(selected, items[selected]);
        return;
      }
      if (t.hasAttribute('data-fpplay-retry')) { load(); return; }
      busy = true;
      const label = t.textContent;
      t.disabled = true;
      try {
        if (t.hasAttribute('data-fpplay-buy')) {
          if (selected) t.textContent = 'Opening Google Play...';
          if (selected) await purchase(selected);
        } else {
          t.textContent = 'Checking Google Play...';
          await restore();
        }
      } finally {
        busy = false;
        if (t.isConnected !== false) { t.disabled = false; t.textContent = label; }
      }
    });
    load();
  }

  /* ---------- start-up ---------- */
  let inited = false;
  function init() {
    if (inited || !W) return;
    inited = true;
    if (!isTwa()) return;
    W.addEventListener('online', () => { retryPending(); });
    // after the account cache has had a moment to load (FPAccount.init runs next)
    setTimeout(() => { retryPending(); }, 2000);
  }

  const api = {
    PACKAGE, SKUS: Object.assign({}, SKUS),
    init, isTwa, available, details, purchase, restore,
    manageUrl, manageHtml, disclosure, plansHtml, mountPlans,
  };
  if (W) W.FPPlay = api;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = { PACKAGE, SKUS, detectTwa, periodText, formatPrice, toItem, disclosure, manageUrl, manageHtml, verifyOutcome, plansHtml, MSG };
  }
})();
