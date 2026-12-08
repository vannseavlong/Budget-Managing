# Copy a month's budget into another month

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new endpoint, bulk writes from user input
- **Worktree:** `.worktrees/budget-copy/` · **Branch:** `feat/budget-copy`
- **Docs:** `Tasks/_plans/Cross-budget-income.md`
- **Depends on:** Backend-income-status (same controller module; copied incomes become pending)
- **Touches:** new `src/controllers/budgets/copyBudget.ts`, `src/controllers/budgets/{index,types}.ts`, `src/routes/budgets.ts`, new `tests/copyBudget.test.ts`

## Goal
`POST /api/v1/budgets/copy { from, to, includeIncomes }` creates the target month's budget from the source month.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [ ] G3 tests (new)  - [ ] G4 run it
- [ ] G5 code review (fresh agent)  - [ ] G6 security (user input → bulk writes)  - [ ] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §7)
- [ ] G8 PR message  - [ ] G11 changelog
- G9 optional for T2; G10 not required for T2

## Done when (acceptance checks)
- [ ] Creates or reuses an empty target `budgets` row; copies items with `spent = 0`
- [ ] `includeIncomes`: incomes copied as `pending` with same day-of-month `expected_date` (last day if the month is shorter)
- [ ] 409 when the target already has items; 404 when the source has none; 400 for from = to or invalid months; cap of 100 items
- [ ] Uses lsdb batch insert if available (verify), else sequential inserts
- [ ] Route registered before `/:id` routes so `copy` isn't read as an id
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
