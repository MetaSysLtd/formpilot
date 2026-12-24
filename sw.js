/* FormPilot service worker: cache the app shell so it works offline anywhere: at home, outside or in a gym.
   Same-origin GETs only. Never touches /api/ (accounts, sync, payments, AI), /.well-known/ (Android app links),
   the admin page, or other hosts (Stripe, Google Play, AdSense).
   Offline, the app address (including the Android app's start URL /?source=twa) answers with the cached app shell, and the
   welcome and legal pages answer with their own cached copy. Any other page that is not cached is sent to the app address: the shell's
   relative links would break at a deeper address such as /nonsense/a. */
const CACHE = 'formpilot-v31';
// Vercel serves the app at ./ (cleanUrls turns /index.html into a redirect to /). A cached redirect
// cannot answer a navigation, so only ./ is cached and used as the offline page.
const VOICE = ['push', 'pull', 'up', 'squeeze', 'hold', 'lower', 'down', 'drive', 'back', 'reach', 'brace', 'rest', 'ten', 'go', 'switch', 'time', 'lastset', 'complete', 'coachon', 'pain'];
const ASSETS = ['./', './style.css', './onboard.css', './workout.css', './config.js', './data.js', './moves-strength.js', './moves-upper.js', './moves-lower.js', './moves-cardio.js', './templates.js', './videos.js', './anim.js',
  './profile.js', './plans.js', './program.js', './personal.js', './support.js', './play.js', './ai.js', './account.js', './ads.js', './app.js', './manifest.webmanifest',
  './welcome.html', './privacy.html', './terms.html', './delete-account.html', './landing.css', './landing.js', './twa-web-only.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg', './icons/favicon-32.png', './icons/formpilot-mark.svg', './demos/goblet_squat.jpg', './demos/goblet_squat.mp4',
  './fonts/manrope-latin-600-normal.woff2', './fonts/manrope-latin-700-normal.woff2', './fonts/manrope-latin-800-normal.woff2',
  './fonts/inter-latin-400-normal.woff2', './fonts/inter-latin-500-normal.woff2', './fonts/inter-latin-600-normal.woff2',
  ...VOICE.map((k) => `./voice/${k}.mp3`)];

// Pictures for the exercise lists, saved when the signal allows it: one that fails never stops the app from installing.
const POSTERS = ['bike', 'bird_dog', 'cable_hip_abduction', 'cable_lateral_raise', 'calf_raise', 'chest_press_machine',
  'db_curl', 'db_hip_thrust', 'db_lateral_raise', 'db_shoulder_press', 'dead_bug', 'easy_cardio', 'farmers_walk',
  'floor_cable_row', 'glute_bridge', 'hammer_curl', 'leg_curl', 'leg_extension', 'leg_press', 'neutral_pulldown',
  'overhead_triceps_ext', 'pallof_press', 'plank', 'push_up', 'rowing_machine', 'seated_leg_curl', 'side_plank',
  'single_arm_row', 'split_squat', 'triceps_pushdown', 'walking_lunge', 'db_bench_press', 'incline_db_press', 'cable_crossover', 'lat_pulldown', 'face_pull',
  'incline_curl', 'leg_press_high', 'cable_reverse_fly', 'rear_delt_fly'].map((k) => `./demos/${k}.jpg`);
// The app screens on the welcome page ("See how it works"), saved the same way.
const SCREENS = ['today', 'set', 'plan', 'hurts', 'progress'].flatMap((k) => [`./img/app-${k}-light.webp`, `./img/app-${k}-dark.webp`]);

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS).then(() => Promise.all([...POSTERS, ...SCREENS].map(async (u) => { try { await c.add(u); } catch (e) { /* a drawing or the picture's text is shown instead */ } })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

// Vercel answers /privacy.html with a redirect to /privacy, and a browser refuses a redirected answer for a page: copy it.
const plain = (r) => (r && r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r);
const cached = (key) => caches.match(key, { ignoreSearch: true });
async function offlinePage(req) {
  const root = new URL('./', location.href), path = new URL(req.url).pathname.replace(/\/+$/, '');
  if (path === root.pathname.replace(/\/+$/, '')) return (await cached('./')) || Response.error();
  // /privacy and /privacy.html are the same page
  const hit = (await cached(req)) || (await cached(/\.html$/.test(path) ? path.replace(/\.html$/, '') : path + '.html'));
  if (hit) return plain(hit);
  return Response.redirect(root.href, 302);
}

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
  }).catch(() => (req.mode === 'navigate' ? offlinePage(req) : cached(req).then((r) => r || Response.error()))));
});
