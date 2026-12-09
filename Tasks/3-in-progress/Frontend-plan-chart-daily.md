# Plan vs Actual chart: daily amounts instead of running totals

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · behaviour change in a shared Dashboard chart
- **Claimed by:** Claude Code (main session), 2026-12-09
- **Worktree:** `.worktrees/plan-chart-daily/` · **Branch:** `feat/plan-chart-daily`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 ("each amount must be individual so the graph will be up and down"); original: `Tasks/_plans/Cross-spending-planner.md`, `Tasks/4-testing/Frontend-dashboard-plan-chart.md`
- **Depends on:** none
- **Touches:** `lib/plan-chart.ts`, `components/charts/PlanVsActualChart.tsx`, `__tests__/lib/plan-chart.test.ts`, `__tests__/components/PlanVsActualChart.test.tsx`

## Goal
Each point is that day's own planned and spent amount, not the sum since the 1st, so the spent line goes up and down with daily spending.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (updated + new)  - [ ] G4 run it (local Dashboard, logged in)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (none expected)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: display only. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] `planned` per point = that day's resolved plan; `actual` = that day's spend (null after today)
- [ ] Tooltip: that day's planned and spent, and how far over/under that day's plan
- [ ] Text alternative keeps month-to-date totals ("Through Dec 8: planned $X, spent $Y, … Month plan $Z.") by summing the days, plus that day's amounts
- [ ] Card copy no longer says "cumulative"; y axis fits daily values
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
