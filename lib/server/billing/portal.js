// POST /api/billing/portal -> { url } of the Stripe billing portal (cancel, change plan, cards, invoices).
// Served by api/billing/[action].js (moved from api/portal.js; /api/portal is rewritten here).
import { query } from '../db.js';
import { appUrl } from '../env.js';
import { api, HttpError, sendJson } from '../http.js';
import { requireUser } from '../session.js';
import { getStripe, stripeFailure } from '../stripe.js';

export default api({
  async POST(req, res) {
    const user = await requireUser(req);
    const stripe = getStripe();
    if (!stripe) throw new HttpError(503, 'payments_not_configured');
    if (!user.stripe_customer_id) throw new HttpError(409, 'no_billing_account');
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: user.stripe_customer_id,
        return_url: `${appUrl()}/#/account`,
      });
      return sendJson(res, 200, { url: session.url });
    } catch (err) {
      if (err?.code === 'resource_missing' && /customer/i.test(String(err?.param || err?.message || ''))) {
        // The stored customer is gone (deleted in Stripe, or a test-mode id under live keys).
        await query('UPDATE users SET stripe_customer_id = NULL WHERE id = $1 AND stripe_customer_id = $2', [user.id, user.stripe_customer_id]);
        throw new HttpError(409, 'no_billing_account');
      }
      throw stripeFailure(err, 'billing portal');
    }
  },
});
