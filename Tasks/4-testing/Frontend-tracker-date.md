# Tracker: pick the date when adding a transaction

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · one field on an existing form, no new endpoint
- **Claimed by:** (released 2026-12-09, ready for merge)
- **Worktree:** `.worktrees/tracker-date/` · **Branch:** `feat/tracker-date`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 ("I forget to track a thing ytd … add in today for ytd spend")
- **Depends on:** none
- **Touches:** `app/(protected)/tracker/page.tsx`, `lib/money-format.ts` (`timestampForDay`, `shortDayLabel`), new `__tests__/components/TrackerDate.test.tsx`

## Goal
The Tracker add form has a Date field (default today) so a forgotten spend can be logged on the day it happened.

## Gates (T1)
- [x] G1 scope  - [x] G2 static (type-check, prettier)  - [x] G3 tests (8 new in `TrackerDate.test.tsx`; full suite 469/469)  - [x] G4 run it (local, logged in: desktop 1280 and a 390 px frame; form only, no real transaction saved)
- [x] G8 commits  - [x] G11 changelog
- G5/G6 not required for T1 (no auth/data-handling change; backend already accepts any ISO date). G7: none.

## Done when (acceptance checks)
- [x] One date field: "Date" for a one-off, "Starts on" when Repeat is set (same value); defaults to today and resets to today after adding
- [x] Today keeps the current time; another day is sent as that day at the current local time of day
- [x] An invalid or empty date disables Add
- [x] Toast names the day when it isn't today ("Added to Dec 8")
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- The date picker is the same field Repeat used for "Starts on"; its label switches. After adding, it goes back to today.
- Layout: with the date always shown, the add form is 3 columns (two rows) up to 1536 px and one row of 6 above; at 1280 px six columns cut off the Category button. Phones stack it.
- G4 didn't submit a transaction (it would write to the real sheet); saving on another day is covered by the tests.
- A fresh worktree install hoisted @types/react 18 and broke type-check in two untouched tests; `pnpm install --frozen-lockfile --force` fixed it (no lockfile change). Environment only.
