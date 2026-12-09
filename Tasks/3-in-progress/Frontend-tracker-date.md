# Tracker: pick the date when adding a transaction

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · one field on an existing form, no new endpoint
- **Claimed by:** Claude Code (main session), 2026-12-09
- **Worktree:** `.worktrees/tracker-date/` · **Branch:** `feat/tracker-date`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 ("I forget to track a thing ytd … add in today for ytd spend")
- **Depends on:** none
- **Touches:** `app/(protected)/tracker/page.tsx`, `__tests__/components/TrackerRecurring.test.tsx` (or a new `TrackerDate.test.tsx`)

## Goal
The Tracker add form has a Date field (default today) so a forgotten spend can be logged on the day it happened.

## Gates (T1)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (existing pass; new test for the date)  - [ ] G4 run it (quick, local)
- [ ] G8 PR message  - [ ] G11 changelog
- G5/G6 not required for T1 (no auth/data-handling change; backend already accepts any ISO date). G7: none.

## Done when (acceptance checks)
- [ ] One date field: "Date" for a one-off, "Starts on" when Repeat is set (same value); defaults to today and resets to today after adding
- [ ] Today keeps the current time; another day is sent as that day at the current local time of day
- [ ] An invalid or empty date disables Add
- [ ] Toast names the day when it isn't today ("Added to Dec 8")
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
