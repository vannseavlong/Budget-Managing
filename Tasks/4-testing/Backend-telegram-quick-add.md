# Telegram quick-add (log a spend by texting the bot)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · webhook authenticity (security setting), user-sheet schema change (`transactions.source/source_id`), new public write path
- **Worktree:** `.worktrees/telegram-quick-add/` · **Branch:** `feat/telegram-quick-add`
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md`, `docs/TELEGRAM_INTEGRATION_SETUP.md`
- **Depends on:** **Backend-telegram-secure-linking + Frontend-telegram-secure-linking must merge first** (found 2026-12-08: chats can be linked to any email, so quick-add would allow writing into another user's Sheet)
- **Touches:** `src/controllers/telegram/handleWebhook.ts`, `src/controllers/telegram/configureWebhook.ts`, `src/routes/telegram.ts`, `src/controllers/transactions/createTransaction.ts`, `src/controllers/transactions/types.ts`, `src/services/sheetDb/schemas/user/transactions.ts`, new `src/services/transactions/createTransactionRecord.ts`, new `src/services/telegram/{parseQuickAdd,resolveCategory,quickAdd,botApi,webhookSecret}.ts`, new `tests/{parseQuickAdd,quickAdd}.test.ts`, `apps/backend/ER-DIAGRAM.md`, `docs/BACKEND_REBUILD_PLAN.md`, `docs/TELEGRAM_INTEGRATION_SETUP.md` (`routes/telegram.ts` and `controllers/transactions/types.ts` turned out not to need changes), `render.yaml` (env var only), `.env.example`

## Goal
Texting `coffee 3.5` / `3.5 coffee #food` / `/add 12 lunch #food` to the bot saves a transaction and replies with [Undo] [Change category]. The webhook rejects requests that aren't from Telegram.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (type-check clean; lint 0 errors, only the repo's existing warning style)  - [x] G3 tests (36 pass: parser, category resolver, secret check, create/undo/change-category flows, ownership, rate limit)  - [ ] G4 run it
- [x] G5 code review (strict, fresh agent; re-run after rebase pass)  - [x] G6 security (fresh agent; re-run after rebase pass)  - [x] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review (skipped: user asked to merge directly on 2026-12-08)  - [ ] G10 release plan (schema auto-sync to every user sheet: rollback = revert; new columns are additive and stay harmless)  - [x] G11 changelog

## Done when (acceptance checks)
- [ ] Webhook returns 401 without a valid `X-Telegram-Bot-Api-Secret-Token` (constant-time compare); `configureWebhook` registers `secret_token` from `TELEGRAM_WEBHOOK_SECRET`
- [ ] `transactions` schema has `source` (enum manual|telegram|recurring|import|savings|debt, default manual) and `source_id`; existing rows have an empty `source` cell, which means `manual` (lsdb applies defaults only on create; `source` is not part of the API response)
- [ ] Web `POST /transactions` and the bot both create through `createTransactionRecord()` (no duplicated logic)
- [ ] Parser handles: amount first or last, `.` or `,` decimals, `#tag` category, `/add` prefix; rejects zero/negative/no-amount with an examples reply (unit tests for each)
- [ ] Category: `#tag` match (case-insensitive) → same-name history → most-used category; no categories → helpful reply
- [ ] Reply buttons work: Undo soft-deletes (only within 15 min, only for the same chat), Change category shows category keyboard and updates the row; `callback_data` ≤ 64 bytes
- [ ] Unlinked chat gets the connect hint; Sheets errors reply "couldn't save, try again" and are logged
- [ ] `/help` lists the quick-add examples
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built on `feat/telegram-quick-add` (commits `30dedeb`, `8fd287c`).
- Also found: any logged-in user can call `POST /telegram/configure` and re-point the bot webhook. That fix is in Backend-telegram-secure-linking.
- Inbox: after Backend-income-status merges, switch `/summary` to received-only income (`Tasks/_inbox/Backend-telegram-quick-add/`).
- G4 not run yet: needs a real bot, ngrok and a linked test account. It also adds columns to real Sheets, so it waits for the user's go-ahead.
- 2026-12-08 G5/G6 review (fresh agent): G5 fail, G6 fail. Fixed in `38f5d74`:
  - Redelivered updates are deduplicated by `source_id`, including undone rows.
  - Category buttons carry the category id, not its position.
  - Private chats only, and taps must come from the chat owner.
  - The account lookup failure is caught and the user gets a reply.
  - Expired buttons are answered.
  - Names are cut without splitting emoji.
  - 42 tests pass.
- The review's blocker (a disconnected chat still resolves through `users.chat_id`) and its `/configure` note are fixed in Backend-telegram-secure-linking (`2ca31a9`, `820845d`). That task must merge first. Re-run G5/G6 on this branch after rebasing on it.
- 2026-12-08 rebased on main after Backend-telegram-secure-linking merged; conflicts in handleWebhook imports/callback branch, env files and docs resolved (kept both). G5/G6 re-run (fresh agent): both pass. Should-fixes done in `8524d58`: rate limit runs before any sheet read; redelivery while the first save is still running is ignored (per-process in-flight set); unmatched tag cut to 32 characters in the reply; button taps without a sender and chats without `type: private` are refused. 94 tests pass. Merged to main (`fd95b69`).
- Left as follow-ups: lsdb error text may include field values in logs; quick-add reads the whole transactions tab for dedupe; Change category has no time limit (intended).
