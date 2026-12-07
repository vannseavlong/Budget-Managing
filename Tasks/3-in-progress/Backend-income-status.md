# Income status (Pending / Received / Cancelled)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · user-sheet schema change (`budget_incomes.status/expected_date`), changes a response shape (`/incomes/sum`)
- **Worktree:** `.worktrees/income-status/` · **Branch:** `feat/income-status`
- **Docs:** `Tasks/_plans/Cross-budget-income.md`
- **Depends on:** none
- **Touches:** `src/services/sheetDb/schemas/user/budgetIncomes.ts`, `src/controllers/budgets/{types,mappers,createIncome,updateIncome,getIncomes,getIncomeSum}.ts`, new `tests/incomeStatus.test.ts`

## Goal
Each income has a status and an optional expected date; the sum endpoint separates received from pending without changing today's totals.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (type-check clean, lint 0 errors, `lsdb validate` ok)  - [x] G3 tests (new: legacy rows read as received, sums, validation; 12 pass)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [x] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (schema auto-sync to every user sheet: rollback = revert; new columns are additive and stay harmless)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Schema: `status` enum pending|received|cancelled default received; `expected_date` optional date
- [ ] Create/update validate both (Zod); list returns them
- [ ] `GET /incomes/sum` → `{ total, received, pending }`, `total` = received, cancelled excluded; existing rows unchanged in totals
- [ ] Telegram `/summary` still reports the same income figure (it reads the same data)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built: commits `ae93a4a`, `97bd50d`.
- G4 not run yet: it would add columns or tabs to real Google Sheets, so it waits for the user's go-ahead.
