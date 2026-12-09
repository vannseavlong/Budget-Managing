# Debts page: debts and payments

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new screen and route, new service, edits shared nav/config
- **Claimed by:** (released 2026-12-08, ready for testing)
- **Worktree:** `.worktrees/debts-ui/` · **Branch:** `feat/debts-ui`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (Debt flow); API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/debts` (response shapes, `payoff` / `payoff_unreachable`, `PUT { balance }`, 409 cases)
- **Depends on:** Backend-debts (merged 2026-12-08), Frontend-savings (merged 2026-12-08; reuse its patterns)
- **Touches:** new `app/(protected)/debts/page.tsx`, new `components/debts/*` (DebtCard, DebtDialog, PaymentDialog, PaymentList), new `lib/debts-service.ts`, new `hooks/useDebts.ts`, new `types/debts.ts`, `lib/api-config.ts` (append a `DEBTS` block), `components/layout/Sidebar.tsx` (nav item), `components/savings/format.ts` (only if moving money/progress helpers to a shared `lib/` module; keep savings behaviour identical), new tests under `__tests__/`

## Goal
`/debts` lets the user add debts, record payments (linked expense on by default), update the balance from a statement, and see paid-off progress and a payoff estimate, per the plan's Debt flow.

## Gates (T2)
- [x] G1 scope (diff = Touches only; shared helpers moved to new `lib/money-format.ts`, re-exported from `components/savings/format.ts`)  - [x] G2 static (type-check clean; prettier clean)  - [x] G3 tests (39 suites / 316 tests pass, 4 new suites)  - [ ] G4 run it: **G4 not run**: needs a real Google login against a backend with a user sheet; the agent cannot drive that. Only a compile smoke was done (`next dev`, `GET /debts` 200)
- [x] G5 code review (fresh agent; no must-fix, 2 should-fix + 4 nits fixed, G2/G3 re-run)  - [x] G7 docs sync: nothing to update (no contract change; §7 row already names this task as the frontend)
- [x] G8 commits (conventional, one line, no trailer; PR message is the user's call)  - [x] G11 changelog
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
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- **Built (feat/debts-ui):** `5cf0869` feature, `7acdfbd` review fixes. Status tabs are toggle buttons (`aria-pressed`), like Savings. Kind is a 2×2 toggle group. Delete uses `confirm()` like Savings. Money/day helpers (`formatMoney`, `formatDay`, `todayDay`, `parseAmount`) now live in `lib/money-format.ts`; `components/savings/format.ts` re-exports them, so Savings is unchanged (its tests pass).
- **Balance edit:** the edit dialog prefills "Current balance" with `balance`, says it is for a new statement and that payments are kept, and sends `PUT { balance }` only when the value changed. Edit always sends `apr` / `min_payment` / `due_day` (empty = `null`, clears it).
- **Card:** "$X left", "$X of $Y paid down" (matches `progress`, which is against the original), "$Y paid so far" (Σ payments), min payment, kind / APR / due day, payoff line from `components/debts/format.ts` `payoffLine`. A paid-off debt shows a celebration and an Archive button instead of "Record payment" (the server takes no payments at a 0 balance).
- **409 handling:** `DebtsServiceError` carries message + status. "A debt with this name already exists" shows on the name field; every other 409 is a destructive toast with the server text, and the dialog stays open.
- **Cache:** writes patch the shown list, then revalidate every `debts` SWR key; linked writes also revalidate `transactions`, `transactions-range` and `categories`.
- **Review findings fixed (G5):** the card could show 100% with a few dollars still owed (the server rounds `progress` to one decimal), so it is capped at 99% while the balance is above 0; a debt added from another tab now says which tab it went to; `aria-invalid` on an invalid original amount; the duplicate-name match is `/name already exists/i`; dark-mode colour on Delete; "paid so far" line.
- **Left as is (review nits):** no client-side overpayment guard (the server's 409 "Payment exceeds the balance (N)" shows as a toast, with the raw number); no page-level test of the `updateDebt` mapping (the dialog and service are tested separately). Savings' `GoalCard` Delete item has the same missing dark-mode colour (not in Touches).
- **Not tested (for the user's G4):** the real sheet round trip (the first debt creates the `debts` / `debt_payments` tabs; the first counted payment creates the `Debt payments` category); desktop + 360 px; light + dark.
- First real-sheet check of Backend-debts happens here (its G4 was in-process only).
- Mobile bottom bar (`components/layout/Appbar.tsx`) still has no Savings / Goals / Planner / Debts link. Out of scope here; backlog follow-up.
