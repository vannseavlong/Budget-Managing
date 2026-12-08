# Savings goals API

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · new user-sheet tables, money data
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/savings/` · **Branch:** `feat/savings`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-savings-debt.md`
- **Depends on:** Backend-telegram-quick-add (done)
- **Touches:** new `schemas/user/` savings tables, new `controllers/savings/*`, new `routes/savings.ts`, `services/sheetDb/adapter.ts` (register), `src/index.ts` (mount), new tests

## Goal
Backend for savings per `Tasks/_plans/Cross-savings-debt.md`: tables, CRUD and contribution endpoints, validated with Zod.

## Gates (T3)
- [x] G1 scope  - [x] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [x] G3 tests (new + edge cases, jest)  - [ ] G4 run it
- [x] G5 code review (fresh agent, strict; no must-fix, 5 should-fix applied)  - [x] G6 security review (fresh agent; no must-fix, should-fix applied)  - [x] G7 docs sync (API contract)
- [x] G8 PR message  - [x] G9 human review (user: "commit and push all", 2026-12-08)  - [x] G10 release plan (approved with G9)  - [x] G11 changelog

## Done when (acceptance checks)
- [ ] Everything the plan lists for Backend-savings, contract documented
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- G4: run in-process only (supertest over every route, 235 jest tests). Not run against a real sheet: needs Google credentials. First real check is on production through the Savings screen (Frontend-savings).
- G5/G6 fixes: status write-back is best-effort (a failure after the money is saved no longer returns 500, so retries don't duplicate deposits); rollback removes the linked expense by back-link; Tracker PUT/DELETE of a savings-linked expense returns 409; goal delete reads expenses once; caps of 100 goals per user and 2000 entries per goal; error logs keep only message/code/status (no OAuth tokens or row data).
- Accepted limits: check-then-write races (duplicate names, two "Savings" categories, parallel withdrawals overdrawing a pot) because Sheets has no transactions; `months_left` uses UTC "today"; text fields accept control characters (stored RAW, rendered escaped).
- Savings tabs are not prefetched: in lsdb 0.1.48 a missing tab fails the whole warm-up for existing users.
- `apps/backend/ER-DIAGRAM.md` is stale: `npx lsdb erdiagram` crashed (ERR_USE_AFTER_CLOSE).

## Release plan (G10, approved 2026-12-08)
- **What ships:** the `/api/v1/savings` endpoints, two new user-sheet tabs (`savings_goals`, `savings_entries`), and a 409 on Tracker edits of savings-linked expenses.
- **Who sees it:** nobody yet. No screen calls these endpoints until Frontend-savings ships, and no savings-linked expenses exist, so the new 409 cannot trigger.
- **Data changes:** none to existing tabs or the admin sheet, so no `npx lsdb sync`. The two tabs are created in a user's own sheet on their first savings request (lsdb auto-sync).
- **Deploy:** merge to main, push; Render auto-deploys the backend.
- **Check after deploy:** Render logs show a clean start; existing pages (Dashboard, Tracker, Budget) still load.
- **Rollback:** revert the merge commit and push. Tabs already created stay in users' sheets, unused and harmless.
- **Who monitors:** SNLRLONG, Render logs, for the first day the Savings screen is live.
