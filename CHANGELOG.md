# Changelog

Merges to `develop` across all projects, newest first. Tags: `[Backend]`/`[Frontend]`, plus `[Cross]` for work that spans projects. Format and rules: `Tasks/README.md`.

## 2026-12-07 · [Frontend] feat(ui): button loading states and one-pass page skeletons
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-loading-states.md
- Branch/PR: feat/loading-states · #21
- What changed: `loading` prop on Button and pending/row-pending hooks wired into every action (no double submits); in-app toasts replace alert(); dialogs wait for the save; pages show one skeleton until all their data is ready (no $0 flash, no repeat skeleton); failed first loads show an error with retry; GETs retry transient failures; Summary Export (CSV) and Send to Telegram now work
- Needs: none

## 2026-12-07 · [Frontend] feat(ui): mobile-first responsive layout
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-mobile-first-responsive.md
- Branch/PR: feat/mobile-first-responsive · #19
- What changed: single app shell with document scrolling, safe-area aware top/bottom bars; phone-friendly list layouts for transactions, summary and categories; 40px+ tap targets, scrollable dialogs, no sideways scrolling at 360px
- Needs: none
