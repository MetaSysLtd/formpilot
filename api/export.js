// GET /api/export -> everything the server holds for the signed-in user, as a JSON download.
import { one, query } from '../lib/server/db.js';
import { getEntitlement } from '../lib/server/entitlements.js';
import { api, sendJson } from '../lib/server/http.js';
import { requireUser } from '../lib/server/session.js';

const iso = (d) => (d ? new Date(d).toISOString() : null);

export default api({
  async GET(req, res) {
    const user = await requireUser(req);
    const [entRow, sync, entitlement, tickets, consent, aiUsage, aiReports, play] = await Promise.all([
      one('SELECT * FROM entitlements WHERE user_id = $1', [user.id]),
      one('SELECT rev, state, updated_at FROM sync_state WHERE user_id = $1', [user.id]),
      getEntitlement(user),
      // Only messages sent while signed in to this account. A signed-out message only carries an
      // email the sender typed, which anyone could type, so it is not handed out in an export.
      query('SELECT id, topic, message, status, created_at FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      one('SELECT ai_consent_at FROM users WHERE id = $1', [user.id]),
      // AI usage counters hold no message text: feature, outcome and time only.
      query(
        `SELECT feature, status, created_at FROM ai_usage WHERE user_id = $1 AND created_at > now() - interval '90 days' ORDER BY created_at DESC LIMIT 5000`,
        [user.id],
      ),
      query('SELECT id, feature, reason, note, reply, prompt, status, created_at FROM ai_reports WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
      // Purchase tokens are never handed out.
      query(
        `SELECT product_id, kind, state, expiry_time, auto_renewing, order_id, revoked_at, created_at FROM play_purchases WHERE user_id = $1 ORDER BY created_at DESC`,
        [user.id],
      ),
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
      supportTickets: tickets.rows.map((t) => ({ id: t.id, topic: t.topic, message: t.message, status: t.status, createdAt: iso(t.created_at) })),
      ai: {
        consentAt: iso(consent?.ai_consent_at),
        usage: aiUsage.rows.map((u) => ({ feature: u.feature, status: u.status, createdAt: iso(u.created_at) })),
        reports: aiReports.rows.map((r) => ({
          id: r.id,
          feature: r.feature,
          reason: r.reason,
          note: r.note || '',
          reply: r.reply,
          prompt: r.prompt || '',
          status: r.status,
          createdAt: iso(r.created_at),
        })),
      },
      playPurchases: play.rows.map((p) => ({
        productId: p.product_id,
        kind: p.kind,
        state: p.state,
        expiryTime: iso(p.expiry_time),
        autoRenewing: !!p.auto_renewing,
        orderId: p.order_id || null,
        revokedAt: iso(p.revoked_at),
        createdAt: iso(p.created_at),
      })),
    };
    const name = `formpilot-cloud-export-${now.toISOString().slice(0, 10)}.json`;
    return sendJson(res, 200, data, { 'Content-Disposition': `attachment; filename="${name}"` });
  },
});
