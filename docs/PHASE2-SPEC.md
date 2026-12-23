# FormPilot Phase 2 build spec: Admin + Support (A) and Personal Programs (B)

Written 2026-12-10. This is the shared contract for two builders working in parallel, then one integrator.
Read `docs/BUILD-SPEC.md` (Phase 1 contract, still in force) and `LAUNCH-PLAN.md` first.
If something here is impossible, do the closest safe thing and say so in your report. **Never edit a file you do not own** (table in section 1). Do not run git.

House rules (everyone): escape every user or state value put into HTML (`esc()`); **no em dashes (U+2014) in any user-facing text** (UI, emails, HTML pages, error toasts); plain friendly wording; no secrets in code (env var names only, documented in `.env.example`); keep the brother's legacy plan (`tpl:back_friendly_6`, `FP.days` by reference) and `S.grandfathered` behaviour exactly as they are; safety features are always free. Front-end modules are IIFEs that set one `window.*` global, touch `window.FPApp` / `FPAccount` / `FPProfile` / `FPPlans` **only at call time**, and cope when any of them is missing. Pure logic must also load in node (see 6.4).

---

## 1. File ownership

| Owner | Files (create or edit) |
|---|---|
| **Builder A** (admin, support, entitlement) | NEW `api/admin.js`, `api/support.js`, `lib/server/comps.js`, `lib/server/admin.js`, `lib/server/support.js`, `admin.html`, `admin.js`, `admin.css`, `support.js`, `support.css`, `tests/admin.test.mjs`, `tests/comps.test.mjs`, `tests/support.test.mjs`. EDIT `lib/server/entitlements.js`, `lib/server/env.js`, `lib/server/db.js` (SCHEMA_PATCHES), `lib/server/email.js`, `db/schema.sql`, `api/account.js`, `api/export.js`, `api/cron/cleanup.js`, `api/auth/start.js` (only to move `normalizeEmail`, see 3.6), `tests/helpers.mjs`, `.env.example`, `privacy.html`, `terms.html`, `welcome.html`. |
| **Builder B** (personal programs) | NEW `program.js`, `personal.js`, `personal.css`, `tests/program.test.mjs`, `tests/personal.test.mjs`, `tests/profile.test.mjs`. EDIT `profile.js`, `plans.js`, `templates.js`. |
| **Integrator** (after A and B) | `app.js`, `account.js`, `index.html`, `sw.js`, `style.css`, `vercel.json`, `config.js`, `README.md`, existing tests only if a deliberate behaviour change requires it. |

Nobody else touches `data.js`, `anim.js`, `videos.js`, `ads.js`, `landing.css`, `dev-server.mjs`, `api/me.js`, `api/checkout.js`, `api/sync.js`, `api/stripe-webhook.js`, `api/portal.js`, `api/migrate.js`, `api/auth/{code,verify,logout}.js`.

CSS: each builder ships styles in their own CSS file with a class prefix (`.fps-` support, `.fpad-` admin, `.fpg-` program generator, `.fpe-` energy/time/targets, existing `.fpf-` profile, `.fpp-` plans). Use the theme tokens and existing classes (`.card .btn .btn.pri .btn.sm .btn.ghost .btn.block .chip .seg .opt .grid2 .infocard .warncard .yellowcard .mute .small .row .between .grow`). Light and dark must both work. The integrator merges `support.css` and `personal.css` into `style.css`; `admin.css` stays a separate file used only by `admin.html`.

---

## 2. Data model changes

### 2.1 Client state `S` (localStorage `formpilot.v1`, synced)

**Profile** (Builder B, `profile.js` `sanitize()` must whitelist every field; unknown values become the default shown):

```js
S.profile = { /* Phase 1 fields unchanged */ name, units, level, daysPerWeek, minutes, equipment, limits, _u,
  goal: 'muscle'|'fat_loss'|'recomp'|'strength'|'general',   // was strength|fat_loss|general; two values added
  age: null | int 13..90,                 // the form takes 18..90; a younger saved age stays on the phone and is never synced or sent to the AI
  sex: null | 'male' | 'female',          // optional, "for estimates only"; null = prefer not to say
  heightCm: null | number 120..230 (1 dp),
  weightKg: null | number 30..300 (1 dp),
  weightAt: null | 'YYYY-MM-DD',          // set whenever weightKg is edited
  goalWeightKg: null | number 30..300 (1 dp),
  focus: [] ,                             // 0..3 unique of chest back shoulders arms glutes legs core, kept in that order
  trainTime: null | 'early'|'morning'|'midday'|'afternoon'|'evening'|'late',
  trainAt: null | 'HH:MM',                // optional exact time; when null the slot default is used (2.3)
  energy: 'medium' | 'low' | 'high',      // typical energy, default 'medium'
}
```

Goal labels: muscle "Build muscle", fat_loss "Lose fat", recomp "Lose fat and build muscle", strength "Get stronger", general "General fitness". Existing goal values keep their meaning; templates are unchanged. Units: weights shown and typed through `fmtW` / `toKg`; height shown in cm when `units === 'kg'`, ft + in when `'lb'` (stored as cm). An old profile with none of the new fields sanitizes to the defaults above and keeps its `_u` (sanitize must not restamp).

Sync: `profile` stays an **atomic** key in `account.js mergeState` (newer `profile._u` / `_clk.profile` wins whole). No merge change needed. `FPProfile.set()` already stamps `_u`.

**Sessions** (per day, `S.sessions[dateKey]`; written by `personal.js` through `FPApp.session()` then `FPApp.save()`, which stamps `s.u`):

```js
s.energy = 'low' | 'normal' | 'high'     // absent = not answered
s.sleep  = number 3..12, step 0.5        // optional, hours last night
s.extra  = true                          // optional: accepted the high-energy extra set
```

`mergeSession` already handles these (scalars follow the side with the higher `u`, missing fields are filled from the other side). No merge change.

**Plans** (Builder B, `plans.js`):
- Plan items may carry `acc: true` (accessory, may be skipped on a low-energy day). `cleanItem` keeps `acc` only when it is strictly `true`; the builder draft keeps it when editing; a manually added exercise has no `acc`.
- A generated custom plan is stored exactly like a builder plan in `S.plans.custom[id] = { id, name, days, createdAt, _u, gen: { v: 1, at: ms, variant } }`. `gen` is informational; editing in the builder may drop it.
- `templates.js`: add `acc: true` to accessory items of `full_body_3`, `upper_lower_4`, `db_home_3` only (isolation arm, lateral raise, crossover, rear delt, calf, abduction moves). `back_friendly_6` (`FP.days`) is never touched.

