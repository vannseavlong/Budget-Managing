# Recurring transactions in Tracker + catch-up run on app open

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature, new service, edits shared layout and config
- **Claimed by:** Claude Code (parallel agent), 2026-12-09
- **Worktree:** `.worktrees/recurring-ui/` · **Branch:** `feat/recurring-ui`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §1; API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `/api/v1/recurring` (rule shape, `next_date`, 409 "busy", `run` response with `has_more` / `rules_skipped`, 429); `Tasks/4-testing/Backend-recurring.md` notes
- **Depends on:** Backend-recurring (merged 2026-12-09), Frontend-shared-period (merged)
- **Touches:** `app/(protected)/tracker/page.tsx` (Repeat option in the add form, Recurring tab), new `components/recurring/*` (RecurringList, RecurringRuleDialog, RecurringRunner), new `lib/recurring-service.ts`, new `hooks/useRecurring.ts`, new `types/recurring.ts`, `lib/api-config.ts` (append a `RECURRING` block), `app/(protected)/layout.tsx` (mount `RecurringRunner` only), new tests under `__tests__/`

## Goal
Users set a transaction to repeat from Tracker, manage their rules in a Recurring tab, and due occurrences are created automatically once per session when the app opens.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: only calls existing validated endpoints, no new auth or data handling. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Tracker add form gets **Repeat**: none (default) / weekly / monthly / yearly. With a repeat set, saving creates a rule (`start_date` = the chosen date) and then calls `run`, so the first occurrence comes from the rule; no separate manual row (no duplicate)
- [ ] Tracker gets a **Recurring** tab listing rules: name, amount, category, frequency, next date (or "Paused" / "Ended"), with edit, pause / resume and delete. Delete says already-created transactions stay; resume says missed occurrences while paused are skipped
- [ ] Rule dialog: name, amount, category, frequency, start date, optional end date, notes; 400 messages (category, `end_date` before start, start more than 366 days back) shown on the field; 409 cap and 409 "busy" shown as a toast
- [ ] `RecurringRunner` in the protected layout calls `POST /recurring/run` once per browser session per user (sessionStorage key including the user), after auth is ready; on 409 "busy" retries once after a short delay; while `has_more` is true calls again (at most 5 calls); stops quietly on 429 or other errors (log, no blocking UI)
- [ ] When `created > 0`: refresh the transactions caches (Tracker, Dashboard, Planner, Summary pick it up) and show one toast "Added N recurring transactions"; `rules_skipped` with `missing_category` shows a one-time hint to edit those rules
- [ ] Rule writes refresh the rules list; Tracker rows with `source = recurring` show a small "Repeats" marker (if the transaction type carries `source`; otherwise note it as a gap, don't change the backend)
- [ ] Loading skeleton and error-with-retry on the Recurring tab match existing pages; money formatted with `lib/money-format.ts`
- [ ] Tests: service (happy path, 409 busy, 429), runner (once per session, retry once on 409, `has_more` loop with cap, cache refresh only when `created > 0`), add form with Repeat creates a rule and no manual transaction, rule dialog field errors
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- First real-sheet check of Backend-recurring happens here (its G4 was in-process only): run twice (second creates 0), delete a generated row, run again (not recreated).
- Decision: Repeat on the add form creates a rule instead of a transaction plus a rule, because the rule's first occurrence on `start_date` would duplicate the manual row.
- Frontend-csv-import also edits `tracker/page.tsx` and must start after this merges (backlog order).
