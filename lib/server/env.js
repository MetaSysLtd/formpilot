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

// ---------------------------------------------------------------------------
// Phase 3: AI layer (DeepSeek), Google Play billing, Play reviewer sign-in.
// Every getter is safe to call when its variables are unset: the app then behaves exactly as before
// (AI entry points hidden, Play billing off, no reviewer sign-in).

const truthy = (v) => /^(1|true|yes)$/i.test(v);

/** A finite number from env, or the default when unset or out of range. */
function numEnv(name, def, { min = -Infinity, max = Infinity, int = false } = {}) {
  const raw = env(name);
  if (!raw) return def;
  const n = int ? Number.parseInt(raw, 10) : Number(raw);
  return Number.isFinite(n) && n >= min && n <= max && (!int || /^-?\d+$/.test(raw)) ? n : def;
}

export const AI_PROVIDER_NAME = 'DeepSeek';
export const DEFAULT_DEEPSEEK_MODEL = 'deepseek-flash';
export const DEFAULT_DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
export const AI_SAFETY_LEVELS = Object.freeze(['off', 'low', 'high']);
export const AI_TIMEOUT_MS = 25000; // per attempt; api/ai.js keeps the whole call inside the function's maxDuration

let warnedAiFake = false;
/**
 * AI_FAKE=1 (or true/yes): a deterministic fake provider, so the UI and tests work without a key.
 * Refused in production (NODE_ENV=production or Vercel production/preview): returns false and logs once.
 */
export function aiFake() {
  if (!truthy(env('AI_FAKE'))) return false;
  if (isProduction()) {
    if (!warnedAiFake) {
      warnedAiFake = true;
      console.error('[formpilot] AI_FAKE is set in production and is ignored. Remove it from the environment.');
    }
    return false;
  }
  return true;
}

function aiBaseUrl() {
  const v = env('DEEPSEEK_BASE_URL').replace(/\/+$/, '');
  if (!v) return DEFAULT_DEEPSEEK_BASE_URL;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' || (!isProduction() && u.protocol === 'http:')) return v;
  } catch {
    /* fall through */
  }
  throw new ConfigError('DEEPSEEK_BASE_URL');
}

/**
 * AI settings. configured = a DeepSeek key is set, or AI_FAKE is on outside production.
 * safetyCheck: 'high' (default) | 'low' | 'off' (AI_SAFETY_CHECK). 'off' and 'low' send no safety_check field.
 */
export function aiConfig() {
  const apiKey = env('DEEPSEEK_API_KEY');
  const fake = aiFake();
  const level = env('AI_SAFETY_CHECK').toLowerCase();
  return {
    apiKey,
    fake,
    configured: !!apiKey || fake,
    provider: AI_PROVIDER_NAME,
    model: env('DEEPSEEK_MODEL') || DEFAULT_DEEPSEEK_MODEL,
    baseUrl: aiBaseUrl(),
    safetyCheck: AI_SAFETY_LEVELS.includes(level) ? level : 'high',
    timeoutMs: AI_TIMEOUT_MS,
  };
}

/** ISO country codes (from the x-vercel-ip-country header) where AI is switched off. Default: none. */
export function aiDisabledCountries() {
  return new Set(
    env('AI_DISABLED_COUNTRIES')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z]{2}$/.test(s)),
  );
}

/** Global daily AI spend cap in USD (UTC day). Default 5. 0 turns every model call off ("coach is resting"). */
export function aiDailyBudgetUsd() {
  return numEnv('AI_DAILY_BUDGET_USD', 5, { min: 0, max: 10000 });
}

/**
 * Token prices in USD per 1M tokens, used to estimate spend. Defaults are DeepSeek Flash peak prices on a
 * cache miss (the worst case, checked 2026-12-12): input 0.30, output 1.20.
 */
export function aiPrices() {
  return {
    inPerM: numEnv('AI_PRICE_IN_PER_M', 0.3, { min: 0, max: 1000 }),
    outPerM: numEnv('AI_PRICE_OUT_PER_M', 1.2, { min: 0, max: 1000 }),
  };
}

/** Per-user daily caps (UTC day). Defaults: coach 20, parse 5, review 2. */
export function aiCaps() {
  return {
    coach: numEnv('AI_CAP_COACH', 20, { min: 0, max: 1000, int: true }),
    parse: numEnv('AI_CAP_PARSE', 5, { min: 0, max: 1000, int: true }),
    review: numEnv('AI_CAP_REVIEW', 2, { min: 0, max: 1000, int: true }),
  };
}

// Google Play billing ---------------------------------------------------------

export const DEFAULT_PLAY_PACKAGE = 'com.metasysltd.formpilot';
/** Play Console product ids. Monthly and yearly are separate subscription products; lifetime is a one-time product. */
export const PLAY_PRODUCTS = Object.freeze({ monthly: 'pro_monthly', yearly: 'pro_yearly', lifetime: 'pro_lifetime' });

/**
 * The Play Developer API service account from GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (base64 of the JSON key file;
 * raw JSON is accepted too). Returns null when unset. Throws ConfigError when set but unreadable.
 */
export function playServiceAccount() {
  const raw = env('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  if (!raw) return null;
  let text = raw;
  if (!raw.startsWith('{')) {
    try {
      text = Buffer.from(raw, 'base64').toString('utf8');
    } catch {
      throw new ConfigError('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
    }
  }
  let sa;
  try {
    sa = JSON.parse(text);
  } catch {
    throw new ConfigError('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  }
  if (!sa || typeof sa.client_email !== 'string' || typeof sa.private_key !== 'string' || !sa.private_key.includes('PRIVATE KEY')) {
    throw new ConfigError('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  }
  return {
    clientEmail: sa.client_email,
    privateKey: sa.private_key,
    tokenUri: typeof sa.token_uri === 'string' && sa.token_uri.startsWith('https://') ? sa.token_uri : 'https://oauth2.googleapis.com/token',
  };
}

/**
 * Play settings. configured = GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is set (verification possible).
 * rtdnConfigured = both PLAY_RTDN_AUDIENCE and PLAY_RTDN_SA_EMAIL are set (the push endpoint refuses everything otherwise).
 */
export function playConfig() {
  const rtdnAudience = env('PLAY_RTDN_AUDIENCE');
  const rtdnEmail = env('PLAY_RTDN_SA_EMAIL').toLowerCase();
  return {
    packageName: env('PLAY_PACKAGE_NAME') || DEFAULT_PLAY_PACKAGE,
    products: PLAY_PRODUCTS,
    configured: !!env('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'),
    rtdnAudience,
    rtdnEmail,
    rtdnConfigured: !!rtdnAudience && !!rtdnEmail,
  };
}

// Play reviewer sign-in ---------------------------------------------------------

const TRIVIAL_CODES = new Set(['123456', '654321', '012345', '123123', '121212']);

/**
 * The fixed sign-in for Google Play's app reviewers: REVIEWER_EMAIL + REVIEWER_CODE. Returns { email, code }
 * only when both are set, the email looks valid, the code is exactly 6 digits and not trivially guessable
 * (all one digit, 123456 and similar), and the email is not an admin. Otherwise null (feature off).
 */
export function reviewerLogin() {
  const email = env('REVIEWER_EMAIL').toLowerCase();
  const code = env('REVIEWER_CODE');
  if (!email || !code) return null;
  if (email.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) return null;
  if (!/^\d{6}$/.test(code) || /^(\d)\1{5}$/.test(code) || TRIVIAL_CODES.has(code)) return null;
  if (adminEmails().has(email)) return null;
  return { email, code };
}
