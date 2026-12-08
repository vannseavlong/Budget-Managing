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
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (existing pass)  - [ ] G4 run it (quick)
- [ ] G8 PR message  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] A transaction dated in a later period does not count toward the current one (test)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
