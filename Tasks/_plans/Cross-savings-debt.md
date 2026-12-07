# Plan: savings and debt

- **Date:** 2026-12-08 · **Status:** approved by user, wave 2 (tasks in `Tasks/1-backlog/Wave-2-features.md`)

## Goal
Track savings pots (target, progress, deadline) and debts (what's owed, payments, payoff
progress) alongside the budget, so the app shows what you spend, what you put aside and
what you pay down.

## Flow
**Savings**
1. User opens **Savings** (`/savings`, new nav item) and creates a pot: name, emoji, target amount, optional target date. **new**
2. User adds a deposit or withdrawal: amount, date, note. Optionally "Count as spending" also creates a linked expense transaction (`source = savings`, `source_id = <entry id>`), so the budget reflects money moved aside. **new**
3. Card shows balance / target, a progress ring (reuse `components/ui/circular-progress.tsx`), and, with a target date, "Save $X/month to reach it". **new**
4. Reaching the target marks the pot achieved (celebration state); the user can archive it. **new**

**Debt**
1. User opens **Debts** (`/debts`) and adds a debt: name, type (loan / credit card / personal / other), original amount, current balance, optional APR, minimum payment and due day. **new**
2. User records a payment: amount, date. "Count as spending" is on by default and creates a linked expense (`source = debt`). **new**
3. Card shows paid off %, remaining balance, and a payoff estimate at the minimum payment (simple amortisation using the APR if given). **new**
4. Balance reaching 0 marks it paid off. **new**
5. Dashboard (later task): a small "Saved this month / Debt paid this month" row.

## Data and contracts (new user tables)
- `savings_goals`: `name`, `emoji`, `target_amount`, `target_date?`, `status` (`active|achieved|archived`).
- `savings_entries`: `goal_id` (ref `savings_goals._id`), `type` (`deposit|withdrawal`), `amount` (> 0), `date`, `note?`, `transaction_id?`.
- `debts`: `name`, `kind` (`loan|credit_card|personal|other`), `original_amount`, `opening_balance`, `apr?`, `min_payment?`, `due_day?` (1–31), `status` (`active|paid_off|archived`).
- `debt_payments`: `debt_id` (ref `debts._id`), `amount`, `date`, `note?`, `transaction_id?`.
- Balances are derived, never stored: savings = Σdeposits − Σwithdrawals; debt = opening_balance − Σpayments (v1 does not accrue interest; APR is only used for the payoff estimate).
- Endpoints: `/api/v1/savings` + `/api/v1/savings/:id/entries`, `/api/v1/debts` + `/api/v1/debts/:id/payments` (CRUD, same controller-per-endpoint layout as goals).
- Relies on `transactions.source/source_id` (added by `Backend-telegram-quick-add`). Deleting an entry or payment deletes its linked transaction.

## Gaps and decisions
- Every new table changes users' Sheets (lsdb auto-sync), so these tasks are T3.
- "Count as spending" needs a category. Decision: auto-create a `Savings` / `Debt payments` category on first use if missing.
- Savings and debt backend tasks both edit `services/sheetDb/adapter.ts` and `src/index.ts`, so they're sequenced.

## Open questions: resolved 2026-12-08 (user approved every recommendation below)
1. Track money **owed to you** (lending to friends) too? **Recommend:** yes, but later. Add a `direction` column then; v1 is debts you owe.
2. Accrue interest automatically? **Recommend:** no in v1. The user edits the balance when the statement arrives, so the app stays accurate without bank data.
3. Default for "Count as spending": **Recommend:** off for savings, on for debt payments.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Backend-savings | apps/backend | Backend-telegram-quick-add (source columns) | T3 | 1.5 d |
| Frontend-savings | apps/frontend | Backend-savings | T2 | 1.5 d |
| Backend-debts | apps/backend | Backend-savings (adapter/index sequencing) | T3 | 1.5 d |
| Frontend-debts | apps/frontend | Backend-debts, Frontend-savings (Sidebar) | T2 | 1.5 d |
| Frontend-dashboard-savings-debt | apps/frontend | Frontend-debts, Frontend-dashboard-plan-chart | T2 | 0.5 d |

## Out of scope
Investments and net-worth tracking, bank sync, debt snowball/avalanche planners (backlog after v1).
