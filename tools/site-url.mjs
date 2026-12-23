#!/usr/bin/env node
// Writes the public web address into every place that search engines and link previews read:
// canonical links, Open Graph, JSON-LD, sitemap.xml, robots.txt, llms.txt and 404.html.
//
// There is one switch: newHomeLive in config.js.
//   false  the site people use is GitHub Pages            https://metasysltd.github.io/formpilot/privacy.html
//   true   the site is config.js appUrl (Vercel)          https://formpilot.metasysltd.com/privacy
//
//   npm run site:url             rewrite the files to match config.js
//   npm run site:url -- --check  only say whether they match (tests/site.test.mjs does this too)
//
// delete-account.html keeps its canonical on appUrl: that exact address is the one given to Google Play.
// Its og:url follows the switch like every other page, because link previews open it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const PAGES_HOME = 'https://metasysltd.github.io/formpilot/';
/** The files this script writes, except sitemap.xml, which it makes from scratch. */
export const FILES = ['index.html', 'welcome.html', 'privacy.html', 'terms.html', 'delete-account.html', '404.html', 'robots.txt', 'llms.txt'];
const read = (f) => readFileSync(ROOT + f, 'utf8');

/** Where the site lives, read from config.js the way a browser on the old address would. */
export function site(source = read('config.js')) {
  const window = { location: { hostname: '' } };
  new Function('window', source)(window);
  const c = window.FP_CONFIG;
  return { live: c.newHomeLive === true, appUrl: c.appUrl.replace(/\/$/, '') + '/' };
}

/** Public address of a page. key: '' (the app), 'welcome', 'privacy', 'terms', 'delete-account'. */
export function pageUrl(key, s) {
  // on GitHub Pages welcome.html sends people straight to the app (twa-web-only.js), so its address is the app's
  if (!s.live) return PAGES_HOME + (key && key !== 'welcome' ? key + '.html' : '');
  return s.appUrl + key;
}

const WELCOME_LINE = /^- \[Features, prices and questions\]\(.*\)\n/m;
export function rewrite(file, text, s) {
  const base = s.live ? s.appUrl : PAGES_HOME;
  const own = file.replace(/(^index)?\.html$/, '');
  let t = text.replace(/https:\/\/(?:metasysltd\.github\.io\/formpilot|formpilot\.metasysltd\.com)(\/[A-Za-z0-9/._-]*)?(?=["'\s)<]|$)/gm, (m, p = '/') => {
    const path = p.slice(1).replace(/\.html$/, '');
    if (file === 'delete-account.html' && path === 'delete-account') return s.appUrl + path; // declared in Google Play
    if (/\.[a-z0-9]+$/.test(path)) return base + path; // a file such as img/share.jpg
    return pageUrl(path, s);
  });
  if (file.endsWith('.html') && file !== 'delete-account.html' && file !== '404.html') {
    t = t.replace(/(<link rel="canonical" href=|<meta property="og:url" content=)"[^"]*"/g, `$1"${pageUrl(own, s)}"`);
  }
  if (file === 'delete-account.html') t = t.replace(/(<meta property="og:url" content=)"[^"]*"/, `$1"${pageUrl(own, s)}"`);
  // the welcome page is a page of its own only on the new home
  if (file === 'llms.txt') t = t.replace(WELCOME_LINE, '').replace(/(## Pages\n\n)/, s.live ? `$1- [Features, prices and questions](${pageUrl('welcome', s)})\n` : '$1');
  return t;
}

export function sitemap(s) {
  const keys = s.live ? ['', 'welcome', 'privacy', 'terms'] : ['', 'privacy', 'terms'];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${keys.map((k) => `  <url><loc>${pageUrl(k, s)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

/** { file: right text } for every file that does not match config.js */
export function outdated(s = site()) {
  const out = {};
  for (const f of FILES) { const have = read(f), want = rewrite(f, have, s); if (have !== want) out[f] = want; }
  let map = ''; try { map = read('sitemap.xml'); } catch { /* not made yet */ }
  if (map !== sitemap(s)) out['sitemap.xml'] = sitemap(s);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = site(), todo = outdated(s), names = Object.keys(todo);
  if (!names.length) console.log(`All addresses already use ${pageUrl('', s)}`);
  else if (process.argv.includes('--check')) { console.error(`Not on ${pageUrl('', s)} yet: ${names.join(', ')}. Run: npm run site:url`); process.exitCode = 1; }
  else { for (const f of names) writeFileSync(ROOT + f, todo[f]); console.log(`Now on ${pageUrl('', s)}: ${names.join(', ')}`); }
}
