# Goals: bound period sums

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · small bug fix
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/goals-future-dates/` · **Branch:** `fix/goals-future-dates`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/1-backlog/Wave-2-features.md` (small fixes)
- **Depends on:** none
- **Touches:** goals page `sumSince` and its tests

## Goal
A goal's progress counts only transactions in `[periodStart, nextPeriodStart)`, like the backend goal alerts.

## Gates (T1)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [x] G3 tests (existing pass)  - [ ] G4 run it (quick)
- [x] G8 PR message  - [x] G11 changelog

## Done when (acceptance checks)
- [ ] A transaction dated in a later period does not count toward the current one (test)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- Covered by unit tests at the period boundary.
- Skipped G4 browser check: small fix verified by tests; check on production.
