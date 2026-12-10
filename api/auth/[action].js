// One Vercel function for /api/auth/start, /api/auth/code, /api/auth/verify and /api/auth/logout.
// Folding the four into one keeps the project within the Hobby plan's 12-functions-per-deployment
// limit. The handlers themselves live in lib/server/auth/.
import code from '../../lib/server/auth/code.js';
import logout from '../../lib/server/auth/logout.js';
import start from '../../lib/server/auth/start.js';
import verify from '../../lib/server/auth/verify.js';

const HANDLERS = { start, code, verify, logout };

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
