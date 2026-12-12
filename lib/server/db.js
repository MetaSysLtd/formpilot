// Database access. Production: Neon over HTTP (DATABASE_URL). Local dev and tests:
// an in-memory PGlite Postgres with db/schema.sql applied, used only when DATABASE_URL
// is unset and we are not in production.
//
// Every adapter exposes: query(text, params) -> { rows, rowCount }.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ConfigError, databaseUrl, isProduction } from './env.js';

const SCHEMA_PATH = fileURLToPath(new URL('../../db/schema.sql', import.meta.url));

let override = null;
let dbPromise = null;

/** Replace the database (tests). Pass null to go back to the default. */
export function setDb(db) {
  override = db || null;
  if (!db) dbPromise = null;
}

/** Split schema SQL into statements: strips -- comments, splits on `;` at end of line. */
export function splitSql(sql) {
  return sql
    .split('\n')
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function readSchema() {
  return readFile(SCHEMA_PATH, 'utf8');
}

// Additive, idempotent changes applied after db/schema.sql. They live here so an existing
// database picks them up on the next `npm run db:migrate`.
// login_tokens.code_hash: HMAC of the typed 6-digit sign-in code (iPhone home-screen apps
// cannot use the emailed link, because they keep cookies apart from Safari).
// login_tokens.code_attempts: tries used against that code; 5 wrong tries kill the code (not the link).
// entitlements.livemode: Stripe mode the row came from, so test-mode purchases never count in live mode.
// users.ai_consent_at: when the user agreed to the AI consent sheet (NULL = never, or withdrawn).
export const SCHEMA_PATCHES = [
  'ALTER TABLE login_tokens ADD COLUMN IF NOT EXISTS code_hash text',
  'ALTER TABLE login_tokens ADD COLUMN IF NOT EXISTS code_attempts integer NOT NULL DEFAULT 0',
  'CREATE INDEX IF NOT EXISTS login_tokens_email_idx ON login_tokens (email)',
  'ALTER TABLE entitlements ADD COLUMN IF NOT EXISTS livemode boolean',
  'CREATE INDEX IF NOT EXISTS migrations_expires_idx ON migrations (expires_at)',
  // Phase 2: free Pro managed from the admin page, the admin audit log, and support tickets.
  // Same statements as db/schema.sql, so an existing database gets them on the next migrate.
  `CREATE TABLE IF NOT EXISTS comps (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email      text NOT NULL,
    ends_at    timestamptz,
    note       text,
    granted_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    revoked_by text
  )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS comps_open_email_idx ON comps (email) WHERE revoked_at IS NULL',
  `CREATE TABLE IF NOT EXISTS admin_audit (
    id          bigserial PRIMARY KEY,
    admin_email text NOT NULL,
    action      text NOT NULL,
    target      text,
    detail      jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit (created_at DESC)',
  `CREATE TABLE IF NOT EXISTS support_tickets (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    email       text,
    topic       text NOT NULL,
    message     text NOT NULL,
    meta        jsonb,
    status      text NOT NULL DEFAULT 'open',
    emailed     boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by text
  )`,
  'CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets (status, created_at DESC)',
  // Phase 3: AI consent, AI usage and reports, Google Play purchases and notifications.
  // Same statements as db/schema.sql (see docs/PHASE3-SPEC.md section 4).
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS ai_consent_at timestamptz',
  `CREATE TABLE IF NOT EXISTS ai_usage (
    id            bigserial PRIMARY KEY,
    user_id       uuid REFERENCES users (id) ON DELETE SET NULL,
    feature       text NOT NULL,
    status        text NOT NULL DEFAULT 'pending',
    model         text,
    tokens_in     integer NOT NULL DEFAULT 0,
    tokens_out    integer NOT NULL DEFAULT 0,
    tokens_cached integer NOT NULL DEFAULT 0,
    tokens_safety integer NOT NULL DEFAULT 0,
    cost_usd      numeric(12, 6) NOT NULL DEFAULT 0,
    attempts      integer NOT NULL DEFAULT 0,
    latency_ms    integer,
    error         text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS ai_usage_user_feature_idx ON ai_usage (user_id, feature, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON ai_usage (created_at DESC)',
  `CREATE TABLE IF NOT EXISTS ai_reports (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    email       text,
    feature     text NOT NULL,
    reason      text NOT NULL,
    note        text,
    reply       text NOT NULL,
    prompt      text,
    meta        jsonb,
    status      text NOT NULL DEFAULT 'open',
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by text
  )`,
  'CREATE INDEX IF NOT EXISTS ai_reports_status_idx ON ai_reports (status, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS ai_reports_user_idx ON ai_reports (user_id)',
  `CREATE TABLE IF NOT EXISTS play_purchases (
    purchase_token        text PRIMARY KEY,
    user_id               uuid REFERENCES users (id) ON DELETE SET NULL,
    product_id            text NOT NULL,
    kind                  text NOT NULL,
    state                 text NOT NULL,
    expiry_time           timestamptz,
    auto_renewing         boolean NOT NULL DEFAULT false,
    acknowledged          boolean NOT NULL DEFAULT false,
    linked_purchase_token text,
    order_id              text,
    test                  boolean NOT NULL DEFAULT false,
    revoked_at            timestamptz,
    revoke_reason         text,
    seat_claimed          boolean NOT NULL DEFAULT false,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS play_purchases_user_idx ON play_purchases (user_id)',
  'CREATE INDEX IF NOT EXISTS play_purchases_linked_idx ON play_purchases (linked_purchase_token) WHERE linked_purchase_token IS NOT NULL',
  `CREATE TABLE IF NOT EXISTS play_events (
    message_id  text PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT now()
  )`,
];

export async function applySchema(db) {
  const statements = [...splitSql(await readSchema()), ...SCHEMA_PATCHES];
  for (const stmt of statements) await db.query(stmt, []);
  return statements.length;
}

export async function createNeonDb(url) {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url, { fullResults: true });
  return {
    kind: 'neon',
    async query(text, params = []) {
      const r = await sql.query(text, params);
      return { rows: r.rows || [], rowCount: r.rowCount ?? (r.rows ? r.rows.length : 0) };
    },
  };
}

/** In-memory PGlite with the schema applied. The module name is not a literal so
 * Vercel's bundler does not pull the WASM build into production functions. */
export async function createPgliteDb() {
  const name = ['@electric-sql', 'pglite'].join('/');
  const { PGlite } = await import(name);
  const pg = new PGlite();
  await pg.waitReady;
  const db = {
    kind: 'pglite',
    async query(text, params = []) {
      const r = await pg.query(text, params);
      return { rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows ? r.rows.length : 0) };
    },
    close: () => pg.close(),
  };
  await applySchema(db);
  return db;
}

export function getDb() {
  if (override) return Promise.resolve(override);
  if (!dbPromise) {
    const url = databaseUrl();
    if (url) dbPromise = createNeonDb(url);
    else if (isProduction()) return Promise.reject(new ConfigError('DATABASE_URL'));
    else dbPromise = createPgliteDb();
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

export async function query(text, params = []) {
  const db = await getDb();
  return db.query(text, params);
}

/** First row or null. */
export async function one(text, params = []) {
  const r = await query(text, params);
  return r.rows[0] || null;
}
