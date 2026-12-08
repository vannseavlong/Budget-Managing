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
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Week view: Monday–Sunday columns with resolved plan vs. spent each, a week-total row, and a "Set week plan" action; mobile = vertical list of 7 days
- [ ] Day view: day plan vs. spent, remaining amount, list of the day's transactions
- [ ] ‹ › step by one week / one day; Today works in every view; the selected date carries across view switches
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
