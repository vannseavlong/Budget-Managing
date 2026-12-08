# Summary trends

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature on an existing screen
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/summary-trends/` · **Branch:** `feat/summary-trends`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §3
- **Depends on:** none
- **Touches:** `app/(protected)/summary/page.tsx`, new `components/charts/*Trend*`, new hooks/tests as needed

## Goal
Trends on the Summary page per the plan's §3.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent; 1 must-fix found and fixed)  - [x] G7 docs sync
- [x] G8 PR message  - [x] G11 changelog
- G6 not required: reads existing validated endpoints only. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Everything §3 of the plan lists
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4 not run: no browser pass yet; check on production after deploy.
- G5 fixes: trends page through every transaction in the 6 months (up to 5,000, then an "older months may be incomplete" note); a budget-only failure stays inside the Budget vs Actual card; merged budget items keep every category id; footer shows the budgeted total and unbudgeted spend separately; Summary's budget items reload after Budget page edits.
- Touched outside Touches: `lib/transactions-service.ts` (new paged methods, old one unchanged), new `hooks/useTransactionsInRange.ts`, `hooks/useBudget.ts` (reload the summary key after item edits).
- Decisions: actual spend comes from transactions, not the budget item's `spent`; series grouped by category name (a rename splits a series); no backend changes.
- G9 skipped: the user asked to merge straight to main.
