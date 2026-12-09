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
- [x] G1 scope  - [x] G2 static (type-check 0 errors, prettier on changed files)  - [x] G3 tests (490/490; 7 suites updated, `test-utils/select.ts` helper, Radix jsdom polyfills)  - [x] G4 run it (local, logged in: Tracker Repeat → "Starts on", income status, Savings tabs on desktop; Tracker/Budget/Savings/Debts/Planner at 390 px, no overflow)
- [x] G5 code review (fresh agent: no must-fix; fixed Appbar/AccountMenu padding, planner toggle spacing, title wrap, empty-category select, emoji hover)  - [ ] G7 docs sync (CLAUDE.md frontend note if useful)
- [x] G8 commits  - [x] G11 changelog
- G6 not required: no auth, data or input-handling change. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [x] No native `<select>` outside `components/ui/`: Tracker Repeat, income status (`MonthlyIncomeCard`), recurring frequency, CSV import column mapping and categories use `Select`
- [x] No native checkbox/radio outside `components/ui/`: "Count as spending" (Savings, Debts) and CSV import ticks/options use `Checkbox` / `RadioGroup`
- [x] Savings/Debts/Tracker status tabs and Planner view/period switches use `ToggleGroup` (deposit/withdrawal, debt kind and recurring frequency already used shadcn `Button` with `aria-pressed`; kept)
- [x] Raw `<button>`s use `Button` (Planner header, category dialogs, Savings/Debts/Tracker pages, More and account menu triggers). Exceptions: debug-token page (dev only) and the Planner Week/Month day cells, which are full calendar grid cells with custom layouts
- [x] Hidden file input for CSV import stays (triggered by a `Button`)
- [x] Desktop and 390 px look unchanged or better; keyboard and screen-reader labels kept
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)
