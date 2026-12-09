# Backend Rebuild Plan — `apps/backend` v2

**Status: PLANNING — nothing in this doc has been implemented yet.** This is
the design to review before any code is written. `apps/backend` was renamed
to `apps/backend-v1` and kept as a working reference/rollback copy; a new
backend will be built from scratch at `apps/backend`.

## 1. Context

`backend-v1` grew organically: a hand-rolled Google Sheets CRUD layer
(`services/googleSheets/*`) was later partially migrated to
`longcelot-sheet-db` (lsdb) table-by-table (see `TODO.md`, now historical),
leaving two storage layers side by side, plus a since-removed
Telegram-OTP auth path that briefly added a third (dead) Postgres schema.
The result works but isn't a design anyone would choose starting fresh.

This rebuild starts clean: **lsdb is the only storage layer, from the first
line of code**, and the auth design is decided up front instead of bolted on
in phases.

## 2. Goals

1. **Auth**: Google OAuth *and* email+password, both resolving to the same
   per-user account/spreadsheet.
2. **API surface**: match what `apps/frontend` already calls — no frontend
   changes required to adopt the new backend (see §7 for the exact audited
   contract, including a few frontend inconsistencies flagged separately).
3. **Storage**: Express + lsdb, tables designed clean from scratch (no
   legacy column baggage carried over just for compatibility with old
   sheets — there are no production users/sheets to preserve).
4. **Admin**: read-only aggregate stats and dashboard (total/active users)
   only. Admin's UI and API surface never lists, opens, or edits another
   user's budget data.

## 3. Non-goals / guardrails

- No per-tenant/organization sharing between users — single-owner data,
  same as before.
- No admin application-level read path into a specific user's budget data
  — no route, no lookup, no "view as user." (See §4.7 for the one caveat
  that's outside the app's control.)
- No reintroduction of Telegram-OTP login. Telegram *notifications*
  (connect account, send alerts) stay, unrelated to auth.
- No Postgres, no Knex, no second database of any kind.
- Not splitting the frontend into an admin app + user app (unchanged
  reasoning from `TODO.md` §2: admin only needs a read-only tab).

## 4. Architecture decisions

Each subsection is a recommendation with rationale. Items marked
**⚠ NEEDS YOUR SIGN-OFF** are genuine judgment calls, not just implementation
detail — please confirm or redirect before I start building.

### 4.1 Repo layout & workspace housekeeping

- New backend lives at `apps/backend` (matches every existing path
  reference: `render.yaml`'s `startCommand`, the CI matrix
  (`.github/workflows/ci-cd.yml`), `docs/CONTROLLER_ARCHITECTURE.md`). No
  infra config needs to change once the new backend lands in that path.
- `apps/backend-v1` stays as a filesystem reference but should be **removed
  from the pnpm workspace** (`pnpm-workspace.yaml`) so it's not built,
  linted, or type-checked by `turbo run *` anymore, and so its
  `package.json` name (`@budget-managing/backend`) doesn't collide with the
  new one. Concretely: add `"!apps/backend-v1"` to the `packages:` list.
- **⚠ NEEDS YOUR SIGN-OFF**: how long does `backend-v1` stick around —
  delete it once the rebuild is verified working, or keep it indefinitely
  as an archive? I'd default to deleting it after a verified cutover, but
  it's your call.

### 4.2 Storage: lsdb only

No `services/googleSheets/*` hand-rolled layer, no
`schema-migration.ts`/`schema-versions.ts` bookkeeping — lsdb's own
`onSchemaMismatch: 'auto-sync'` and `lsdb sync` replace that entirely from
day one. Every table, including the account registry, is an lsdb
`defineTable()` schema.

### 4.3 Sheet provisioning: adopt `createUserSheet()` (reversing the old trade-off)

`backend-v1` deliberately avoided lsdb's own `createUserSheet()` and kept
hand-rolled Drive-search-by-filename provisioning, to avoid lsdb's
built-in registry going unused (see `TODO.md` §1.5). Starting fresh, that
tradeoff flips:

- `adapter.createUserSheet(userId, 'user', email, { actorTokens })` creates
  the sheet in **the user's own Drive** (using their OAuth tokens captured
  at signup) and writes a row into our own `admin.users` schema
  (`user_id`, `role`, `email`, `actor_sheet_id`, plus our extra columns —
  see §5).
- This is strictly less custom code than hand-rolling Drive search, gives
  us `lsdb sync --all-users` / `lsdb status` / `lsdb doctor` for free, and
  is the officially documented pattern (`skills/auth-router/SKILL.md`,
  `skills/drive/SKILL.md`).
- **Known trade-off, inherited from lsdb itself, not from our old code**:
  `createUserSheet` unconditionally shares the new sheet with
  `SUPER_ADMIN_EMAIL` as an editor. This means the admin Google account has
  standing Drive access to every user's spreadsheet, same as `backend-v1`
  ended up with via a different mechanism (`ensureAdminSheetAccess.ts`).
  It is not avoidable while using lsdb's registration flow, and is the same
  situation `backend-v1` already accepted — see §4.7 for how this
  interacts with "admin doesn't manage user data."
- Google-signup users: pass `actorTokens` from the OAuth callback tokens.
  Email/password-signup users have no Google tokens at registration time —
  their sheet is created via the admin's own credentials (lsdb's fallback
  path when `actorTokens` is absent), landing in the **admin's** Drive
  instead of their own until/unless they later link Google. This asymmetry
  is inherent to supporting both auth methods and is called out again in
  §6.

### 4.4 Auth: Google OAuth + email/password, one shared registry

**⚠ NEEDS YOUR SIGN-OFF on the core model below** — this is the biggest
design decision in this doc.

One `admin.users` table is the single account registry for both auth
methods, keyed by `email`:

