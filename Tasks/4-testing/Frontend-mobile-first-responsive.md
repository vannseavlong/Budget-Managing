# Make the frontend mobile-first

- **Repo:** Budget-Managing (`apps/frontend`)
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared modules (`components/ui/*`, app shell layout), refactor over 5 files / ~450 changed lines
- **Claimed by:** Claude (project thread "Improve mobile-first responsiveness")
- **Worktree:** `.worktrees/mobile-first/` · **Branch:** `feat/mobile-first-responsive`
- **Started / updated:** 2026-12-07 / 2026-12-07
- **Docs:** none
- **Depends on:** none
- **Touches:** `apps/frontend/app/(protected)/*`, `apps/frontend/app/(auth)/{login,signup}`, `apps/frontend/app/layout.tsx`, `apps/frontend/app/globals.css`, `apps/frontend/components/{ui,layout,common,budget,charts}/*`

## Goal
Audit the UI at phone widths (360–430px) plus tablet/desktop and fix layout so it is designed for phones first, without regressing tablet and desktop.

## Audit findings (Playwright, mocked API, 360/390/430/768/1280)
- The protected layout rendered every page twice (one hidden desktop tree, one hidden mobile tree), so each page mounted and fetched twice.
- Mobile scrolling was trapped inside an `h-screen` inner box: the browser bar never collapses, `100vh` is taller than the visible area on iOS, and `pb-16` was shorter than the bottom nav, so the last row sat under it. No safe-area handling for notched phones.
- Tables on Tracker, Summary and Categories squeezed 4–6 columns into 300px: overlapping text on Summary, only the name column visible on Tracker.
- Many tap targets under 40px (icon buttons 32px, `size="sm"` buttons 32px, nav header icons 36px, month-picker arrows 28px).
- Dialogs were edge-to-edge on phones with no max height (tall forms could not scroll).
- Long email overflowed the Settings page sideways (36px horizontal scroll).
- Install-app banner sat on top of the bottom nav.
- Stat cards were ~130px tall each on phones; pie chart legend overflowed its card; header actions wrapped awkwardly.
- At 768px the sidebar left too little room for 3-up stat cards and wide tables (values truncated to "$135…").

## Gates
- [x] G1 scope: only frontend UI files listed in Touches
- [x] G2 static: `tsc --noEmit` clean; prettier applied to files that were already formatted (several touched files were not prettier-clean before this change and were left as-is to keep the diff reviewable)
- [x] G3 tests: existing jest suites pass (31/31). Skipped new tests: change is layout/CSS only, no new logic.
- [x] G4 run it: Playwright screenshots of every route at 360/390/430/768/1280 with mocked API, plus the edit dialog at 360x640. No horizontal overflow at any width.
- [x] G5 code review: separate review run on the staged diff, no correctness findings
- Skipped G6: no auth, data or input-handling changes.
- Skipped G7: no contracts or architecture docs affected.
- [x] G8 PR message
- [ ] G9 human review (optional for T2)
- [ ] G11 changelog (added in this PR)

## Done when (acceptance checks)
- [x] No horizontal scroll at 360px on any route
- [x] Bottom nav never covers content; respects safe areas
- [x] Tap targets ≥ 40px on phones for all buttons and icon buttons
- [x] Tables readable on phones (card/list layout below `md`/`lg`)
- [x] Tablet (768) and desktop (1280) checked for regressions
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
