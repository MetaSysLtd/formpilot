/* FormPilot service worker: cache the app shell so it works offline anywhere: at home, outside or in a gym.
   Same-origin GETs only. Never touches /api/ (accounts, sync, payments, AI), /.well-known/ (Android app links),
   the admin page, or other hosts (Stripe, Google Play, AdSense).
   Offline, any navigation (including the Android app's start URL /?source=twa) answers with the cached app shell. */
const CACHE = 'formpilot-v16';
// Vercel serves the app at ./ (cleanUrls turns /index.html into a redirect to /). A cached redirect
// cannot answer a navigation, so only ./ is cached and used as the offline page.
const VOICE = ['push', 'pull', 'up', 'squeeze', 'hold', 'lower', 'down', 'drive', 'back', 'reach', 'brace', 'rest', 'ten', 'go', 'switch', 'time', 'lastset', 'complete', 'coachon', 'pain'];
const ASSETS = ['./', './style.css', './onboard.css', './workout.css', './config.js', './data.js', './moves-strength.js', './moves-upper.js', './moves-lower.js', './moves-cardio.js', './templates.js', './videos.js', './anim.js',
  './profile.js', './plans.js', './program.js', './personal.js', './support.js', './play.js', './ai.js', './account.js', './ads.js', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg', './icons/favicon-32.png', './icons/formpilot-mark.svg', './demos/goblet_squat.jpg', './demos/goblet_squat.mp4',
  './fonts/manrope-latin-600-normal.woff2', './fonts/manrope-latin-700-normal.woff2', './fonts/manrope-latin-800-normal.woff2',
  './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-500-normal.woff2', './fonts/inter-latin-600-normal.woff2',
  ...VOICE.map((k) => `./voice/${k}.mp3`)];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Stripe, AdSense, fonts: straight to the network
  if (url.pathname.indexOf('/api/') >= 0) return;        // never cache or intercept the API
  if (url.pathname.indexOf('/.well-known/') === 0) return; // Digital Asset Links must always come from the network
  if (/\/admin(\.html|\.js|\.css)?\/?$/.test(url.pathname)) return; // the admin page always comes from the network
  // video seeking: partial responses cannot be cached; offline, serve a precached file if there is one
  if (req.headers.has('range')) { e.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Response.error()))); return; }
  // network-first so updates arrive when online; cache fallback when offline
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.status === 200 && res.type === 'basic' && !res.redirected) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => { }));
    }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => {
    if (r && !(r.redirected && req.mode === 'navigate')) return r;
    // offline navigation (any page of the app) falls back to the app shell
    if (req.mode === 'navigate') return caches.match('./');
    return Response.error();
  })));
});
