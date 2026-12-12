// POST /api/billing/play-verify { productId, purchaseToken } -> links a Google Play purchase made in
// the Android app to the signed-in account and switches Pro on.
// 200 { ok: true, productId, acknowledged, entitlement, store: 'play' }.
// Errors: 401 signed_out, 400 invalid_product / invalid_token / product_mismatch,
// 409 token_in_use (another account owns this purchase) / purchase_pending / purchase_not_active { state },
// 429 rate_limited, 502 play_error, 503 play_not_configured.
// The app calls this right after a purchase and again from "Restore purchases" (one call per token).
import { getEntitlement } from '../entitlements.js';
import { api, readJson, sendJson } from '../http.js';
import { verifyPurchase } from '../play.js';
import { enforce } from '../ratelimit.js';
import { requireUser } from '../session.js';

export const VERIFY_PER_HOUR = 30;

export default api({
  async POST(req, res) {
    const user = await requireUser(req);
    const body = await readJson(req, 8192);
    await enforce(`play:verify:${user.id}`, VERIFY_PER_HOUR);
    const out = await verifyPurchase(user.id, body.productId, body.purchaseToken);
    const entitlement = await getEntitlement(user);
    return sendJson(res, 200, { ok: true, productId: out.productId, acknowledged: out.acknowledged, entitlement, store: 'play' });
  },
});
