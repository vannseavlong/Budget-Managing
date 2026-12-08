# Income status on the Budget page

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · edits shared service/types, new UI states
- **Worktree:** `.worktrees/income-status-ui/` · **Branch:** `feat/income-status-ui`
- **Docs:** `Tasks/_plans/Cross-budget-income.md`
- **Depends on:** Backend-income-status
- **Touches:** `components/budget/MonthlyIncomeCard.tsx`, `lib/budgets-service.ts`, income types in `types/`, income hook (where `useIncomeSum` lives), new tests under `__tests__/`

## Goal
Add/edit income with a status and expected date; rows show a badge; pending incomes can be marked received in one tap.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Status select (Received default, Pending, Cancelled) + optional expected date in add and edit
- [ ] Badges: Received, Pending, Overdue (pending + expected date past, derived), Cancelled (struck through)
- [ ] "Mark received" one-tap action on pending rows, with a loading state (existing `usePendingIds` pattern)
- [ ] Card header shows "Received $X · Pending $Y"; dashboard income figure unchanged (uses `total`)
- [ ] Works at 360 px, dark mode
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
