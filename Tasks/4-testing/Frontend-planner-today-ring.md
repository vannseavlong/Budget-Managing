# Soften the Planner's today outline

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · UI tweak in two Planner components, no logic change
- **Claimed by:** Claude (project thread "Soften Planner active day border")
- **Worktree:** cloud clone · **Branch:** `fix/planner-today-ring`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** none
- **Depends on:** none
- **Touches:** `components/planner/MonthGrid.tsx`, `components/planner/WeekView.tsx`

## Goal
Today's cell in the Planner Month and Week views had a 2px full-strength `ring-primary` outline, which is near-white in dark mode and looked aggressive. Make it a 1px outline at 30% opacity, and keep today readable through the primary-coloured (and, in Month, bold) day number.

## Decisions
- Month and Week views: `ring-2 ring-primary` becomes `ring-1 ring-primary/30`. The selected day keeps its `bg-accent` fill.
- Day view has no per-day outline, so nothing changes there.
- Mini calendar rail (shadcn `Calendar`) marks today with a soft `bg-accent` and the selected day with a filled chip, not a border; left as is so the date picker stays consistent elsewhere.

## Gates
- [x] G1 scope
- [x] G2 static: prettier clean; `pnpm run type-check` shows the same 2 errors in Planner test files as `main` (React types in test helpers), none new
- [x] G3 tests: Planner suites 29/29 pass
- [ ] G4 run it: not run against a live backend (protected page needs a signed-in Google account)
- [x] G8 PR message
- [x] G11 changelog

## Done when (acceptance checks)
- [x] Today reads as today in light and dark without a heavy outline
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
