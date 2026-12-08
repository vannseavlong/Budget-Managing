# "Copy from last month" on the Budget page

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new feature on an existing screen, edits shared service/config
- **Worktree:** `.worktrees/budget-copy-ui/` · **Branch:** `feat/budget-copy-ui`
- **Docs:** `Tasks/_plans/Cross-budget-income.md`
- **Depends on:** Frontend-income-status (same `budgets-service.ts`), Backend-budget-copy
- **Touches:** `app/(protected)/budget/page.tsx`, `lib/budgets-service.ts`, `lib/api-config.ts` (append one endpoint; `Frontend-planner-month` also appends, so rebase if second)

## Goal
An empty month offers "Copy from {previous month}" (with "include incomes" checked) and a menu action to copy from any month.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Empty-state button copies the previous month; the menu action opens a dialog with a `MonthYearPicker` source
- [ ] Button shows a loading state; success toast "Copied N items"; 404/409 shown as friendly toasts
- [ ] Page data refreshes after copy (no reload)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
