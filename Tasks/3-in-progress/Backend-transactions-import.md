# Transactions bulk import endpoint (bank CSV)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · bulk user-input writes into users' sheets
- **Claimed by:** Claude Code (parallel agent), 2026-12-08
- **Worktree:** `.worktrees/transactions-import/` · **Branch:** `feat/transactions-import`
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §2 (Bank CSV import)
- **Depends on:** Backend-telegram-quick-add (merged; `transactions.source` already allows `import`)
- **Touches:** new `src/controllers/transactions/importTransactions.ts`, `src/controllers/transactions/types.ts` (import schema), `src/controllers/transactions/index.ts` (export), `src/routes/transactions.ts` (route before `/:id`), `src/services/transactions/createTransactionRecord.ts` (only if a batch variant is needed), new `tests/importTransactions.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (endpoint row)

## Goal
`POST /api/v1/transactions/import { rows[] }` inserts up to 500 parsed expense rows with `source = import` and a dedupe key, skipping duplicates and reporting what happened.

## Gates (T3)
- [ ] G1 scope  - [ ] G2 static (`npx tsc --noEmit`)  - [ ] G3 tests (new + edge cases, jest)  - [ ] G4 run it
- [ ] G5 code review (fresh agent, strict)  - [ ] G6 security review (fresh agent)  - [ ] G7 docs sync (API contract)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Body: `{ rows: [{ date: 'YYYY-MM-DD', name, amount, category_id, notes? }] }`, 1–500 rows, Zod-validated with the existing transaction money/name rules; any invalid row → 400 with per-row errors and nothing written
- [ ] `category_id` must belong to the user; `category_name` is filled from it server-side (don't trust a client name)
- [ ] `source = import`, `source_id = sha256(date|amount-in-cents|normalised name)` computed **server-side** (lowercased, trimmed, inner whitespace collapsed); rows whose `source_id` already exists in the sheet, or repeats inside the same request, are skipped
- [ ] Response `{ imported, skipped_duplicates, transactions }` (skipped rows identified by request index)
- [ ] Writes use lsdb `createMany` (present in the installed `longcelot-sheet-db`, `dist/adapter/crud.d.ts`) in chunks of 50; a chunk failure returns 500 with how many rows were already written, so the client's retry is safe (dedupe skips them)
- [ ] Income/credit rows are the client's job to drop (plan: skipped in v1); the endpoint only accepts positive amounts
- [ ] Rate limit: reuse the app limiter; body size stays under the existing 10 MB JSON limit
- [ ] Tests: dedupe across sheet and within request, 500-row cap, foreign `category_id`, chunk failure mid-way, idempotent retry
- [ ] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- Gap closed during planning: the plan said "verify lsdb batch support"; `createMany` exists. G4 must still check how it behaves against a real sheet (one append call vs. many).
- Two different bank rows with the same date, amount and description dedupe to one. Accepted for v1 (plan); the frontend preview shows them as duplicates so the user sees it.
- Parallel-safe with Backend-debts (see that task's notes).
