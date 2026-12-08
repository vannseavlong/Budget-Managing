# Use the server-signed Telegram connect link

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T3 · identity/account-linking flow
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Worktree:** `.worktrees/telegram-secure-linking-ui/` · **Branch:** `fix/telegram-secure-linking-ui`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/2-todo/Backend-telegram-secure-linking.md`
- **Depends on:** Backend-telegram-secure-linking
- **Touches:** `lib/telegram-service.ts` (rewritten), `app/(protected)/settings/page.tsx` (removed the unused `connect_<email>` handler), `components/common/TelegramConnectionCard.tsx` (rewritten logic, same layout), `lib/api-config.ts` (append `TELEGRAM`), `apps/frontend/.env.example` (dropped unused `NEXT_PUBLIC_TELEGRAM_*`), new `__tests__/lib/telegram-service.test.ts`, new `__tests__/components/TelegramConnectionCard.test.tsx`; backend `controllers/telegram/getConnectionStatus.ts` (adds `bot_username`), `docs/BACKEND_REBUILD_PLAN.md` §7

## Goal
The Connect button asks the backend for a fresh signed link instead of building `connect_<email>` in the browser.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (frontend and backend type-check clean)  - [x] G3 tests (frontend 82 pass, 21 new: link check, pop-up tab, toasts, return-to-tab check, Open Bot, load error, disconnect; backend 94 pass)  - [ ] G4 run it
- [x] G5 code review (strict, fresh agent; pass)  - [x] G6 security (fresh agent; pass)  - [x] G7 docs sync (rebuild plan §7 status shape)
- [ ] G8 PR message  - [ ] G9 human review (skipped: user asked to merge directly on 2026-12-08)  - [ ] G10 release plan (ship together with the backend)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] No code builds `connect_<email>` any more (grep is clean)
- [x] Connect fetches `GET /telegram/link` on click, with a loading state, then opens the link; errors show a toast
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Found by the user: the old card opened `t.me/your_bot_username?start=connect_<email>` (placeholder bot name in `apps/frontend/.env`, a real stranger's channel). The frontend no longer has any bot settings; the link and bot name come from the backend.
- The card also logged the first 20 characters of the JWT and called the removed `debug-no-auth` route; both gone.
- G5/G6 (fresh agent): both pass. Should-fixes done in `230ed34`: the card no longer clears `?telegram_connected` before the Settings page reads it; Open Bot uses `bot_username` from `/status` instead of requesting (and cancelling) a connect link; a failed status load shows "Couldn't load" with Try again instead of "Not connected"; focus + visibilitychange check status once.
- G4 pending: connect, return to the tab, Open Bot, disconnect, on desktop and phone.
