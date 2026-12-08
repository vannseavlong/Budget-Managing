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
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [x] G3 tests (new) (120 pass, 26 new)  - [ ] G4 run it
- [x] G5 code review (fresh agent) (fresh agent; pass)  - [ ] G6 security (user input → bulk writes)  - [x] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §7)
- [ ] G8 PR message  - [x] G11 changelog
- G9 optional for T2; G10 not required for T2

## Done when (acceptance checks)
- [ ] Creates or reuses an empty target `budgets` row; copies items with `spent = 0`
- [ ] `includeIncomes`: incomes copied as `pending` with same day-of-month `expected_date` (last day if the month is shorter)
- [ ] 409 when the target already has items; 404 when the source has none; 400 for from = to or invalid months; cap of 100 items
- [ ] Uses lsdb batch insert if available (verify), else sequential inserts
- [ ] Route registered before `/:id` routes so `copy` isn't read as an id
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built by a parallel agent: `POST /api/v1/budgets/copy` `{ from: {year, month}, to: {year, month}, includeIncomes? }` → 201 `{ budget, items, incomes, incomes_skipped }`; 404 empty source, 409 target has items or a copy is already running, 400 invalid input or more than 100 rows. Items copied with `spent = 0`; incomes copied as `pending` (cancelled ones skipped) with `expected_date` moved to the same day of the target month, clamped to month end; amounts clamped to 0 or more.
- Decisions: if the target already has non-cancelled incomes, none are copied (`incomes_skipped: true`) but items are; a new target budget takes the source budget's income; incomes are written before items, so a retry after a partial failure reuses the empty budget and does not duplicate incomes.
- G5 (fresh agent): pass. Should-fixes done in `7f17514`: per-sheet in-process lock against double clicks (409), cancelled target incomes ignored, retry and 100-row tests, amount clamping. The lock does not hold across several backend instances.
- Merged to main locally. G4 (real Sheets) pending.
