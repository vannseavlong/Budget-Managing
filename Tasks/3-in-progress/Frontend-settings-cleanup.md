# Settings: token key and leftover password modal

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · small bug fix on one page
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/settings-cleanup/` · **Branch:** `fix/settings-cleanup`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/1-backlog/Wave-2-features.md` (small fixes)
- **Depends on:** none
- **Touches:** `app/(protected)/settings/page.tsx`, onboarding modal component if separate

## Goal
Settings reads the JWT from `auth_token` (via the shared http client where possible) and the OTP-era username/password onboarding modal is removed.

## Gates (T1)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (existing pass)  - [ ] G4 run it (quick)
- [ ] G8 PR message  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] No fetch on Settings sends `Bearer null`
- [ ] No username/password modal remains
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
