/* FormPilot public pages (welcome, privacy, terms, delete-account) inside the Android app.
   Google Play rules: inside the app Pro is sold only through Google Play, so the app must never show the
   website's prices or Stripe checkout. The app remembers it runs as the Android app in sessionStorage
   ('formpilot.twa', set by play.js). Here, when that flag is set:
   - links to the welcome page (which shows web prices) go back to the app instead;
   - the welcome page itself opens the app;
   - anything marked data-web-only is hidden, and anything marked data-app-only (hidden by default) is shown.
   Static edition (the GitHub Pages address before the new home is live, see config.js): no Pro can be bought and no
   account made there, so the welcome page stays open but data-static-hide (Pro, prices, trial, ads, accounts) is
   hidden and data-static-only (hidden by default) is shown.
   On the website nothing changes, except that the page follows the light or dark theme picked in the app.
   An external file, because the Content-Security-Policy blocks inline scripts. */
(function () {
  'use strict';
  try {
    var theme = ((JSON.parse(window.localStorage.getItem('formpilot.v1')) || {}).settings || {}).theme;
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
      // the browser bar colour (above this script) and the app pictures (read later) follow the picked theme too
      var match = function () {
        var els = document.querySelectorAll('[media*="prefers-color-scheme"]');
        for (var i = 0; i < els.length; i++) els[i].setAttribute('media', els[i].getAttribute('media').indexOf(theme) > 0 ? 'all' : 'not all');
      };
      match();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', match);
    }
  } catch (e) { /* nothing saved yet */ }
  var inApp = false;
  try { inApp = window.sessionStorage.getItem('formpilot.twa') === '1'; } catch (e) { /* private mode */ }
  try { if (!inApp && new URLSearchParams(location.search).get('source') === 'twa') inApp = true; } catch (e) { /* old browsers */ }
  if (!inApp && typeof document.referrer === 'string' && document.referrer.indexOf('android-app://') === 0) inApp = true;
  // Not window.getDigitalGoodsService: Chrome has it on every Android page, inside the app or not.
  // In the static edition the 'formpilot.twa' flag is NOT set, because play.js would then think it runs in the Android app.
  var staticEdition = false;
  try { staticEdition = !!(window.FP_CONFIG && window.FP_CONFIG.staticEdition && window.FP_CONFIG.staticEdition()); } catch (e) { /* no config */ }
  if (!inApp && !staticEdition) return;
  if (inApp) { try { window.sessionStorage.setItem('formpilot.twa', '1'); } catch (e) { /* private mode */ } }
  var page = location.pathname.replace(/\/+$/, '').split('/').pop();
  var onWelcome = page === 'welcome' || page === 'welcome.html';
  if (inApp && onWelcome) { location.replace('./'); return; }
  // landing.css hides data-static-hide by this mark, so a price never flashes while the page loads
  if (!inApp) { try { document.documentElement.dataset.edition = 'static'; } catch (e) { /* fix() hides them */ } }
  // someone who already trains here goes from the legal pages back to their app, not to the introduction
  var trains = false;
  try { trains = !!window.localStorage.getItem('formpilot.v1'); } catch (e) { /* private mode */ }
  function show(sel, on) { var els = document.querySelectorAll(sel); for (var i = 0; i < els.length; i++) els[i].hidden = !on; }
  // search engines read the offers too: only what can be had here
  function freeOffers() {
    var data = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < data.length; i++) {
      try {
        var d = JSON.parse(data[i].textContent);
        if (Array.isArray(d.offers)) { d.offers = d.offers.filter(function (o) { return Number(o.price) === 0; }); data[i].textContent = JSON.stringify(d); }
      } catch (e) { /* left as it is */ }
    }
  }
  function fix() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || '';
      if (/^(\.\/|\/)?welcome(\.html)?([#?].*)?$/.test(h)) { if (inApp || (trains && !onWelcome)) links[i].setAttribute('href', './'); }
      // GitHub Pages serves the app under /formpilot/, where the root /delete-account link would be a 404.
      else if (staticEdition && h === '/delete-account') links[i].setAttribute('href', 'delete-account.html');
    }
    if (!inApp) { show('[data-static-hide]', false); show('[data-static-only]', true); freeOffers(); return; }
    var web = document.querySelectorAll('[data-web-only]');
    for (var j = 0; j < web.length; j++) web[j].hidden = true;
    var app = document.querySelectorAll('[data-app-only]');
    for (var k = 0; k < app.length; k++) app[k].hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fix); else fix();
})();
