# Bank CSV import in Tracker

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new feature, new dependency (`papaparse`), parses user files
- **Claimed by:** — (released 2026-12-09; build done, waiting for the user's G4 and merge)
- **Worktree:** `.worktrees/csv-import/` · **Branch:** `feat/csv-import`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** `Tasks/_plans/Cross-recurring-import-trends.md` §2; API contract: `docs/BACKEND_REBUILD_PLAN.md` §7, row `POST /api/v1/transactions/import` (row rules, 400 `errors[{index, field}]`, `skipped_duplicates` reasons, 500 `{imported, not_written}`, 409, 429); `Tasks/4-testing/Backend-transactions-import.md` notes
- **Depends on:** Backend-transactions-import (merged 2026-12-08), Frontend-recurring (merged 2026-12-09; same `tracker/page.tsx`)
- **Touches:** `app/(protected)/tracker/page.tsx` (Import CSV button + dialog mount only), new `components/import/*` (ImportDialog with upload → map columns → preview → result steps), new `lib/csv-import.ts` (parse, header detect, column mapping, amount/date normalising, category suggestion, dedupe preview key), new `lib/import-service.ts` (or an `importTransactions` method in `lib/transactions-service.ts`), `lib/api-config.ts` (append the import endpoint), `apps/frontend/package.json` + `pnpm-lock.yaml` (add `papaparse` + `@types/papaparse`), new tests under `__tests__/`

## Goal
Tracker → Import CSV: the user picks a bank statement file, maps its columns, reviews a preview with suggested categories and flagged duplicates, and imports up to 500 expense rows in one go.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (`pnpm --filter ./apps/frontend run type-check`; lint script is a stub)  - [x] G3 tests (new, jest/jsdom)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent)  - [x] G6 security review (fresh agent: untrusted file parsing in the browser, size limits, no raw file sent to the server)  - [x] G7 docs sync (if a contract or shared component changes)
- [x] G8 commits (PR message still to write at merge)  - [x] G11 changelog
- G4 not run: no browser session with a real Google login in this agent run; parsing, mapping, preview and every response path are covered in jest instead. Left for the user (see "Not tested").
- G7: nothing to update. The import contract row in `docs/BACKEND_REBUILD_PLAN.md` §7 is unchanged and already names this task; the only shared edit is one appended `TRANSACTIONS.IMPORT` entry in `lib/api-config.ts`.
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
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- First real-sheet check of Backend-transactions-import happens here: try a 3-row and a 500-row file on a test account, and import the same file twice (second import should skip all).
- Values starting with `= + - @` are stored as text by the backend (RAW writes, confirmed in its G6); no client escaping needed, but don't add any.
- Parallel with Frontend-dashboard-savings-debt: no shared files (that task doesn't touch `api-config.ts` or the Tracker).

### Build results (2026-12-09)
- **Commits on `feat/csv-import`:** `b202aa6` feat(frontend): add bank csv import to tracker · `7060644` fix(frontend): address csv import review findings · `9e4e712` fix(frontend): harden csv header detection and amount signs.
- **What's built:** `lib/csv-import.ts` (pure: file checks, papaparse parse with auto delimiter, header detection, column-mapping guess + localStorage save/load keyed by the normalised header, date and amount parsing, row building, server-identical name normalising, duplicate flags, category suggestions, request body, 400 index mapping); `lib/import-service.ts` (`importTransactions`, `ImportServiceError` with status, per-row errors and the partial-500 counts; 120 s timeout); `TRANSACTIONS.IMPORT` in `lib/api-config.ts`; `components/import/{ImportDialog,MappingStep,PreviewStep}.tsx` (upload → map → preview → result); Tracker header "Import CSV" button + dialog mount; `papaparse` 5.7.1 + `@types/papaparse` (dev).
- **Behaviour notes:**
  - Limits: 2 MB, `.csv`/`.tsv` only, at most 2,000 data rows and 50 columns, no NUL bytes; 500 selected rows max (blocked, no auto-split).
  - Header = the widest text-only row with no date among the first 20 rows (skips bank preamble lines; keeps the header above pending rows with a blank date). No header → `Column N` names.
  - Dates: ISO (optional time), `DD/MM/YYYY` / `MM/DD/YYYY` (also `-` `.`, 2-digit years = 20xx), `DD-Mon-YYYY` / `4 March 2026`. Format default from the first unambiguous row, re-detected when the date column changes; the select shows only for numeric dates, with a hint when all are ambiguous.
  - Amounts: currency symbols/codes, thousands separators (`,` `.` space `'`), parentheses, leading/trailing minus, `DR`/`CR` prefix or suffix, decimal-comma option (guessed, re-guessed when amount columns change). Repeated signs (`--5`, `(-5)`) are errors. Sign toggle for banks that show expenses as positive. Debit/credit mode: a debit → expense, a credit → income.
  - Errors (unchecked, can't be checked): bad/missing date or amount, zero, > 1e9, date outside 1970..+1 year, no description. Names are whitespace-collapsed and capped at 200 chars.
  - Duplicates: one fetch of the user's transactions from 180 days before the file's first date to its last date + 1 (newest first, page cap `MAX_RANGE_PAGES`); same day + cents + normalised name as an existing row (local day, plus the UTC day for rows stored at noon UTC) or an earlier file row → flagged and unchecked. If the fetch fails or the dupe window was cut, a banner says so. Suggestions come from the same fetch plus the Tracker's loaded rows (newest transaction with that name, only categories that still exist).
  - Submit sends only `{ date, name, amount, category_id }`. 400 → back to preview with messages on rows by `index` (body-level ones in a banner); 500 with `{ imported, not_written }` → "at least N saved" + Retry with the same body; 409/429/network → message + hint + Retry. Transactions caches (`transactions`, `transactions-range`) are revalidated after any import that wrote rows.
- **G2:** type-check clean. **G3:** full frontend suite 430/430 (48 suites); new: `__tests__/lib/csv-import.test.ts`, `__tests__/lib/import-service.test.ts`, `__tests__/components/ImportDialog.test.tsx`, `__tests__/components/TrackerImport.test.tsx`.
- **G5 (fresh agent):** fixed must-fix (1) header detection stopped at the first preamble row; (2) the date format wasn't re-detected when the user picked a different date column (US files silently read day-first). Fixed should-fix: suggestions only saw the file's own dates (now a 180-day lookback); a file read finishing after close/re-pick (stale-run guard); `min-w-0` so the preview table scrolls instead of the dialog at 360 px; `DR`/`CR` suffixes; more tests (preamble, headerless + column change, body-level 400, network retry). Nits taken: repeated signs rejected, surrogate-safe name cap, UTC-day dupe key, distinct columns required (with a message), unused label removed. A second fresh review of the fixes found a regression (header detection could promote a pending row) and four should-fixes (date in a preamble line, UTC key causing false dupes for non-import rows, `DR` prefix, ISO string compare) — all fixed with tests.
- **G6 (fresh agent):** no must-fix. Fixed should-fix: column count capped at 50 (a 1M-delimiter row could freeze the tab). Nit taken: localStorage key capped at 500 chars. Checked OK: regexes anchored, no backtracking blow-up (timed on 200k-char input); papaparse runs on a string with no worker/download; raw file never sent; no `dangerouslySetInnerHTML`/hrefs from file data; stored mapping validated field by field; server error text rendered as text; auth handling unchanged; papaparse 5.7.1 is past the 5.2.0 ReDoS fix. `pnpm audit` not run (no network in review).
- **Left as is (nits):** the `isTransactionsKey` predicate is duplicated (also in `useRecurring`/`useSavings`; a shared export would touch hooks outside Touches), and savings/debt balances aren't revalidated if imported rows use those categories (same gap as the recurring runner); Back from preview rebuilds selections and categories; headerless files share one saved mapping per column count; header keys over 500 chars could share a mapping; `row N` in labels is close to, not exactly, the file line; the 180-day lookback can cost up to 10 list requests on a big sheet.
- **Not tested (user's G4):** real browser run (desktop + 360 px, light + dark, keyboard and screen reader); the real-sheet checks in Notes above (3-row and 500-row file on a test account, same file twice → second skips all); timing of a 500-row import against the 120 s client timeout.
