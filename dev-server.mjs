// Local dev server: `npm run dev` -> http://localhost:5174 (PORT=... to change it)
// Serves the static app from the repo root and routes /api/* to the Vercel handlers in
// api/. `AI_FAKE=1 npm run dev` switches on the AI coach with a fake provider (no DeepSeek key). Without DATABASE_URL it uses an in-memory PGlite database (data resets on restart).
// Without RESEND_API_KEY, sign-in links are printed here instead of emailed.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 5174;

// Load .env.local / .env for convenience (never committed). Existing env wins.
for (const file of ['.env.local', '.env']) {
  const p = join(ROOT, file);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
process.env.NODE_ENV ||= 'development';
process.env.APP_URL ||= `http://localhost:${PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.woff2': 'font/woff2',
};
// Same paths vercel.json hides in production.
const BLOCKED_DIRS = new Set(['api', 'lib', 'db', 'tests', 'docs', 'tools', 'node_modules', 'android', 'store']);
const BLOCKED_FILES = new Set(['package.json', 'package-lock.json', 'dev-server.mjs', 'vercel.json', 'LAUNCH-PLAN.md', 'README.md', 'PLAY-LAUNCH.md']);
const NO_CACHE = new Set(['/sw.js', '/index.html', '/config.js']);
// The one dot-folder file that is served: Android app links (Digital Asset Links), as JSON, never cached.
const ASSETLINKS = '/.well-known/assetlinks.json';
// Old client URLs, same as the rewrites in vercel.json (checkout and portal now live in the billing router).
const API_REWRITES = { '/api/checkout': '/api/billing/checkout', '/api/portal': '/api/billing/portal' };
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self), usb=(), screen-wake-lock=(self)',
  'X-Frame-Options': 'SAMEORIGIN',
};
// Same Content-Security-Policy as production, read from vercel.json.
try {
  const vj = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const csp = (vj.headers || []).flatMap((h) => h.headers || []).find((h) => h.key === 'Content-Security-Policy');
  if (csp) SECURITY_HEADERS['Content-Security-Policy'] = csp.value;
} catch {
  /* no vercel.json: run without a CSP */
}

const handlerCache = new Map();
async function loadHandler(apiPath) {
  if (handlerCache.has(apiPath)) return handlerCache.get(apiPath);
  const segments = apiPath.split('/').filter(Boolean);
  if (!segments.length || !segments.every((s) => /^[a-z0-9-]+$/.test(s))) return null;
  const candidates = [join(ROOT, 'api', ...segments) + '.js', join(ROOT, 'api', ...segments, 'index.js')];
  // Vercel-style dynamic segment, e.g. api/auth/[action].js serves /api/auth/start.
  const parentDir = join(ROOT, 'api', ...segments.slice(0, -1));
  if (existsSync(parentDir)) {
    const dyn = readdirSync(parentDir).find((n) => /^\[[a-z]+\]\.js$/.test(n));
    if (dyn) candidates.push(join(parentDir, dyn));
  }
  const file = candidates.find((f) => existsSync(f));
  if (!file) return null;
  const mod = await import(pathToFileURL(file).href);
  const handler = typeof mod.default === 'function' ? mod.default : null;
  handlerCache.set(apiPath, handler);
  return handler;
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
  res.end(text);
}

/** The path as clean parts, or null when it must not be served (bad encoding, dot files, server code). */
function safeParts(pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (rel.includes('\0')) return null;
  const parts = rel.split('/').filter(Boolean);
  if (rel === ASSETLINKS) return parts;
  if (parts.some((p) => p.startsWith('.'))) return null;
  if (parts.length && BLOCKED_DIRS.has(parts[0])) return null;
  if (parts.length === 1 && (BLOCKED_FILES.has(parts[0]) || /^\.env/.test(parts[0]))) return null;
  return parts;
}

function resolveStatic(pathname) {
  const parts = safeParts(pathname);
  if (!parts) return null;
  const base = resolve(ROOT);
  let file = normalize(join(base, ...parts));
  if (file !== base && !file.startsWith(base + sep)) return null;
  const isFile = (f) => existsSync(f) && statSync(f).isFile();
  if (isFile(file)) return file;
  if (existsSync(file) && statSync(file).isDirectory() && isFile(join(file, 'index.html'))) return join(file, 'index.html');
  if (!extname(file) && isFile(file + '.html')) return file + '.html'; // cleanUrls
  return null;
}

function serveStatic(req, res, pathname) {
  const file = resolveStatic(pathname);
  if (!file) {
    // A wrong page address gets the designed 404 page, like in production. Hidden files and missing assets get plain text.
    if (!safeParts(pathname) || !/^(\.html)?$/.test(extname(pathname))) return sendText(res, 404, 'Not found');
    const page = readFileSync(join(ROOT, '404.html'));
    res.writeHead(404, { 'Content-Type': MIME['.html'], 'Content-Length': page.length, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    return res.end(req.method === 'HEAD' ? undefined : page);
  }
  const stat = statSync(file);
  const headers = {
    'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': pathname === ASSETLINKS ? 'no-store' : NO_CACHE.has(pathname) || pathname === '/' ? 'no-cache' : 'public, max-age=0',
    ...SECURITY_HEADERS,
  };
  // Range support: Safari will not play <video> without it.
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range) {
    let start = range[1] === '' ? stat.size - Number(range[2]) : Number(range[1]);
    let end = range[1] !== '' && range[2] !== '' ? Number(range[2]) : stat.size - 1;
    start = Math.max(0, start);
    end = Math.min(end, stat.size - 1);
    if (start > end || Number.isNaN(start)) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url || '/', 'http://localhost'); } catch { return sendText(res, 400, 'Bad address'); } // for example '//'
  const started = Date.now();
  if (Object.hasOwn(API_REWRITES, url.pathname)) {
    url.pathname = API_REWRITES[url.pathname];
    req.url = url.pathname + url.search;
  }
  if (url.pathname.startsWith('/api/')) {
    try {
      const handler = await loadHandler(url.pathname.slice(5));
      if (!handler) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'not_found' }));
      }
      await handler(req, res);
    } catch (err) {
      console.error('[dev] handler crashed', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'server_error' }));
      }
    } finally {
      console.log(`[dev] ${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
    }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`FormPilot dev server: http://localhost:${PORT}`);
  console.log(process.env.DATABASE_URL ? 'Database: DATABASE_URL' : 'Database: in-memory PGlite (resets on restart). Starting it now...');
  if (!process.env.RESEND_API_KEY) console.log('Email: not configured. Sign-in links will be printed here.');
  if (!process.env.STRIPE_SECRET_KEY) console.log('Payments: not configured. Checkout answers 503 payments_not_configured.');
  if (/^(1|true|yes)$/i.test(process.env.AI_FAKE || '')) console.log('AI coach: fake provider (AI_FAKE=1), no DeepSeek key needed.');
  else if (!process.env.DEEPSEEK_API_KEY) console.log('AI coach: not configured. Every AI button stays hidden. Run with AI_FAKE=1 to try it.');
  import('./lib/server/db.js')
    .then(({ getDb }) => {
      const t = Date.now();
      return getDb().then(() => console.log(`Database ready in ${Date.now() - t}ms.`));
    })
    .catch((err) => console.error('Database failed to start:', err?.message || err));
});
