# Settings: consistent layout and improvements

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared components (`AccountMenu`, `TelegramConnectionCard`) and adds shared Settings building blocks
- **Claimed by:** Claude Code, 2026-12-11
- **Worktree:** `.worktrees/settings-layout/` · **Branch:** `feat/settings-layout`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** none
- **Depends on:** none
- **Touches:** `app/(protected)/settings/page.tsx`, `components/settings/`, `components/common/TelegramConnectionCard.tsx`, `components/layout/AccountMenu.tsx`, `lib/theme-options.ts`

## Goal
Settings uses the same page width and heading as the other pages, and every section follows one pattern: heading and description, then a card of rows with the label on the left and the control on the right.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`type-check`, prettier)  - [x] G3 tests (new `SettingsPage.test.tsx`, all 516 pass)  - [x] G4 run it (dev server with mocked API, 360px and 1440px, light and dark)
- [x] G5 code review (code-review skill, low: no findings)  - Skipped G6: no auth, data or input handling changed  - Skipped G7: no contract touched
- [x] G8 PR message  - [ ] G9 human review (optional)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] Settings is `max-w-7xl` with the same heading style as other pages
- [x] Theme is Light / Dark / System and stays in sync with the account menu
- [x] Currency and Language use shadcn `Select`
- [x] No control on the page pretends to work when it does not
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- Removed the "Telegram Notifications" switch (local state only, saved nowhere) and "Export Backup" (only logged to the console). Export is replaced by "Open sheet", a link to the user's own Google Sheet.
- "Clear all data" did nothing after its confirm; it is now shown disabled as "Not available yet".
- Currency and Language selects are disabled with the one option the app supports (USD, English): amounts are hard-coded to USD in `lib/money-format.ts`.
