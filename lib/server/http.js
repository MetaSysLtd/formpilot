// Small HTTP toolkit for Vercel Node functions and the local dev server.
// Only plain Node APIs are used (no Vercel helpers), so handlers behave the same in
// both places and in tests.
import { createHash, randomBytes } from 'node:crypto';
import { appOrigin, ConfigError } from './env.js';

export const MAX_SYNC_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class HttpError extends Error {
  /**
   * @param {number} status
   * @param {string} code  machine-readable error code, sent as { error: code }
   * @param {object} [extra] extra JSON fields
   * @param {object} [headers] extra response headers
   */
  constructor(status, code, extra = null, headers = null) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
    this.headers = headers;
  }
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes) => randomBytes(bytes).toString('base64url');

export function getUrl(req) {
  return new URL(req.url || '/', 'http://localhost');
}

export function sendJson(res, status, body, headers = null) {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (headers) for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

/** Add a Set-Cookie value without dropping ones already set. */
export function addCookie(res, cookie) {
  const prev = res.getHeader('Set-Cookie');
  const list = prev ? (Array.isArray(prev) ? prev : [String(prev)]) : [];
  list.push(cookie);
  res.setHeader('Set-Cookie', list);
}

export function serializeCookie(name, value, { maxAge, httpOnly = true, secure = true, sameSite = 'Lax', path = '/' } = {}) {
  let c = `${name}=${value}; Path=${path}; SameSite=${sameSite}`;
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  if (maxAge === 0) c += '; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  if (httpOnly) c += '; HttpOnly';
  if (secure) c += '; Secure';
  return c;
}

export function parseCookies(req) {
  const out = {};
  const header = req.headers?.cookie;
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    let v = part.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function clientIp(req) {
  const h = req.headers || {};
  const real = h['x-real-ip'];
  if (real) return String(real).trim();
  const fwd = h['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Rate-limit key for an address. IPv4 stays whole; IPv6 is grouped by its /64 network, because
 * one home or phone connection usually owns a whole /64 and can rotate through it freely.
 */
export function ipBucket(ip) {
  let s = String(ip || 'unknown').trim().toLowerCase();
  if (s.startsWith('::ffff:') && s.includes('.')) return s.slice(7); // IPv4-mapped
  if (!s.includes(':')) return s;
  s = s.replace(/^\[|\]$/g, '').split('%')[0];
  const [head, tail = ''] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = s.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${groups.slice(0, 4).map((g) => (g || '0').replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

function mediaType(req) {
  return String(req.headers?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}

/**
 * Read the raw request body with a size cap. Uses 'data'/'end' events on purpose:
 * Vercel's helper layer pre-reads the body and replays it through those events only.
 */
export function readRawBody(req, limit) {
  const declared = Number(req.headers?.['content-length']);
  if (Number.isFinite(declared) && declared > limit) {
    return Promise.reject(new HttpError(413, 'too_large'));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = (err, val) => {
      if (done) return;
      done = true;
      if (err) reject(err);
      else resolve(val);
    };
    req.on('data', (chunk) => {
      if (done) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.length;
      if (size > limit) {
        finish(new HttpError(413, 'too_large'));
        if (typeof req.pause === 'function') req.pause();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => finish(null, Buffer.concat(chunks)));
    req.on('error', (err) => finish(err));
  });
}

/** Parse a JSON object body. Empty body becomes {}. */
export async function readJson(req, limit = 64 * 1024) {
  const raw = await readRawBody(req, limit);
  if (raw.length === 0) return {};
  let data;
  try {
    data = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'invalid_json');
  return data;
}

/**
 * CSRF defence for state-changing requests: custom header X-FP: 1 (forces a CORS
 * preflight cross-origin), a JSON content type, and an allowed Origin when present.
 * Together with SameSite=Lax session cookies.
 */
export function checkCsrf(req, allowedOrigins) {
  if (req.headers?.['x-fp'] !== '1') throw new HttpError(403, 'csrf');
  if (mediaType(req) !== 'application/json') throw new HttpError(415, 'json_required');
  const origin = req.headers?.origin;
  if (origin !== undefined && !allowedOrigins.includes(String(origin).replace(/\/+$/, ''))) {
    throw new HttpError(403, 'bad_origin');
  }
}

export function handleError(res, err) {
  if (err instanceof HttpError) {
    return sendJson(res, err.status, { error: err.code, ...(err.extra || {}) }, err.headers);
  }
  if (err instanceof ConfigError) {
    console.error(`[formpilot] ${err.message}`);
    return sendJson(res, 503, { error: 'server_not_configured' });
  }
  console.error('[formpilot] unhandled error', err);
  return sendJson(res, 500, { error: 'server_error' });
}

/**
 * Build a Vercel handler from a method map.
 * @param {Record<string, (req, res) => Promise<void>>} methods
 * @param {{ csrf?: boolean, origins?: () => string[], before?: (req, res) => void }} [opts]
 */
export function api(methods, opts = {}) {
  const { csrf = true, origins = () => [appOrigin()], before } = opts;
  const allow = Object.keys(methods).join(', ');
  return async function handler(req, res) {
    const method = String(req.method || 'GET').toUpperCase();
    try {
      if (before) before(req, res);
      const fn = methods[method] || (method === 'HEAD' ? methods.GET : undefined);
      if (!fn) throw new HttpError(405, 'method_not_allowed', null, { Allow: allow });
      if (csrf && STATE_CHANGING.has(method)) checkCsrf(req, origins());
      await fn(req, res);
    } catch (err) {
      handleError(res, err);
    }
  };
}
