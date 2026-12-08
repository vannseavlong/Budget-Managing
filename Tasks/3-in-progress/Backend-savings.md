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
- [ ] G1 scope  - [ ] G2 static (`npx tsc --noEmit`, `npx lsdb validate`)  - [ ] G3 tests (new + edge cases, jest)  - [ ] G4 run it
- [ ] G5 code review (fresh agent, strict)  - [ ] G6 security review (fresh agent)  - [ ] G7 docs sync (API contract)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Everything the plan lists for Backend-savings, contract documented
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
