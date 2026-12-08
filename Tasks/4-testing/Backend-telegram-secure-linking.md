# Secure Telegram account linking (signed link tokens, close public routes)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · identity/permissions (account linking), security fix, removes public routes
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Worktree:** `.worktrees/telegram-secure-linking/` · **Branch:** `fix/telegram-secure-linking`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md` (gap found while building quick-add), `docs/BACKEND_REBUILD_PLAN.md` §7
- **Depends on:** none. **Blocks:** Backend-telegram-quick-add (must merge first)
- **Touches:** `src/controllers/telegram/handleWebhook.ts` (webhook secret check, private chats only, `/start` branch), `src/controllers/telegram/connectionStore.ts` (rewritten: admin `users` row is the only trusted link), `src/services/sheetDb/schemas/admin/users.ts` (`chat_linked_at`, `link_nonce`), new `src/services/telegram/{linkToken,webhookSecret}.ts`, new `src/controllers/telegram/getLinkUrl.ts`, `src/controllers/telegram/{index,types,sendMessage,getConnectionStatus,disconnectTelegram,connectSuccess,configureWebhook}.ts`, `src/routes/telegram.ts`, `src/controllers/telegram/{connectTelegram,fixConnection,createTestConnection,debugNoAuth,debugConnections,debugEnv,testConnection}.ts` (deleted), new `tests/{linkToken,telegramSend,telegramWebhook,disconnect}.test.ts`, `render.yaml` + `.env.example` (`TELEGRAM_LINK_SECRET`, `TELEGRAM_WEBHOOK_SECRET`), `apps/backend/ER-DIAGRAM.md`, `docs/BACKEND_REBUILD_PLAN.md` §5/§7, `docs/TELEGRAM_INTEGRATION_SETUP.md`

## Goal
Only the signed-in owner of an account can link a Telegram chat to it. Today `/start connect_<email>` links **any** email to whoever sends it, and the public `GET /telegram/test-connection/:email/:username/:chatId` and `GET /telegram/fix-connection/:old/:new` do the same with no auth at all. That exposes another user's `/summary`, and with quick-add it would allow writing into their Sheet.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (type-check clean, prettier clean, `lsdb validate` ok)  - [x] G3 tests (30 pass: tokens, nonce reuse, chat moves, legacy links ignored, webhook secret, group chats, /send ownership, disconnect)  - [ ] G4 run it
- [x] G5 code review (strict, fresh agent; re-run pass)  - [x] G6 security (fresh agent; re-run pass)  - [x] G7 docs sync (rebuild plan §5/§7, ER diagram, Telegram setup guide)
- [ ] G8 PR message  - [ ] G9 human review (skipped: user asked to merge directly on 2026-12-08)  - [ ] G10 release plan (set `TELEGRAM_WEBHOOK_SECRET` and re-run `/configure` in the same deploy, or the bot goes silent; every existing Telegram link stops working, because it has no `chat_linked_at`, so all users press Connect again; ship Frontend-telegram-secure-linking at the same time, or nobody can connect)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] `GET /api/v1/telegram/link` (JWT) returns `https://t.me/<bot>?start=c_<token>`: HMAC-SHA256-signed `user_id` + expiry (15 min), base64url, ≤ 64 chars total
- [x] `/start c_<token>` verifies signature + expiry (constant-time) and links that user; bad, expired or tampered tokens get a "link expired, press Connect again" reply
- [x] `/start connect_<email>` no longer links anything (replies with the new instructions)
- [x] `fix-connection`, `test-connection`, `debug-no-auth`, `debug-connections`, `debug`, `test` routes removed (rebuild plan §7 already says to drop them)
- [x] `POST /telegram/configure` requires `requireAdmin` and ignores a bot token in the body
- [x] Tests: valid token, expired, tampered signature, wrong secret, oversized input
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Scope grew after the first review, so the Touches list above is the real one. Still T3.
- 2026-12-08 G5/G6 review (fresh agent): both fail. Fixed in `d2e4984`: webhook now needs `TELEGRAM_WEBHOOK_SECRET` (all updates rejected in production without it); `/send` and `/status` read the admin registry, not the user-editable sheet; links are single-use (nonce on `users.link_nonce`, a new link cancels the old one); chats linked before signed links are ignored; one chat per account, and the replaced chat is told; registry writes are no longer best-effort; the bot answers in private chats only; a missing signing secret no longer becomes a 500; `connectSuccess` takes no chat id or email; the full callback-query log and the chat id in the return URL are gone.
- Known, accepted: two `/start` messages with the same link arriving at the same moment could both pass the nonce check (Sheets has no compare-and-set). Both would link the same owner's chats, and the second would replace the first, so no other account is exposed.
- G4 not run yet: needs a real bot, ngrok, `TELEGRAM_WEBHOOK_SECRET` and a test account. It also adds columns to the admin `users` sheet, so it waits for the user's go-ahead.
- 2026-12-08 G5/G6 re-run (fresh agent): both pass, no must-fix. Should-fixes done in the next commit: chat ids no longer logged; authenticated webhook errors return 200 so Telegram does not redeliver; `/configure` refuses (503) in production without `TELEGRAM_WEBHOOK_SECRET`; production no-secret rule tested. Left as follow-ups: lost writes on the admin `users` row under concurrent updates (lsdb rewrites the whole row; see the race note above); route-level tests for `/configure` admin gate and `getLinkUrl`; unused `connectSuccess` route; `FRONTEND_URL` localhost fallback.
