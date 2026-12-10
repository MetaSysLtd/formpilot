// Magic-link and sign-in code email through Resend's HTTP API (plain fetch, no SDK).
import { mailConfig } from './env.js';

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
