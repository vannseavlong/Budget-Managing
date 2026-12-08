# Debts page: debts and payments

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new screen and route, new service, edits shared nav/config
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/debts-ui/` · **Branch:** `feat/debts-ui`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow); API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/debts` (response shapes, `payoff` / `payoff_unreachable`, `PUT { balance }`, 409 cases)
- **Depends on:** Backend-debts (merged 2026-12-08), Frontend-savings (merged 2026-12-08; reuse its patterns)
- **Touches:** new `app/(protected)/debts/page.tsx`, new `components/debts/*` (DebtCard, DebtDialog, PaymentDialog, PaymentList), new `lib/debts-service.ts`, new `hooks/useDebts.ts`, new `types/debts.ts`, `lib/api-config.ts` (append a `DEBTS` block), `components/layout/Sidebar.tsx` (nav item), `components/savings/format.ts` (only if moving money/progress helpers to a shared `lib/` module; keep savings behaviour identical), new tests under `__tests__/`

## Goal
`/debts` lets the user add debts, record payments (linked expense on by default), update the balance from a statement, and see paid-off progress and a payoff estimate, per the plan's Debt flow.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: only calls existing validated endpoints, no new auth or data handling. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Nav item "Debts" (Sidebar, after Savings) routes to `/debts`
- [ ] List with status tabs (active / paid off / archived, default active), same accessible button pattern as Savings; empty state "Add your first debt"
- [ ] Add / edit debt: name, kind (loan / credit card / personal / other), original amount, current balance (create defaults to original), optional APR, minimum payment, due day 1–31; 409 duplicate name inline on the name field
- [ ] Editing "Current balance" says it is for a new statement and sends `PUT { balance }`; payments are kept
- [ ] Card: name + kind, balance remaining, paid / original with progress, due day if set, payoff line: "Paid off by <Mon YYYY> (N months, $X interest)" when `payoff` is set; "Minimum payment doesn't cover the interest" when `payoff_unreachable`; nothing when there's no minimum payment
- [ ] Paid-off state (celebration like Savings achieved); archive and un-archive
- [ ] Record payment: amount, date (default today), note; "Count as spending" **on by default**; payment list newest first with edit (amount/date/note) and delete; delete tells the user the linked expense is removed too
- [ ] Every 409 in the contract (overpay, archived debt, caps, edits that break the balance) shows the server message as a toast
- [ ] Delete debt with a confirm naming the payment count; result toast uses `deleted_payments` / `deleted_transactions`
- [ ] Writes refresh the transactions and categories caches, as Savings does after its review fix
- [ ] Loading skeleton and error-with-retry match the existing pages; money formatted like Savings
- [ ] Tests: service (happy path + 409 mapping), payoff line helper (set / unreachable / null), payment dialog default "Count as spending" on, balance edit sends `balance` not `opening_balance`
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- First real-sheet check of Backend-debts happens here (its G4 was in-process only).
- Mobile bottom bar (`components/layout/Appbar.tsx`) still has no Savings / Goals / Planner / Debts link. Out of scope here; backlog follow-up.
