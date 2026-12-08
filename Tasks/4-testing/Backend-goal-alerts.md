# Goal alerts via Telegram (80% / 100%)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · user-sheet schema change (`goals.last_alert_level`), new outbound external-service call path
- **Worktree:** `.worktrees/goal-alerts/` · **Branch:** `feat/goal-alerts`
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md`
- **Depends on:** Backend-telegram-quick-add (shared `createTransactionRecord`)
- **Touches:** `src/services/sheetDb/schemas/user/goals.ts`, `src/controllers/goals/types.ts`, new `src/services/goals/checkGoalAlerts.ts`, new `src/services/goals/period.ts`, `src/services/transactions/createTransactionRecord.ts` (one call site), new `tests/checkGoalAlerts.test.ts`; also `src/controllers/goals/updateGoal.ts` (clears `last_alert_level` when limit or period changes) and `src/services/telegram/botApi.ts` (10 s timeout)

## Goal
When a new transaction pushes a goal with `notify_telegram` past 80% or 100% of its limit for the current period, the user gets one Telegram message per level per period.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [x] G3 tests (new + edge cases, jest in `apps/backend/tests`)  - [ ] G4 run it
- [x] G5 code review (strict, fresh agent)  - [x] G6 security (fresh agent)  - [x] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review (skipped: user asked to merge directly, 2026-12-08)  - [ ] G10 release plan (schema auto-sync to every user sheet: rollback = revert; new columns are additive and stay harmless)  - [x] G11 changelog

## Done when (acceptance checks)
- [ ] Runs after the create response / bot reply is sent; failure never fails the create
- [ ] Fires only if goal `notify_telegram` AND `settings.telegram_notifications` AND a connected chat exist
- [ ] Period start matches the goals page exactly (port of `startOfPeriod`; weeks start Monday, approved 2026-12-08)
- [ ] Sends at most one 80% and one 100% alert per goal per period (`last_notified_at` + `last_alert_level`), resets next period; jumping straight past 100% sends only the 100% alert
- [ ] Tests: below 80, crossing 80, crossing 100, repeat in same period, new period, disabled toggles
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built by a parallel agent. After every transaction create (web and bot, via `createTransactionRecord`), a background check sends a plain-text Telegram alert at 80% and 100% of a goal's period limit, only when the goal's `notify_telegram` and `settings.telegram_notifications` are on and the chat is linked in the admin registry. Periods in UTC, Monday weeks; counts `[periodStart, nextPeriodStart)`. Dedupe via `last_alert_level` + `last_notified_at` in the current period, saved only after Telegram accepts. Checks run one at a time per sheet (in-process). Logs carry only the error name.
- G5/G6 (fresh agent): both pass. Fixes in `00935c1`: future-dated transactions no longer count toward the current period; Telegram calls time out after 10 s; currency used only if it is a 3-letter code. 134 tests in the branch.
- Known: periods are UTC while the goals page uses local time; serialisation does not hold across several instances. Frontend goals page has the same future-date gap (backlog: Frontend-goals-future-dates).
- Merged to main locally. G4 (real Sheets and bot) pending.
