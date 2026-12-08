# Savings page: pots, deposits and withdrawals

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new screen and route, new service, edits shared nav/config
- **Claimed by:** (released 2026-12-08, ready for testing)
- **Worktree:** `.worktrees/savings-ui/` · **Branch:** `feat/savings-ui`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (flow, decisions); API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/savings` (response shapes, 409 cases, caps)
- **Depends on:** Backend-savings (merged 2026-12-08)
- **Touches:** new `app/(protected)/savings/page.tsx`, new `components/savings/*` (GoalCard, GoalDialog, EntryDialog, EntryList), new `lib/savings-service.ts`, new `hooks/useSavings.ts`, new `types/savings.ts`, `lib/api-config.ts` (append a `SAVINGS` block), `components/layout/Sidebar.tsx` (nav item), `app/(protected)/goals/page.tsx` + `components/common/EditGoalDialog.tsx` (drop the dead `'Savings Goal'` type only), new tests under `__tests__/`

## Goal
`/savings` lets the user create pots, add deposits and withdrawals (with optional "Count as spending"), and see balance, progress and "Save $X/month to reach it", per the plan's Savings flow.

## Gates (T2)
- [x] G1 scope (diff = Touches only, plus `components/savings/format.ts` display helper)  - [x] G2 static (type-check clean; prettier clean)  - [x] G3 tests (35 suites / 291 tests pass, 4 new suites)  - [ ] G4 run it: **G4 not run**: needs a real Google login against a backend with a user sheet; the agent cannot drive that. Only a compile smoke was done (`next dev`, `GET /savings` 200)
- [x] G5 code review (fresh agent; no must-fix, should-fix items fixed, G2/G3 re-run)  - [x] G7 docs sync: nothing to update (no contract change; §7 row already names this task as the frontend)
- [x] G8 commits (conventional, one line, no trailer; PR message is the user's call)  - [x] G11 changelog
- G6 not required: only calls existing validated endpoints, no new auth or data handling. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Nav item "Savings" (Sidebar, after Goals) routes to `/savings`
- [ ] List of pots with a status filter (active / achieved / archived, default active); empty state with "Create your first pot"
- [ ] Create / edit pot: name, emoji, target amount, optional target date; 409 duplicate name shown inline on the name field
- [ ] Card: emoji + name, balance / target, progress ring (`components/ui/circular-progress.tsx`), remaining, and "Save $X/month to reach it" when `monthly_needed` is not null; `progress` above 100 still renders sanely
- [ ] Achieved pot shows a celebration state; archive and un-archive (`status: 'archived' | 'active'`)
- [ ] Add entry: deposit / withdrawal, amount, date (defaults to today), note; "Count as spending" checkbox, deposits only, **off by default**
- [ ] Entry list on the pot (newest first) with edit (amount/date/note; type locked) and delete; deleting tells the user a linked expense is removed too
- [ ] Every 409 from the contract (over-withdrawal, archived pot, balance below 0 on edit/delete, caps) shows the server message as a toast, nothing breaks
- [ ] Delete pot with a confirm that names how many entries go with it; result toast uses `deleted_entries` / `deleted_transactions`
- [ ] Loading skeleton and error-with-retry match the existing pages; money formatted like the rest of the app
- [ ] `'Savings Goal'` removed from the Goals type unions (it has no backend type and no option in the picker)
- [ ] Tests: service (happy path + 409 mapping), monthly-needed / progress display helper, entry dialog toggling "Count as spending" off for withdrawals
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-08)

## Notes
- **Built (feat/savings-ui):** `f88635d` feature, `34f3f7e` review fixes. Status filter is toggle buttons (`aria-pressed`). Pot delete uses `confirm()` like Goals. Money is `$12` / `$12.50` (cents only when present), via a savings-local `formatMoney`.
- **409 handling:** `SavingsServiceError` carries the server message + status. A duplicate-name 409 shows on the name field; every other 409 (cap, over-withdrawal, archived pot, balance below 0) is a destructive toast with the server text, and the dialog stays open.
- **Cache:** writes patch the shown list, then revalidate every `savings` SWR key. Writes that touch a linked expense also revalidate `transactions`, `transactions-range` and `categories` (the first "count as spending" creates the Savings category).
- **Review findings fixed (G5):** stale transaction/category caches after linked writes; `99.5%` showing as `100%`; "reached target" note lost when count-as-spending was on, and pots silently leaving the tab (the toast now says "Moved to Achieved/Active"); money format; "Due now" wording for `months_left: 0` (also true on the target day); tab/radio ARIA replaced with `aria-pressed`; balance shown for withdrawals; no dot on an empty ring.
- **Left as is (review nits):** a 400 shows "Validation error" (client checks make it rare); other status tabs can flash cached data for a moment before revalidating.
- **Not tested (for the user's G4):** real sheet round trip (first pot creates the `savings_goals` / `savings_entries` tabs), desktop + 360 px, light + dark, the CircularProgress stroke overrides in both themes. There is no Savings entry in the mobile `Appbar` (5 items; not in Touches), so at 360 px `/savings` is only reachable by URL unless the Sidebar shows there.
- First real-sheet check of Backend-savings happens here (its G4 was in-process only): creating the first pot creates the `savings_goals` / `savings_entries` tabs in the user's sheet.
- Tracker rows with `source = savings` can't be edited there (409). If Tracker shows an edit/delete action on them, surface the server message; a proper "Open in Savings" link is backlog, not this task.
