# Planner page: Month view + Set plan dialog

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new screen and route, new service, edits shared nav/config
- **Worktree:** `.worktrees/planner-month/` · **Branch:** `feat/planner-month`
- **Docs:** `Tasks/_plans/Cross-spending-planner.md` (design notes from the user's calendar reference)
- **Depends on:** Backend-spending-plans
- **Touches:** new `app/(protected)/planner/page.tsx`, new `components/planner/*` (header with Day/Week/Month toggle, MonthGrid, SetPlanDialog, MiniCalendar rail), new `lib/plans-service.ts`, new `hooks/usePlans.ts`, new `lib/plan-math.ts`, new `types/plans.ts`, `lib/api-config.ts` (append; see Frontend-budget-copy), `components/layout/Sidebar.tsx` (+ mobile nav if separate), new tests

## Goal
`/planner` with the header, the toggle (Week/Day tabs present but disabled until the next task), the Month grid showing planned vs. spent per day, and the Set plan dialog for day and month plans.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent; failed, fixed, re-checked)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Nav item "Planner" between Goals and Categories
- [ ] Header: title, ‹ Today ›, Day/Week/Month segmented toggle; desktop left rail with mini calendar + "This week's plan"
- [ ] Month grid: per-day planned (resolved via `plan-math`) vs. spent, progress bar coloured green / amber ≥ 80% / red over; outside days greyed; today outlined
- [ ] Tap a day or + → SetPlanDialog (amount, note, Remove); tap the month title → month plan; saves upsert, loading + toast states
- [ ] `plan-math` unit-tested: day > week ÷ 7 > month ÷ days, no double counting
- [ ] Mobile: no rail, cells show a dot + spent amount, tapping opens a day sheet
- [ ] Loading skeleton and error-with-retry match the existing pages
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4 not run: no browser pass yet; do it on production after deploy.
- G5 findings fixed: transactions now load for the exact grid range with ISO timestamps (no 500 cap); month changes keep the previous data on screen (keepPreviousData), and a failed load of a new month still shows the error.
- Plans save with POST (upsert). No mobile nav entry yet: deferred to Frontend-dashboard-plan-chart, which links to /planner.
- G9 skipped: the user asked to merge straight to main.
