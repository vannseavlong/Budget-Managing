# Plan: income status + copy last month's budget

- **Date:** 2026-12-08 · **Status:** approved by user, wave 1 · decisions final
- **Tasks:** `Backend-income-status` → `Backend-budget-copy`; `Frontend-income-status` → `Frontend-budget-copy`

## Goal
1. Each income source has a status (Pending / Received / Cancelled), so the month shows money expected vs. money actually in.
2. Start a new month's budget from the previous month in one click, instead of re-entering every item.

## Flow
**Income status**
1. User adds an income on the Budget page (`components/budget/MonthlyIncomeCard.tsx`). **change**: status select, default `received`, plus an optional expected date.
2. `POST/PUT /api/v1/budgets/incomes` validates and stores `status` + `expected_date`. **change** (`controllers/budgets/types.ts`, `createIncome.ts`, `updateIncome.ts`, `mappers.ts`)
3. Card shows a status badge per row; one tap marks a pending income as received. "Overdue" is a derived badge (pending and `expected_date` already past), not a stored status. **new**
4. `GET /incomes/sum` returns `{ total, received, pending }`, where `total` = received. Existing callers (dashboard, Telegram `/summary`) keep the same numbers, because all existing rows default to received. **change**

**Copy budget**
1. User opens a month with no budget items. The empty state shows **"Copy from {previous month}"** (and a menu action "Copy from another month…"). **new**
2. `POST /api/v1/budgets/copy { from: {year, month}, to: {year, month}, includeIncomes }` **new**
3. Backend creates the target `budgets` row (or reuses an empty one), copies `budget_items` (amount kept, `spent` reset to 0), and, if `includeIncomes`, copies incomes as `pending` with the same day of month as `expected_date`. **new**
4. Returns the new budget + items; the page refreshes. Fails with 409 if the target month already has items, and 404 if the source has none.

## Data and contracts
- `budget_incomes`: add `status` (enum `pending|received|cancelled`, default `received`) and `expected_date` (date, optional).
- New endpoint `POST /api/v1/budgets/copy`. Add it to `docs/BACKEND_REBUILD_PLAN.md` §7 and the frontend `lib/api-config.ts`.

## Gaps and decisions
- Default status `received` keeps current totals unchanged for every existing user. That's why `total` means received.
- Cancelled incomes are excluded from both sums but still listed (struck through).
- **Bulk writes:** copying N items = N inserts. Check whether lsdb has a batch insert. If not, insert one at a time and cap at 100 items (more than any real budget).
- `api-config.ts` is also edited by `Frontend-planner-month`. Both only append entries to the endpoint map, so whichever merges second rebases (an accepted tiny overlap).

## Open questions: resolved 2026-12-08 (user approved every recommendation below)
1. More statuses (e.g. "Partially received")? **Recommend:** not now. Pending/Received/Cancelled plus the derived Overdue cover the need.
2. Should copy include incomes by default? **Recommend:** yes, checked, and copied as Pending. Salary repeats monthly and gets confirmed when it arrives.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Backend-income-status | apps/backend | none | T3 | 0.5–1 d |
| Backend-budget-copy | apps/backend | Backend-income-status (same controller module; copies status) | T2 | 1 d |
| Frontend-income-status | apps/frontend | Backend-income-status | T2 | 1 d |
| Frontend-budget-copy | apps/frontend | Frontend-income-status, Backend-budget-copy | T2 | 1 d |

## Out of scope
Income in the Tracker list, auto-marking income received from bank data, recurring incomes (covered by the recurring plan).
