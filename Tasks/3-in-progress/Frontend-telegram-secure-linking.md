# Use the server-signed Telegram connect link

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T3 · identity/account-linking flow
- **Claimed by:** none
- **Worktree:** `.worktrees/telegram-secure-linking-ui/` · **Branch:** `fix/telegram-secure-linking-ui`
- **Started / updated:** — / 2026-12-08
- **Docs:** `Tasks/2-todo/Backend-telegram-secure-linking.md`
- **Depends on:** Backend-telegram-secure-linking
- **Touches:** `lib/telegram-service.ts`, `app/(protected)/settings/page.tsx` (the connect-link lines only), `components/common/TelegramConnectionCard.tsx` (if it builds the link), `lib/api-config.ts` (append), tests

## Goal
The Connect button asks the backend for a fresh signed link instead of building `connect_<email>` in the browser.

## Gates (T3: all gates)
- [ ] G1 scope  - [ ] G2 static  - [ ] G3 tests (new + edge cases)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [ ] G7 docs sync
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (ship together with the backend)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] No code builds `connect_<email>` any more (grep is clean)
- [ ] Connect fetches `GET /telegram/link` on click, with a loading state, then opens the link; errors show a toast
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
