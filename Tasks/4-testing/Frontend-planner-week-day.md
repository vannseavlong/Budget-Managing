# Planner: Week and Day views

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new views on a new screen
- **Worktree:** `.worktrees/planner-week-day/` · **Branch:** `feat/planner-week-day`
- **Docs:** `Tasks/_plans/Cross-spending-planner.md`
- **Depends on:** Frontend-planner-month
- **Touches:** `components/planner/*` (new WeekView, DayView; enable the toggle), `app/(protected)/planner/page.tsx`, new tests

## Goal
Week view (7 day columns + week total + week plan) and Day view (day plan + that day's transactions), both editable.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent; 2 must-fix found and fixed)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Week view: Monday–Sunday columns with resolved plan vs. spent each, a week-total row, and a "Set week plan" action; mobile = vertical list of 7 days
- [ ] Day view: day plan vs. spent, remaining amount, list of the day's transactions
- [ ] ‹ › step by one week / one day; Today works in every view; the selected date carries across view switches
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4 not run: no browser pass yet; check on production after deploy.
- G5 fixes: every view loads the month grid around the selected date (Day view rail was using one day); usePlans/useTransactions return `isStale` and the page shows a skeleton and disables plan actions while a new range loads; transactions requested one day wider each side (backend reads bare dates as UTC); today gets aria-current, the selection aria-pressed.
- Decisions: tapping a day in Week view opens the day plan (not Day view); Set plan offers Day/Week/Month in every view; Month view now shows a skeleton when changing month.
- G9 skipped: the user asked to merge straight to main.
