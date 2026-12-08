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
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom; 100 pass)  - [ ] G4 run it (browser, desktop + 360 px)
- [x] G5 code review (fresh agent; failed, fixed in `b19822a`..`32b7c74`)  - [x] G7 docs sync (no contract change)
- [ ] G8 PR message  - [x] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Status select (Received default, Pending, Cancelled) + optional expected date in add and edit
- [ ] Badges: Received, Pending, Overdue (pending + expected date past, derived), Cancelled (struck through)
- [ ] "Mark received" one-tap action on pending rows, with a loading state (existing `usePendingIds` pattern)
- [ ] Card header shows "Received $X · Pending $Y"; dashboard income figure unchanged (uses `total`)
- [ ] Works at 360 px, dark mode
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built by a parallel agent. Budget page income card: Status select (Received default, Pending, Cancelled) and an Expected date shown only for Pending; badges Received / Pending / Overdue (derived: pending with expected date before today, local time) / Cancelled (struck through); one-tap Mark received; header shows "Received $X · Pending $Y".
- G5 (fresh agent): failed on one must-fix, fixed: `useMonthIncomes` had redefined `total` as received-only, so the Budget page's Remaining and % allocated dropped pending income (a copied month would show $0). Now the hook returns `received`, `pending` and `expected`, and planning uses `expected` (labelled "expected income"; the Telegram send button says "Expected Income"). Also: date field wraps on its own row at 360 px; "today" refreshes on focus.
- Not done (backend limit): Mark received re-sends amount and source because the update endpoint requires `amount`; a stale tab could revert another device's edit. Possible backend follow-up: make `amount` optional on income update.
- Merged to main locally. G4 (browser at 360 px and desktop, light and dark) pending.
