# Goal alerts via Telegram (80% / 100%)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · user-sheet schema change (`goals.last_alert_level`), new outbound external-service call path
- **Worktree:** `.worktrees/goal-alerts/` · **Branch:** `feat/goal-alerts`
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md`
- **Depends on:** Backend-telegram-quick-add (shared `createTransactionRecord`)
- **Touches:** `src/services/sheetDb/schemas/user/goals.ts`, `src/controllers/goals/types.ts`, new `src/services/goals/checkGoalAlerts.ts`, new `src/services/goals/period.ts`, `src/services/transactions/createTransactionRecord.ts` (one call site), new `tests/checkGoalAlerts.test.ts`

## Goal
When a new transaction pushes a goal with `notify_telegram` past 80% or 100% of its limit for the current period, the user gets one Telegram message per level per period.

## Gates (T3: all gates)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [ ] G3 tests (new + edge cases, jest in `apps/backend/tests`)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [ ] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (schema auto-sync to every user sheet: rollback = revert; new columns are additive and stay harmless)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Runs after the create response / bot reply is sent; failure never fails the create
- [ ] Fires only if goal `notify_telegram` AND `settings.telegram_notifications` AND a connected chat exist
- [ ] Period start matches the goals page exactly (port of `startOfPeriod`; weeks start Monday, approved 2026-12-08)
- [ ] Sends at most one 80% and one 100% alert per goal per period (`last_notified_at` + `last_alert_level`), resets next period; jumping straight past 100% sends only the 100% alert
- [ ] Tests: below 80, crossing 80, crossing 100, repeat in same period, new period, disabled toggles
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
