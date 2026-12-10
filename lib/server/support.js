// Support messages from the in-app Help and support form, plus the shared email check.
import { one } from './db.js';
import { HttpError } from './http.js';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/** Lowercased, trimmed email, or null when it is not a usable address. */
export function normalizeEmail(input) {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || /[\u0000-\u001f\u007f]/.test(email)) return null;
  // Invisible format characters (zero-width, bidi marks) can make a look-alike address render
  // exactly like a real one, so they are never accepted.
  if (/\p{Cf}/u.test(email)) return null;
  if (!EMAIL_RE.test(email) || email.split('@')[0].length > 64) return null;
  return email;
}

export const TOPICS = Object.freeze({
  account: 'Account and sign-in',
  billing: 'Billing and Pro',
  bug: 'Something is not working',
  workout: 'Workouts and exercises',
  idea: 'Idea or request',
  other: 'Something else',
});

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 4000;
const META_KEYS = ['appVersion', 'route', 'plan'];

export const topicLabel = (topic) => TOPICS[topic] || TOPICS.other;

/** Strip control characters except newline and tab, then trim. */
export function cleanMessage(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim();
}

/** Keep only the known meta keys, as strings of at most 60 characters. */
export function cleanMeta(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const k of META_KEYS) {
    const v = input[k];
    if (typeof v === 'string' || typeof v === 'number') {
      const s = String(v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
      if (s) out[k] = s;
    }
  }
  return out;
}

/** True when the hidden honeypot field was filled in (a bot). */
export const isHoneypot = (body) => typeof body?.website === 'string' ? body.website.trim() !== '' : !!body?.website;

/**
 * Validate a support form body. `user` is the signed-in user or null; a signed-in user's
 * session email always wins over any email in the body.
 * Returns { topic, message, email, meta } or throws 400 invalid_<field>.
 */
export function validateSupport(body, user) {
  const topic = typeof body?.topic === 'string' ? body.topic : '';
  if (!Object.hasOwn(TOPICS, topic)) throw new HttpError(400, 'invalid_topic');
  const message = cleanMessage(body.message);
  if (message.length < MESSAGE_MIN || message.length > MESSAGE_MAX) throw new HttpError(400, 'invalid_message');
  let email = null;
  if (user) email = String(user.email).toLowerCase();
  else if (body.email !== undefined && body.email !== null && String(body.email).trim() !== '') {
    email = normalizeEmail(body.email);
    if (!email) throw new HttpError(400, 'invalid_email');
  }
  return { topic, message, email, meta: cleanMeta(body.meta) };
}

const iso = (d) => (d ? new Date(d).toISOString() : null);

/** Database row -> TicketOut. */
export function ticketOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email || null,
    userId: row.user_id || null,
    topic: row.topic,
    message: row.message,
    meta: row.meta || null,
    status: row.status,
    emailed: !!row.emailed,
    createdAt: iso(row.created_at),
    resolvedAt: iso(row.resolved_at),
    resolvedBy: row.resolved_by || null,
  };
}

export async function createTicket({ userId = null, email = null, topic, message, meta = null }) {
  const row = await one(
    `INSERT INTO support_tickets (user_id, email, topic, message, meta) VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
    [userId, email, topic, message, meta ? JSON.stringify(meta) : null],
  );
  return ticketOut(row);
}

export async function markEmailed(id) {
  await one('UPDATE support_tickets SET emailed = true WHERE id = $1 RETURNING id', [id]);
}
