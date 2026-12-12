/* FormPilot public pages (welcome, privacy, terms, delete-account) inside the Android app.
   Google Play rules: inside the app Pro is sold only through Google Play, so the app must never show the
   website's prices or Stripe checkout. The app remembers it runs as the Android app in sessionStorage
   ('formpilot.twa', set by play.js). Here, when that flag is set:
   - links to the welcome page (which shows web prices) go back to the app instead;
   - the welcome page itself opens the app;
   - anything marked data-web-only is hidden, and anything marked data-app-only (hidden by default) is shown.
   On the website nothing changes. An external file, because the Content-Security-Policy blocks inline scripts. */
(function () {
  'use strict';
  var inApp = false;
  try { inApp = window.sessionStorage.getItem('formpilot.twa') === '1'; } catch (e) { /* private mode */ }
  try { if (!inApp && new URLSearchParams(location.search).get('source') === 'twa') inApp = true; } catch (e) { /* old browsers */ }
  if (!inApp && typeof document.referrer === 'string' && document.referrer.indexOf('android-app://') === 0) inApp = true;
  // Not window.getDigitalGoodsService: Chrome has it on every Android page, inside the app or not.
  if (!inApp) return;
  try { window.sessionStorage.setItem('formpilot.twa', '1'); } catch (e) { /* private mode */ }
  var page = location.pathname.replace(/\/+$/, '').split('/').pop();
  if (page === 'welcome' || page === 'welcome.html') { location.replace('./'); return; }
  function fix() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || '';
      if (/^(\.\/|\/)?welcome(\.html)?([#?].*)?$/.test(h)) links[i].setAttribute('href', './');
    }
    var web = document.querySelectorAll('[data-web-only]');
    for (var j = 0; j < web.length; j++) web[j].hidden = true;
    var app = document.querySelectorAll('[data-app-only]');
    for (var k = 0; k < app.length; k++) app[k].hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fix); else fix();
})();
