/* FormPilot public settings. Public values only: never put a secret key here (this file is served to every visitor).
   api:           base URL for /api calls. Empty = same origin. On the old GitHub Pages address only /api/migrate is
                  called, and it goes to the new home.
   adsenseClient: AdSense publisher id, like "ca-pub-1234567890123456". Empty = a small "Go Pro" house card instead.
   adsenseSlot:   AdSense display ad unit id (digits only).
   appUrl:        the app's public address.
   newHomeLive:   false while the new address (appUrl, the Vercel server) is not live yet. The old GitHub Pages
                  address then runs the "static edition": everything that works on the phone, and nothing that
                  needs the server (no sign-in, Pro, AI coach, support form, ads or "move my workouts" banner).
                  Set it to true and push to main ONLY after the Vercel deploy is live. The old address then
                  behaves exactly as before: it shows the move banner and calls /api/migrate on the new address.
   staticEdition(): true on the old address while newHomeLive is not true. Every module asks this one function.
                  For testing on your own computer only: on localhost or 127.0.0.1, run
                  localStorage.setItem('formpilot.forceStatic', '1') in the browser console and reload. */
(function () {
  var appUrl = 'https://formpilot.metasysltd.com';
  var LEGACY_HOST = 'metasysltd.github.io';
  var hostname = function () { try { return (window.location && window.location.hostname) || ''; } catch (e) { return ''; } };
  var legacyHost = hostname() === LEGACY_HOST;
  var config = {
    api: legacyHost ? appUrl : '',
    adsenseClient: '',
    adsenseSlot: '',
    appUrl: appUrl,
    newHomeLive: false,
    staticEdition: function () {
      var h = hostname();
      if (h === LEGACY_HOST) return config.newHomeLive !== true;
      if (h === 'localhost' || h === '127.0.0.1') {
        try { return window.localStorage.getItem('formpilot.forceStatic') === '1'; } catch (e) { return false; }
      }
      return false;
    },
  };
  window.FP_CONFIG = config;
})();
