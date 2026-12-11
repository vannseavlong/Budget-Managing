# Audit and fix light/dark theme contrast

- **Repo:** Budget-Managing (apps/frontend)
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared modules (`globals.css` theme tokens, `toaster`), ~30 files
- **Claimed by:** Claude
- **Worktree:** main checkout (single-task session) · **Branch:** `fix/theme-contrast-audit`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** none
- **Depends on:** none (PR #25 date pickers touches some of the same dialogs; small text-level overlap only)
- **Touches:** `app/globals.css`, `components/ui/toaster.tsx`, `components/common/*`, `components/charts/SpendingPieChart.tsx`, `components/{savings,debts,planner,import,recurring,summary}/*`, `app/(protected)/*/page.tsx`, `app/(auth)/*`, `app/auth/callback`, `app/page.tsx`

## Goal
Every page, dialog, menu, chart, toast and form reads well in both light and dark mode; status colours come from theme tokens instead of hard-coded Tailwind colours.

## Gates
- [x] G1 scope  - [x] G2 static (type-check, prettier)  - [x] G3 tests (full frontend suite 503/503; no new logic)
- [x] G4 run it: Playwright + Chrome against `next dev` with a mocked API, 11 pages + 14 dialogs/menus/toasts, light and dark, desktop and 390px
- [x] G5 code review (fresh review, no findings)  - [x] G7 docs sync (no contract change)
- [x] G8 PR message  - [x] G11 changelog
- Skipped G6: no auth, data or input handling changed. Skipped G9/G10: not required for T2

## Done when (acceptance checks)
- [x] Budget "Spent" status buttons readable in dark mode
- [x] Delete items in menus use the destructive token (readable in dark)
- [x] Summary KPIs, trend icons and Telegram button use theme tokens; category dots match the trends chart
- [x] Native date/file inputs and scrollbars follow the theme (`color-scheme`)
- [x] New `success` / `warning` tokens; paired `red/green/amber` text classes moved onto tokens
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
