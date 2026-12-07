# Telegram quick-add (log a spend by texting the bot)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · webhook authenticity (security setting), user-sheet schema change (`transactions.source/source_id`), new public write path
- **Worktree:** `.worktrees/telegram-quick-add/` · **Branch:** `feat/telegram-quick-add`
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md`, `docs/TELEGRAM_INTEGRATION_SETUP.md`
- **Depends on:** none
- **Touches:** `src/controllers/telegram/handleWebhook.ts`, `src/controllers/telegram/configureWebhook.ts`, `src/routes/telegram.ts`, `src/controllers/transactions/createTransaction.ts`, `src/controllers/transactions/types.ts`, `src/services/sheetDb/schemas/user/transactions.ts`, new `src/services/transactions/createTransactionRecord.ts`, new `src/services/telegram/parseQuickAdd.ts`, new `tests/parseQuickAdd.test.ts`, `render.yaml` (env var only), `.env.example`

## Goal
Texting `coffee 3.5` / `3.5 coffee #food` / `/add 12 lunch #food` to the bot saves a transaction and replies with [Undo] [Change category]. The webhook rejects requests that aren't from Telegram.

## Gates (T3: all gates)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [ ] G3 tests (new + edge cases, jest in `apps/backend/tests`)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [ ] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (schema auto-sync to every user sheet: rollback = revert; new columns are additive and stay harmless)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Webhook returns 401 without a valid `X-Telegram-Bot-Api-Secret-Token` (constant-time compare); `configureWebhook` registers `secret_token` from `TELEGRAM_WEBHOOK_SECRET`
- [ ] `transactions` schema has `source` (enum manual|telegram|recurring|import|savings|debt, default manual) and `source_id`; existing rows read as `manual`
- [ ] Web `POST /transactions` and the bot both create through `createTransactionRecord()` (no duplicated logic)
- [ ] Parser handles: amount first or last, `.` or `,` decimals, `#tag` category, `/add` prefix; rejects zero/negative/no-amount with an examples reply (unit tests for each)
- [ ] Category: `#tag` match (case-insensitive) → same-name history → most-used category; no categories → helpful reply
- [ ] Reply buttons work: Undo soft-deletes (only within 15 min, only for the same chat), Change category shows category keyboard and updates the row; `callback_data` ≤ 64 bytes
- [ ] Unlinked chat gets the connect hint; Sheets errors reply "couldn't save, try again" and are logged
- [ ] `/help` lists the quick-add examples
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
