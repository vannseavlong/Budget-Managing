# Budget Manager — Use Case, User Flow & Class Diagrams

Diagrams reflect `apps/backend` + `apps/frontend` as they actually exist in
the code (routes, controllers, and lsdb schemas), not aspirational/planned
features. Where a feature is schema-scaffolded but not wired up to fire
automatically (e.g. goal/budget alert *triggers*), that's called out
explicitly rather than drawn as if it were live.

All diagrams are Mermaid, rendered natively by GitHub and most editors.

## Contents

### Use case diagrams (`usecases/`)
One file per subsystem, plus a full-system overview:

| # | File | Subsystem |
|---|------|-----------|
| 1 | [01-authentication.md](usecases/01-authentication.md) | Register, login (Google + password), email verification, session |
| 2 | [02-categories.md](usecases/02-categories.md) | Category CRUD |
| 3 | [03-budget-management.md](usecases/03-budget-management.md) | Budgets, budget items, income |
| 4 | [04-transactions.md](usecases/04-transactions.md) | Transaction CRUD, summaries |
| 5 | [05-goals.md](usecases/05-goals.md) | Goal CRUD |
| 6 | [06-telegram-integration.md](usecases/06-telegram-integration.md) | Connect/disconnect, bot commands, notifications |
| 7 | [07-settings-and-sheets.md](usecases/07-settings-and-sheets.md) | User preferences, Google Sheet connection |
| 8 | [08-admin.md](usecases/08-admin.md) | Aggregate admin stats |
| 9 | [09-system-overview.md](usecases/09-system-overview.md) | **Full picture** — every actor and use case in one diagram |

### User flow diagrams (`user-flows/`)
End-to-end journeys that cross multiple use cases:

| # | File | Flow |
|---|------|------|
| 1 | [01-registration-and-login.md](user-flows/01-registration-and-login.md) | New account → session, both auth methods, email verification |
| 2 | [02-telegram-connect.md](user-flows/02-telegram-connect.md) | App → Telegram deep link → webhook → linked account |
| 3 | [03-budget-and-transaction-tracking.md](user-flows/03-budget-and-transaction-tracking.md) | Category → budget → income → transactions → summary |

### Class diagram
[class-diagram.md](class-diagram.md) — the domain model, derived directly
from the lsdb table schemas in `apps/backend/src/services/sheetDb/schemas/`.

## System notes that shape these diagrams

- **Storage is per-user, not a shared database.** Every "user" actor table
  (categories, transactions, budgets, budget_items, budget_incomes, goals,
  telegram_connections, telegram_messages, settings) lives in *that user's
  own Google Sheet*. Only the `users` account registry lives in one shared
  admin Sheet. The class diagram models this with a `UserSheet` container.
- **Two independent login methods, one identity.** Google OAuth and
  email/password both resolve to the same `users` row keyed by email —
  registering with a password on an email that already has a Google
  account links the two rather than creating a second account.
- **Telegram notifications are partially scaffolded, not fully wired.**
  `goals.notify_telegram` / `last_notified_at` and
  `settings.telegram_notifications` exist and are settable, but nothing in
  the backend currently evaluates spending against a goal and fires a
  message automatically — there's no scheduled job. The only way a
  Telegram message actually goes out today is the bot's own replies
  (`/start`, `/status`, `/summary`) and the authenticated, manually-invoked
  `POST /telegram/send`. This is marked *(not yet implemented)* wherever
  it appears.
