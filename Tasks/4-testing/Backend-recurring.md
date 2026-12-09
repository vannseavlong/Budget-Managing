# Recurring transactions API with catch-up generation

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · new user-sheet table, bulk generated writes into users' sheets
- **Claimed by:** (released 2026-12-09, built by Claude Code parallel agent)
- **Worktree:** `.worktrees/recurring/` · **Branch:** `feat/recurring`
- **Started / updated:** 2026-12-08 / 2026-12-09 (moved to 4-testing)
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §1; quality bar: `Tasks/4-testing/Backend-debts.md`, `Tasks/4-testing/Backend-transactions-import.md`
- **Depends on:** Backend-telegram-quick-add (`source` allows `recurring`), Backend-debts (merged; same `adapter.ts` / `index.ts`), Backend-transactions-import (merged; batch writer)
- **Touches:** new `src/services/sheetDb/schemas/user/recurringTransactions.ts`, new `src/controllers/recurring/*` (one file per endpoint, `types.ts`, `schedule.ts`, `index.ts`), new `src/routes/recurring.ts`, `src/services/sheetDb/adapter.ts` (register), `src/index.ts` (mount), new `tests/recurring*.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (table + endpoint rows). Shared extraction (in scope per brief): new `src/utils/runGuard.ts` (one-at-a-time guard) and `src/middleware/perUserLimiter.ts`, adopted by `src/controllers/transactions/importTransactions.ts` and `src/routes/transactions.ts` (import behaviour unchanged). Reuse, don't edit: `services/transactions/createTransactionRecord.ts` (`createTransactionRecords`, chunks of 50), `utils/money.ts`

## Goal
Recurring rules (weekly / monthly / yearly) and an idempotent `POST /api/v1/recurring/run` that creates every due occurrence up to today, so rent and subscriptions appear without typing them.

## Gates (T3)
- [x] G1 scope  - [x] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [x] G3 tests (new + edge cases, jest: 391 pass)  - [x] G4 run it (in-process only, see Notes)
- [x] G5 code review (fresh agent, strict; no must-fix, 4 should-fix applied; fixes re-reviewed by a third fresh agent, its should-fix applied)  - [x] G6 security review (fresh agent; no must-fix, no should-fix, nits applied/recorded)  - [x] G7 docs sync (API contract)
- [x] G8 commits  - [x] G9 human review (user: "merge both to main and push after finish", 2026-12-08)  - [x] G10 release plan (approved with G9)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] Table `recurring_transactions` (`softDelete: true`): `name`, `amount`, `category_id` (ref), `category_name`, `frequency` (`weekly|monthly|yearly`), `start_date`, `end_date?`, `active` (default true), `last_generated_date?`, `notes?`
- [x] CRUD: `GET/POST /api/v1/recurring`, `GET/PUT/DELETE /api/v1/recurring/:id`; Zod with the shared `money`/`day` rules; `category_id` must be the user's own and `category_name` is filled server-side; `end_date` ≥ `start_date`; cap 200 rules per user (409)
- [x] Rule response includes `next_date` (next occurrence after `last_generated_date`, or null when ended/paused)
- [x] `POST /api/v1/recurring/run` → `{ created, skipped_existing, rules_processed, transactions }`: for each active rule, every occurrence from `max(start_date, last_generated_date + 1 period)` up to today (UTC) and not past `end_date`; `source = recurring`, `source_id = <ruleId>:<YYYY-MM-DD>`, dated noon UTC like savings/debts; occurrences whose `source_id` already exists (including soft-deleted rows, so a deleted occurrence isn't recreated) are skipped; then `last_generated_date` is advanced
- [x] Schedule rules in `schedule.ts`, pure and unit-tested: weekly = +7 days; monthly keeps the start day and falls back to the month's last day on the 29th–31st (Jan 31 → Feb 28/29 → Mar 31, not drifting to 28); yearly Feb 29 → Feb 28 in non-leap years
- [x] Safety: at most 366 occurrences per rule per run and 500 per run in total (remainder picked up by the next call, documented); one run per user at a time (409, same in-process guard pattern as import); written with `createTransactionRecords`
- [x] A chunk failure leaves `last_generated_date` at the last fully written occurrence so a retry neither skips nor duplicates
- [x] Editing a rule's amount/name/category affects future occurrences only; deleting a rule keeps transactions already generated
- [x] Goal alerts: one check per run (the batch writer already does this); don't alert for backfilled periods that are already over
- [x] Error logs only message/code/status (`safeError`)
- [x] Recurring tab **not** in the warm-cache prefetch (lsdb 0.1.48 missing-tab issue, see Backend-savings notes)
- [x] Tests: schedule edge cases, run idempotency (call twice → second creates 0), paused/ended rules, cross-user ids 404, foreign category, caps, chunk failure + retry, concurrent run 409
- [x] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- Plan decision (approved): catch-up only; no cron. The frontend (Frontend-recurring) calls `run` once per session from the protected layout.
- "Today" is UTC, like savings `months_left` and import; a user east of UTC may see today's occurrence a few hours late. Accepted for v1; note it.
- The in-process run guard needs a single Render instance, same as import.
- Parallel-safe with Frontend-debts (different app).

### Build results (2026-12-09)
- **Commits on `feat/recurring`:** `34b673f` refactor(backend): share run guard and per-user limiter · `e4d6298` feat(backend): add recurring transactions api with catch-up run · `bf814c9` docs(backend): document recurring transactions contract · `bd68bb7` fix(backend): guard recurring rule edits during a run · `a3ca121` docs(backend): update recurring contract after review · `849ae55` fix(backend): lock recurring rule edits and runs per sheet.
- **G1:** the diff touches only the Touches paths plus the shared extraction listed there. No other transaction controllers, savings/debts or `userContext.ts` (warm-cache list) changed.
- **G2:** `npx tsc --noEmit` clean; `npx lsdb validate` OK (`recurring_transactions`, 14 columns); prettier clean on new files (3 pre-existing warnings elsewhere untouched).
- **G3:** `npx jest` 391/391 (16 in `tests/recurringSchedule.test.ts`, 26 in `tests/recurringApi.test.ts`; import tests unchanged and green). Covered: weekly/monthly month-end (Jan 31 → Feb 28/29 → Mar 31)/December rollover/yearly Feb 29, `firstIndexAfter` vs brute force, end_date inclusive, caps and `has_more`; CRUD, validation, foreign category (create + PUT), cross-user ids 404 (GET/PUT/DELETE/run), 200-rule cap 409, idempotent run, today inclusive, deleted occurrence not recreated, paused/resumed/ended/future rules, edits affect future only, delete keeps transactions, schedule change never backfills, deleted category and bad stored cells skipped, goal alerts once per run (capped at now; backfill checks its past date), 366/500 caps across runs with no duplicates, chunk failure + retry, failed rule update + retry, advance stops after the first failed update, concurrent run 409, run vs. edit 409 both ways, other sheet not blocked, failed read 500, per-user limit 429, logs carry no tokens.
- **G4:** run in-process only: supertest through the real `routes/recurring.ts` → controllers → `createTransactionRecords`, auth stubbed and lsdb tables replaced by in-memory tables (soft delete on rules/transactions, hard delete on categories, `update` matching soft-deleted rows like lsdb). **Not run against a real Google Sheet** (no credentials in the worktree). Still to check on a real sheet: the new tab is auto-created on first request, `active` reads back as a boolean, a 53-row backfill writes in two appends, and the per-rule `last_generated_date` updates (≈2 Sheets calls each) stay within quota.
- **G5 (fresh agent, strict):** no must-fix. Fixed: (1) a resume made while a run was going could be undone by the run's final `last_generated_date` write → runs, PUTs and DELETEs of the same sheet now share one in-process lock (409 `Recurring rules are busy …`); a third fresh agent re-reviewed the fixes and flagged that a plain "is running" check still left a window, hence the shared lock; (2) one lsdb update per advanced rule: lsdb has no bulk update, so the cost is documented and the advance stops at the first failed update (next run heals by `source_id`); (3) resume wording: resuming skips every not-yet-generated occurrence before today (usually the paused period), documented as such; (4) tests added for schedule changes, resume after weeks paused, edits during a run. Nits taken: schema `amount` min 0.01, docs note that users west of UTC get the next day's occurrence early, schema comment that a hand-typed `yes` in `active` reads as paused.
- **G6 (fresh agent):** no must-fix, no should-fix. Checked OK: every id lookup scoped to the JWT's sheet; category ownership checked on create/update and again at run time (missing → `rules_skipped`), `category_name` server-side; no mass assignment (`last_generated_date`, `source`, `source_id` not client-settable); lsdb writes RAW, so formula-looking text stays text; bulk writes bounded; guard released on every path; logs via `safeError` only; limiter extraction identical. Nit fixed: generated notes cut to 500. Nits recorded as limits below.
- **Accepted limits:**
  - The rules lock, the run guard and the per-user limiters are in-process: the backend must stay a single Render instance.
  - The 200-rule cap counts live rules only: create → run → delete loops can add rows without an overall cap (same order of rate as import; the user's own sheet).
  - Import and recurring runs use separate guards and can write to the transactions tab at once (different `source`, so no duplicates).
  - A hung Google call holds the sheet's lock until it settles (no client timeout; same as import).
  - While a run or an edit is going, a second edit or a run gets 409; the client retries (Frontend-recurring should retry `run` once on 409 and loop while `has_more`).
  - "Today" is UTC: east of UTC today's occurrence arrives a few hours late, west of UTC the next day's a few hours early. Rows are dated noon UTC, so today's can be a few hours "in the future".
  - A soft-deleted occurrence is never recreated; a rule whose category was deleted stays put until its category is changed.
  - `start_date` must be within 366 days of today (bounds backfill; a new weekly rule ≤ 53 rows). Changing `start_date`/`frequency` never backfills before `last_generated_date`.
  - lsdb reads only `TRUE`/`1` as true: a hand-edited `active` cell like `yes` pauses the rule.
- **Not done (out of lane):** `importTransactions.ts` still logs `error.reason`/`error` raw in its two `logger.error` calls (pre-existing; import behaviour was kept identical). `apps/backend/ER-DIAGRAM.md` not regenerated.

## Release plan (G10, approved 2026-12-09)
- **What ships:** `GET/POST /api/v1/recurring`, `GET/PUT/DELETE /api/v1/recurring/:id`, `POST /api/v1/recurring/run`, one new user-sheet tab (`recurring_transactions`), and two small shared modules (`utils/runGuard.ts`, `middleware/perUserLimiter.ts`) now also used by the import endpoint (same behaviour).
- **Who sees it:** nobody yet. No screen calls these endpoints until Frontend-recurring ships, and `run` does nothing for a user with no rules.
- **Data changes:** none to existing tabs or the admin sheet, so no `npx lsdb sync`. The tab is created in a user's own sheet on their first recurring request (lsdb auto-sync); not in the warm-cache prefetch. Generated rows use the existing `transactions.source = recurring`.
- **Deploy:** merge to main, push; Render auto-deploys the backend. Keep Render at one instance.
- **Check after deploy:** Render logs show a clean start; Tracker, Dashboard and a small CSV import still work (shared guard/limiter). Before Frontend-recurring goes live, on a test account: create a weekly rule starting ~3 weeks back, call `run` twice (first creates the occurrences with `source = recurring`, second creates 0), delete one generated row and run again (not recreated), and watch the logs for quota errors.
- **Rollback:** revert the merge commits and push. The tab and any generated rows stay in users' sheets; the rows are ordinary transactions and keep working.
- **Who monitors:** SNLRLONG, Render logs, for the first day the Recurring screen is live.

