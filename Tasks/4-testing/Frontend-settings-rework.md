# Settings: look like a settings page

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T1 · layout-only change to the Settings page and its own building blocks; no data, auth or contract touched
- **Claimed by:** Claude Code, 2026-12-11
- **Worktree:** main checkout (single-task session) · **Branch:** `feat/settings-rework`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** none
- **Depends on:** Frontend-settings-layout (PR #28)
- **Touches:** `app/(protected)/settings/page.tsx`, `components/settings/SettingsSection.tsx`, `__tests__/components/SettingsPage.test.tsx`

## Goal
Feedback on PR #28: the left heading column with a card on the right "doesn't look like settings". Make it a conventional settings page.

## Gates (T1)
- [x] G1 scope  - [x] G2 static (`type-check`: no new errors, prettier)  - [x] G3 tests (`SettingsPage.test.tsx`, 5 pass)  - [x] G4 run it (next dev + mocked API, 360px and 1440px, light and dark)
- [x] G8 PR message  - [ ] G9 human review  - [x] G11 changelog

## Done when (acceptance checks)
- [x] Each section is one card with an icon, title and description in its header and compact rows inside
- [x] No empty heading column; from `lg` a sticky section menu sits beside the cards and highlights the section in view
- [x] Phones: single column of cards, no section menu
- [x] Everything from PR #28 kept (Profile, theme sync, Telegram, Region, Your data, Danger zone, About)