### 2.2 `account.js` changes (integrator)

- `sanitizeState(st)` per session: delete `energy` unless it is one of `low normal high`; delete `sleep` unless a finite number 3..12; delete `extra` unless `=== true`. Profile is sanitized at read time by `FPProfile.get()`, so nothing else is needed.
- `FEATURES.targets = { title: 'Daily food and water targets', body: 'Pro estimates how much to eat and drink each day for your goal, from your height, weight and training days.', points: ['Calories for your goal', 'Protein and water', 'Updates when your weight changes'] }`.
- `planStatusHtml`: for `plan === 'comp'` show "No renewal needed." when `until` is null, else "Free Pro until <date>."

### 2.3 Time slots (shared by B and the integrator)

| slot | label | default time |
|---|---|---|
| early | Early morning | 06:00 |
| morning | Morning | 08:00 |
| midday | Midday | 12:00 |
| afternoon | Afternoon | 15:00 |
| evening | Evening | 18:00 |
| late | Late evening | 20:30 |

### 2.4 Server database (Builder A)

Add to `db/schema.sql` **and** append the same statements to `SCHEMA_PATCHES` in `lib/server/db.js` (both idempotent, so `npm run db:migrate` creates them on an existing Neon DB). One statement per block, ending `;` at end of line.

```sql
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

CREATE TABLE IF NOT EXISTS admin_audit (
  id          bigserial PRIMARY KEY,
  admin_email text NOT NULL,
  action      text NOT NULL,
  target      text,
  detail      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit (created_at DESC);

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
```

Emails are always stored lowercased and trimmed. `tests/helpers.mjs`: add `comps, admin_audit, support_tickets` to the TRUNCATE list and `ADMIN_EMAILS, SUPPORT_EMAIL` to the env keys `resetEnv` deletes.

