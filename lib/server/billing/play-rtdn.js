// POST /api/billing/play-rtdn: Google Play real-time developer notifications, pushed by a Cloud
// Pub/Sub push subscription with authentication turned on. No CSRF check (Google calls it); every
// request must carry a Google-signed OIDC token for PLAY_RTDN_AUDIENCE from PLAY_RTDN_SA_EMAIL.
//
// Body: { message: { data: base64 JSON, messageId }, subscription }.
// Notifications only say that something changed, so the purchase is always fetched again from
// Google. Each Pub/Sub message id is handled once (play_events). A failure answers 500 and forgets
// the message id, so Pub/Sub delivers it again later.
import { query } from '../db.js';
import { playConfig } from '../env.js';
import { api, HttpError, readJson, sendJson } from '../http.js';
import { refreshPurchase, verifyPushToken, voidPurchase } from '../play.js';

const MESSAGE_ID_RE = /^[A-Za-z0-9._:-]{1,200}$/;

function decodeData(data) {
  if (typeof data !== 'string' || data.length > 60000) return null;
  try {
    const v = JSON.parse(Buffer.from(data, 'base64').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Handle one decoded notification. Returns a short label for the log. Throws to make Pub/Sub retry. */
export async function handleNotification(n) {
  if (n.testNotification) return 'test';
  if (n.subscriptionNotification) {
    const s = n.subscriptionNotification;
    const r = await refreshPurchase(s.purchaseToken, { productId: s.subscriptionId, kind: 'subscription' });
    return r ? 'subscription' : 'subscription_ignored';
  }
  if (n.oneTimeProductNotification) {
    const o = n.oneTimeProductNotification;
    const r = await refreshPurchase(o.purchaseToken, { productId: o.sku, kind: 'onetime' });
    return r ? 'onetime' : 'onetime_ignored';
  }
  if (n.voidedPurchaseNotification) {
    const v = n.voidedPurchaseNotification;
    const r = await voidPurchase(v.purchaseToken, v.productType);
    return r.revoked ? 'voided' : 'voided_ignored';
  }
  return 'ignored';
}

export default api(
  {
    async POST(req, res) {
      const cfg = playConfig();
      if (!cfg.rtdnConfigured) throw new HttpError(503, 'play_not_configured');
      const auth = String(req.headers?.authorization || '');
      const m = /^Bearer\s+(\S+)$/i.exec(auth);
      if (!m) throw new HttpError(401, 'unauthorized');
      await verifyPushToken(m[1], { audience: cfg.rtdnAudience, email: cfg.rtdnEmail });

      const body = await readJson(req, 64 * 1024);
      const msg = body.message;
      if (!msg || typeof msg !== 'object' || !MESSAGE_ID_RE.test(String(msg.messageId || msg.message_id || ''))) {
        throw new HttpError(400, 'invalid_message');
      }
      const messageId = String(msg.messageId || msg.message_id);
      const n = decodeData(msg.data);
      if (!n) {
        console.warn('[formpilot] Play notification with unreadable data; ignored');
        return sendJson(res, 200, { ok: true, ignored: true });
      }
      if (n.packageName !== cfg.packageName) return sendJson(res, 200, { ok: true, ignored: true });

      const fresh = await query('INSERT INTO play_events (message_id) VALUES ($1) ON CONFLICT (message_id) DO NOTHING RETURNING message_id', [messageId]);
      if (!fresh.rows.length) return sendJson(res, 200, { ok: true, duplicate: true });
      try {
        await handleNotification(n);
      } catch (err) {
        await query('DELETE FROM play_events WHERE message_id = $1', [messageId]).catch(() => {});
        console.error('[formpilot] Play notification failed (Pub/Sub will retry):', err?.message || err);
        if (err instanceof HttpError && err.status === 503) throw err;
        throw new HttpError(500, 'server_error');
      }
      return sendJson(res, 200, { ok: true });
    },
  },
  { csrf: false },
);
