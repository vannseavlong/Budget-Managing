# Summary trends

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature on an existing screen
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/summary-trends/` · **Branch:** `feat/summary-trends`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §3
- **Depends on:** none
- **Touches:** `app/(protected)/summary/page.tsx`, new `components/charts/*Trend*`, new hooks/tests as needed

## Goal
Trends on the Summary page per the plan's §3.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: reads existing validated endpoints only. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Everything §3 of the plan lists
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
