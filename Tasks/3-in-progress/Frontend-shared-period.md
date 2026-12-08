# Shared period: Tracker defaults to this month, synced with Dashboard

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new shared provider, edits shared component (`TransactionTable`) across 2 pages
- **Worktree:** `.worktrees/shared-period/` · **Branch:** `feat/shared-period`
- **Docs:** `Tasks/_plans/Cross-period-filter.md`
- **Depends on:** Frontend-date-range-picker
- **Touches:** new `components/providers/period-provider.tsx`, new `hooks/usePeriod.ts`, `app/(protected)/layout.tsx` (wrap provider), `components/common/TransactionTable.tsx`, `app/(protected)/tracker/page.tsx`, `app/(protected)/dashboard/page.tsx`, new tests

## Goal
One selected period for Tracker and Dashboard, defaulting to the current month and kept across navigation and reloads (sessionStorage).

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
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
