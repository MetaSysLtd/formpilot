// Stripe client factory. Tests replace the client with setStripe(fake).
import Stripe from 'stripe';
import { query } from './db.js';
import { stripeConfig } from './env.js';
import { HttpError } from './http.js';

let override; // undefined = use the real client
let cached = null;
let cachedKey = '';

/** Replace the Stripe client (tests). Pass undefined to restore the real one. */
export function setStripe(client) {
  override = client;
}

/** The Stripe client, or null when STRIPE_SECRET_KEY is not set. */
export function getStripe() {
  if (override !== undefined) return override;
  const { secretKey } = stripeConfig();
  if (!secretKey) return null;
  if (!cached || cachedKey !== secretKey) {
    cached = new Stripe(secretKey, {
      maxNetworkRetries: 2,
      timeout: 15000,
      appInfo: { name: 'FormPilot' },
    });
    cachedKey = secretKey;
  }
  return cached;
}

/** Wrap a Stripe API error as a 502 so the client sees a clean JSON error. */
export function stripeFailure(err, context) {
  console.error(`[formpilot] Stripe error during ${context}:`, err?.type || '', err?.code || '', err?.message || err);
  return new HttpError(502, 'payments_error');
}

export const idOf = (v) => (v && typeof v === 'object' ? v.id : v) || null;

/**
 * Close the customer's other open Checkout pages so only the newest one can be paid
 * (no double lifetime charge, no second subscription or trial). Best effort: the webhook
 * also refunds or cancels a duplicate purchase.
 */
export async function expireOpenSessions(stripe, customer) {
  if (!customer || !stripe.checkout?.sessions?.list || !stripe.checkout.sessions.expire) return 0;
  let n = 0;
  try {
    const list = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 20 });
    for (const cs of list?.data || []) {
      try {
        await stripe.checkout.sessions.expire(cs.id);
        n++;
      } catch (err) {
        if (err?.code !== 'resource_missing') console.warn(`[formpilot] could not expire checkout ${cs.id}:`, err?.message || err);
      }
      await query('DELETE FROM lifetime_holds WHERE session_id = $1', [cs.id]);
    }
  } catch (err) {
    if (err?.code !== 'resource_missing') console.warn('[formpilot] could not list open checkouts:', err?.message || err);
  }
  return n;
}
