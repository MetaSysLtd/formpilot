-- FormPilot server schema (Postgres 15+; Neon in production, PGlite locally).
-- Idempotent: safe to run again with `npm run db:migrate`.
-- Statements are split on semicolons at the end of a line, so keep one statement per block.

CREATE TABLE IF NOT EXISTS users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email              text UNIQUE NOT NULL,
  name               text,
  stripe_customer_id text,
  had_trial          boolean NOT NULL DEFAULT false,
  session_version    integer NOT NULL DEFAULT 1,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_stripe_customer_idx
  ON users (stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash text PRIMARY KEY,
  email      text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE INDEX IF NOT EXISTS login_tokens_expires_idx ON login_tokens (expires_at);

CREATE TABLE IF NOT EXISTS sync_state (
  user_id    uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  rev        integer NOT NULL DEFAULT 0,
  state      jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One row per user. plan: monthly | yearly | lifetime. status: the Stripe subscription
-- status for subscriptions; 'active' or 'refunded' for lifetime. 'comp' is never stored:
-- it is computed from COMP_EMAILS at read time.
CREATE TABLE IF NOT EXISTS entitlements (
  user_id                  uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  plan                     text,
  status                   text,
  current_period_end       timestamptz,
  stripe_subscription_id   text,
  stripe_payment_intent_id text,
  cancel_at_period_end     boolean NOT NULL DEFAULT false,
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entitlements_plan_status_idx ON entitlements (plan, status);

CREATE TABLE IF NOT EXISTS stripe_events (
  id          text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS migrations (
  code_hash  text PRIMARY KEY,
  state      jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          text NOT NULL,
  window_start timestamptz NOT NULL,
  count        integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

-- Trial use that survives account deletion: one row per HMAC of a lowercased email, so a
-- deleted and re-created account cannot start a second free trial. No email is stored.
CREATE TABLE IF NOT EXISTS trial_ledger (
  email_hmac text PRIMARY KEY,
  used_at    timestamptz NOT NULL DEFAULT now()
);

-- Small named counters. 'founders_sold:<mode>' counts founders lifetime seats ever sold
-- (minus refunds), so deleted accounts do not free a seat.
CREATE TABLE IF NOT EXISTS counters (
  name  text PRIMARY KEY,
  value integer NOT NULL DEFAULT 0
);

-- One row per founders lifetime payment, kept after account deletion. status: active | refused | refunded.
CREATE TABLE IF NOT EXISTS lifetime_sales (
  payment_intent_id text PRIMARY KEY,
  user_id           uuid,
  status            text NOT NULL DEFAULT 'active',
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Open founders lifetime Checkout sessions hold a seat until they expire (30 minutes).
CREATE TABLE IF NOT EXISTS lifetime_holds (
  session_id text PRIMARY KEY,
  user_id    uuid NOT NULL,
  expires_at timestamptz NOT NULL
);

-- Free Pro ("comps") managed from the admin page. One open (not revoked) row per email.
-- ends_at NULL = forever. COMP_EMAILS env still works as a fallback.
CREATE TABLE IF NOT EXISTS comps (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email      text NOT NULL,
  ends_at    timestamptz,
  note       text,
  granted_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by text
);

CREATE UNIQUE INDEX IF NOT EXISTS comps_open_email_idx ON comps (email) WHERE revoked_at IS NULL;

-- Every action taken on the admin page.
CREATE TABLE IF NOT EXISTS admin_audit (
  id          bigserial PRIMARY KEY,
  admin_email text NOT NULL,
  action      text NOT NULL,
  target      text,
  detail      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit (created_at DESC);

-- Messages sent from the in-app Help and support form. status: open | resolved.
CREATE TABLE IF NOT EXISTS support_tickets (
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
);

CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets (status, created_at DESC);
