# Debts API: debts and payments

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · new user-sheet tables, money data
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/debts/` · **Branch:** `feat/debts`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow, tables, decisions); mirror `Tasks/4-testing/Backend-savings.md` (its G5/G6 fixes are the bar)
- **Depends on:** Backend-savings (merged 2026-12-08; same `adapter.ts` / `index.ts`)
- **Touches:** new `src/services/sheetDb/schemas/user/debts.ts` + `debtPayments.ts`, new `src/controllers/debts/*` (one file per endpoint, `types.ts`, `calc.ts`, `store.ts`, `index.ts`), new `src/routes/debts.ts`, `src/services/sheetDb/adapter.ts` (register), `src/index.ts` (mount), `src/controllers/transactions/updateTransaction.ts` + `deleteTransaction.ts` (extend the linked-expense 409 to `source = debt`), new `tests/debts*.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (tables + endpoint rows)

## Goal
Backend for debts per the plan: `debts` and `debt_payments` tables, CRUD for debts and payments, derived balance, paid-off status and a payoff estimate; payments create a linked expense by default.

## Gates (T3)
- [ ] G1 scope  - [ ] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [ ] G3 tests (new + edge cases, jest)  - [ ] G4 run it
- [ ] G5 code review (fresh agent, strict)  - [ ] G6 security review (fresh agent)  - [ ] G7 docs sync (API contract)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Tables: `debts` (`name` unique per user case-insensitive, `kind` enum `loan|credit_card|personal|other`, `original_amount`, `opening_balance`, `apr?`, `min_payment?`, `due_day?` 1–31, `status` `active|paid_off|archived`), `debt_payments` (`debt_id` ref, `amount` > 0, `date`, `note?`, `transaction_id?`); both `softDelete: true`
- [ ] Endpoints, same shape as savings: `GET/POST /api/v1/debts` (`?status=`), `GET/PUT/DELETE /api/v1/debts/:id`, `GET/POST /api/v1/debts/:id/payments`, `PUT/DELETE /api/v1/debts/:id/payments/:paymentId`; Zod validation, money rules reused from `controllers/savings/types.ts` (move the shared `money`/`day` helpers to a shared module rather than copy them)
- [ ] Debt response includes derived `balance` (= `opening_balance` − Σpayments, never stored), `paid`, `progress` %, `payment_count`, and `payoff` estimate: months and payoff month at `min_payment`, simple monthly amortisation with `apr` when given, null when no `min_payment` or when the payment can't cover the monthly interest (say so with a flag, don't loop forever)
- [ ] `paid_off`/`active` derived from balance and written back best-effort (as savings); `archived` is the user's choice
- [ ] POST payment `{ amount, date, note?, count_as_spending?: boolean = true }`: creates an expense `Debt: <name>` in a `Debt payments` category (created on first use), `source = debt`, `source_id = <payment id>`; rollback on link failure as savings does
- [ ] 409: payment larger than the balance, payment on an archived debt, payment edits that would push the balance below 0, caps (100 debts, 2000 payments per debt), duplicate name
- [ ] Delete debt removes its payments and their linked expenses → `{ deleted_payments, deleted_transactions }`; delete payment removes its linked expense
- [ ] `PUT`/`DELETE /transactions/:id` on a `source = debt` row → 409 `This expense is linked to a debt payment; change it from Debts.`
- [ ] Debt tabs **not** added to the warm-cache prefetch (lsdb 0.1.48: a missing tab fails the whole warm-up for existing users; see Backend-savings notes)
- [ ] Error logs carry only message/code/status (no OAuth tokens or row data)
- [ ] Tests: calc (payoff with and without APR, never-pays-off case, rounding), routes (each 409, 404 cross-user ids, rollback)
- [ ] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- v1 does not accrue interest (plan, resolved Q2). The balance is derived from `opening_balance` − Σpayments, so "edit the balance when the statement arrives" means: `PUT` accepts a `balance` field and the server sets `opening_balance = balance + Σpayments`. Document this in the contract.
- Owed-to-you debts (`direction`) are out of scope (resolved Q1).
- Can run in parallel with Backend-transactions-import: they share no files except possibly `controllers/transactions/index.ts` exports (import adds, debts doesn't touch it).