Retention (`api/cron/cleanup.js`): delete resolved tickets with `resolved_at < now() - 365 days`; audit rows older than 730 days. Comps are kept until revoked.
Account deletion (`api/account.js`): also `DELETE FROM support_tickets WHERE user_id = $1 OR email = $2` (comps are not deleted: they are the owner's gift list, keyed by email). Export (`api/export.js`): add `supportTickets: [{ id, topic, message, status, createdAt }]` for `user_id = me OR email = my email`.

### 2.5 Env vars (Builder A documents in `.env.example`)

- `ADMIN_EMAILS`: comma list of admin emails (case-insensitive). Empty = nobody is admin.
  The admin page shares this site's session cookie with the main app, so the app never shows ads to an admin account (`/api/me` returns `admin: true`) and `/admin` gets its own strict CSP (`script-src 'self'`, no ad domains). Even so, do not use the main app day to day with an admin account: use a separate everyday email. The safest setup later is the admin page on its own subdomain with its own cookie.
- `SUPPORT_EMAIL`: where support messages go. Default `support@metasysltd.com`.
- `COMP_EMAILS`: unchanged, now described as "fallback; prefer the admin page".

`env.js`: `adminEmails()` returns a Set of lowercased trimmed emails; `supportEmail()` returns the value or the default.

---

## 3. Builder A: server

### 3.1 Entitlement (`lib/server/comps.js`, `lib/server/entitlements.js`)

`comps.js` (imports only `db.js`):
- `activeComp(email)` → `{ id, email, until: Date|null, note, grantedBy, createdAt, source: 'db' }` or null. Active = `revoked_at IS NULL AND (ends_at IS NULL OR ends_at > now())`.
- `grantComp({ email, until, note, by })` → upsert on the open row (`ON CONFLICT (email) WHERE revoked_at IS NULL DO UPDATE SET ends_at, note, updated_at = now()`); returns `{ comp, created: boolean, before }` (before = previous open row or null).
- `revokeComp({ email, by })` → sets `revoked_at = now(), revoked_by`; returns the row or null.
- `listComps({ includeRevoked })` → newest first, limit 500.

`entitlements.js`:
- Rule becomes: `pro = env comp OR active DB comp OR lifetime row OR subscription (trialing|active|past_due) with current_period_end > now()`. Comp wins for display, as today.
- `computeEntitlement(user, row, now = new Date(), comp = null)`: keep the signature backwards compatible. If `isComp(user.email)` (env) → `{ pro: true, plan: 'comp', status: 'active', until: null, cancelAtPeriodEnd: false }`. Else if `comp` is active at `now` → same object with `until: comp.until ? comp.until.toISOString() : null`. **The entitlement object keeps exactly these 5 keys** (existing tests deep-equal it).
- `getEntitlement(user)` fetches `activeComp(user.email)` (skip the query when env comp) and passes it in. `requirePro`, `/api/me`, `/api/sync`, `/api/checkout` (`409 already_pro` for comp) then work unchanged.
- New `entitlementSource(user, row, comp)` → `'comp_env'|'comp'|'lifetime'|'yearly'|'monthly'|'trial'|null` (trial = subscription with status `trialing`). Used by admin stats and search.
- Expired or revoked comps never count. A comp for an email with no account applies the moment that email signs in (lookup is by email at read time).

### 3.2 Admin guard and audit (`lib/server/admin.js`)

- `requireAdmin(req)`: `requireUser(req)` (401 `signed_out`), then `adminEmails().has(user.email)` else `403 not_admin`. Checked on **every** admin request; the client is never trusted.
- `audit(adminEmail, action, target, detail)` inserts into `admin_audit`. Actions: `comp.grant`, `comp.extend`, `comp.revoke`, `sub.cancel_at_period_end`, `ticket.resolve`, `ticket.reopen`, `user.view`. `detail` holds before/after values and notes; never Stripe secrets.

### 3.3 `POST /api/admin` (`api/admin.js`, one function)

All admin operations are `POST` with a JSON body `{ op, ...args }`, so emails never appear in URLs or logs and every call passes the standard CSRF check (`X-FP: 1`, JSON, Origin = APP_URL). Other methods → 405. Body limit 16 KB. Rate limits: requests that fail the admin check count towards `enforce('admin:ip:<ip or IPv6 /64>', 120)` per hour (probing); a signed-in admin is limited by `enforce('admin:user:<sha256(email)>', 1000)` per hour instead, so a busy session or a prober on the same Wi-Fi never locks the admin out. Unknown op → `400 bad_op`. Validation errors → `400 invalid_<field>`.

| op | args | response |
|---|---|---|
| `whoami` | | `{ email }` |
| `stats` | | `{ users, pro: { monthly, yearly, lifetime, comp, trial, total }, compPaying, compsPending, foundersLeft, foundersLimit, tickets: { open } }`. Each Pro user counted once by `entitlementSource` (comp first). `compPaying` = comped users who also have a live paid subscription not set to cancel. `compsPending` = active comps whose email has no account yet. |
| `searchUsers` | `q` (3..254 chars; substring match on email, case-insensitive) | `{ users: [{ id, email, name, pro, source }] }`, max 20, newest first. A thin summary: billing IDs, sync data and waiver details only come from `userDetail`, which is audited. |
| `userDetail` | `email` | `{ user: UserSummary, stripeLive: { status, cancelAtPeriodEnd, currentPeriodEnd } \| null, stripeError?: 'payments_error', doubleBilling: boolean }`. Retrieves the subscription from Stripe when configured (best effort). `doubleBilling` = active comp that lasts until at least the subscription's next renewal (forever, COMP_EMAILS, or `until` on or after the current period end) AND a subscription in trialing/active/past_due that is not set to end (neither `cancel_at_period_end` nor `cancel_at`). A short waiver that ends before the renewal is not double billing. Same rule in `grantComp` and `stats.compPaying`. Audited as `user.view`. `404 no_user` |
| `grantComp` | `email` (valid), `until` (`'YYYY-MM-DD'` or null = forever), `note` (0..200 chars, control chars stripped) | `{ comp: CompOut, user: UserSummary\|null, doubleBilling }`. `until` means "through the end of that day UTC": stored `ends_at = until + 'T23:59:59Z'`. Must be today or later and at most 10 years ahead (`400 invalid_until`). Audited `comp.grant` (new row) or `comp.extend` (open row updated, detail has before/after). |
| `revokeComp` | `email` | `{ comp: CompOut, envComp: boolean }`. `404 no_comp`. `envComp: true` when the email is also in `COMP_EMAILS` (the UI then says "Also remove it from COMP_EMAILS in Vercel"). Audited. |
| `listComps` | `includeRevoked` (bool) | `{ comps: [CompOut], env: [email] }` |
| `cancelSubAtPeriodEnd` | `email` | Only for users with an active comp (`409 not_comped`). Collects the stored `stripe_subscription_id` plus the customer's live subscriptions (`subscriptions.list`), calls `stripe.subscriptions.update(id, { cancel_at_period_end: true })` for each one not already cancelling, sets `entitlements.cancel_at_period_end = true`. `{ ok: true, subscriptions: [{ id, currentPeriodEnd }] }`. `404 no_user`, `409 no_subscription`, `503 payments_not_configured`, `502 payments_error`. Audited. |
| `listTickets` | `status` (`open`\|`resolved`\|`all`, default open), `limit` (1..100, default 50), `before` (ISO, optional, for paging) | `{ tickets: [TicketOut] }` newest first |
| `setTicket` | `id` (uuid), `status` (`open`\|`resolved`) | `{ ticket: TicketOut }`. `404 no_ticket`. Audited `ticket.resolve` / `ticket.reopen`. |
| `audit` | `limit` (1..200, default 100), `before` (optional) | `{ entries: [{ id, adminEmail, action, target, detail, createdAt }] }` |

Shapes (dates as ISO strings or null):
- `UserSummary = { id, email, name, createdAt, entitlement /* same 5-key object as /api/me */, source /* entitlementSource */, stripe: { customerId, subscriptionId, status, plan, currentPeriodEnd, cancelAtPeriodEnd, livemode } | null, lastSyncAt, syncRev, comp: CompOut | null, compEnv: boolean }`
- `CompOut = { id, email, until, note, grantedBy, createdAt, updatedAt, revokedAt, revokedBy, active, signedUp }`
- `TicketOut = { id, email, userId, topic, message, meta, status, emailed, createdAt, resolvedAt, resolvedBy }`

### 3.4 `POST /api/support` (`api/support.js`, validation in `lib/server/support.js`)

- Standard CSRF. Sign-in optional. Body limit 16 KB (`413 too_large`).
- Request: `{ topic, message, email?, website?, meta?: { appVersion?, route?, plan? } }`.
- `topic` ∈ `account` "Account and sign-in", `billing` "Billing and Pro", `bug` "Something is not working", `workout` "Workouts and exercises", `idea` "Idea or request", `other` "Something else" (`400 invalid_topic`).
- `message`: strip control chars except `\n` and `\t`, trim; 10..4000 chars (`400 invalid_message`).
- Email: signed in → the session email (body email ignored). Signed out → optional; when given it must pass `normalizeEmail` (`400 invalid_email`).
- `website` is a honeypot: when non-empty answer `200 { ok: true }` and store nothing.
- `meta`: keep only the three keys, strings, each max 60 chars; the server adds `ua` (User-Agent, max 200 chars) and `signedIn`.
- Rate limits: `support:ip:<ip>` 5 per hour; `support:who:<sha256(userId or email)>` 10 per day (86400 s window); `support:all` 300 per hour. Over → `429 rate_limited`.
- Store the ticket, then email it (below). Response `200 { ok: true, id }`. A failed or unconfigured email still answers 200 with the ticket stored and `emailed = false` (logged with `console.error`); the admin inbox shows it.
- Email (`lib/server/email.js` `sendSupportEmail(ticket)`, same Resend `fetch` style as `sendMagicLink`): `to: [supportEmail()]`, `from: MAIL_FROM`, `reply_to: ticket.email` when present, subject `FormPilot support: <Topic label> (#<first 8 chars of id>)`, text body with ticket id, email (or "not given"), user id, plan, app version, route, then the message; HTML body with every value escaped. Dev mode (no `RESEND_API_KEY` and not production): do not send; `console.log` a one-line summary unless `NODE_ENV === 'test'`; set `emailed = false`; response adds `dev: true`.

### 3.5 Other server edits

`api/account.js`, `api/export.js`, `api/cron/cleanup.js`: see 2.4.

### 3.6 `normalizeEmail`

Move it to `lib/server/support.js` (or a small `lib/server/validate.js`) and re-export it from `api/auth/start.js` so `api/auth/code.js` and existing tests keep working.

---

## 4. Builder A: front end

### 4.1 `support.js` → `window.FPSupport` (+ `support.css`)

```js
FPSupport = { EMAIL: 'support@metasysltd.com', TOPICS: [[id, label]...], viewSupport(), mountSupport(), mailtoHref() }
```
- `viewSupport()` for `#/support` (returns HTML; starts with `<div class="top"><a class="back" href="#/settings">‹ Settings</a></div><h1>Help and support</h1>`):
  1. Short FAQ (5 to 6 `<details>` items, plain words): Does it work offline? How do I cancel Pro? (Settings, Account, Manage billing) How do I move to a new phone? (sign in with Pro for backup, or Export and Import) How do I change my plan? Is this medical advice? (no; stop on sharp pain) How do I delete my account?
  2. Contact form: topic `<select>`, message `<textarea maxlength="4000">` with a character counter, email field only when `FPAccount.user()` is null (labelled optional, "so we can reply"), a hidden honeypot input `name="website"` (`tabindex="-1" autocomplete="off"`, visually hidden), Send button.
  3. "Or email us at support@metasysltd.com" as a plain `mailto:support@metasysltd.com?subject=FormPilot%20help` link. Never put user data in the mailto URL.
- `mountSupport()`: client checks mirror the server (topic chosen, 10..4000 chars, email format when typed). POST `/api/support` with `fetch` (`credentials: 'same-origin'`, headers `Content-Type: application/json`, `X-FP: 1`), meta `{ appVersion: FP.version, route: location.hash.slice(0, 60), plan: FPAccount.entitlement().plan }`. Keep the draft in `sessionStorage` (`formpilot.supportDraft`) until sent. Messages: success "Thanks, we got your message. We usually reply within 2 working days." and clear the form; offline "You are offline. Your message is saved here. Send it when you have signal, or email support@metasysltd.com."; 429 "That is a lot of messages in a short time. Please try again later or email us."; other errors "Something went wrong. Please email support@metasysltd.com." Never blocks or touches workout screens.

### 4.2 `admin.html` + `admin.js` + `admin.css`

- Served at `/admin` (cleanUrls). `<meta name="robots" content="noindex, nofollow">`, title "FormPilot admin". Links `style.css` then `admin.css`, then `<script src="admin.js">`. **No inline scripts or inline event handlers** (the CSP only allows the index.html theme script by hash). No service worker registration, no ads, no tracking.
- `admin.js` (IIFE, no globals needed): sets `document.documentElement.dataset.theme` from `prefers-color-scheme` at start; has its own `esc()`; every server value rendered through it. All calls: `POST /api/admin` with `{ op, ... }`.
- Sign in with the same email code flow: `POST /api/auth/start { email }` then `POST /api/auth/code { email, code }`, then `whoami`. 401 → sign-in screen. 403 → "This account is not an admin." with a Sign out button. Sign out calls `POST /api/auth/logout` and warns first: "This signs this account out on every device, including your phone."
- Sections (simple tabs or stacked cards):
  1. **Stats**: users; Pro by kind (monthly, yearly, lifetime, comp, trial, total); founders seats left of limit; waivers waiting for sign-up; comped users still paying; open tickets.
  2. **Find a user**: search box (min 3 chars) → list; tap a user → `userDetail`: plan, entitlement source, Stripe status and period end, created, last sync, current waiver. When `doubleBilling` → a yellow card "They have free Pro and a paid subscription" with the button **Cancel their subscription at period end** (confirm dialog first) → `cancelSubAtPeriodEnd`.
  3. **Waive Pro**: email, length (Forever, 1 month, 3 months, 1 year, or a date picker; the client computes `until` as `YYYY-MM-DD`), note (placeholder "family"), Save → `grantComp`; shows the double-billing card when returned. Revoke button per waiver (confirm) → `revokeComp`; show the COMP_EMAILS hint when `envComp`.
  4. **Waivers list**: active first; email, until or "Forever", note, granted by, signed up yes or no; toggle to show revoked. Env comps listed separately as "From COMP_EMAILS (edit in Vercel)".
  5. **Support inbox**: Open / Resolved / All filter; each ticket shows topic, email, time, message (`white-space: pre-wrap`, escaped), meta; buttons Mark resolved / Reopen (`setTicket`) and **Reply**: `<a href="mailto:<email>?subject=Re%3A%20FormPilot%20support">` built only when the email matches a strict email regex, with `encodeURIComponent`.
  6. **Audit log**: latest 100 actions, "Load more" pages with `before`.

### 4.3 Legal and landing pages

- `privacy.html`, `terms.html`: replace every `[CONTACT EMAIL]` with `<a href="mailto:support@metasysltd.com">support@metasysltd.com</a>` (drop the `<mark>`). Leave `[COMPANY LEGAL NAME]` and `[COUNTRY/STATE]`. Privacy policy adds: support messages (what you send, your email, basic app info; emailed to our support inbox through Resend; kept until a year after the issue is closed; deleted with your account) and free Pro gifts (we keep the email on that list until we remove it).
- `welcome.html` footer: add `<a href="./#/support">Help</a>` and `<a href="mailto:support@metasysltd.com">support@metasysltd.com</a>`.

---

## 5. Builder B: personal programs

### 5.1 `profile.js` (edit)

- Extend `sanitize()` and `DEFAULT_PROFILE` / `LEGACY_PROFILE` with 2.1's fields (legacy defaults: all new fields null/empty, `energy: 'medium'`). Expose `FPProfile.sanitize`, `FPProfile.GOALS`, `FPProfile.FOCUS`, `FPProfile.TIMES` (2.3 table), `FPProfile.fmtHeight(cm)`, `FPProfile.toCm(input)` (accepts cm, or `{ ft, in }`).
- `set(patch)`: when `weightKg` changes, also set `weightAt = todayKey()`.
- `viewProfile()` adds cards (all optional, "Changes save as you go"): **Body and goals** (age, sex with "Prefer not to say", height, current weight, goal weight; note "Used only for estimates on this phone and in your backup."), **Focus areas** (chips, max 3, toast "Pick up to 3" on a 4th), **When you train** (time slot seg + optional exact time `<input type="time">`; the Add to calendar button from `FPPersonal.calendarButton()`), **Typical energy** (Low, Medium, High), a **Build my program** button (`#/program`), and `FPPersonal.targetsCard('profile')` when present. Main goal seg shows the 5 goals.
- The onboarding quiz keeps its flow; its goal step shows the 5 goals. `recommend()` is unchanged.

### 5.2 `program.js` → `window.FPProgram` (generator)

```js
FPProgram = {
  generate(profile, opts) -> Result,      // pure, deterministic
  allowed(exId, profile, fp) -> { ok, reason },
  TAGS,                                   // exercise tag table below
  estimateMinutes(day, fp),               // identical formula to FPPlans.estimateMinutes
  viewBuild(), mountBuild(),              // #/program
}
// opts: { fp = window.FP, variant = 0, daysPerWeek (override, used for the free 4-day version) }
// Result: { name, days: {0..6: Day}, why: [string], warnings: [string], meta: { v: 1, variant, goal, daysPerWeek } }
```

`Day` is exactly the `FP.days[n]` shape (BUILD-SPEC), items `{ ex, sets?, reps?, acc? }`, optional `cardio: { ex, minutes, note, optional? }`, rest days `{ name: 'Rest', focus, rest: true, items: [], cool, note }`. Every generated day must survive `FPPlans.cleanDay` unchanged except `mins`.

**Exercise tags** (`TAGS[exId] = { g: group, s: sub, role: 'main'|'acc' }`; groups chest back shoulders arms legs glutes core cardio):
- chest: `chest_press_machine` press/main, `db_bench_press` press/main, `incline_db_press` press/main, `push_up` press/main, `cable_crossover` fly/acc
- back: `lat_pulldown`, `neutral_pulldown` vertical/main; `floor_cable_row`, `single_arm_row` horizontal/main; `face_pull`, `cable_reverse_fly` upper/acc
- shoulders: `db_shoulder_press` press/main; `db_lateral_raise`, `cable_lateral_raise` lateral/acc; `rear_delt_fly` rear/acc
- arms: `db_curl`, `hammer_curl`, `incline_curl` biceps/acc; `triceps_pushdown`, `overhead_triceps_ext` triceps/acc
- legs: `leg_press`, `goblet_squat`, `split_squat`, `walking_lunge` quad/main; `leg_extension` quadiso/acc; `leg_curl`, `seated_leg_curl` ham/acc; `calf_raise` calf/acc
- glutes: `db_hip_thrust`, `leg_press_high` hinge/main; `glute_bridge` hinge/acc; `cable_hip_abduction` abd/acc
- core: `plank`, `side_plank`, `dead_bug`, `bird_dog`, `pallof_press` core/acc; `farmers_walk` carry/acc
- cardio: `bike`, `easy_cardio`, `rowing_machine`
Unknown future exercises fall back to `FPPlans.muscleOf`-style regex rules and role `acc`.

**Safety filter** (`allowed`), applied before anything else:
- Equipment: `gym` all; `dumbbells` only dumbbell or bodyweight moves (bench allowed); `home` only home-friendly moves (bodyweight, or dumbbells without a bench). Same rules as `plans.js` `equipOf` / `homeFriendly`. No cardio machine outside `gym` (add a day note instead: "Finish with 10 to 15 minutes of brisk walking or marching on the spot.").
- `limits.back`: no exercise with `lumbar: true` (this also removes `rowing_machine`).
- `limits.knees`: no `goblet_squat`, `split_squat`, `walking_lunge`. Leg press, extension and curl stay (the leg caps apply).
- `limits.shoulders`: no `db_shoulder_press`, `overhead_triceps_ext`, `incline_db_press`, `db_bench_press`, `cable_crossover`, `lat_pulldown`, `side_plank`; `push_up` only when no other chest move is left (add a warning).
- `limits.neck`: no `db_shoulder_press`, `farmers_walk`.
- Always: no `ifAvailable` exercises; at most 2 `lumbar` exercises per day; `calf_raise` keeps its fixed 2 x 15.
- Each skipped group adds a plain warning, e.g. "No shoulder press, because of your shoulder limit."

**Split and weekdays** (from `daysPerWeek`, 0 = Sunday rest):
- 3: Mon, Wed, Fri full body A, B, A (B uses each slot's second choice)
- 4: Mon upper A, Tue lower A, Thu upper B, Fri lower B
- 5: Mon push, Tue pull, Wed legs, Fri upper, Sat lower
- 6: Mon to Sat push, pull, legs, push B, pull B, legs B
- `level === 'new'` with 5 or 6 days adds the warning "That is a lot of training when you are new. Rest days are when you get stronger."

**Slots per day type** (in priority order; each slot is group/sub plus role):
- full: legs quad (main), chest press (main), back horizontal (main), glutes hinge (main), back vertical (main), shoulders lateral (acc), arms biceps or triceps alternating A/B (acc), core (acc)
- upper: chest press, back vertical, shoulders press, back horizontal (main); chest fly, arms biceps, arms triceps, shoulders rear (acc)
- lower: legs quad, glutes hinge (main); legs ham, legs quadiso, glutes abd or glute_bridge, legs calf, core, core (acc)
- push: chest press, shoulders press (main); chest press second choice, shoulders lateral, arms triceps, core (acc)
- pull: back vertical, back horizontal (main); back upper, shoulders rear, arms biceps, core (acc)
- legs: same as lower

Pick the first allowed candidate for each slot, in a fixed candidate order per sub (machines and supported moves first for `new` and `returning`), never twice in a day, using the second choice on B days; `variant` rotates the start index (`variant % candidates.length`). A slot with no allowed candidate is skipped. If a main slot ends up empty the next allowed move in that group takes it.

**Focus areas**: on each day that trains a focus group, add one extra `acc` slot for it right after that group's last slot (max 2 extra per day). For `level === 'some'` also +1 set on that group's main moves (max 4).

**Sets and reps** (main / acc). Moves with `type` `time` or `perSide` keep their own `reps`; `fixedSets` keep `sets` and `reps`; `amrap` keeps no `reps`; capped moves (`ex.cap`) never go below 10 reps. Every accessory item gets `acc: true`.

| goal | new or returning | some |
|---|---|---|
| muscle | 3 x 10-12 / 2 x 12-15 | 4 x 8-12 / 3 x 10-15 |
| strength | 3 x 8-10 / 2 x 10-12 | 4 x 6-8 / 3 x 8-10 |
| fat_loss | 3 x 12-15 / 2 x 12-15 | 3 x 12-15 / 3 x 12-15 |
| recomp | 3 x 10-12 / 2 x 12-15 | 3 x 8-12 / 3 x 10-12 |
| general | 3 x 10-12 / 2 x 12-15 | 3 x 10-12 / 2 x 12-15 |

New and returning: never more than 3 sets, never fewer than 8 reps, never to failure (the app already drops to 2 sets in weeks 1 and 2). Typical energy `low`: accessory sets -1 (min 2) and one fewer accessory per day.

**Cardio**: `fat_loss` 15 min (10 min for 30-minute sessions) on every training day, `recomp` 10 min, `general` 10 min with `optional: true`, `muscle` and `strength` none. Exercise: `bike` (any limit), `easy_cardio` as the B-day choice, `rowing_machine` only for `level === 'some'` without a back limit. Note "Easy pace: you can still talk." Fat-loss rest days get the walk note.

**Fit the time**: reserve the cardio minutes first, then while `estimateMinutes(day) > profile.minutes`: drop the last accessory, then set accessories to 2 sets, then main moves to 2 sets. Keep at least 3 strength moves. Max 12 items per day.

**Warm-up and cool-down**: `warm` from the same rule as `plans.js guessWarm`, `cool` from `coolFor`. Every training day has both.

**Naming**: plan name `"<Goal label>, <n> days"` (for example "Build muscle, 4 days"); day names "Full body A", "Upper body B", "Legs and glutes A", "Push", "Pull", "Legs"; focus line lists the groups trained ("Chest, shoulders and arms").

**why** (3 to 6 short lines, no em dashes), for example: "4 days a week: upper body and legs on alternate days, with rest in between." / "Sets of 8 to 12 reps build muscle. You always stop with 2 reps left." / "Extra work for glutes and arms, your focus areas." / "Leaves out moves that load the lower back, because of your lower-back limit." / "Each session takes about 45 minutes, including warm-up and cool-down." / "15 minutes of easy cardio after lifting helps with fat loss."

**`#/program` screen** (`viewBuild` / `mountBuild`):
1. Summary of the profile used (goal, level, days, minutes, equipment, limits, focus) with an "Edit profile" link to `#/profile`. If goal or days were never set (`profile._u === 0`), suggest checking the profile first; still allow building.
2. **Build my program** → preview: week strip, each training day with exercises (thumbnail placeholder `<div class="thumb" data-thumb="<exId>">`, sets x reps, "extra" chip for `acc`), estimated minutes, cardio, then "Why this plan" and any warnings (yellow card). Buttons: **Save this plan**, **Try another version** (`variant + 1`), **Back**. Call `FPApp.mountThumbs(root)` after rendering when present.
3. Save rules (reuse the existing gates; free means `!FPAccount.isPro()`):
   - Pro: save as a new custom plan.
   - Free and more than 4 training days: modal "Free plans have up to 4 training days." with **Make a 4-day version** (regenerate with `daysPerWeek: 4`, show the preview again) and **See Pro** (`FPAccount.paywall('builder')`).
   - Free and already has a custom plan: confirm "Free includes one plan of your own. Replace <name> with this one? Your logged workouts stay." (if it is the active plan, add "It is your current plan, so today's workout will change.") → replace that plan in place (same key, keeps `createdAt`).
   - Never overwrite or switch the active plan without a confirm. After saving a plan that is not active: confirm "Start using <name> now?" → `FPPlans.activate('custom:<key>')` (which applies its own gates). Then go to `#/plans`, toast "Plan saved". "Edit it" link opens `#/plans/edit/<key>`.

### 5.3 `plans.js` (edit)

- `cleanItem` keeps `acc: true`; the draft keeps it through edits.
- New `FPPlans.saveGenerated(result, { replaceKey } = {})` → `{ ok: true, id: 'custom:<key>', key }` or `{ ok: false, reason: 'free_days' | 'free_limit' }`. Builds `{ id, name, days: cleaned 0..6, createdAt, _u, gen }`, persists through the existing `persist()` (stamps `S.plans._u`). Does not activate.
- Export `hasAccFlags(days)` (true when any item has `acc`), `isTraining`, `restDay`, `guessWarm`, `coolFor` for `program.js` (program.js keeps its own copies for node tests; behaviour must match).
- `viewPlans()`: add a "Build my program" card at the top of "My plans" ("Made from your profile: goals, days, equipment and limits.") linking `#/program`.

### 5.4 `personal.js` → `window.FPPersonal` (energy, time of day, targets, calendar) + `personal.css`

Pure functions (also exported for node, 6.4):

```js
adjust({ energy, sleep, soreness, week, pain, mode }) -> Adj
// Adj = { level: 'recovery'|'low'|'normal'|'high', dropLastSet, skipAccessories, offerExtra, cardioFactor, skipFinisher, notes: [string] }
applyToItems(items, adj, { X, hasAccFlags, extraAccepted, backLimit, capsOn }) -> { items, skipped: [exId] }
isAccessory(item, X, hasAccFlags) -> boolean
warmup(list, slot) -> list            // returns a new object, never mutates FP.warmups
slotTime(profile) -> 'HH:MM' | null   // trainAt, else the slot default, else null
fmtTime('18:30') -> '6:30 pm'          // fixed 12-hour format for stable tests
buildIcs({ days, time, minutes, planName, now, uidSeed }) -> string
targets(profile, { weightKg, trainingDays }) -> Targets | null
weightKg(state) -> number | null
```

**Energy rules** (the more cautious signal always wins):
- `mode === 'stopped'` or soreness 5 (recovery day) → `level: 'recovery'`, nothing else changes (the app's existing light day applies).
- `energy === 'low'` → `dropLastSet: true` (never below 1 set), `skipAccessories: true`, `cardioFactor: 0.5` (rounded to 5 min, min 5, shown as optional), `skipFinisher: true`, note "Low energy today. We dropped the last set of each exercise and skipped the extras. Showing up still counts."
- `energy === 'high'` → `offerExtra: true` only when soreness is 1 or 2, `week >= 3`, `sleep` is unknown or at least 6, and no pain was reported today. Otherwise level `normal` with the note "You feel good, but <you are sore | it is your first two weeks | you slept less than 6 hours | you reported pain today>, so we kept today as planned."
- `sleep < 6` with any energy adds "Short on sleep: keep the weights steady today."
- Soreness 4 keeps its existing "about 20% lighter, skip the finisher" card and also blocks `offerExtra`.
- `applyToItems`: low removes accessories (`item.acc === true`, or when the plan has no `acc` flags at all the ids `cable_crossover triceps_pushdown overhead_triceps_ext db_curl hammer_curl incline_curl db_lateral_raise cable_lateral_raise rear_delt_fly cable_hip_abduction calf_raise`) but always leaves at least 3 strength exercises, and sets `item.setsDelta = -1`. High with `extraAccepted` sets `setsDelta = +1` on the first two eligible items: not cardio, not `fixedSets`, not `amrap`, not capped (`ex.cap` while `capsOn`), not `lumbar` while `backLimit`. If none is eligible and the day has cardio, `cardioFactor` becomes +5 minutes instead. Returned items are new objects; input is never mutated.
- Check-in UI: `checkinCard(session)` HTML (shown on training days unless stopped or recovery): "How is your energy today?" Low / Normal / High buttons (`data-fpe-energy`), optional "Sleep last night" chips (5 or less, 6, 7, 8, 9 or more → 5, 6, 7, 8, 9; `data-fpe-sleep`). Once answered it collapses to a one-line summary with the note and a Change button (clears `energy`, `sleep`, `extra`). With `offerExtra` it shows **Add one extra set** (`data-fpe-extra`) and a "No thanks" link. `mountCheckin(root)` binds those buttons and writes through `FPApp.session()`, `FPApp.save()`, `FPApp.route()` (fall back to `FPApp.S().sessions[FPApp.todayKey()]` only if `session` is missing). Free for everyone.

**Time of day**:
- `plannedLabel()` → `"Planned for 6:00 am"` or `''` when no slot is set.
- `warmup(list, 'early')` appends (at the end, so existing check indexes do not move) `{ name: 'Early start: 3 more easy minutes', dose: '3 min', secs: 180, tip: 'Your body is stiffer first thing in the morning. Keep it easy until you feel warm.' }` and adds 3 to `mins`. Other slots return the list unchanged.
- `lateTip()` → for `late` (and `evening` sessions after 19:00 via `trainAt`) an infocard: "Training late: keep the cardio easy, have a light snack with protein afterwards, and dim your screens. Sleep comes easier if you finish about 2 hours before bed." Otherwise `''`.
- `calendarButton()` → button HTML (`data-fpe-ics`); `downloadIcs()` builds the file from `FPPlans.days()` training weekdays, `slotTime()`, the day's `mins` (default 60) and plan name, then downloads `formpilot-training.ics` via a `Blob` (`text/calendar;charset=utf-8`) and an `<a download>` click. If no time slot is set it asks the person to pick one first (toast). On iOS standalone mode it opens the blob URL with `window.open` as a fallback. Free.
- `buildIcs`: `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//MetaSys//FormPilot//EN`, `CALSCALE:GREGORIAN`; one `VEVENT` per training weekday with `UID:fp-<dow>-<uidSeed>@formpilot.metasysltd.com`, `DTSTAMP` (UTC), `DTSTART` as floating local time on the next date with that weekday (today counts if the time has not passed), `DURATION:PT<minutes>M`, `RRULE:FREQ=WEEKLY;BYDAY=<MO..SU>`, `SUMMARY:FormPilot: <day name>`, `DESCRIPTION:<day focus>`, and a `VALARM` 30 minutes before (`ACTION:DISPLAY`). CRLF line endings, text escaped (`\\ ; , \n`), lines folded at 75 octets.

**Daily targets** (Pro; estimates, not medical advice):
- `weightKg(state)`: the newer of `profile.weightKg` (dated `weightAt`) and the latest `S.body` entry with a numeric `weight` (by `date`); ties go to the body log.
- `targets()` returns null when weight or height is missing. Age missing → use 30 and add the note "Add your age for a better estimate." Age under 18 → `{ under18: true, calories: null, proteinG, waterL }` and the note "We do not give calorie targets for under 18s."
- BMR (Mifflin-St Jeor): `10 * kg + 6.25 * cm - 5 * age + s`, where `s` = +5 male, -161 female, -78 when sex is not given.
- Activity from training days per week (active plan's training days, else `daysPerWeek`): 0-1 → 1.2, 2 → 1.3, 3 → 1.375, 4 → 1.45, 5 → 1.55, 6-7 → 1.65.
- Goal factor: muscle 1.10, strength 1.05, general 1.00, recomp 0.90, fat_loss 0.80. `calories = round10(max(BMR * activity * factor, BMR, 1200))`.
- Protein: `round5(kg * (goal is fat_loss or recomp ? 2.0 : 1.6))` g. Water: `round1(kg * 0.035)` L, plus the note "Add about 0.5 L on training days."
- Result: `{ calories, bmr, tdee, proteinG, waterL, under18, notes: [] }`.
- `targetsCard(placement)` (`'today'` or `'profile'`): Pro → card "Daily targets (estimates)" with calories, protein, water, the goal weight distance when set ("4.5 kg to go"), notes, and the line "Estimates only, not medical advice. Ask a doctor or dietitian if you have a health condition." Missing data → on profile a hint to add height and weight, on today `''`. Free → on profile a one-line locked row "Daily food and water targets · Pro" (`data-fpe-pw="targets"` → `FPAccount.paywall('targets')`), on today `''`. `mountTargets(root)` binds it.

---

## 6. Integration (after A and B, integrator only)

1. `index.html` script order: `config.js data.js templates.js videos.js anim.js profile.js plans.js program.js personal.js support.js account.js ads.js app.js`.
2. `sw.js`: bump `CACHE` to `formpilot-v7`, precache `./program.js ./personal.js ./support.js`; never cache `/admin`, `/admin.html`, `/admin.js`, `/admin.css` (return early for those paths, like `/api/`).
3. `style.css`: merge `support.css` and `personal.css`, then delete them. Keep `admin.css`.
4. `vercel.json`: header `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` for `/admin`, `/admin.html`, `/admin.js`. Check the function count (two new functions: `api/admin.js`, `api/support.js`) against the Vercel plan limit.
5. `app.js`:
   - Extend `window.FPApp` with `session(k)`, `week()`, `legacy()`, `capsOn()`, `limits()` (existing internals).
   - Routes: `#/support` → `FPSupport.viewSupport()` + `mountSupport()`; `#/program` → `FPProgram.viewBuild()` + `mountBuild()`. `TAB_OF`: `support: 'settings'`, `program: 'plan'`.
   - Settings: add a "Help and support" daytile (`#/support`) after Plans, and add "Help" to the footer line.
   - Today: one adjusted item list used by Today, the exercise screen (`findItem`) and progress (`progressOf`): `todayItems()` = `dayItems(dow)` → `FPPersonal.applyToItems(items, adj, ctx)` where `adj = FPPersonal.adjust({ energy: s.energy, sleep: s.sleep, soreness: s.soreness, week: week(), pain: s.pain.length > 0, mode: s.mode })`. `planSets(ex, item)` adds `item.setsDelta || 0` (min 1); `planSetsFor` (history and progression) stays unchanged. Cardio minutes use `cardioFactor`. Hide the legacy optional finisher when `adj.skipFinisher`. Show `checkinCard(s)` right after the soreness card (or its answered state) and call `mountCheckin` in `mount`. Show `adj.notes` in a small yellowcard. Skipped accessories show as a one-line "Skipped today: ..." note.
   - Warm-up: `m.warm = FPPersonal.warmup(FP.warmups[D.warm], slot)`; hero kicker appends ` · ${plannedLabel}`; `lateTip()` after the cool-down; `targetsCard('today')` after daily habits (Pro only, empty otherwise), `mountTargets` in mount.
   - With every module missing, Today must render exactly as before.
6. `account.js`: 2.2 (sanitizeState session rules, `FEATURES.targets`, comp until wording).
7. Run `npm test`, then the manual checks in 7.3 on `node dev-server.mjs` (with `ADMIN_EMAILS=<your test email>`), in light and dark, on a phone-sized window.

---

## 7. Acceptance tests

### 7.1 Builder A (`npm test`, PGlite + fake Stripe; stub `globalThis.fetch` for Resend)

- Admin guard: signed out 401; signed-in non-admin 403 `not_admin`; admin ok; `ADMIN_EMAILS` matching ignores case and spaces; missing `X-FP` 403; GET 405; unknown op 400.
- Comps: grant for an email with no account, then `signIn` → `/api/me` shows `{ pro: true, plan: 'comp', status: 'active', until, cancelAtPeriodEnd: false }`; `until` in the past → 400; forever → `until: null`; second grant updates the same open row (one open row, audit `comp.extend` with before/after); revoke → `/api/me` free; expired comp (set `ends_at` in the past) → not Pro; env `COMP_EMAILS` still works and `revokeComp` reports `envComp`; DB comp passes `/api/sync` (requirePro) and `/api/checkout` answers `409 already_pro`.
- Double billing: comp + `makePro` → `userDetail.doubleBilling === true`; `cancelSubAtPeriodEnd` calls `subscriptions.update(id, { cancel_at_period_end: true })` on the fake, sets the row flag, writes an audit row; without a comp → `409 not_comped`; without a subscription → `409 no_subscription`.
- Stats: counts per kind with one user each (monthly, yearly, lifetime, trialing, comp, comp-pending), comp-plus-paid counted once as comp and in `compPaying`.
- Audit: every write op and `userDetail` leaves a row with the admin email and action.
- Support: valid post stores a ticket (dev mode: no fetch, `dev: true`); signed-in uses the session email; signed-out bad email 400; honeypot stores nothing; topic and message validation; 6th post from one IP in an hour → 429; with `RESEND_API_KEY` set the stubbed fetch receives `to: [SUPPORT_EMAIL or default]`, `reply_to` = user email and escaped HTML; Resend failure still 200 with `emailed: false`; admin `listTickets` / `setTicket` work.
- Account deletion removes the user's tickets; export includes them; `applySchema` twice stays idempotent; existing tests stay green.
- Static checks in a test: `privacy.html` and `terms.html` contain `support@metasysltd.com` and no `[CONTACT EMAIL]`; `welcome.html` links `#/support`; no U+2014 in `support.js`, `admin.html`, `admin.js`, `privacy.html`, `terms.html`, `welcome.html`.

### 7.2 Builder B (`npm test`; load the IIFEs with `node:vm` like `tests/merge.test.mjs`, `data.js` first so `window.FP` exists)

- `program.test.mjs`, over a matrix (every goal x level x 3..6 days x gym/dumbbells/home x limit sets none, back, knees, shoulders, neck, back+neck, and with and without focus):
  - training day count equals `daysPerWeek` (or the override); every ex, warm and cool id exists; rest days have the rest shape; no duplicate exercise in a day; 3..12 items per training day.
  - safety filter holds for every limit; equipment filter holds; no cardio machine outside gym; at most 2 lumbar moves per day.
  - `estimateMinutes(day) <= profile.minutes + 5` for every training day.
  - new and returning: no item over 3 sets, no rep range starting under 8.
  - weekly coverage of chest, back, shoulders, arms, legs, glutes, core whenever the pool has a move for that group, otherwise a warning names it.
  - focus areas raise that group's weekly sets compared with the same profile without focus.
  - fat_loss on gym: every training day has cardio of at least 5 minutes; muscle and strength: no cardio.
  - deterministic (same input, deep-equal output); `variant: 1` changes at least one exercise for gym profiles; each day passes `FPPlans.cleanDay` unchanged except `mins`; `why` has 3..6 lines; no U+2014 in `why`, `warnings`, names or notes.
- `personal.test.mjs`: every `adjust` rule in 5.4 (recovery, low, high allowed, high blocked by soreness 3, week 2, sleep 5, pain; soreness 4 blocks extra); `applyToItems` never goes below 1 set, keeps at least 3 strength moves, never mutates input, extra set skips capped, lumbar (with back limit), fixed and amrap moves; `warmup('early')` appends one item, adds 3 minutes and leaves `FP.warmups` untouched; `fmtTime`; `buildIcs` (CRLF, one VEVENT per training day with the right BYDAY, DTSTART on the next matching date at the chosen time, folded lines of at most 75 octets, stable UIDs); `targets` (male 30 y, 180 cm, 80 kg, 3 days, muscle → BMR 1780, calories 2690, protein 130 g, water 2.8 L; female and sex-not-given offsets; fat_loss floor; null without height; under 18 has no calories).
- `profile.test.mjs`: `sanitize` clamps and whitelists every new field (focus max 3 and ordered, `trainAt` pattern, units), an old profile keeps its `_u`, `set({ weightKg })` stamps `weightAt`; `plans.js` `cleanItem` keeps `acc: true` only; `saveGenerated` respects the free limits (`free_days`, `free_limit`) and `replaceKey` keeps `createdAt`; `back_friendly_6` days are still `FP.days` by reference and unchanged.

### 7.3 Manual checks after integration

1. Brother path: an existing state with `S.onboarded` and no profile opens on the same 6-day plan with the same Today screen; not answering the energy check-in changes nothing; `S.grandfathered` behaviour unchanged.
2. Profile: fill body, focus, time, energy in kg then switch to lb (height shows ft/in, weight converts); reload keeps everything.
3. Build my program as a free user with 5 days → "Make a 4-day version" → save → replace prompt on a second build → activation confirm; as Pro, save several plans; a generated plan opens and saves in the builder.
4. Today: Low drops a set and hides extras with the note; High in week 3+ offers the extra set; soreness 4 or 5 overrides; early slot shows the longer warm-up; late slot shows the tip; "Planned for" shows in the header.
5. Calendar file opens and adds weekly events on an iPhone (Safari and home-screen app) and on desktop.
6. Targets show for Pro with weight and height, hidden without them, locked row for free on Profile only.
7. `#/support` sends a ticket (dev console line), works signed out, offline keeps the draft; `/admin` signs in with a code, shows stats, waives Pro for a family email before it signs up, that email then gets Pro, revoke works, inbox resolve and Reply mailto work, audit lists every action; a non-admin sees "not an admin".
8. No em dashes on any new screen; light and dark both readable; nothing new appears during a set, timer, video or the pain flow; no ads on `#/support`, `#/program` or `/admin`.
