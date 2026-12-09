# Dashboard: saved and debt paid this month

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · feature on a shared screen (Dashboard)
- **Claimed by:** Claude Code (parallel agent), 2026-12-09
- **Worktree:** `.worktrees/dashboard-savings-debt/` · **Branch:** `feat/dashboard-savings-debt`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow step 5); API contracts: `docs/BACKEND_REBUILD_PLAN.md` §7 rows `/api/v1/savings` and `/api/v1/debts`
- **Depends on:** Frontend-debts (merged 2026-12-09), Frontend-savings (merged), Frontend-dashboard-plan-chart (merged)
- **Touches:** `app/(protected)/dashboard/page.tsx` (add the row), new `components/common/DashboardSavingsDebtCard.tsx` (or reuse `DashboardStatCard`), new `hooks/useMonthSavingsDebt.ts`, new `lib/savings-debt-month.ts` (pure month totals), new tests under `__tests__/`. Reuse, don't edit: `lib/savings-service.ts`, `lib/debts-service.ts`, `lib/money-format.ts`, `hooks/usePeriod.ts`

## Goal
The Dashboard shows, for the selected month, "Saved this month" (net deposits − withdrawals across pots) and "Debt paid this month" (sum of debt payments), each linking to its page.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: read-only calls to existing validated endpoints. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Row under the stat cards, following the selected month from `usePeriod` (same as the rest of the Dashboard)
- [ ] **Saved this month**: Σ deposits − Σ withdrawals dated in the month, across every pot (all statuses: list without `status`); negative shown as a net withdrawal; links to `/savings`
- [ ] **Debt paid this month**: Σ payments dated in the month across every debt (all statuses); a sub-line "N debts, $X still owed" from the list's `balance` of active debts; links to `/debts`
- [ ] Data: the list endpoints don't return entries or payments, so fetch `GET /savings/:id/entries` and `GET /debts/:id/payments` per item, at most 4 requests at a time, through React Query so revisiting the month is cached. Skip items created after the month ends (`created_at`). If there are more than 20 pots + debts, show the totals as "—" with "Open Savings / Debts" links instead of fetching (decision below)
- [ ] Empty states: no pots → "Start a savings pot" link; no debts → "Track a debt" link; both empty → one compact card, not two empty ones
- [ ] Loading skeleton matches the other Dashboard cards; an error in this row shows a small retry and never breaks the rest of the Dashboard
- [ ] Day boundaries: entries/payments use `YYYY-MM-DD` days, compared as strings against the month (no timezone shift)
- [ ] Tests: month totals (deposits, withdrawals, payments, month edges), the 20-item fallback, empty states, error isolation
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- **Decision (planning, 2026-12-09):** no backend change in this task. Per-item fetching is fine for typical users (a handful of pots/debts); the 20-item fallback stops one Dashboard load from firing up to 200 Sheets reads. Follow-up for the backlog if it matters: `GET /savings/summary?month=` and `GET /debts/summary?month=` (T3, backend).
- Parallel with Frontend-csv-import: no shared files.
