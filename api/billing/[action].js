// One Vercel function for /api/billing/checkout, /api/billing/portal (Stripe, on the website) and
// /api/billing/play-verify, /api/billing/play-rtdn (Google Play, inside the Android app).
// Folding the four into one keeps the project within the Hobby plan's 12-functions-per-deployment
// limit. The handlers themselves live in lib/server/billing/. The old /api/checkout and /api/portal
// addresses are rewritten here (vercel.json and dev-server.mjs), so cached clients keep working.
import checkout from '../../lib/server/billing/checkout.js';
import playRtdn from '../../lib/server/billing/play-rtdn.js';
import playVerify from '../../lib/server/billing/play-verify.js';
import portal from '../../lib/server/billing/portal.js';

const HANDLERS = { checkout, portal, 'play-verify': playVerify, 'play-rtdn': playRtdn };

function pick(name) {
  return typeof name === 'string' && Object.hasOwn(HANDLERS, name) ? HANDLERS[name] : null;
}

export default async function handler(req, res) {
  let last = '';
  try {
    last = new URL(req.url || '/', 'http://localhost').pathname.split('/').filter(Boolean).pop() || '';
  } catch {
    /* fall through to req.query */
  }
  const fn = pick(last) || pick(req.query && req.query.action);
  if (!fn) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'not_found' }));
  }
  return fn(req, res);
}
