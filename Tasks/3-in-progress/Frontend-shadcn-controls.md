# Replace hand-written form controls with shared shadcn components

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new shared UI components, new dependencies, refactor across many files
- **Claimed by:** Claude Code (main session), 2026-12-09
- **Worktree:** `.worktrees/shadcn-controls/` · **Branch:** `refactor/shadcn-controls`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 ("make all the components shadcn reuse, not raw code", e.g. income status and Repeat dropdowns)
- **Depends on:** none (nav, tracker-date and daily-chart branches merged first)
- **Touches:** new `components/ui/{select,checkbox,radio-group,toggle-group,toggle}.tsx`, `apps/frontend/package.json` + `pnpm-lock.yaml` (`@radix-ui/react-select`, `-checkbox`, `-radio-group`, `-toggle-group`, `-toggle`), every call site below, and the tests that drive them

## Goal
Every dropdown, checkbox, radio, toggle and button in the app comes from `components/ui/` (shadcn), so they look and behave the same and nobody hand-rolls one again.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (type-check, prettier)  - [ ] G3 tests (existing updated + new for the primitives' use)  - [ ] G4 run it (local, logged in, desktop + 390 px)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (CLAUDE.md frontend note if useful)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth, data or input-handling change. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] No native `<select>` outside `components/ui/`: Tracker Repeat, income status (`MonthlyIncomeCard`), recurring frequency, CSV import column mapping and categories use `Select`
- [ ] No native checkbox/radio outside `components/ui/`: "Count as spending" (Savings, Debts) and CSV import ticks/options use `Checkbox` / `RadioGroup`
- [ ] Savings/Debts status tabs and deposit/withdrawal switch use `ToggleGroup`
- [ ] Raw `<button>`s use `Button` (Planner header and cells, category dialogs, Savings/Debts/Tracker pages, More and account menu triggers); the debug-token page is dev-only and left alone
- [ ] Hidden file input for CSV import stays (triggered by a `Button`)
- [ ] Desktop and 390 px look unchanged or better; keyboard and screen-reader labels kept
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
