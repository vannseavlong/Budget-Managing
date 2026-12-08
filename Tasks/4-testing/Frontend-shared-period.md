# Shared period: Tracker defaults to this month, synced with Dashboard

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new shared provider, edits shared component (`TransactionTable`) across 2 pages
- **Worktree:** `.worktrees/shared-period/` · **Branch:** `feat/shared-period`
- **Docs:** `Tasks/_plans/Cross-period-filter.md`
- **Depends on:** Frontend-date-range-picker
- **Touches:** new `components/providers/period-provider.tsx`, new `hooks/usePeriod.ts`, `app/(protected)/layout.tsx` (wrap provider), `components/common/TransactionTable.tsx`, `app/(protected)/tracker/page.tsx`, `app/(protected)/dashboard/page.tsx`, new tests; also new `test-utils/jsdom-timezone-environment.js` (opt-in per suite, for the timezone test)

## Goal
One selected period for Tracker and Dashboard, defaulting to the current month and kept across navigation and reloads (sessionStorage).

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent)  - [x] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Opening Tracker shows the current month, not All time
- [ ] Tracker filter uses `DateRangePicker`; filtering is inclusive by local day
- [ ] Picking a month on Dashboard → Tracker shows that month, and vice versa; a non-month range on Tracker → Dashboard shows the month of the range end
- [ ] Reload keeps the period for the session; a new session starts at this month
- [ ] Empty period shows "No transactions in this period" + "Show all time"
- [ ] Existing TransactionTable/tracker tests updated, new provider tests
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built by a parallel agent. Period lives in the protected layout, defaults to This month, saved in sessionStorage `budget.period` (presets recomputed from today, custom ranges restored, bad values → this month). Tracker uses the range picker and filters by the user's local day (was UTC slicing, which could put a transaction on the wrong day). Dashboard keeps its month picker: picking a month sets the shared period to that month; a non-month range shows the month it ends in; All time shows this month.
- G5 (fresh agent): pass. Fixes: the "no transactions in this period / Show all time" message now only shows when the period (not search/category) empties the list, else "No matching transactions" + Clear filters; invalid saved dates like 2026-02-31 fall back; timezone test (Asia/Tokyo) proves Tracker and Dashboard agree. 111 tests in the branch.
- Known: "This month" is recomputed only on reload if a tab stays open across a month boundary.
- Merged to main locally. G4 (desktop + 360 px, light + dark) pending.
