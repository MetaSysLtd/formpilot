/* FormPilot ads (window.FPAds).
   One small, labelled ad slot for free users on the Plan, Progress and Library screens only.
   - slot(placement) returns the slot HTML, or '' when the user is Pro, offline, on any other route,
     or while a timer / modal (pain flow) is open.
   - mountSlots(root?) fills rendered slots: a Google AdSense unit when FP_CONFIG.adsenseClient and
     adsenseSlot are set, otherwise (or when the script fails, is blocked or the unit stays empty)
     a quiet house card linking to #/pro.
   The box has a fixed height, so filling it never moves the page. No pop-ups, no sound, no interstitials.
   EEA/UK consent is handled by Google's certified consent message, switched on in the AdSense dashboard. */
(function () {
  'use strict';

  // placement -> test on the parsed hash route [p, a]
  var ROUTES = {
    plan: function (p, a) { return p === 'plan' || (p === 'plans' && !a); },
    progress: function (p) { return p === 'progress'; },
    library: function (p) { return p === 'lib'; }
  };
  var SCRIPT_SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
  var FILL_TIMEOUT_MS = 8000;
  var HOUSE_TEXT = 'Go Pro: no ads, the full voice coach and cloud backup. $19.99/year.';
  // Inside the Android app Pro is sold only through Google Play, so no web price there.
  var HOUSE_TEXT_APP = 'Go Pro: no ads, the full voice coach and cloud backup.';
  function inAndroidApp() {
    try { return !!(window.FPPlay && typeof window.FPPlay.isTwa === 'function' && window.FPPlay.isTwa()); }
    catch (e) { return false; }
  }

  // 'idle' | 'loading' | 'ready' | 'failed'
  var scriptState = 'idle';
  var waiting = []; // callbacks waiting for the script outcome

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function hashRoute() {
    var parts = (location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
    return { p: parts[0] || '', a: parts[1] || '' };
  }

  // No ads for Pro or for early users (grandfathered: onboarded before Pro existed).
  // FPAccount.isPro() covers both; the direct state check keeps early users ad-free even if
  // account.js failed to load.
  function isPro() {
    try { if (window.FPAccount && typeof window.FPAccount.isPro === 'function' && window.FPAccount.isPro()) return true; }
    catch (e) { /* fall through */ }
    try {
      var A = window.FPApp, S = A && typeof A.S === 'function' ? A.S() : null;
      return !!(S && S.grandfathered === true);
    } catch (e2) { return false; }
  }

  function online() { return typeof navigator === 'undefined' || navigator.onLine !== false; }

  function visible(id) {
    var el = document.getElementById(id);
    return !!(el && !el.hidden && el.childNodes.length);
  }

  // Never for an admin account: the admin console shares this site's session cookie, so no ad
  // script may run in a page where an admin is signed in.
  function isAdmin() {
    try { return !!(window.FPAccount && typeof window.FPAccount.isAdmin === 'function' && window.FPAccount.isAdmin()); }
    catch (e) { return false; }
  }

  // Static edition (config.js, no server yet): no ads and no "Go Pro" house card at all.
  function staticEdition() {
    try { var c = window.FP_CONFIG; return !!c && typeof c.staticEdition === 'function' && c.staticEdition() === true; }
    catch (e) { return false; }
  }

  // A timer sheet or a modal (pain flow, coach, quiz) is up: keep ads out of the way.
  function busy() { return visible('sheet') || visible('modal'); }

  function allowed(placement) {
    var test = ROUTES[placement];
    if (!test) return false;
    var r = hashRoute();
    if (!test(r.p, r.a)) return false;
    if (staticEdition() || isPro() || isAdmin() || !online() || busy()) return false;
    return true;
  }

  function adsenseConfig() {
    var c = window.FP_CONFIG || {};
    var client = String(c.adsenseClient || '').trim();
    var slotId = String(c.adsenseSlot || '').trim();
    // Only accept well-formed ids, so a typo in config.js can never inject markup or load a wrong script.
    if (!/^ca-pub-\d{10,20}$/.test(client) || !/^\d{6,20}$/.test(slotId)) return null;
    return { client: client, slot: slotId };
  }

  function slot(placement) {
    if (!allowed(placement)) return '';
    return '<aside class="fpad" data-fpad="' + esc(placement) + '" aria-label="Advertisement">' +
      '<span class="fpad-label">Ad</span><div class="fpad-body"></div></aside>';
  }

  function houseCard() {
    return '<a class="fpad-house" href="#/pro">' +
      '<span class="fpad-house-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/></svg>' +
      '</span><span class="fpad-house-text">' + esc(inAndroidApp() ? HOUSE_TEXT_APP : HOUSE_TEXT) + '</span>' +
      '<span class="fpad-house-go" aria-hidden="true">&rsaquo;</span></a>';
  }

  function showHouse(body) {
    if (!body || !body.isConnected) return;
    body.innerHTML = houseCard();
    body.parentNode.classList.add('is-house');
  }

  function loadScript(client, cb) {
    if (scriptState === 'ready' || scriptState === 'failed') { cb(scriptState === 'ready'); return; }
    waiting.push(cb);
    if (scriptState === 'loading') return;
    scriptState = 'loading';
    var done = function (ok) {
      if (scriptState !== 'loading') return;
      scriptState = ok ? 'ready' : 'failed';
      var list = waiting; waiting = [];
      list.forEach(function (fn) { try { fn(ok); } catch (e) { /* keep going */ } });
    };
    try {
      var s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = SCRIPT_SRC + '?client=' + encodeURIComponent(client);
      s.onload = function () { done(true); };
      s.onerror = function () { done(false); };
      // Some blockers swallow the request without firing either event.
      setTimeout(function () { done(false); }, FILL_TIMEOUT_MS);
      (document.head || document.documentElement).appendChild(s);
    } catch (e) { done(false); }
  }

  function filled(ins) {
    var st = ins.getAttribute('data-ad-status');
    if (st === 'filled') return true;
    if (st === 'unfilled') return false;
    return !!ins.querySelector('iframe');
  }

  function mountAdsense(body, cfg) {
    body.innerHTML = '<ins class="adsbygoogle fpad-unit" data-ad-client="' + esc(cfg.client) +
      '" data-ad-slot="' + esc(cfg.slot) + '"></ins>';
    var ins = body.firstChild;
    var settled = false;
    var obs = null;
    var finish = function (ok) {
      if (settled) return;
      settled = true;
      if (obs) obs.disconnect();
      if (!ok) showHouse(body);
    };
    loadScript(cfg.client, function (ok) {
      if (!ok || !ins.isConnected) { finish(false); return; }
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
      catch (e) { finish(false); return; }
      if (typeof MutationObserver === 'function') {
        obs = new MutationObserver(function () {
          var st = ins.getAttribute('data-ad-status');
          if (st === 'unfilled') finish(false);
          else if (st === 'filled') finish(true);
        });
        obs.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
      }
      setTimeout(function () { finish(ins.isConnected && filled(ins)); }, FILL_TIMEOUT_MS);
    });
  }

  function removeAll(root) {
    var list = (root || document).querySelectorAll('.fpad');
    for (var i = 0; i < list.length; i++) list[i].parentNode && list[i].parentNode.removeChild(list[i]);
  }

  function mountSlots(root) {
    try {
      var scope = root || document.getElementById('app') || document;
      var list = scope.querySelectorAll('.fpad');
      if (!list.length) return;
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        // one slot per screen, and re-check the rules in case state changed since render
        if (i > 0 || !allowed(el.getAttribute('data-fpad'))) { el.parentNode.removeChild(el); continue; }
        if (el.getAttribute('data-fpad-mounted')) continue;
        el.setAttribute('data-fpad-mounted', '1');
        var body = el.querySelector('.fpad-body');
        var cfg = adsenseConfig();
        if (cfg && scriptState !== 'failed') mountAdsense(body, cfg);
        else showHouse(body);
      }
    } catch (e) {
      // Ads must never break a screen.
      try { removeAll(root); } catch (e2) { /* ignore */ }
    }
  }

  // Going offline collapses any visible slot; the next render decides again.
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('offline', function () { removeAll(); });
  }

  // true once the AdSense script was added to this page (account.js reloads the page if an admin signs in after that)
  function scriptLoaded() { return scriptState === 'loading' || scriptState === 'ready'; }

  window.FPAds = { slot: slot, mountSlots: mountSlots, scriptLoaded: scriptLoaded };
})();
