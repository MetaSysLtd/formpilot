// POST /api/support { topic, message, email?, website?, meta? } -> { ok: true, id }
// The in-app Help and support form. Sign-in is optional: a signed-in user's session email is used
// (any email in the body is ignored). The ticket is stored first, then emailed to SUPPORT_EMAIL
// with Reply-To set to the person's email. A failed email still answers 200: the admin inbox has it.
// `website` is a hidden honeypot field: bots that fill it get { ok: true } and nothing is stored.
//
// Support emails use the same Resend key as sign-in emails, so they have their own small caps
// (SUPPORT_EMAILS_HOUR / SUPPORT_EMAILS_DAY, and a smaller one for signed-out senders). Past a cap, and for signed-out messages with no
// email (nobody to reply to), the ticket is stored but not emailed: the admin inbox still has it.
// The plan shown with a ticket is always the server's own for signed-in users; a signed-out
// sender's claim is kept apart as meta.clientPlan.
import { sendSupportEmail } from '../lib/server/email.js';
import { getEntitlement } from '../lib/server/entitlements.js';
import { isProduction, mailConfig } from '../lib/server/env.js';
import { api, clientIp, ipBucket, readJson, sendJson, sha256 } from '../lib/server/http.js';
import { enforce, hit } from '../lib/server/ratelimit.js';
import { getSessionUser } from '../lib/server/session.js';
import { createTicket, isHoneypot, markEmailed, validateSupport } from '../lib/server/support.js';

export const SUPPORT_PER_IP_HOUR = 5;
export const SUPPORT_PER_PERSON_DAY = 10;
export const SUPPORT_ALL_HOUR = 300;
export const SUPPORT_EMAILS_HOUR = 20;
export const SUPPORT_EMAILS_DAY = 100;
// Signed-out senders can type any email, so they get a much smaller share of those emails.
export const SUPPORT_EMAILS_SIGNED_OUT_DAY = 20;
const DAY = 86400;

export default api({
  async POST(req, res) {
    const body = await readJson(req, 16 * 1024);
    await enforce(`support:ip:${ipBucket(clientIp(req))}`, SUPPORT_PER_IP_HOUR);
    if (isHoneypot(body)) return sendJson(res, 200, { ok: true });

    const user = await getSessionUser(req);
    const { topic, message, email, meta } = validateSupport(body, user);

    const who = user ? user.id : email;
    if (who) await enforce(`support:who:${sha256(String(who))}`, SUPPORT_PER_PERSON_DAY, DAY);
    // The shared cap only applies to signed-out senders, so a flood cannot lock real users out.
    if (!user) await enforce('support:all', SUPPORT_ALL_HOUR);

    meta.ua = String(req.headers?.['user-agent'] || '').slice(0, 200);
    meta.signedIn = !!user;
    // Never trust the plan the browser sends: signed-in users get the server's answer, and a
    // signed-out claim is stored apart so the inbox and email can label it as a claim.
    const claimed = meta.plan;
    delete meta.plan;
    if (user) meta.plan = (await getEntitlement(user)).plan || 'free';
    else if (claimed) meta.clientPlan = claimed;

    const ticket = await createTicket({ userId: user?.id || null, email, topic, message, meta });

    const { apiKey } = mailConfig();
    if (!apiKey && !isProduction()) {
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[formpilot dev] support ticket ${ticket.id} (${topic}) from ${email || 'no email'}: not emailed in dev mode`);
      }
      return sendJson(res, 200, { ok: true, id: ticket.id, dev: true });
    }
    if (!user && !email) return sendJson(res, 200, { ok: true, id: ticket.id });
    try {
      // Count before sending, so a flood stops spending the Resend quota sign-in emails need.
      const hour = await hit('support:emails:hour', 3600);
      const day = await hit('support:emails:day', DAY);
      const anon = user ? 0 : await hit('support:emails:signed-out', DAY);
      if (hour > SUPPORT_EMAILS_HOUR || day > SUPPORT_EMAILS_DAY || anon > SUPPORT_EMAILS_SIGNED_OUT_DAY) {
        console.error(`[formpilot] support email cap reached; ticket ${ticket.id} is in the admin inbox only`);
        return sendJson(res, 200, { ok: true, id: ticket.id });
      }
      await sendSupportEmail(ticket);
      await markEmailed(ticket.id);
    } catch (err) {
      console.error(`[formpilot] support email for ticket ${ticket.id} failed:`, err?.message || err);
    }
    return sendJson(res, 200, { ok: true, id: ticket.id });
  },
});
