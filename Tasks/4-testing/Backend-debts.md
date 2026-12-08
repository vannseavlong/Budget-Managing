# Debts API: debts and payments

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · new user-sheet tables, money data
- **Claimed by:** (released 2026-12-08, built by Claude Code parallel agent)
- **Worktree:** `.worktrees/debts/` · **Branch:** `feat/debts`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow, tables, decisions); mirror `Tasks/4-testing/Backend-savings.md` (its G5/G6 fixes are the bar)
- **Depends on:** Backend-savings (merged 2026-12-08; same `adapter.ts` / `index.ts`)
- **Touches:** new `src/services/sheetDb/schemas/user/debts.ts` + `debtPayments.ts`, new `src/controllers/debts/*` (one file per endpoint, `types.ts`, `calc.ts`, `store.ts`, `index.ts`), new `src/routes/debts.ts`, `src/services/sheetDb/adapter.ts` (register), `src/index.ts` (mount), `src/controllers/transactions/updateTransaction.ts` + `deleteTransaction.ts` (extend the linked-expense 409 to `source = debt`), new `tests/debts*.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (tables + endpoint rows)

## Goal
Backend for debts per the plan: `debts` and `debt_payments` tables, CRUD for debts and payments, derived balance, paid-off status and a payoff estimate; payments create a linked expense by default.

## Gates (T3)
- [x] G1 scope  - [x] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [x] G3 tests (new + edge cases, jest: 324 pass)  - [x] G4 run it (in-process only, see Notes)
- [x] G5 code review (fresh agent, strict; no must-fix, 2 should-fix applied)  - [x] G6 security review (fresh agent; no must-fix, 2 should-fix applied)  - [x] G7 docs sync (API contract)
- [x] G8 commits  - [x] G9 human review (user: "merge all three to main and push", 2026-12-08)  - [x] G10 release plan (approved with G9)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] Tables: `debts` (`name` unique per user case-insensitive, `kind` enum `loan|credit_card|personal|other`, `original_amount`, `opening_balance`, `apr?`, `min_payment?`, `due_day?` 1–31, `status` `active|paid_off|archived`), `debt_payments` (`debt_id` ref, `amount` > 0, `date`, `note?`, `transaction_id?`); both `softDelete: true`
- [x] Endpoints, same shape as savings: `GET/POST /api/v1/debts` (`?status=`), `GET/PUT/DELETE /api/v1/debts/:id`, `GET/POST /api/v1/debts/:id/payments`, `PUT/DELETE /api/v1/debts/:id/payments/:paymentId`; Zod validation, money rules reused from `controllers/savings/types.ts` (move the shared `money`/`day` helpers to a shared module rather than copy them)
- [x] Debt response includes derived `balance` (= `opening_balance` − Σpayments, never stored), `paid`, `progress` %, `payment_count`, and `payoff` estimate: months and payoff month at `min_payment`, simple monthly amortisation with `apr` when given, null when no `min_payment` or when the payment can't cover the monthly interest (say so with a flag, don't loop forever)
- [x] `paid_off`/`active` derived from balance and written back best-effort (as savings); `archived` is the user's choice
- [x] POST payment `{ amount, date, note?, count_as_spending?: boolean = true }`: creates an expense `Debt: <name>` in a `Debt payments` category (created on first use), `source = debt`, `source_id = <payment id>`; rollback on link failure as savings does
- [x] 409: payment larger than the balance, payment on an archived debt, payment edits that would push the balance below 0, caps (100 debts, 2000 payments per debt), duplicate name
- [x] Delete debt removes its payments and their linked expenses → `{ deleted_payments, deleted_transactions }`; delete payment removes its linked expense
- [x] `PUT`/`DELETE /transactions/:id` on a `source = debt` row → 409 `This expense is linked to a debt payment; change it from Debts.`
- [x] Debt tabs **not** added to the warm-cache prefetch (lsdb 0.1.48: a missing tab fails the whole warm-up for existing users; see Backend-savings notes)
- [x] Error logs carry only message/code/status (no OAuth tokens or row data)
- [x] Tests: calc (payoff with and without APR, never-pays-off case, rounding), routes (each 409, 404 cross-user ids, rollback)
- [x] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-08)

## Notes
- v1 does not accrue interest (plan, resolved Q2). The balance is derived from `opening_balance` − Σpayments, so "edit the balance when the statement arrives" means: `PUT` accepts a `balance` field and the server sets `opening_balance = balance + Σpayments`. Document this in the contract.
- Owed-to-you debts (`direction`) are out of scope (resolved Q1).
- Can run in parallel with Backend-transactions-import: they share no files except possibly `controllers/transactions/index.ts` exports (import adds, debts doesn't touch it).
- G4: run in-process only: `tests/debtsApi.test.ts` drives the real router and controllers over HTTP (supertest) with auth stubbed and the sheet replaced by in-memory tables, plus controller tests for every route. **Not run against a real Google Sheet** (needs Google credentials). First real check is through the Debts screen (Frontend-debts).
- Shared code: money/day Zod helpers, rounding, `utcToday`, `dayToTimestamp` moved to `src/utils/money.ts`; linked-expense helpers (category get-or-create, back-link lookup, delete by back-link) to `src/services/linkedExpense.ts`; `sendError` to `src/utils/sendError.ts`. Savings re-exports the same names; its tests pass unchanged.
- Payoff: closed-form amortisation at `min_payment` (no loop). `payoff` null without a min payment, at 0 balance or unless active; `payoff_unreachable: true` when the payment doesn't cover the first month's interest or needs > 1200 months. `progress` is the share of `original_amount` paid down (0–100).
- G5/G6 fixes: `PUT balance` that would store an opening balance past 1e9 → 409 (it couldn't read back); payment edit updates the linked expense before the payment, so a failure changes nothing; `PUT`/`DELETE /transactions/:id` error logs now go through `safeError`; store duplication with savings removed (shared module above); payoff rounds `min_payment` to cents (a stored 0.004 means no payment).
- Accepted limits (same as savings): check-then-write races (two parallel payments can overpay, duplicate names, cap overshoot) because Sheets has no transactions; a lost response after the payment row is written can duplicate on retry; soft-deleted rows don't count toward caps; payment edits/deletes are allowed on archived debts (only new payments are blocked); payoff month counts from the current UTC month and ignores `due_day`.
- Not done (out of lane): `DEBT_LINKED_MESSAGE` lives in `controllers/debts/types.ts`, not next to `SAVINGS_LINKED_MESSAGE` in `controllers/transactions/types.ts` (that file belongs to Backend-transactions-import right now); `utils/money.ts` imports `parseDay` from `controllers/plans/planDates` (moving it touches plans); the `WARM_USER_TABLES` comment in `userContext.ts` still names only Savings. `apps/backend/ER-DIAGRAM.md` not regenerated.

## Release plan (G10, approved 2026-12-08)
- **What ships:** the `/api/v1/debts` endpoints, two new user-sheet tabs (`debts`, `debt_payments`), a 409 on Tracker edits/deletes of debt-linked expenses, and the shared money/linked-expense modules (savings behaviour unchanged).
- **Who sees it:** nobody yet. No screen calls these endpoints until Frontend-debts ships, and no debt-linked expenses exist, so the new 409 can't trigger.
- **Data changes:** none to existing tabs or the admin sheet, so no `npx lsdb sync`. The two tabs are created in a user's own sheet on their first debts request (lsdb auto-sync). Not added to the warm-cache prefetch.
- **Deploy:** merge to main, push; Render auto-deploys the backend.
- **Check after deploy:** Render logs show a clean start; Dashboard, Tracker, Budget and Savings still load (savings shares the refactored helpers).
- **Rollback:** revert the merge commit and push. Tabs already created stay in users' sheets, unused and harmless.
- **Who monitors:** SNLRLONG, Render logs, for the first day the Debts screen is live.

