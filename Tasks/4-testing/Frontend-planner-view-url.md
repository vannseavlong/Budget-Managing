# Keep the Planner view in the URL

- **Repo:** Budget-Managing (apps/frontend)
- **Owner:** SNLRLONG
- **Tier:** T1 · small UI change on one page, no new route or shared module
- **Claimed by:** Claude
- **Worktree:** main checkout (single-task session) · **Branch:** `feat/planner-view-url`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** none
- **Depends on:** none
- **Touches:** `app/(protected)/planner/page.tsx`, `__tests__/components/Planner*.test.tsx`

## Goal
Reloading `/planner` keeps the Day, Week or Month view: the view lives in a `?view=` search param.

## Gates
- [x] G1 scope  - [x] G2 static (type-check, prettier, `next build`)  - [x] G3 tests (29/29 planner tests, 3 new)
- [ ] G4 run it: not run in a browser; covered by tests
- [x] G8 PR message  - [x] G11 changelog
- Skipped G5–G7, G9, G10: not required for T1

## Done when (acceptance checks)
- [x] Switching view writes `?view=day|week|month` without a navigation or history entry; other params are kept
- [x] Opening `/planner?view=week` (or reloading) shows that view
- [x] A missing or unknown `?view=` falls back to Month
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
