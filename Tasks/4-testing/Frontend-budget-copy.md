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
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px)
- [x] G5 code review (fresh agent; no must-fix, should-fixes applied)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Empty-state button copies the previous month; the menu action opens a dialog with a `MonthYearPicker` source
- [ ] Button shows a loading state; success toast "Copied N items"; 404/409 shown as friendly toasts
- [ ] Page data refreshes after copy (no reload)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4 not run: no browser pass yet; check on production after deploy.
- G5 fixes: timeouts, network errors and 5xx refresh the target month (the copy may have landed); a skipped income copy refreshes incomes; the menu uses onSelect; the source picker is labelled; tests cover the response-only render, the timeout and the January wrap.
- Open nits: the busy 409 is matched on message text (needs a backend code); the empty state checks only the month's first budget.
- G9 skipped: the user asked to merge straight to main.
