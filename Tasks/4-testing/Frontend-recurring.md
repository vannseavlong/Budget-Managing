# Recurring transactions in Tracker + catch-up run on app open

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature, new service, edits shared layout and config
- **Claimed by:** (released 2026-12-09)
- **Worktree:** `.worktrees/recurring-ui/` · **Branch:** `feat/recurring-ui`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §1; API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/recurring` (rule shape, `next_date`, 409 "busy", `run` response with `has_more` / `rules_skipped`, 429); `Tasks/4-testing/Backend-recurring.md` notes
- **Depends on:** Backend-recurring (merged 2026-12-09), Frontend-shared-period (merged)
- **Touches:** `app/(protected)/tracker/page.tsx` (Repeat option in the add form, Recurring tab), new `components/recurring/*` (RecurringList, RecurringRuleDialog, RecurringRunner), new `lib/recurring-service.ts`, new `hooks/useRecurring.ts`, new `types/recurring.ts`, `lib/api-config.ts` (append a `RECURRING` block), `app/(protected)/layout.tsx` (mount `RecurringRunner` only), new tests under `__tests__/`

## Goal
Users set a transaction to repeat from Tracker, manage their rules in a Recurring tab, and due occurrences are created automatically once per session when the app opens.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 commits (PR message at merge)  - [x] G11 changelog
- G4 not run: no browser session with a real Google login / real sheet available to the agent. Left for the user (see Notes).
- G7: no doc change needed; the `/api/v1/recurring` row in `docs/BACKEND_REBUILD_PLAN.md` §7 already says the frontend runs `run` once per session from the protected layout, and no contract changed.
- G6 not required: only calls existing validated endpoints, no new auth or data handling. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [x] Tracker add form gets **Repeat**: none (default) / weekly / monthly / yearly. With a repeat set, saving creates a rule (`start_date` = the chosen date) and then calls `run`, so the first occurrence comes from the rule; no separate manual row (no duplicate)
- [x] Tracker gets a **Recurring** tab listing rules: name, amount, category, frequency, next date (or "Paused" / "Ended"), with edit, pause / resume and delete. Delete says already-created transactions stay; resume says missed occurrences while paused are skipped
- [x] Rule dialog: name, amount, category, frequency, start date, optional end date, notes; 400 messages (category, `end_date` before start, start more than 366 days back) shown on the field; 409 cap and 409 "busy" shown as a toast
- [x] `RecurringRunner` in the protected layout calls `POST /recurring/run` once per browser session per user (sessionStorage key including the user), after auth is ready; on 409 "busy" retries once after a short delay; while `has_more` is true calls again (at most 5 calls); stops quietly on 429 or other errors (log, no blocking UI)
- [x] When `created > 0`: refresh the transactions caches (Tracker, Dashboard, Planner, Summary pick it up) and show one toast "Added N recurring transactions"; `rules_skipped` with `missing_category` shows a one-time hint to edit those rules
- [~] Rule writes refresh the rules list (done); Tracker rows with `source = recurring` show a small "Repeats" marker (if the transaction type carries `source`; otherwise note it as a gap, don't change the backend)
- [x] Loading skeleton and error-with-retry on the Recurring tab match existing pages; money formatted with `lib/money-format.ts`
- [x] Tests: service (happy path, 409 busy, 429), runner (once per session, retry once on 409, `has_more` loop with cap, cache refresh only when `created > 0`), add form with Repeat creates a rule and no manual transaction, rule dialog field errors
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- First real-sheet check of Backend-recurring happens here (its G4 was in-process only): run twice (second creates 0), delete a generated row, run again (not recreated).
- Decision: Repeat on the add form creates a rule instead of a transaction plus a rule, because the rule's first occurrence on `start_date` would duplicate the manual row.
- Frontend-csv-import also edits `tracker/page.tsx` and must start after this merges (backlog order).

### Build results (2026-12-09)
- **Commits on `feat/recurring-ui`:** `760fa9f` feat(frontend): add recurring transactions to tracker with catch-up run · `e3a669a` fix(frontend): address recurring ui review findings.
- **What's built:** `types/recurring.ts`, `lib/recurring-service.ts` (`RecurringServiceError` with status + per-field 400 messages; `runAll`: busy 409 retried once after 1.5 s, loops while `has_more` up to 5 calls, never throws, keeps the `created` of a partial 500; run timeout 60 s), `hooks/useRecurring.ts` (`useRecurring` list + writes; `useRecurringActions` create + `runDue`, which revalidates `transactions` / `transactions-range` keys only when `created > 0`), `components/recurring/{RecurringList,RecurringRuleDialog,RecurringRunner,format}`, `RECURRING` block in `lib/api-config.ts`, Tracker Repeat select + "Starts on" date + Transactions/Recurring toggle (`aria-pressed`, like Debts/Savings), runner mounted in `app/(protected)/layout.tsx` inside `ProtectedRoute`.
- **Behaviour notes:** Repeat ≠ none creates a rule (no manual row) and then runs. Creating from the Recurring tab's dialog also runs right away. Edit sends only changed fields, so a rule whose `start_date` is > 366 days old can still be edited. A rule whose category was deleted is flagged in the list and the dialog asks for a new category. Runner key: `sessionStorage['recurring-run:<user id>']`, claimed before the call (StrictMode-safe via an in-memory set too); a failed run (anything but 429) releases the key so the next page load retries.
- **G2:** type-check clean. **G3:** full frontend suite 352/352 (44 suites); new: `__tests__/lib/recurring-service.test.ts` (10), `__tests__/components/RecurringRunner.test.tsx` (7), `RecurringRuleDialog.test.tsx` (7), `RecurringList.test.tsx` (8), `TrackerRecurring.test.tsx` (4).
- **G5 (fresh agent):** no must-fix. Fixed should-fix: (1) every rule was flagged "Category deleted" while categories loaded, and the edit dialog could clear the category → `categoriesLoading` passed through, dialog re-syncs when categories arrive; (2) a failed run blocked retries for the whole session → key released on non-429 errors; (3) UTC gap: a rule starting "today" locally east of UTC creates nothing yet → toast says it's added within a few hours on next open, and the session claim is released so the next load runs; (4) tests for edit-sends-only-changes and no-PUT-when-unchanged; (5) skeleton test now scoped to the Recurring list. Nits taken: one rules revalidation per write instead of three; add form uses `lg:grid-cols-5` so the button stays on row 1 when Repeat is none; notes field `aria-describedby`.
- **Left as is (nits):** view switch is `aria-pressed` toggles (same as Debts/Savings), not `role=tablist`; some `act()` warnings in the new suites' console output; hardcoded `$` (same as Debts); SWR cache isn't cleared on logout (pre-existing, all hooks; follow-up).
- **Gap (not done, backend):** the transaction response (`apps/backend/src/controllers/transactions/mapper.ts` `toTransactionResponse`) doesn't include `source`, so Tracker rows can't show a "Repeats" marker. Needs the mapper to return `source` (backend follow-up), then a small `TransactionTable` change.
- **Not tested (user's G4):** real sheet round trip and the Backend-recurring real-sheet checks above (run twice → second creates 0; delete a generated row → not recreated; first request creates the `recurring_transactions` tab); toast after login; desktop + 360 px; light + dark.