| Column | Set by |
|---|---|
| `user_id` | Either method, at first registration |
| `email` | Either method |
| `role` | Computed from `ADMIN_EMAILS` allowlist at login, same as `backend-v1` (`utils/adminRole.ts`) |
| `actor_sheet_id` | Set by `createUserSheet` at first registration |
| `password_hash` | Set only if the user registered/set a password (nullable) |
| `google_sub` | Set only if the user has signed in with Google at least once (nullable) |
| `name` | Either method |
| `created_at` / `last_login_at` | System-managed |

**Account linking rule**: identity is the **email address**, not the
method. If someone registers with email+password and later clicks
"Continue with Google" using the same email, it's the same account (same
`actor_sheet_id`) — we just backfill `google_sub` onto the existing row
rather than creating a second one. Same in reverse: a Google-only user who
later sets a password via a "add a password" settings option gets
`password_hash` backfilled onto their existing row. This matches the old
signup UX intent (`signup-card.tsx`'s pre-OTP-removal flow tried to do
something similar, informally) but makes it an explicit, enforced rule
instead of best-effort glue code.

**Why one registry table instead of lsdb's separate `createAuthRouter`
convenience wrapper**: `createAuthRouter` (see
`skills/auth-router/SKILL.md`) is built for a single login method per
router. Running two auth methods against one identity requires our own
`onUser`-equivalent logic anyway (to do the email-based linking above), so
we get more control wiring both flows by hand against the shared
`admin.users` table, while still reusing lsdb's underlying primitives:
`createLoginOAuthManager` (Google) and `hashPassword`/`comparePassword`/
`validatePasswordStrength` (password) — see `skills/auth/SKILL.md`.

Password requirements: lsdb's `validatePasswordStrength()` (min length +
upper/lower/number, bcrypt 10 rounds via `hashPassword()`) — no need to
hand-roll this again.

### 4.5 JWT & refresh tokens

`backend-v1`'s `/api/v1/auth/refresh` was a stub that never actually issued
a new token (`controllers/auth/refreshToken.ts` just echoed
`{ success: true, message: '...' }` with no `token` field) even though
`apps/frontend/lib/http-client.ts` has a real 401-retry interceptor
expecting one. This gets a real implementation this time:

- Access JWT: short-lived (e.g. 1h), HS256, payload `{ email, name,
  spreadsheetId, role, iat }` — no `googleCredentials` embedded in the
  token this time (see below).
- Refresh JWT: long-lived (e.g. 30d), separate secret, minimal payload
  (`{ email, iat }`), used only to mint a new access token at
  `POST /api/v1/auth/refresh`.
- **Change from `backend-v1`**: the old JWT embedded the user's raw Google
  OAuth `credentials` object (access+refresh token) directly in the app
  JWT payload — every authenticated request round-tripped the user's
  Google refresh token to the browser and back. New design stores Google
  tokens server-side only (lsdb's own `tokenStore` — see
  `skills/drive/SKILL.md` — or a small Redis-backed store, reusing the
  pattern `backend-v1` already has for the admin's own tokens in
  `services/redisClient.ts`). The app JWT never carries Google credentials.
  **⚠ NEEDS YOUR SIGN-OFF**: this is a real security improvement but is a
  behavior change from `backend-v1` — flagging in case there's a reason
  the old design put credentials in the JWT that I'm not aware of (I
  couldn't find one in the code or `TODO.md`).

### 4.6 Table design conventions

- Every table gets lsdb's automatic `_id` (nanoid) as the real primary key
  — no more hand-maintained `id: string().required().unique()` duplicating
  what lsdb already generates (that was `backend-v1`'s compromise to avoid
  changing the API response shape; starting fresh, there's no shape to
  preserve).
- **API responses still expose `id`, not `_id`** — the controller/service
  layer maps `{ _id, ...rest } → { id: _id, ...rest }` on the way out.
  Frontend code (`Category.id`, `Transaction.id`, etc.) needs zero changes.
