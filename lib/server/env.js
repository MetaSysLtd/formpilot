// Environment access. Every getter reads process.env at call time so tests (and the
// dev server) can change values without reloading modules.
import { randomBytes } from 'node:crypto';

export class ConfigError extends Error {
  constructor(name) {
    super(`Missing or invalid server setting: ${name}`);
    this.name = 'ConfigError';
    this.setting = name;
  }
}

const env = (name) => {
  const v = process.env[name];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : '';
};

/** True on Vercel production/preview or whenever NODE_ENV is production. */
export function isProduction() {
  const ve = env('VERCEL_ENV');
  return env('NODE_ENV') === 'production' || ve === 'production' || ve === 'preview';
}

/** Public base URL of the app, without a trailing slash. */
export function appUrl() {
  const v = env('APP_URL').replace(/\/+$/, '');
  if (v) {
    try {
      new URL(v);
      return v;
    } catch {
      throw new ConfigError('APP_URL');
    }
  }
  if (isProduction()) throw new ConfigError('APP_URL');
  return `http://localhost:${env('PORT') || 5174}`;
}

export function appOrigin() {
  return new URL(appUrl()).origin;
}

/** Cookies get the Secure flag unless the app itself runs on plain http (local dev). */
export function secureCookies() {
  return !appUrl().startsWith('http://');
}

let devSecret = null;
export function sessionSecret() {
  const v = env('SESSION_SECRET');
  if (v && v.length >= 32) return v;
  if (isProduction()) throw new ConfigError('SESSION_SECRET');
  if (!devSecret) {
    devSecret = randomBytes(32).toString('hex');
    console.warn('[formpilot] SESSION_SECRET is not set (or shorter than 32 chars); using a temporary dev secret.');
  }
  return devSecret;
}

export function foundersLimit() {
  const n = Number.parseInt(env('FOUNDERS_LIMIT'), 10);
  return Number.isFinite(n) && n >= 0 ? n : 200;
}

export function compEmails() {
  return new Set(
    env('COMP_EMAILS')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Emails allowed to use the admin page (ADMIN_EMAILS, comma list, case-insensitive). Empty = nobody. */
export function adminEmails() {
  return new Set(
    env('ADMIN_EMAILS')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export const DEFAULT_SUPPORT_EMAIL = 'support@metasysltd.com';

/** Inbox that receives support messages from the app. */
export function supportEmail() {
  return env('SUPPORT_EMAIL') || DEFAULT_SUPPORT_EMAIL;
}

export function migrateOrigins() {
  const raw = env('MIGRATE_ORIGINS') || 'https://metasysltd.github.io';
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/** MIGRATE_DISABLED=1 (or true) closes POST /api/migrate once everyone has moved. */
export function migrateDisabled() {
  return /^(1|true|yes)$/i.test(env('MIGRATE_DISABLED'));
}

/** Stored migration copies allowed per hour across everyone (default 200). */
export function migrateGlobalPerHour() {
  const n = Number.parseInt(env('MIGRATE_GLOBAL_PER_HOUR'), 10);
  return Number.isFinite(n) && n > 0 ? n : 200;
}

/** Secret Vercel Cron sends as "Authorization: Bearer <CRON_SECRET>". */
export function cronSecret() {
  return env('CRON_SECRET');
}

export function mailConfig() {
  return {
    apiKey: env('RESEND_API_KEY'),
    from: env('MAIL_FROM') || 'FormPilot <hello@metasysltd.com>',
  };
}

export function stripeConfig() {
  return {
    secretKey: env('STRIPE_SECRET_KEY'),
    webhookSecret: env('STRIPE_WEBHOOK_SECRET'),
    prices: {
      monthly: env('STRIPE_PRICE_MONTHLY'),
      yearly: env('STRIPE_PRICE_YEARLY'),
      lifetime: env('STRIPE_PRICE_LIFETIME'),
    },
  };
}

export function databaseUrl() {
  return env('DATABASE_URL');
}
