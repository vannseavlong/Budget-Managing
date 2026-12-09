# Bank CSV import in Tracker

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature, new dependency (`papaparse`), parses user files
- **Claimed by:** Claude Code (parallel agent), 2026-12-09
- **Worktree:** `.worktrees/csv-import/` · **Branch:** `feat/csv-import`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §2; API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `POST /api/v1/transactions/import` (row rules, 400 `errors[{index, field}]`, `skipped_duplicates` reasons, 500 `{imported, not_written}`, 409, 429); `Tasks/4-testing/Backend-transactions-import.md` notes
- **Depends on:** Backend-transactions-import (merged 2026-12-08), Frontend-recurring (merged 2026-12-09; same `tracker/page.tsx`)
- **Touches:** `app/(protected)/tracker/page.tsx` (Import CSV button + dialog mount only), new `components/import/*` (ImportDialog with upload → map columns → preview → result steps), new `lib/csv-import.ts` (parse, header detect, column mapping, amount/date normalising, category suggestion, dedupe preview key), new `lib/import-service.ts` (or an `importTransactions` method in `lib/transactions-service.ts`), `lib/api-config.ts` (append the import endpoint), `apps/frontend/package.json` + `pnpm-lock.yaml` (add `papaparse` + `@types/papaparse`), new tests under `__tests__/`

## Goal
Tracker → Import CSV: the user picks a bank statement file, maps its columns, reviews a preview with suggested categories and flagged duplicates, and imports up to 500 expense rows in one go.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [ ] G5 code review (fresh agent)  - [ ] G6 security review (fresh agent: untrusted file parsing in the browser, size limits, no raw file sent to the server)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 added for this T2: it parses untrusted user files. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Parsing happens in the browser with `papaparse`; the raw file is never uploaded. Reject files over 2 MB and non-CSV/TSV with a clear message; delimiter auto-detected
- [ ] Header row auto-detected (first row with mostly non-numeric cells); user maps **date**, **description**, and either **amount** (signed) or **debit** + **credit** columns; a sign toggle for banks that show expenses as positive
- [ ] Date formats: ISO, `DD/MM/YYYY`, `MM/DD/YYYY` (user picks when ambiguous, default from the first unambiguous row), `DD-Mon-YYYY`; amounts handle thousands separators, currency symbols, parentheses for negatives, and a decimal comma option
- [ ] Mappings saved in `localStorage` keyed by the normalised header row, and re-applied when the same header is seen again (plan decision)
- [ ] Preview table: date, description, amount, category select per row; credits / income rows are listed as skipped ("Income rows aren't imported yet"); rows failing date/amount parsing are shown as errors and unchecked
- [ ] Category suggestion: same description (normalised like the server: NFC, lowercase, trimmed, inner whitespace collapsed) seen before in the user's transactions → that category; otherwise empty, and rows without a category can't be imported; a "set category for all unset rows" control
- [ ] Duplicates flagged and unchecked in the preview: against the user's existing transactions in the file's date range (same day, amount in cents, normalised name) and within the file; the server still dedupes, so the result is authoritative
- [ ] More than 500 selected rows: block with "Import at most 500 rows at a time" (no auto-splitting in v1)
- [ ] Submit sends only `{ date, name, amount, category_id, notes? }`; result step shows "Imported N, skipped M duplicates" from the response; 400 per-row `errors` map back to preview rows by `index`; 500 `{ imported, not_written }` says some rows were saved and offers Retry with the same body (server skips the saved ones); 409 and 429 show the message with a retry hint
- [ ] After a successful import, refresh the transactions caches (Tracker, Dashboard, Planner, Summary)
- [ ] Mobile: the steps fit 360 px (preview scrolls horizontally or stacks); keyboard and screen-reader labels on mapping selects and row checkboxes
- [ ] Tests: header detection, each date and amount format, debit/credit vs signed, mapping saved and re-applied by header, duplicate flagging, 500-row cap, error mapping by index, retry after a 500
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes
- First real-sheet check of Backend-transactions-import happens here: try a 3-row and a 500-row file on a test account, and import the same file twice (second import should skip all).
- Values starting with `= + - @` are stored as text by the backend (RAW writes, confirmed in its G6); no client escaping needed, but don't add any.
- Parallel with Frontend-dashboard-savings-debt: no shared files (that task doesn't touch `api-config.ts` or the Tracker).
