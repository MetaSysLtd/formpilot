// GET /api/export -> everything the server holds for the signed-in user, as a JSON download.
import { one } from '../lib/server/db.js';
import { getEntitlement } from '../lib/server/entitlements.js';
import { api, sendJson } from '../lib/server/http.js';
import { requireUser } from '../lib/server/session.js';

const iso = (d) => (d ? new Date(d).toISOString() : null);

export default api({
  async GET(req, res) {
    const user = await requireUser(req);
    const [entRow, sync, entitlement] = await Promise.all([
      one('SELECT * FROM entitlements WHERE user_id = $1', [user.id]),
      one('SELECT rev, state, updated_at FROM sync_state WHERE user_id = $1', [user.id]),
      getEntitlement(user),
    ]);
    const now = new Date();
    const data = {
      app: 'FormPilot',
      kind: 'cloud-export',
      exportedAt: now.toISOString(),
      account: {
        id: user.id,
        email: user.email,
        name: user.name || '',
        createdAt: iso(user.created_at),
        hadTrial: !!user.had_trial,
        stripeCustomerId: user.stripe_customer_id || null,
      },
      entitlement,
      subscriptionRecord: entRow
        ? {
            plan: entRow.plan,
            status: entRow.status,
            currentPeriodEnd: iso(entRow.current_period_end),
            cancelAtPeriodEnd: !!entRow.cancel_at_period_end,
            stripeSubscriptionId: entRow.stripe_subscription_id || null,
            stripePaymentIntentId: entRow.stripe_payment_intent_id || null,
            updatedAt: iso(entRow.updated_at),
          }
        : null,
      sync: sync ? { rev: sync.rev, updatedAt: iso(sync.updated_at), state: sync.state } : null,
    };
    const name = `formpilot-cloud-export-${now.toISOString().slice(0, 10)}.json`;
    return sendJson(res, 200, data, { 'Content-Disposition': `attachment; filename="${name}"` });
  },
});
