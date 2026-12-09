# Dashboard: saved and debt paid this month

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · feature on a shared screen (Dashboard)
- **Claimed by:** (released 2026-12-09, ready for testing)
- **Worktree:** `.worktrees/dashboard-savings-debt/` · **Branch:** `feat/dashboard-savings-debt`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow step 5); API contracts: `docs/BACKEND_REBUILD_PLAN.md` §7 rows `/api/v1/savings` and `/api/v1/debts`
- **Depends on:** Frontend-debts (merged 2026-12-09), Frontend-savings (merged), Frontend-dashboard-plan-chart (merged)
- **Touches:** `app/(protected)/dashboard/page.tsx` (add the row), new `components/common/DashboardSavingsDebtCard.tsx` (or reuse `DashboardStatCard`), new `hooks/useMonthSavingsDebt.ts`, new `lib/savings-debt-month.ts` (pure month totals), new tests under `__tests__/`. Reuse, don't edit: `lib/savings-service.ts`, `lib/debts-service.ts`, `lib/money-format.ts`, `hooks/usePeriod.ts`

## Goal
The Dashboard shows, for the selected month, "Saved this month" (net deposits − withdrawals across pots) and "Debt paid this month" (sum of debt payments), each linking to its page.

## Gates (T2)
- [x] G1 scope (Touches only, plus a one-line `jest.mock` of the new hook in 3 existing tests that render the Dashboard; see Notes)  - [x] G2 static (type-check clean; prettier clean)  - [x] G3 tests (47 suites / 383 tests pass; 3 new suites)  - [ ] G4 run it: **G4 not run**: needs a real Google login against a backend with a user sheet; the agent cannot drive that (no browser pass at desktop / 360 px / light / dark)
- [x] G5 code review (fresh agent; no must-fix, 2 should-fix + 5 nits fixed, G2/G3 re-run)  - [x] G7 docs sync: nothing to update (no contract or shared-component change; only new files plus the page)
- [x] G8 commits (conventional, one line, no trailer; PR message is the user's call)  - [x] G11 changelog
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
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- **Decision (planning, 2026-12-09):** no backend change in this task. Per-item fetching is fine for typical users (a handful of pots/debts); the 20-item fallback stops one Dashboard load from firing up to 200 Sheets reads. Follow-up for the backlog if it matters: `GET /savings/summary?month=` and `GET /debts/summary?month=` (T3, backend).
- Parallel with Frontend-csv-import: no shared files.
- **Built (feat/dashboard-savings-debt):** `26e97fb` feature, `3785d53` review fixes. New `lib/savings-debt-month.ts` (pure month totals, 20-item check, a shared 4-at-a-time limiter), `hooks/useMonthSavingsDebt.ts`, `components/common/DashboardSavingsDebtCard.tsx`; the page renders the row between the stat cards and Plan vs Actual.
- **SWR, not React Query:** the app uses SWR. Keys start with `'savings'` / `'debts'` (`['savings','list','all']`, `['savings','month-entries',...ids]`, same for debts), so every write on the Savings/Debts pages (which revalidate those prefixes) refreshes the row. Entries/payments are cached per set of items, not per month, so switching months reuses them (tested).
- **Deviation (review should-fix):** the "skip items created after the month ends" rule was dropped. The API accepts back-dated entries/payments, so skipping lost real data (a pot created Dec 5 with a deposit dated Nov 20), and a month-dependent id set changed the cache key and refetched items already cached. Every item is fetched once (still ≤ 20, 4 at a time) and serves every month.
- **Decisions:** the 20-item check counts all listed pots + debts (all statuses). Above it, tiles show "—" with "Open Savings" / "Open Debts · N debts, $X still owed" (the list balances are still shown). "Debt paid" sub-line says "All paid off" when no debt is active. Any failed load (either list, entries or payments) shows one small error strip with Retry in place of the row; the rest of the Dashboard is untouched (tested). The row has its own `h-24` skeleton (same as the stat cards) and does not hold the page skeleton.
- **Review findings fixed (G5):** back-dated data / cache key (above); cross-page staleness test added; `-0` shown as "-$0"; limiter slot leaked on a synchronous throw; skeleton `role="status"`; "—" no longer read as "em dash"; "0 debts, $0 still owed" → "All paid off".
- **Left as is:** `DashboardSkeleton` has no placeholder for the new row (it is "reuse, don't edit"), so a short layout shift when the page finishes loading and the row is still fetching; a failure on one side replaces both tiles (spec allows it).
- **Touched outside Touches:** `__tests__/components/DashboardPlanChart.test.tsx`, `shared-period-pages.test.tsx`, `shared-period-timezone.test.tsx` each get a `jest.mock('@/hooks/useMonthSavingsDebt')` (they render the Dashboard), as the plan-chart task did for `usePlanVsActual`.
- **Not tested (for the user's G4):** real sheet round trip, desktop + 360 px, light + dark, the link tiles' hover/focus look.
