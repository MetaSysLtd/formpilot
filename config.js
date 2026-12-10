/* FormPilot public settings. Public values only: never put a secret key here (this file is served to every visitor).
   api:           base URL for /api calls. Empty = same origin. On the old GitHub Pages address only /api/migrate is
                  called, and it goes to the new home.
   adsenseClient: AdSense publisher id, like "ca-pub-1234567890123456". Empty = a small "Go Pro" house card instead.
   adsenseSlot:   AdSense display ad unit id (digits only).
   appUrl:        the app's public address. */
(function () {
  var appUrl = 'https://formpilot.metasysltd.com';
  var legacyHost = typeof location !== 'undefined' && location.hostname === 'metasysltd.github.io';
  window.FP_CONFIG = {
    api: legacyHost ? appUrl : '',
    adsenseClient: '',
    adsenseSlot: '',
    appUrl: appUrl,
  };
})();
