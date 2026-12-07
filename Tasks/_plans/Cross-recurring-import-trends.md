# Plan: recurring transactions, bank CSV import, Summary trends

- **Date:** 2026-12-08 · **Status:** approved by user, wave 2 (tasks in `Tasks/1-backlog/Wave-2-features.md`)

## 1. Recurring transactions
**Goal:** rent, subscriptions and other repeating spends are added automatically.

**Flow**
1. In Tracker, "Add transaction" gets a **Repeat** option (none / weekly / monthly / yearly), and a **Recurring** tab lists rules with pause / edit / delete. **new**
2. `recurring_transactions` rule: `name`, `amount`, `category_id`, `category_name`, `frequency` (`weekly|monthly|yearly`), `start_date`, `end_date?`, `active`, `last_generated_date?`. **new table**
3. **Catch-up generation (decided; there's no job runner):** on app open, the protected layout calls `POST /api/v1/recurring/run` once per session. The backend creates every due occurrence up to today with `source = recurring` and `source_id = <ruleId>:<YYYY-MM-DD>`, skipping any `source_id` that already exists (idempotent, safe to call twice), and advances `last_generated_date`. **new**
4. Monthly rules on the 29th–31st fall back to the month's last day.

**Resolved 2026-12-08 (recommendation approved):** generate on a schedule (Render cron) so it runs even when the user doesn't open the app? **Recommend:** catch-up only for v1. Nobody needs the row before they look.

## 2. Bank CSV import
**Goal:** import a bank statement instead of typing it.

**Flow**
1. Tracker → **Import CSV**: upload, then auto-detect the header and let the user map columns (date, description, amount; debit/credit or a signed amount), then a preview table where each row gets a category (from rules: same description seen before → same category) and duplicates are flagged and unchecked. **new**
2. `POST /api/v1/transactions/import { rows[] }` (max 500 rows), validated with Zod, inserted with `source = import`, `source_id = hash(date|amount|description)`. Rows whose `source_id` already exists are skipped and reported. **new**
3. Result: "Imported 42, skipped 3 duplicates". Income rows (credits) are skipped in v1 with a note.

**Decisions:** parse in the browser (nothing uploaded raw to the server); new dependency `papaparse`, so T2. Bulk insert speed depends on lsdb batch support (verify; else chunk by 50).
**Resolved 2026-12-08 (recommendation approved):** save column mappings per bank? **Recommend:** yes, in `localStorage`, keyed by the header row. It's cheap and needs no schema.

## 3. Summary trends
**Goal:** month-over-month insight on the Summary page.

**Flow:** Summary gets (a) a 6-month stacked bar of spend by top-5 categories + "Other", (b) a "Budget vs actual by category" table for the selected month with variance, and (c) "Biggest changes vs last month" (top 3 categories up or down). All from data the frontend already loads (transactions, budgets, budget items). **change** (`app/(protected)/summary/page.tsx`, `lib/transaction-stats.ts`, `components/charts/`)

No backend change. Budget-vs-actual reads the existing `GET /budgets/items` for the month.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Backend-recurring | apps/backend | Backend-telegram-quick-add (source columns); after Backend-debts (adapter/index) | T3 | 1.5 d |
| Frontend-recurring | apps/frontend | Backend-recurring, Frontend-shared-period (Tracker files) | T2 | 1.5 d |
| Backend-transactions-import | apps/backend | Backend-telegram-quick-add | T3 | 1 d |
| Frontend-csv-import | apps/frontend | Backend-transactions-import, Frontend-recurring (Tracker files) | T2 | 2 d |
| Frontend-summary-trends | apps/frontend | none (parallel with anything) | T2 | 1 d |

## Out of scope
Bank API sync, OFX/QIF formats, income import, scheduled server-side generation.
