# Savings page: pots, deposits and withdrawals

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new screen and route, new service, edits shared nav/config
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/savings-ui/` · **Branch:** `feat/savings-ui`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md` (flow, decisions); API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/savings` (response shapes, 409 cases, caps)
- **Depends on:** Backend-savings (merged 2026-12-08)
- **Touches:** new `app/(protected)/savings/page.tsx`, new `components/savings/*` (GoalCard, GoalDialog, EntryDialog, EntryList), new `lib/savings-service.ts`, new `hooks/useSavings.ts`, new `types/savings.ts`, `lib/api-config.ts` (append a `SAVINGS` block), `components/layout/Sidebar.tsx` (nav item), `app/(protected)/goals/page.tsx` + `components/common/EditGoalDialog.tsx` (drop the dead `'Savings Goal'` type only), new tests under `__tests__/`

## Goal
`/savings` lets the user create pots, add deposits and withdrawals (with optional "Count as spending"), and see balance, progress and "Save $X/month to reach it", per the plan's Savings flow.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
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
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- First real-sheet check of Backend-savings happens here (its G4 was in-process only): creating the first pot creates the `savings_goals` / `savings_entries` tabs in the user's sheet.
- Tracker rows with `source = savings` can't be edited there (409). If Tracker shows an edit/delete action on them, surface the server message; a proper "Open in Savings" link is backlog, not this task.
