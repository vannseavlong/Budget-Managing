# Transactions bulk import endpoint (bank CSV)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Tier:** T3 · bulk user-input writes into users' sheets
- **Claimed by:** (released 2026-12-08)
- **Worktree:** `.worktrees/transactions-import/` · **Branch:** `feat/transactions-import`
- **Started / updated:** 2026-12-08 / 2026-12-08 (moved to 4-testing)
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §2 (Bank CSV import)
- **Depends on:** Backend-telegram-quick-add (merged; `transactions.source` already allows `import`)
- **Touches:** new `src/controllers/transactions/importTransactions.ts`, `src/controllers/transactions/types.ts` (import schema), `src/controllers/transactions/index.ts` (export), `src/routes/transactions.ts` (route before `/:id`), `src/services/transactions/createTransactionRecord.ts` (only if a batch variant is needed), new `tests/importTransactions.test.ts`, `docs/BACKEND_REBUILD_PLAN.md` (endpoint row)

## Goal
`POST /api/v1/transactions/import { rows[] }` inserts up to 500 parsed expense rows with `source = import` and a dedupe key, skipping duplicates and reporting what happened.

## Gates (T3)
- [x] G1 scope  - [x] G2 static (`npx tsc --noEmit`)  - [x] G3 tests (new + edge cases, jest)  - [x] G4 run it (in-process only, see Notes)
- [x] G5 code review (fresh agent, strict)  - [x] G6 security review (fresh agent)  - [x] G7 docs sync (API contract)
- [x] G8 commits  - [x] G9 human review (user: "merge all three to main and push", 2026-12-08)  - [x] G10 release plan (approved with G9)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] Body: `{ rows: [{ date: 'YYYY-MM-DD', name, amount, category_id, notes? }] }`, 1–500 rows, Zod-validated with the existing transaction money/name rules; any invalid row → 400 with per-row errors and nothing written
- [x] `category_id` must belong to the user; `category_name` is filled from it server-side (don't trust a client name)
- [x] `source = import`, `source_id = sha256(date|amount-in-cents|normalised name)` computed **server-side** (lowercased, trimmed, inner whitespace collapsed); rows whose `source_id` already exists in the sheet, or repeats inside the same request, are skipped
- [x] Response `{ imported, skipped_duplicates, transactions }` (skipped rows identified by request index)
- [x] Writes use lsdb `createMany` (present in the installed `longcelot-sheet-db`, `dist/adapter/crud.d.ts`) in chunks of 50; a chunk failure returns 500 with how many rows were already written, so the client's retry is safe (dedupe skips them)
- [x] Income/credit rows are the client's job to drop (plan: skipped in v1); the endpoint only accepts positive amounts
- [x] Rate limit: reuse the app limiter; body size stays under the existing 10 MB JSON limit
- [x] Tests: dedupe across sheet and within request, 500-row cap, foreign `category_id`, chunk failure mid-way, idempotent retry
- [x] Contract documented in `docs/BACKEND_REBUILD_PLAN.md`
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-08)

