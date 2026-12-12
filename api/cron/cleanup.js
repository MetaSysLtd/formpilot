// GET /api/cron/cleanup -> deletes expired data. Run daily by Vercel Cron (vercel.json "crons"),
// which sends "Authorization: Bearer <CRON_SECRET>". Keeps the privacy promise that migration
// copies (full workout data) are gone once their 48 hours run out, even with no other traffic.
import { timingSafeEqual } from 'node:crypto';
import { query } from '../../lib/server/db.js';
import { cronSecret, isProduction } from '../../lib/server/env.js';
import { api, HttpError, sendJson } from '../../lib/server/http.js';

function authorized(req) {
  const secret = cronSecret();
  if (!secret) return !isProduction(); // local dev only
  const given = Buffer.from(String(req.headers?.authorization || ''));
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function cleanup() {
  const out = {};
  const run = async (name, sql) => {
    const r = await query(sql);
    out[name] = r.rowCount || 0;
  };
  await run('migrations', 'DELETE FROM migrations WHERE expires_at < now()');
  await run('login_tokens', `DELETE FROM login_tokens WHERE expires_at < now() - interval '1 day'`);
  await run('rate_limits', `DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`);
  await run('lifetime_holds', 'DELETE FROM lifetime_holds WHERE expires_at < now()');
  await run('stripe_events', `DELETE FROM stripe_events WHERE received_at < now() - interval '60 days'`);
  await run('support_tickets', `DELETE FROM support_tickets WHERE status = 'resolved' AND resolved_at < now() - interval '365 days'`);
  await run('admin_audit', `DELETE FROM admin_audit WHERE created_at < now() - interval '730 days'`);
  // Phase 3. play_purchases are purchase records and are kept.
  await run('ai_usage', `DELETE FROM ai_usage WHERE created_at < now() - interval '180 days'`);
  await run('ai_reports', `DELETE FROM ai_reports WHERE status = 'resolved' AND resolved_at < now() - interval '365 days'`);
  await run('play_events', `DELETE FROM play_events WHERE received_at < now() - interval '60 days'`);
  return out;
}

export default api({
  async GET(req, res) {
    if (!authorized(req)) throw new HttpError(401, 'unauthorized');
    return sendJson(res, 200, { ok: true, deleted: await cleanup() });
  },
});
