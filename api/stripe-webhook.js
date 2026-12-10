// POST /api/stripe-webhook -> verifies the Stripe signature over the raw body, updates
// entitlements, then records the event id. Stripe retries on any non-2xx.
// The id is stored only after the event was handled: if the function is killed mid-way
// (timeout, out of memory) the retry still gets processed. Every handler is safe to repeat.
import { one, query } from '../lib/server/db.js';
import { handleStripeEvent } from '../lib/server/entitlements.js';
import { stripeConfig } from '../lib/server/env.js';
import { api, HttpError, readRawBody, sendJson } from '../lib/server/http.js';
import { getStripe } from '../lib/server/stripe.js';

export const config = { api: { bodyParser: false } };

export default api(
  {
    async POST(req, res) {
      const stripe = getStripe();
      const { webhookSecret } = stripeConfig();
      if (!stripe || !webhookSecret) throw new HttpError(503, 'payments_not_configured');

      const raw = await readRawBody(req, 1024 * 1024);
      const signature = req.headers['stripe-signature'];
      if (!signature) throw new HttpError(400, 'missing_signature');
      let event;
      try {
        event = stripe.webhooks.constructEvent(raw, signature, webhookSecret);
      } catch {
        throw new HttpError(400, 'bad_signature');
      }

      const seen = await one('SELECT id FROM stripe_events WHERE id = $1', [event.id]);
      if (seen) return sendJson(res, 200, { received: true, duplicate: true });

      try {
        await handleStripeEvent(event);
      } catch (err) {
        console.error(`[formpilot] webhook ${event.type} ${event.id} failed:`, err?.message || err);
        throw new HttpError(500, 'webhook_failed');
      }
      await query('INSERT INTO stripe_events (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [event.id]);
      return sendJson(res, 200, { received: true });
    },
  },
  { csrf: false },
);