## Notes
- Gap closed during planning: the plan said "verify lsdb batch support"; `createMany` exists. G4 must still check how it behaves against a real sheet (one append call vs. many).
- Two different bank rows with the same date, amount and description dedupe to one. Accepted for v1 (plan); the frontend preview shows them as duplicates so the user sees it.
- Parallel-safe with Backend-debts (see that task's notes).

### Build results (2026-12-08)
- **Commits on `feat/transactions-import`:** `53fbe1a` feat(backend): add bulk transactions import endpoint · `2320aa7` docs(backend): document transactions import endpoint · `4290831` fix(backend): harden transactions import after review · `6c17b65` docs(backend): update transactions import contract · `d5a138f` fix(backend): cap import goal alert date and tidy validation.
- **G1:** diff touches only the Touches paths (new controller, types, index, route, `createTransactionRecord.ts` batch variant `createTransactionRecords`, new test, one doc row). `updateTransaction.ts`, `deleteTransaction.ts`, `adapter.ts` and `src/index.ts` are untouched.
- **G2:** `npx tsc --noEmit` clean; prettier applied.
- **G3:** `npx jest` 260/260 pass (25 new in `tests/importTransactions.test.ts`): dedupe against the sheet (including deleted import rows) and within the request, normalised name and cent rounding, 500 OK / 501 refused, foreign and unknown `category_id`, per-row validation errors, chunks of 50, chunk failure mid-way then idempotent retry, failed sheet read, 409 on a concurrent import (checked to fail without the guard), per-user limit, goal-alert date.
- **G4:** run in-process only: supertest through the real `routes/transactions.ts` → controller → service, with lsdb's tables mocked. **Not run against a real Google Sheet** (no credentials in this worktree). Still to check on a real sheet: one `values.append` per 50-row chunk, and the time a 500-row import takes on a large transactions tab (each chunk's `createMany` reads the header row via a full-tab read).
- **G5 (fresh agent, strict):** no must-fix. Fixed: the goal-alert check now uses the latest imported date capped at now (it used "now"); the test mock no longer soft-deletes categories (they're hard-deleted); a rounding test was added; the doc says category errors come in a second round. Nits taken: 409 in-progress guard instead of an unbounded queue (same as copyBudget); "at least N saved" in the partial-failure 500; date range 1970 to one year ahead. A second fresh review of the fixes found one regression (the alert horizon could skip the current period), now fixed, plus nits: one error per bad date, the limiter counts only successful imports, a clearer comment.
- **G6 (fresh agent):** no must-fix. Fixed: per-user limit of 10 successful imports a minute (`express-rate-limit`, keyed by email) and a 409 when an import for that sheet is already running, so requests can't queue without limit. Checked and OK: lsdb appends with `valueInputOption: RAW`, so `= + - @` text is stored as text, not a formula; `category_id` is checked against the user's own sheet and `category_name` comes from the server; the server computes `source_id` (Zod strips client keys); the oversized array is refused before Zod walks it; field lengths are capped.
- **Accepted limits:**
  - The 409 guard and the per-user limiter are in-process, so the backend must stay a single instance. With two instances a double submit could import twice.
  - Two genuinely identical bank rows (same day, amount and description) import as one (plan decision).
  - A formula-looking merchant name could still run if the user downloads their sheet and opens it in Excel; the app never exports it.
  - A soft-deleted imported row is never re-imported.
  - The route keeps the app's 10 MB JSON limit (a route-specific smaller limit would need `src/index.ts`, which is outside Touches).
  - `trust proxy` isn't set in `src/index.ts` (pre-existing; it affects the per-IP limiter, not the per-user one).
- **Not tested:** a real Google Sheet (see G4); multi-instance behaviour.

## Release plan (G10, approved 2026-12-08)
- **What ships:** `POST /api/v1/transactions/import` and a batch write helper (`createTransactionRecords`). The existing transaction endpoints are unchanged.
- **Who sees it:** nobody yet. No screen calls the endpoint until Frontend-csv-import ships.
- **Data changes:** none. No new tabs or columns (`transactions.source = import` and `source_id` already exist from Backend-telegram-quick-add), so no `npx lsdb sync`.
- **Deploy:** merge to main, push; Render auto-deploys the backend. Keep Render at one instance (see accepted limits).
- **Check after deploy:** Render logs show a clean start; Tracker and Dashboard still load. Before Frontend-csv-import goes live, run one small import (2–3 rows) and one 500-row import against a test account's sheet: rows appear with `source = import`, a second identical import skips them all, and the logs show no quota errors.
- **Rollback:** revert the merge commit and push. Rows already imported stay in users' sheets as normal transactions (`source = import`) and keep working.
- **Who monitors:** SNLRLONG, Render logs, for the first day CSV import is live.
