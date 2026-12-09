# Plan vs Actual chart: daily amounts instead of running totals

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · behaviour change in a shared Dashboard chart
- **Claimed by:** (released 2026-12-09, ready for merge)
- **Worktree:** `.worktrees/plan-chart-daily/` · **Branch:** `feat/plan-chart-daily`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 ("each amount must be individual so the graph will be up and down"); original: `Tasks/_plans/Cross-spending-planner.md`, `Tasks/4-testing/Frontend-dashboard-plan-chart.md`
- **Depends on:** none
- **Touches:** `lib/plan-chart.ts`, `components/charts/PlanVsActualChart.tsx`, `__tests__/lib/plan-chart.test.ts`, `__tests__/components/PlanVsActualChart.test.tsx`, `__tests__/components/DashboardPlanChart.test.tsx` (mock series shape)

## Goal
Each point is that day's own planned and spent amount, not the sum since the 1st, so the spent line goes up and down with daily spending.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (type-check, prettier)  - [x] G3 tests (updated + new; full suite 466/466)  - [x] G4 run it (local Dashboard, logged in, desktop dark; real December data)
- [x] G5 code review (fresh agent: 1 must-fix fixed, nits 2–5 applied, see Notes)  - [x] G7 docs sync (nothing to update)
- [x] G8 commits  - [x] G11 changelog
- G6 not required: display only. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [x] `planned` per point = that day's resolved plan; `actual` = that day's spend (null after today)
- [x] Tooltip: that day's planned and spent, and how far over/under that day's plan
- [x] Text alternative keeps month-to-date totals ("Through Dec 8: planned $X, spent $Y, … Month plan $Z.") by summing the days, plus that day's amounts
- [x] Card copy no longer says "cumulative"; y axis fits daily values
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- G5 must-fix: month and month-to-date plan totals summed the per-day points after rounding, so a $100 plan over 31 days read $100.13 (Planner says $100). Totals are now summed from exact daily plans inside `buildPlanVsActualSeries` and returned on the series (`monthPlan`, `toDate`); points stay rounded for display. Tests: $100/31 days → 100 and 25.81 to date; week plan 10 → 10.
- Nits applied: straight lines (`linear`) instead of smoothed curves; a dot on the latest spent point so the 1st of the month is visible; the single-day sentence in the text alternative only for the current month; tooltip tests use per-day figures.
- Left: one big day (rent) sets the y scale and flattens the rest; bars or a capped axis are an option if the user wants it.
- G4 not repeated after the review fixes (unit and render tests cover them); light theme and phone width not checked.
