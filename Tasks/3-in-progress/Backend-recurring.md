# Recurring transactions API with catch-up generation

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · new user-sheet table, bulk generated writes into users' sheets
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/recurring/` · **Branch:** `feat/recurring`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §1; quality bar: `Tasks/4-testing/Backend-debts.md`, `Tasks/4-testing/Backend-transactions-import.md`
- **Depends on:** Backend-telegram-quick-add (`source` allows `recurring`), Backend-debts (merged; same `adapter.ts` / `index.ts`), Backend-transactions-import (merged; batch writer)
- **Touches:** new `src/services/sheetDb/schemas/user/recurringTransactions.ts`, new `src/controllers/recurring/*` (one file per endpoint, `types.ts`, `schedule.ts`, `index.ts`), new `src/routes/recurring.ts`, `src/services/sheetDb/adapter.ts` (register), `src/index.ts` (mount), new `tests/recurring*.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (table + endpoint rows). Reuse, don't edit: `services/transactions/createTransactionRecord.ts` (`createTransactionRecords`, chunks of 50), `utils/money.ts`

## Goal
Recurring rules (weekly / monthly / yearly) and an idempotent `POST /api/v1/recurring/run` that creates every due occurrence up to today, so rent and subscriptions appear without typing them.

## Gates (T3)
- [ ] G1 scope  - [ ] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [ ] G3 tests (new + edge cases, jest)  - [ ] G4 run it
- [ ] G5 code review (fresh agent, strict)  - [ ] G6 security review (fresh agent)  - [ ] G7 docs sync (API contract)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Table `recurring_transactions` (`softDelete: true`): `name`, `amount`, `category_id` (ref), `category_name`, `frequency` (`weekly|monthly|yearly`), `start_date`, `end_date?`, `active` (default true), `last_generated_date?`, `notes?`
- [ ] CRUD: `GET/POST /api/v1/recurring`, `GET/PUT/DELETE /api/v1/recurring/:id`; Zod with the shared `money`/`day` rules; `category_id` must be the user's own and `category_name` is filled server-side; `end_date` ≥ `start_date`; cap 200 rules per user (409)
- [ ] Rule response includes `next_date` (next occurrence after `last_generated_date`, or null when ended/paused)
- [ ] `POST /api/v1/recurring/run` → `{ created, skipped_existing, rules_processed, transactions }`: for each active rule, every occurrence from `max(start_date, last_generated_date + 1 period)` up to today (UTC) and not past `end_date`; `source = recurring`, `source_id = <ruleId>:<YYYY-MM-DD>`, dated noon UTC like savings/debts; occurrences whose `source_id` already exists (including soft-deleted rows, so a deleted occurrence isn't recreated) are skipped; then `last_generated_date` is advanced
- [ ] Schedule rules in `schedule.ts`, pure and unit-tested: weekly = +7 days; monthly keeps the start day and falls back to the month's last day on the 29th–31st (Jan 31 → Feb 28/29 → Mar 31, not drifting to 28); yearly Feb 29 → Feb 28 in non-leap years
- [ ] Safety: at most 366 occurrences per rule per run and 500 per run in total (remainder picked up by the next call, documented); one run per user at a time (409, same in-process guard pattern as import); written with `createTransactionRecords`
- [ ] A chunk failure leaves `last_generated_date` at the last fully written occurrence so a retry neither skips nor duplicates
- [ ] Editing a rule's amount/name/category affects future occurrences only; deleting a rule keeps transactions already generated
- [ ] Goal alerts: one check per run (the batch writer already does this); don't alert for backfilled periods that are already over
- [ ] Error logs only message/code/status (`safeError`)
- [ ] Recurring tab **not** in the warm-cache prefetch (lsdb 0.1.48 missing-tab issue, see Backend-savings notes)
- [ ] Tests: schedule edge cases, run idempotency (call twice → second creates 0), paused/ended rules, cross-user ids 404, foreign category, caps, chunk failure + retry, concurrent run 409
- [ ] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- Plan decision (approved): catch-up only; no cron. The frontend (Frontend-recurring) calls `run` once per session from the protected layout.
- "Today" is UTC, like savings `months_left` and import; a user east of UTC may see today's occurrence a few hours late. Accepted for v1; note it.
- The in-process run guard needs a single Render instance, same as import.
- Parallel-safe with Frontend-debts (different app).
