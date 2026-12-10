// Fixed-window rate limits stored in Postgres (works across serverless instances).
import { query } from './db.js';
import { HttpError } from './http.js';

/** Count one hit for `key` in the current window and return the new count. */
export async function hit(key, windowSec = 3600) {
  const r = await query(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2) * $2), 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [key, windowSec],
  );
  if (Math.random() < 0.02) {
    query(`DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'`).catch(() => {});
  }
  return r.rows[0].count;
}

/** Current count for `key` in the current window, without counting a hit. */
export async function peek(key, windowSec = 3600) {
  const r = await query(
    `SELECT count FROM rate_limits WHERE key = $1 AND window_start = to_timestamp(floor(extract(epoch FROM now()) / $2) * $2)`,
    [key, windowSec],
  );
  return r.rows[0] ? r.rows[0].count : 0;
}

/** Throw 429 once `key` has been hit more than `limit` times in the window. */
export async function enforce(key, limit, windowSec = 3600) {
  const count = await hit(key, windowSec);
  if (count > limit) {
    throw new HttpError(429, 'rate_limited', null, { 'Retry-After': String(windowSec) });
  }
}