- `timestamps: true` on every table (lsdb's `_created_at`/`_updated_at`)
  instead of hand-maintained `created_at`/`updated_at` string columns —
  again mapped to the old field names (`created_at`/`updated_at`) in API
  responses for frontend compatibility.
- `softDelete: true` on user-facing entities where "undo" or audit history
  is plausible (transactions, budgets, goals) — **⚠ NEEDS YOUR SIGN-OFF**:
  soft-deleted rows stay in the sheet forever (no purge job in lsdb), which
  means sheets grow monotonically for users who delete/recreate data often.
  Given lsdb's "hundreds to low-thousands of rows" comfort zone, this seems
  fine for a personal budget app, but it's a real trade-off worth a
  deliberate yes/no rather than a default.
- FK references use `ref('table._id')` (lsdb's own PK), not the old
  `ref('categories.id')` pattern.

### 4.7 Admin boundary — what "doesn't manage user data" means precisely

- Admin's own actor sheet legitimately contains the **account registry**
  (`admin.users` — email, role, password hash, sheet id) because that's
  required for auth to work at all, plus a stats view for the dashboard.
  This is account/auth metadata, not budget data.
- No admin API route ever constructs an lsdb context with `targetSheetId`
  pointed at a user's spreadsheet, and no admin API response ever includes
  `password_hash`, `actor_sheet_id`, or any other registry field beyond
  aggregate counts. This is the same enforced-by-code-review boundary
  `backend-v1` already had (`TODO.md` §3, Phase 3 point 3) — carried
  forward unchanged.
- **The one thing outside the app's control** (inherited from §4.3, not new
  to this rebuild): `SUPER_ADMIN_EMAIL`'s Google account has standing Drive
  editor access to every user's spreadsheet, because `createUserSheet`
  does that unconditionally. This is a Google Drive permission, not
  something our API/UI exposes — same caveat `backend-v1` already
  documented and accepted.

## 5. Data model / schema catalog

All `user`-actor tables below live one per user spreadsheet. `admin`-actor
tables live in the one central admin spreadsheet.

| Table | Actor | Columns (beyond `_id`/timestamps) | Notes |
|---|---|---|---|
| `users` | admin | `user_id`, `role` (`admin`\|`user`), `email` (unique), `password_hash?`, `google_sub?`, `name`, `actor_sheet_id`, `last_login_at?`, `chat_id?`, `chat_linked_at?`, `link_nonce?` | The account registry + auth lookup table. `timestamps: true` gives `_created_at`. The three Telegram columns (2026-12, `Backend-telegram-secure-linking`) are the only trusted record of which chat belongs to which account: written only by the bot after a signed, single-use link. A `chat_id` without `chat_linked_at` predates signed links and is ignored. |
| `categories` | user | `name`, `emoji`, `color` | Same shape as `backend-v1`, minus the hand-rolled `id`/`created_at`/`updated_at`. |
| `transactions` | user | `name`, `amount`, `category_id` (`ref('categories._id')`), `category_name`, `date`, `time?`, `notes?`, `receipt_url?`, `source` (`enum: manual/telegram/recurring/import/savings/debt`, default manual), `source_id?` | No more `user_id` column — redundant, `actorSheetId` already scopes the whole table. `source`/`source_id` added 2026-12 (`Backend-telegram-quick-add`); every create goes through `services/transactions/createTransactionRecord.ts`. Telegram rows use `source_id = <chat_id>:<message_id>`. |
| `budgets` | user | `year`, `month`, `income` | |
| `budget_items` | user | `budget_id` (`ref('budgets._id')`), `category_id`, `category_name`, `amount`, `spent` | `category_id` intentionally left without `ref()`, same documented reason as `backend-v1` (skip an extra API call; frontend already sends a valid id). |
| `budget_incomes` | user | `year`, `month`, `amount`, `source?`, `status` (`enum: pending/received/cancelled`, default received), `expected_date?` | `status`/`expected_date` added 2026-12 (`Backend-income-status`). Rows without a status read as `received`. `GET /incomes/sum` returns `{ total, received, pending }` with `total` = received. |
| `goals` | user | `name`, `limit_amount`, `period` (`enum: daily/weekly/monthly/yearly`), `notify_telegram` (bool, default false), `last_notified_at?`, `last_alert_level?` (number: 80 or 100) | `last_alert_level` added 2026-12 (`Backend-goal-alerts`). After every transaction create (web and bot, via `createTransactionRecord`), `services/goals/checkGoalAlerts.ts` runs in the background and sends a Telegram alert when spend in the goal's current period (UTC; weeks start Monday; same math as the goals page, `services/goals/period.ts`) reaches 80% or 100% of `limit_amount`. Needs `notify_telegram`, `settings.telegram_notifications` and a chat linked in `admin.users`. At most one alert per level per period: a level counts as sent only while `last_notified_at` is inside the current period. Changing `limit_amount` or `period` clears `last_alert_level`. Never fails or delays the create. |
| `telegram_connections` | user | `chat_id`, `telegram_username`, `status` (`enum: connected/pending/disconnected`), `connected_at` | **New table** — replaces `backend-v1`'s in-memory `TelegramConnectionStore` (its own comment already flagged it as dev-only and meant to be replaced with real storage). |
| `telegram_messages` | user | `chat_id`, `payload` (json), `status` (`enum: pending/sent/failed`), `error?`, `telegram_message_id?`, `sent_at?` | |
| `settings` | user | `currency`, `language`, `dark_mode` (bool), `telegram_notifications` (bool), `onboarding_complete` (bool, default false) | **New** — `backend-v1` left this as a pure placeholder that never touched Sheets at all, even though the frontend settings page really does call `GET`/`PUT /api/v1/settings`. Implementing it for real this time. |
| `spending_plans` | user | `period` (`enum: day/week/month`), `start_date` (`YYYY-MM-DD` string, normalised to the day / Monday / 1st of month), `amount`, `note?` | **New 2026-12** (`Backend-spending-plans`): Planner calendar. One row per (period, start_date); POST upserts. |
| `savings_goals` | user | `name` (unique per user, case-insensitive), `emoji?`, `target_amount`, `target_date?` (`YYYY-MM-DD` string), `status` (`enum: active/achieved/archived`, default active) | **New 2026-12** (`Backend-savings`, plan `Tasks/_plans/Cross-savings-debt.md`). `softDelete: true`. Balance is never stored: Σ deposits − Σ withdrawals of its `savings_entries`. `achieved`/`active` is derived from balance vs target and written back on every change; only `archived` is the user's choice. |
| `savings_entries` | user | `goal_id` (`ref('savings_goals._id')`), `type` (`enum: deposit/withdrawal`), `amount` (> 0, cents), `date` (`YYYY-MM-DD` string), `note?`, `transaction_id?` | **New 2026-12** (`Backend-savings`). `softDelete: true`. `transaction_id` is the expense created by "count as spending" (`transactions.source = savings`, `source_id` = entry id); it is only touched while that link still holds. |
| `debts` | user | `name` (unique per user, case-insensitive), `kind` (`enum: loan/credit_card/personal/other`, default other), `original_amount`, `opening_balance`, `apr?` (annual %, 0–1000), `min_payment?`, `due_day?` (1–31), `status` (`enum: active/paid_off/archived`, default active) | **New 2026-12** (`Backend-debts`, plan `Tasks/_plans/Cross-savings-debt.md`). `softDelete: true`. Balance is never stored: `opening_balance` − Σ its `debt_payments`. v1 accrues no interest; `apr` only feeds the payoff estimate. Setting the balance from a statement rewrites `opening_balance` (= balance + Σ payments). `paid_off`/`active` is derived from the balance and written back on every change; only `archived` is the user's choice. |
| `debt_payments` | user | `debt_id` (`ref('debts._id')`), `amount` (> 0, cents), `date` (`YYYY-MM-DD` string), `note?` (≤ 500), `transaction_id?` | **New 2026-12** (`Backend-debts`). `softDelete: true`. `transaction_id` is the expense created by "count as spending" (`transactions.source = debt`, `source_id` = payment id); it is only touched while that link still holds. |
| `recurring_transactions` | user | `name` (1–100), `amount` (> 0, cents), `category_id` (`ref('categories._id')`), `category_name`, `frequency` (`enum: weekly/monthly/yearly`), `start_date` (`YYYY-MM-DD`), `end_date?`, `active` (boolean, default true; empty reads as true), `last_generated_date?`, `notes?` (≤ 500) | **New 2026-12** (`Backend-recurring`, plan `Tasks/_plans/Cross-recurring-import-trends.md` §1). `softDelete: true`. Rules only; the generated rows are ordinary `transactions` with `source = recurring`, `source_id = <rule _id>:<YYYY-MM-DD>`. `category_name` is a display copy taken when the rule is saved; generated rows take the category's current name. Not in the warm-cache prefetch (lsdb 0.1.48 missing-tab issue). |
| `user_stats` | admin | *(dropped — folded into `admin.users`)* | `last_login_at` already lives on `users`; a separate stats table added nothing `users` doesn't already have. Aggregate stats are computed by querying `admin.users` directly. |

## 6. Auth flow specs

### Google OAuth (login or signup — same flow, same as before)

1. `GET /api/v1/auth/google` → redirect to Google consent screen
   (`createLoginOAuthManager`, scopes include `openid email profile` +
   Sheets/Drive).
2. `GET /api/v1/auth/callback?code=...` → exchange code, `verifyToken()`,
   require `email_verified === true`.
3. Look up `admin.users` by email.
   - **Found, `google_sub` empty** (originally registered via password) →
     backfill `google_sub` onto the existing row (account linking, §4.4).
     Their spreadsheet stays wherever it already was.
   - **Found, `google_sub` set** → normal login.
   - **Not found** → new account: `createUserSheet(userId, 'user', email,
     { actorTokens: tokens })`, sheet lands in the user's own Drive.
4. Issue access + refresh JWT (§4.5), redirect to
   `${FRONTEND_URL}/auth/callback?token=...` — **unchanged from
   `backend-v1`**, since `apps/frontend/app/(auth)/callback/page.tsx`
   already expects exactly this redirect shape and reads `?token=` from
   the URL. (Its `code`-only fallback branch, which POSTs to
   `AUTH.CALLBACK`, is dead code today — Google never redirects straight
   to the frontend — so it's not part of the contract either way.)

### Email + password — register

1. `POST /api/v1/auth/register` `{ email, password, name }` →
   `validatePasswordStrength()`, `hashPassword()`.
2. Look up `admin.users` by email.
   - **Found, `password_hash` empty** (originally Google-only) → backfill
     `password_hash` onto the existing row ("add a password" case).
   - **Found, `password_hash` set** → 409 conflict, account exists.
   - **Not found** → new account: `createUserSheet(userId, 'user', email)`
     with **no** `actorTokens` (none available yet) — sheet lands in the
     **admin's** Drive for now (§4.3's asymmetry). Store `password_hash`.
3. Issue access + refresh JWT, respond directly with the token pair (no
   redirect needed — this is a same-origin API call, not an OAuth hop).

### Email + password — login

1. `POST /api/v1/auth/login` `{ email, password }` → look up by email,
   `comparePassword()`. 401 on any mismatch (don't leak which part was
   wrong).
2. Issue access + refresh JWT, same response shape as register.

### Refresh

`POST /api/v1/auth/refresh` `{ refreshToken }` → verify the refresh JWT,
re-issue a new access JWT. Matches `apps/frontend/lib/http-client.ts`'s
existing interceptor contract exactly (`{ refreshToken }` in, `{ token }`
out) — this was previously broken (§4.5), now real.

## 7. REST API surface (audited against the live frontend)

Method marked **(dead)** means `api-config.ts` defines the endpoint but no
frontend code path actually calls it today — building it is optional/
lower-priority, not required for frontend parity. Everything else is a
confirmed live call site (grep-audited across `apps/frontend`, not assumed
from `api-config.ts` alone).

| Endpoint | Frontend call site |
|---|---|
| `GET /api/v1/auth/google` | `auth-service.ts` |
| `GET /api/v1/auth/callback` | Browser redirect target (not fetched by JS) |
| `POST /api/v1/auth/callback` | **(dead)** — `auth-service.ts`'s fallback path, never reached |
| `GET /api/v1/auth/profile` | `auth-service.ts`, `settings/page.tsx` (direct fetch) |
| `POST /api/v1/auth/logout` | `auth-service.ts` |
| `POST /api/v1/auth/refresh` | `http-client.ts` interceptor |
| `POST /api/v1/auth/register` | **New** (§6) |
| `POST /api/v1/auth/login` | **New** (§6) |
| `GET/POST /api/v1/categories`, `PUT/DELETE /api/v1/categories/:id` | `categories-service.ts` |
| `POST /api/v1/categories/migrate-emojis` | `categories-service.ts` — **legacy one-off backfill utility; skip unless you want it carried forward** |
| `GET/POST /api/v1/budgets`, `PUT/DELETE /api/v1/budgets/:id` | `budgets-service.ts` |
| `GET/POST /api/v1/budgets/items`, `PUT/DELETE /api/v1/budgets/items/:id` | `budgets-service.ts` |
| `GET/POST /api/v1/budgets/incomes`, `PUT/DELETE /api/v1/budgets/incomes/:id`, `GET /api/v1/budgets/incomes/sum` | `budgets-service.ts` |
| `POST /api/v1/budgets/copy` | **New 2026-12** (`Backend-budget-copy`; frontend wiring in `Frontend-budget-copy`). Body `{ from: {year, month}, to: {year, month}, includeIncomes?: boolean = true }`. Creates the target month's budget (or reuses an empty one), copies the source month's `budget_items` with `spent = 0`, and with `includeIncomes` copies the non-cancelled incomes as `pending` with `expected_date` moved to the same day of the target month (clamped to its last day; left empty when the source had none). Incomes are skipped (`incomes_skipped: true`) when the target month already has non-cancelled incomes. Incomes are written before items, so a retry after a part-way failure reuses the empty budget, copies the items, and returns `incomes: []` with `incomes_skipped: true`. Copied amounts are clamped to ≥ 0. Returns 201 `{ budget, items, incomes, incomes_skipped }`; 404 when the source month has no items, 409 when the target already has items or another copy for the same sheet is running (in-process lock), 400 for invalid months, `from = to` or more than 100 items/incomes. Writes use lsdb `createMany` (one append per table). |
| `GET/POST /api/v1/transactions`, `PUT/DELETE /api/v1/transactions/:id`, `GET /api/v1/transactions/summary` | Defined in `api-config.ts`; **no live frontend call site found** — `TransactionTable.tsx` is presentational, takes data via props. Build the API (parity with `backend-v1`'s controllers) since it's clearly intended, but note the frontend page itself isn't wired to fetch yet — that's a frontend follow-up, not blocked on this backend. `PUT`/`DELETE /transactions/:id` on a row with `source = savings` → 409 `This expense is linked to a savings entry; change it from Savings.` (2026-12, `Backend-savings`): the savings entry owns it. |
| `POST /api/v1/transactions/import` | **New 2026-12** (`Backend-transactions-import`; frontend in `Frontend-csv-import`, which parses the CSV in the browser). Body `{ rows: [{ date: 'YYYY-MM-DD', name, amount, category_id, notes? }] }`, 1–500 rows (more → 400 before any row is checked). Row rules: real calendar date from 1970-01-01 to a year ahead; name trimmed, 1–200 chars; amount a JSON number > 0 and ≤ 1e9, rounded to cents (must stay ≥ 0.01); expenses only (the client drops credits); notes ≤ 1000 chars; a client `category_name` is ignored. Any invalid row → 400 `{ message: 'Validation error', errors: [{ index, field, message }] }` (`index` = position in `rows`, null for body-level errors) and nothing is written; once every row is valid, any `category_id` that isn't one of the user's categories → the same 400 shape (so category errors show up in a second round). Stored with `source = import`, `source_id = sha256(date\|amount-in-cents\|name)` (name NFC, lowercased, trimmed, inner whitespace collapsed; computed server-side only), `category_name` from the user's category, `date` = noon UTC of the day. Rows whose `source_id` already exists among the sheet's import rows (including ones the user deleted since: re-importing doesn't bring them back) or repeats an earlier row of the same request are skipped. → 200 (also when everything was skipped) `{ imported, skipped_duplicates: [{ index, reason: 'already_imported'\|'deleted'\|'duplicate_in_request' }], transactions }` (`transactions`: the new rows in request order, transaction response shape). Written with lsdb `createMany` (one Sheets append per chunk) in chunks of 50; a chunk failure → 500 `{ data: { imported, not_written } }` with the earlier chunks kept (`imported` is a lower bound: an append that landed and then timed out isn't counted), so a retry of the same body imports only the rest; a failed sheet read → 500 `Failed to import transactions`, nothing written. A second import for the same sheet while one runs → 409 `An import is already in progress` (in-process guard: assumes a single backend instance). More than 10 successful imports per user per minute → 429 (400/409/500 responses don't count), on top of the app-wide per-IP limiter and the 10 MB JSON limit. Goal alerts are checked once per import, with the latest imported date capped at now. |
| `GET/POST /api/v1/goals`, `PUT/DELETE /api/v1/goals/:id` | Same situation as transactions — `EditGoalDialog.tsx` is presentational, no live fetch found. Build for parity; frontend wiring is a separate follow-up. Goal responses also carry `last_alert_level` (80, 100 or null; 2026-12, Telegram goal alerts, see §5 `goals`). |
| `GET/PUT /api/v1/settings` | `settings/page.tsx` (direct fetch) — **live**, and this time backed by a real table (§5), not a placeholder |
| `GET /api/v1/telegram/status` | `TelegramConnectionCard.tsx`, `SendToTelegramButton.tsx`. Returns `{ is_connected, chat_id?, telegram_username?, connected_at?, bot_username? }`; `bot_username` (2026-12) lets the app open the bot chat without requesting a connect link. |
| `POST /api/v1/telegram/disconnect` | `TelegramConnectionCard.tsx` |
| `POST /api/v1/telegram/send` | `SendToTelegramButton.tsx` |
| `POST /api/v1/telegram/webhook` | Telegram's servers, not the frontend. Requires `X-Telegram-Bot-Api-Secret-Token` = `TELEGRAM_WEBHOOK_SECRET` (rejects every update in production when unset). Handles quick-add messages and their Undo / Change category buttons. |
| `GET /api/v1/telegram/link` | **New 2026-12** (`Backend-telegram-secure-linking`): returns a signed, 15-minute `https://t.me/<bot>?start=c_<token>` connect link for the signed-in user. It replaces the forgeable `connect_<email>` deep link and `POST /telegram/connect` (both removed). `POST /telegram/configure` is admin-only and uses only the server's bot token. `POST /telegram/send` only sends to the caller's own linked chat. The `debug-*`, `test-*` and `fix-connection` routes were removed. Each link works once (a nonce stored on `users.link_nonce`; asking for a new link cancels the old one). One chat belongs to one account, and linking a new chat tells the old one. `POST /telegram/webhook` rejects updates without `TELEGRAM_WEBHOOK_SECRET` in the `X-Telegram-Bot-Api-Secret-Token` header (all of them in production when the secret is unset), and the bot answers in private chats only. The per-user `telegram_connections` tab is display data, never trusted for access. |
| `GET /api/v1/sheets/connect`, `/sync`, `/disconnect` | Defined in `api-config.ts`; **no live frontend call site found**. Confirm before building — may be entirely vestigial. |
| `GET /api/v1/plans?from&to`, `POST /api/v1/plans` (upsert), `DELETE /api/v1/plans/:id` | **New 2026-12**: Planner page + Dashboard plan-vs-actual chart (`Frontend-planner-month`, `Frontend-dashboard-plan-chart`) |
| `GET/POST /api/v1/savings`, `GET/PUT/DELETE /api/v1/savings/:id`, `GET/POST /api/v1/savings/:id/entries`, `PUT/DELETE /api/v1/savings/:id/entries/:entryId` | **New 2026-12** (`Backend-savings`; frontend in `Frontend-savings`). Money is a JSON number > 0 and ≤ 1e9, rounded to cents (must still be ≥ 0.01); days are `YYYY-MM-DD`. **Goal** response: `{ id, name, emoji, target_amount, target_date, status, balance, total_deposited, total_withdrawn, remaining, progress, months_left, monthly_needed, entry_count, created_at, updated_at }` — `progress` is balance/target in % (one decimal, may pass 100); `months_left`/`monthly_needed` ("save $X/month", rounded up to the cent; calendar months, a part month counts as one; `months_left: 0` and the whole remainder once the date has passed) are null without a target date, once achieved, or when archived. **Entry** response: `{ id, goal_id, type, amount, date, note, transaction_id, created_at, updated_at }`. `GET /savings?status=active\|achieved\|archived` lists goals. `POST /savings` `{ name, emoji?, target_amount, target_date? }` → 201 goal; 409 on a duplicate name. `GET /savings/:id` → goal + `entries` (newest first). `PUT /savings/:id` `{ name?, emoji?\|null, target_amount?, target_date?\|null, status?: 'active'\|'archived' }` (`active` un-archives; `achieved` can't be set) → goal. `DELETE /savings/:id` deletes the goal, its entries and their linked expenses → `{ deleted_entries, deleted_transactions }`. `GET /savings/:id/entries` → entries. `POST /savings/:id/entries` `{ type: 'deposit'\|'withdrawal', amount, date, note?, count_as_spending?: boolean = false }` → 201 `{ entry, goal, transaction }`; `count_as_spending` (deposits only) also creates an expense named `Savings: <goal>` in the user's `Savings` category (created on first use), dated noon UTC of `date`, and returns it as `transaction` (else null); 409 when the withdrawal exceeds the balance or the goal is archived. `PUT /savings/:id/entries/:entryId` `{ amount?, date?, note?\|null }` (type can't change) → `{ entry, goal }`, and updates the linked expense too. `DELETE /savings/:id/entries/:entryId` → `{ goal, deleted_transaction }`, deletes the linked expense. Edits and deletes that would leave the balance below 0 → 409 (deleting a deposit a withdrawal depends on). Caps: at most 100 goals per user (archived count) and 2000 entries per goal → 409 on create. If the linked expense can't be created or linked, the entry and any expense already appended for it (found by `source_id`) are removed and the call is a 500. The goal status write-back after an entry change is best effort (logged; responses and later reads re-derive it), so a retry never duplicates an entry. Renaming a pot keeps the names of expenses already created (`Savings: <old name>`); the name in new expenses is cut to 100 characters. Linked expenses can't be edited or deleted through `/transactions` (409, see below). 404 for unknown goals, for entries of another goal, and for every id from another user's sheet. 400 `{ message: 'Validation error', errors }` on bad input. |
| `GET/POST /api/v1/debts`, `GET/PUT/DELETE /api/v1/debts/:id`, `GET/POST /api/v1/debts/:id/payments`, `PUT/DELETE /api/v1/debts/:id/payments/:paymentId` | **New 2026-12** (`Backend-debts`; frontend in `Frontend-debts`). Same money/day rules as savings (shared in `src/utils/money.ts`). **Debt** response: `{ id, name, kind, original_amount, opening_balance, apr, min_payment, due_day, status, balance, paid, progress, payment_count, payoff, payoff_unreachable, created_at, updated_at }` — `balance` = `opening_balance` − `paid` (Σ payments); `progress` is the share of `original_amount` paid down in % (one decimal, 0–100; a balance above the original reads 0). `payoff` is `{ months, payoff_month: 'YYYY-MM', total_interest }` at `min_payment`: simple monthly amortisation (each month the balance grows by `apr`/12 %, then the payment comes off; no APR means no interest), counting this month as month 0, the last payment possibly smaller. `payoff` is null without a `min_payment`, at a 0 balance, or unless the debt is `active`; it is also null with `payoff_unreachable: true` when the minimum payment doesn't cover the first month's interest or would take more than 1200 months (100 years). **Payment** response: `{ id, debt_id, amount, date, note, transaction_id, created_at, updated_at }`. `GET /debts?status=active\|paid_off\|archived` lists debts. `POST /debts` `{ name, kind?: 'loan'\|'credit_card'\|'personal'\|'other' = 'other', original_amount, balance? (≥ 0, defaults to original_amount), apr?, min_payment?, due_day? }` → 201 debt (a 0 balance starts `paid_off`); 409 on a duplicate name. `GET /debts/:id` → debt + `payments` (newest first). `PUT /debts/:id` `{ name?, kind?, original_amount?, balance?, apr?\|null, min_payment?\|null, due_day?\|null, status?: 'active'\|'archived' }` → debt: `balance` is what is owed now (e.g. from a statement) and is stored as `opening_balance = balance + Σ payments`, so payments are kept; `active` un-archives; `paid_off` can't be set. `DELETE /debts/:id` deletes the debt, its payments and their linked expenses → `{ deleted_payments, deleted_transactions }`. `GET /debts/:id/payments` → payments. `POST /debts/:id/payments` `{ amount, date, note?, count_as_spending?: boolean = true }` → 201 `{ payment, debt, transaction }`; `count_as_spending` (on by default) also creates an expense named `Debt: <debt>` in the user's `Debt payments` category (created on first use), dated noon UTC of `date`, and returns it as `transaction` (else null). `PUT /debts/:id/payments/:paymentId` `{ amount?, date?, note?\|null }` → `{ payment, debt }`, and updates the linked expense too (expense first, so a failure leaves both unchanged). `DELETE /debts/:id/payments/:paymentId` → `{ debt, deleted_transaction }`, deletes the linked expense (a paid-off debt becomes active again). 409: a payment larger than the balance (so a paid-off debt takes none), a payment on an archived debt, a payment edit that would take the balance below 0, a `PUT` `balance` that plus the payments made would pass 1e9, a duplicate name, and the caps (100 debts per user, archived and paid-off count; 2000 payments per debt). If the linked expense can't be created or linked, the payment and any expense already appended for it (found by `source_id`) are removed and the call is a 500. The status write-back after a payment change is best effort (logged; responses and later reads re-derive it), so a retry never duplicates a payment. Renaming a debt keeps the names of expenses already created; the name in new expenses is cut to 100 characters. `PUT`/`DELETE /transactions/:id` on a row with `source = debt` → 409 `This expense is linked to a debt payment; change it from Debts.` 404 for unknown debts, for payments of another debt, and for every id from another user's sheet. 400 `{ message: 'Validation error', errors }` on bad input. |
| `GET/POST /api/v1/recurring`, `GET/PUT/DELETE /api/v1/recurring/:id`, `POST /api/v1/recurring/run` | **New 2026-12** (`Backend-recurring`; frontend in `Frontend-recurring`, which calls `run` once per session from the protected layout; no cron). **Rule** response: `{ id, name, amount, category_id, category_name, frequency, start_date, end_date, active, last_generated_date, notes, next_date, created_at, updated_at }`; `next_date` is the next occurrence still to generate (after `last_generated_date`, or `start_date` itself), null when paused or past `end_date`, and can be in the past until `run` is called. **Schedule** (`controllers/recurring/schedule.ts`, every occurrence computed from `start_date`, so no drift): weekly = +7 days; monthly keeps the start's day of month, or the month's last day when shorter (Jan 31 → Feb 28/29 → Mar 31); yearly keeps month and day, Feb 29 → Feb 28 in non-leap years. `GET /recurring` → rules by name. `POST /recurring` `{ name, amount, category_id, frequency: 'weekly'\|'monthly'\|'yearly', start_date, end_date?, active?: boolean = true, notes? }` → 201 rule. Money/day rules from `src/utils/money.ts`; `start_date` must be within 366 days of today (UTC), which bounds how much one new rule backfills; `end_date` ≥ `start_date` (inclusive). `category_id` must be one of the user's categories (else 400 `Invalid category ID or category does not belong to user`); `category_name` is filled server-side (a client one is ignored). `PUT /recurring/:id` `{ name?, amount?, category_id?, frequency?, start_date?, end_date?\|null, active?, notes?\|null }` → rule; edits apply to occurrences not generated yet (rows already created keep their name, amount and category); the schedule always continues after `last_generated_date`, so changing `frequency`/`start_date` never backfills before it; the merged `end_date` must still be ≥ `start_date` (400). `active: false` pauses; resuming a paused rule skips every occurrence not generated yet before today (usually just the paused period, since the app runs on open): `last_generated_date` moves up to yesterday UTC, so today's occurrence is still made. Runs, `PUT`s and `DELETE`s of the same sheet's rules exclude one another (in-process lock): while one is going the others → 409 `Recurring rules are busy (a run or an edit is in progress); try again in a moment.`, so a run's final write can't undo a resume made meanwhile. `DELETE /recurring/:id` soft-deletes the rule → `{ id }`; transactions it generated stay. 409 past 200 rules per user (paused/ended count). 404 for unknown ids and every id from another user's sheet. **`POST /recurring/run`** → 200 `{ created, skipped_existing, rules_processed, rules_skipped: [{ id, reason: 'missing_category'\|'invalid_rule' }], has_more, transactions }`: for each active rule (oldest first), every occurrence from the one after `last_generated_date` (or `start_date`) up to today (UTC, inclusive) and not past `end_date` becomes an expense with `source = recurring`, `source_id = <ruleId>:<YYYY-MM-DD>`, `date` = noon UTC of the day, the rule's name/amount/notes and the category's current name. An occurrence whose `source_id` already exists (deleted rows included, so a deleted occurrence isn't recreated) is skipped and counted in `skipped_existing`; then `last_generated_date` advances, one lsdb update (a tab read plus a row write) per rule that had something due (best effort: the first failed update is logged and the rest are left; the next run skips the same occurrences by `source_id`). At most 366 occurrences per rule and 500 per call are looked at; `has_more: true` means another call has more to do (the frontend may call again). Rules whose category was deleted, or whose stored cells don't parse, are left untouched and listed in `rules_skipped`; `rules_processed` counts the other active rules. Written with `createTransactionRecords` (lsdb `createMany`, chunks of 50); a chunk failure → 500 `{ data: { created, not_written } }` with each rule's `last_generated_date` at its last fully written occurrence, so a retry neither skips nor duplicates (`created` is a lower bound). A failed read → 500 `Failed to run recurring transactions`, nothing written. A run while another run or a rule edit for the same sheet is going → the same 409 `Recurring rules are busy …` (in-process lock: single backend instance); more than 10 successful runs per user per minute → 429. Goal alerts are checked once per run with the latest generated date capped at now, so a backfill of periods already over doesn't alert. "Today" is UTC: a user east of UTC may get today's occurrence a few hours late, and one west of UTC may get the next day's a few hours early. Generated notes are cut to 500 characters. |
| `GET /api/v1/admin/stats?activeWindowDays=` | `admin-service.ts` |

**Frontend issues found during this audit, not backend problems** (flagging
for awareness, not fixing here — out of scope for a backend rebuild plan):
- `settings/page.tsx` reads the JWT from `localStorage.getItem('token')`,
  but `auth-service.ts`/`http-client.ts` store it under `'auth_token'`.
  Today, every `fetch()` call in `settings/page.tsx` sends
  `Authorization: Bearer null`. This predates this plan and isn't
  something a backend rewrite can fix.
- `settings/page.tsx`'s onboarding modal collects a username/password and
  PUTs it into `/api/v1/settings` (`onboarding_password` field) — a
  leftover from the removed OTP registration flow. With real
  `/api/v1/auth/register` now existing (§6), this onboarding-modal-as-signup
  pattern is redundant and probably worth removing on the frontend side —
  flagging, not doing it here.

## 8. Proposed `apps/backend` structure

Keeps the modular controller pattern from `docs/CONTROLLER_ARCHITECTURE.md`
(update that doc once implemented — it's still accurate practice, just
needs its "Current Implementation" status table replaced).

```
apps/backend/
├── lsdb.config.ts
├── schemas -> src/services/sheetDb/schemas   (symlink, same reason as backend-v1: lsdb CLI vs tsconfig rootDir)
├── src/
│   ├── index.ts
│   ├── middleware/        (auth.ts, errorHandler.ts, security.ts, notFoundHandler.ts)
│   ├── routes/            (auth.ts, categories.ts, transactions.ts, budgets.ts, goals.ts, settings.ts, telegram.ts, admin.ts)
│   ├── controllers/
│   │   ├── auth/          (googleAuth.ts, googleCallback.ts, register.ts, login.ts, refresh.ts, getProfile.ts, logout.ts)
│   │   ├── categories/ transactions/ budgets/ goals/ settings/ telegram/ admin/   (one file per endpoint, per existing convention)
│   ├── services/
│   │   ├── sheetDb/
│   │   │   ├── adapter.ts       (createSheetAdapter + all registerSchema calls)
│   │   │   ├── userContext.ts   (getUserTable helper, unchanged pattern from backend-v1)
│   │   │   ├── adminStats.ts    (aggregate queries over admin.users)
│   │   │   └── schemas/{admin,user}/*.ts
│   │   ├── auth/
│   │   │   ├── googleOAuth.ts   (createLoginOAuthManager wrapper)
│   │   │   ├── password.ts      (thin re-export of lsdb's hashPassword/comparePassword/validatePasswordStrength)
│   │   │   ├── jwt.ts           (sign/verify access + refresh tokens)
│   │   │   └── tokenStore.ts    (Redis-backed, Google OAuth tokens server-side only — §4.5)
│   │   └── redisClient.ts       (carried forward from backend-v1, same purpose)
│   └── utils/              (logger.ts, adminRole.ts)
```

No `services/googleSheets/*` directory at all this time — there's nothing
to migrate away from since nothing legacy exists yet.

## 9. Phased implementation plan (not started)

1. Workspace housekeeping — exclude `backend-v1` from `pnpm-workspace.yaml`
   (§4.1), scaffold empty `apps/backend`.
2. `lsdb.config.ts`, `admin.users` schema, adapter bootstrap, Redis token
   store.
3. Auth: Google OAuth flow, email/password register+login, JWT
   issue/verify/refresh, account-linking rule (§6).
4. `requireAdmin`/`authenticateToken` middleware (same shape as
   `backend-v1`).
5. Budget domain tables + CRUD controllers: categories → transactions →
   budgets/budget_items/budget_incomes → goals → settings.
6. Telegram: `telegram_connections` + `telegram_messages` tables,
   connect/disconnect/status/send controllers, webhook handler.
7. Admin stats endpoint.
8. Wire `apps/frontend`'s `NEXT_PUBLIC_API_URL` at the new backend locally,
   smoke-test every live call site from §7 end to end.
9. Update `render.yaml`/CI/docs once verified; decide `backend-v1`'s fate
   (§4.1).

## 10. Open decisions needing your sign-off before I start coding

1. §4.1 — delete `backend-v1` after cutover, or keep indefinitely?
2. §4.4 — the shared-registry, email-as-identity account-linking model.
3. §4.5 — moving Google credentials out of the app JWT into server-side
   token storage (behavior change from `backend-v1`).
4. §4.6 — `softDelete: true` on transactions/budgets/goals (unbounded sheet
   growth vs. undo/audit capability).
5. §7 — which of the "no live call site found" endpoints (transactions,
   goals, `sheets/*`, several telegram debug routes) to build now for
   parity vs. skip until the frontend actually wires them up.

## 11. Docs updated alongside this plan

- `TODO.md` — marked historical/superseded, pointing here.
- `CLAUDE.md` — updated to describe the `backend-v1`/rebuild-in-progress
  state.
- `docs/PROJECT_OVERVIEW.md` — added a status note (its architecture
  section was already flagged stale before this plan).
