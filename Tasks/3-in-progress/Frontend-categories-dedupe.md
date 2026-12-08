# Categories: remove unused page variants

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · dead code removal
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/categories-dedupe/` · **Branch:** `chore/categories-dedupe`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/1-backlog/Wave-2-features.md` (small fixes)
- **Depends on:** none
- **Touches:** `app/(protected)/categories/page-new.tsx`, `new-page.tsx`

## Goal
Delete the unused categories page variants after confirming nothing routes to or imports them.

## Gates (T1)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (existing pass)  - [ ] G4 run it (quick)
- [ ] G8 PR message  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Only `categories/page.tsx` remains; build and tests pass
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
