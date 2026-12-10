// Moving data from the old GitHub Pages address to the new domain.
// POST /api/migrate { state } (CORS from MIGRATE_ORIGINS, no sign-in) -> { code }, kept 48 h.
// GET /api/migrate?code= (same origin) -> { state } once, then deleted.
// Abuse limits on the unauthenticated POST: the Origin header must be one of MIGRATE_ORIGINS
// (a request without one is refused), 20 per IP per hour, and at most MIGRATE_GLOBAL_PER_HOUR
// stored copies per hour across everyone. MIGRATE_DISABLED=1 turns the POST off once the move is done.
// Expired copies are deleted by the daily cleanup (api/cron/cleanup.js) and on every request here.
import { one, query } from '../lib/server/db.js';
import { appOrigin, migrateDisabled, migrateGlobalPerHour, migrateOrigins } from '../lib/server/env.js';
import { api, clientIp, getUrl, HttpError, MAX_SYNC_BYTES, randomToken, readJson, sendJson, sha256 } from '../lib/server/http.js';
import { enforce } from '../lib/server/ratelimit.js';

const purgeExpired = () => query('DELETE FROM migrations WHERE expires_at < now()').catch(() => {});

export const MIGRATE_TTL_HOURS = 48;

function corsOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;
  const o = String(origin).replace(/\/+$/, '');
  return migrateOrigins().includes(o) ? o : null;
}

function applyCors(req, res) {
  res.setHeader('Vary', 'Origin');
  if (String(req.method).toUpperCase() === 'GET') return; // same-origin only
  const origin = corsOrigin(req);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FP');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

export default api(
  {
    async OPTIONS(req, res) {
      if (!corsOrigin(req)) throw new HttpError(403, 'bad_origin');
      res.statusCode = 204;
      res.end();
    },
    async POST(req, res) {
      if (migrateDisabled()) throw new HttpError(410, 'migration_closed');
      if (!corsOrigin(req)) throw new HttpError(403, 'bad_origin');
      await enforce(`migrate:ip:${clientIp(req)}`, 20);
      await enforce('migrate:global', migrateGlobalPerHour());
      const body = await readJson(req, MAX_SYNC_BYTES);
      const { state } = body;
      if (!state || typeof state !== 'object' || Array.isArray(state)) throw new HttpError(400, 'invalid_state');
      const code = randomToken(16);
      await query(
        `INSERT INTO migrations (code_hash, state, expires_at) VALUES ($1, $2::jsonb, now() + make_interval(hours => $3))`,
        [sha256(code), JSON.stringify(state), MIGRATE_TTL_HOURS],
      );
      await purgeExpired();
      return sendJson(res, 200, { code });
    },
    async GET(req, res) {
      const origin = req.headers.origin;
      if (origin !== undefined && String(origin).replace(/\/+$/, '') !== appOrigin()) throw new HttpError(403, 'bad_origin');
      const code = getUrl(req).searchParams.get('code') || '';
      if (!/^[A-Za-z0-9_-]{22}$/.test(code)) throw new HttpError(404, 'not_found');
      const row = await one('DELETE FROM migrations WHERE code_hash = $1 RETURNING state, expires_at', [sha256(code)]);
      await purgeExpired();
      if (!row || new Date(row.expires_at) <= new Date()) throw new HttpError(404, 'not_found');
      return sendJson(res, 200, { state: row.state });
    },
  },
  { before: applyCors, origins: () => [...migrateOrigins(), appOrigin()] },
);
