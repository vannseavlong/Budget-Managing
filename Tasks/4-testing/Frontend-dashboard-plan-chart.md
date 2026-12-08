# Dashboard: Plan vs Actual line chart

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new feature on an existing screen, new chart component
- **Worktree:** `.worktrees/dashboard-plan-chart/` · **Branch:** `feat/dashboard-plan-chart`
- **Docs:** `Tasks/_plans/Cross-spending-planner.md`
- **Depends on:** Frontend-shared-period (dashboard page), Frontend-planner-month (`usePlans`, `plan-math`)
- **Touches:** `app/(protected)/dashboard/page.tsx`, new `components/charts/PlanVsActualChart.tsx`, `components/common/DashboardSkeleton.tsx` (one more card), new tests

## Goal
A card for the selected month with two cumulative lines by day (planned vs. spent) and a today marker, built with recharts like the existing charts.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent; no must-fix, should-fixes applied)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] The chart card links to `/planner` (the only way to reach the planner on phones: the bottom nav has no Planner item; found in the Frontend-planner-month review)
- [ ] Two lines (planned and actual) using `--chart-*` colours, a legend, and a tooltip showing both values plus the difference for the day
- [ ] Actual line stops at today for the current month; past months show the full month
- [ ] No plans set → empty state "Set a plan in Planner" linking to `/planner`
- [ ] Included in the dashboard's one-pass skeleton (no second skeleton flash)
- [ ] Readable at 360 px (fewer axis ticks)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4 not run: no browser pass yet; check on production after deploy.
- G5 fixes: screen-reader summary of the chart; Today moves past midnight; skeleton matches the card; Today label not clipped at month end; leap-year test; loading uses `usePlans().isStale` instead of reading SWR's cache key.
- Decisions: chart shows the month the selected period ends in; plan/transaction errors stay inside the card; switching month shows the skeleton.
- Touched outside Touches: two shared-period tests mock `usePlanVsActual` (they render the dashboard).
- G9 skipped: the user asked to merge straight to main.
