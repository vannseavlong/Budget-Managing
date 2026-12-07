# Secure Telegram account linking (signed link tokens, close public routes)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · identity/permissions (account linking), security fix, removes public routes
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Worktree:** `.worktrees/telegram-secure-linking/` · **Branch:** `fix/telegram-secure-linking`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-telegram-companion.md` (gap found while building quick-add), `docs/BACKEND_REBUILD_PLAN.md` §7
- **Depends on:** none. **Blocks:** Backend-telegram-quick-add (must merge first)
- **Touches:** `src/controllers/telegram/handleWebhook.ts` (`/start` branch only), `src/controllers/telegram/connectionStore.ts`, new `src/services/telegram/linkToken.ts`, new `src/controllers/telegram/getLinkUrl.ts`, `src/controllers/telegram/index.ts`, `src/routes/telegram.ts`, `src/controllers/telegram/{fixConnection,createTestConnection,debugNoAuth,debugConnections,debugEnv,testConnection}.ts` (delete), `src/controllers/telegram/configureWebhook.ts` (admin-only), new `tests/linkToken.test.ts`, `render.yaml` + `.env.example` (`TELEGRAM_LINK_SECRET`)

## Goal
Only the signed-in owner of an account can link a Telegram chat to it. Today `/start connect_<email>` links **any** email to whoever sends it, and the public `GET /telegram/test-connection/:email/:username/:chatId` and `GET /telegram/fix-connection/:old/:new` do the same with no auth at all. That exposes another user's `/summary`, and with quick-add it would allow writing into their Sheet.

## Gates (T3: all gates)
- [ ] G1 scope  - [ ] G2 static  - [ ] G3 tests (new + edge cases)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [ ] G7 docs sync
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (existing links keep working; old email deep links stop working, so users re-click Connect)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] `GET /api/v1/telegram/link` (JWT) returns `https://t.me/<bot>?start=c_<token>`: HMAC-SHA256-signed `user_id` + expiry (15 min), base64url, ≤ 64 chars total
- [ ] `/start c_<token>` verifies signature + expiry (constant-time) and links that user; bad, expired or tampered tokens get a "link expired, press Connect again" reply
- [ ] `/start connect_<email>` no longer links anything (replies with the new instructions)
- [ ] `fix-connection`, `test-connection`, `debug-no-auth`, `debug-connections`, `debug`, `test` routes removed (rebuild plan §7 already says to drop them)
- [ ] `POST /telegram/configure` requires `requireAdmin` and ignores a bot token in the body
- [ ] Tests: valid token, expired, tampered signature, wrong secret, oversized input
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
