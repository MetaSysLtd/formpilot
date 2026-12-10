// Magic-link and sign-in code email, and support messages, through Resend's HTTP API (plain fetch, no SDK).
import { mailConfig, supportEmail } from './env.js';
import { topicLabel } from './support.js';

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function magicLinkEmail(link, code) {
  const safe = escapeHtml(link);
  const hasCode = typeof code === 'string' && /^\d{6}$/.test(code);
  const spaced = hasCode ? `${code.slice(0, 3)} ${code.slice(3)}` : '';
  const text = [
    ...(hasCode
      ? [
          `Your FormPilot sign-in code: ${code}`,
          '',
          'Type this code in the FormPilot app. On iPhone, if you added FormPilot to your home screen, use the code instead of the link.',
          '',
          'Or tap the link below to sign in:',
        ]
      : ['Tap the link below to sign in to FormPilot.']),
    '',
    link,
    '',
    `The ${hasCode ? 'code and link work' : 'link works'} once and expire${hasCode ? '' : 's'} in 15 minutes.`,
    'If you did not ask for this, you can ignore this email.',
  ].join('\n');
  const codeBlock = hasCode
    ? `<p style="font-size:15px;line-height:1.5;margin:0 0 8px">Your sign-in code:</p>
<p style="margin:0 0 8px;font-size:34px;font-weight:700;letter-spacing:6px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${escapeHtml(spaced)}</p>
<p style="font-size:14px;line-height:1.5;color:#444;margin:0 0 20px">Type it in the FormPilot app. On iPhone, if you added FormPilot to your home screen, use the code instead of the link.</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 12px">Or tap the button to sign in:</p>`
    : '<p style="font-size:15px;line-height:1.5;margin:0 0 20px">Tap the button to sign in. The link works once and expires in 15 minutes.</p>';
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Inter,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
<div style="max-width:440px;margin:0 auto;background:#fff;border-radius:14px;padding:28px">
<h1 style="font-size:20px;margin:0 0 12px">Sign in to FormPilot</h1>
${codeBlock}
<p style="margin:0 0 24px"><a href="${safe}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Sign in</a></p>
<p style="font-size:13px;line-height:1.5;color:#555;margin:0 0 8px">Or copy this link into your browser:</p>
<p style="font-size:12px;word-break:break-all;color:#555;margin:0 0 20px">${safe}</p>
${hasCode ? '<p style="font-size:13px;color:#777;margin:0 0 8px">The code and link work once and expire in 15 minutes.</p>' : ''}
<p style="font-size:13px;color:#777;margin:0">If you did not ask for this, you can ignore this email.</p>
</div></body></html>`;
  return { subject: hasCode ? `Your FormPilot sign-in code is ${code}` : 'Your FormPilot sign-in link', text, html };
}

/** Send the sign-in email. Throws on any failure. */
export async function sendMagicLink(to, link, code) {
  const { apiKey, from } = mailConfig();
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  const { subject, text, html } = magicLinkEmail(link, code);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend responded ${res.status}: ${detail.slice(0, 300)}`);
  }
}

/** Subject, text and HTML for a support ticket (every value escaped in the HTML). */
export function supportEmailContent(ticket) {
  const label = topicLabel(ticket.topic);
  const meta = ticket.meta || {};
  const rows = [
    ['Ticket', ticket.id],
    ['Topic', label],
    // Only a signed-in sender's email is checked. A signed-out sender can type anyone's address.
    ['Email', ticket.email ? (ticket.userId ? `${ticket.email} (signed in)` : `${ticket.email} (typed by the sender, not verified)`) : 'not given'],
    ['User id', ticket.userId || 'not signed in'],
    ['Plan', meta.plan ? meta.plan : meta.clientPlan ? `${meta.clientPlan} (claimed by the app, not checked)` : 'unknown'],
    ['App version', meta.appVersion || 'unknown'],
    ['Screen', meta.route || 'unknown'],
  ];
  const subject = `FormPilot support: ${label} (#${String(ticket.id).slice(0, 8)})`;
  const text = [...rows.map(([k, v]) => `${k}: ${v}`), '', ticket.message, '', ticket.email ? 'Reply to this email to answer them.' : 'They did not leave an email address.'].join('\n');
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Inter,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;padding:24px">
<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(subject)}</h1>
<table style="font-size:14px;border-collapse:collapse;margin:0 0 16px">${rows
    .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#555">${escapeHtml(k)}</td><td style="padding:2px 0">${escapeHtml(v)}</td></tr>`)
    .join('')}</table>
<div style="font-size:15px;line-height:1.5;white-space:pre-wrap;border-top:1px solid #e5e7eb;padding-top:12px">${escapeHtml(ticket.message)}</div>
<p style="font-size:13px;color:#777;margin:16px 0 0">${ticket.email ? 'Reply to this email to answer them.' : 'They did not leave an email address.'}</p>
</div></body></html>`;
  return { subject, text, html };
}

/** Email a support ticket to SUPPORT_EMAIL. Throws on any failure (the caller keeps the ticket). */
export async function sendSupportEmail(ticket) {
  const { apiKey, from } = mailConfig();
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  const { subject, text, html } = supportEmailContent(ticket);
  const payload = { from, to: [supportEmail()], subject, text, html };
  if (ticket.email) payload.reply_to = ticket.email;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend responded ${res.status}: ${detail.slice(0, 300)}`);
  }
}
