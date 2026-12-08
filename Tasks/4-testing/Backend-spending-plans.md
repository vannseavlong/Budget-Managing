# Spending plans API (day / week / month)

- **Repo:** apps/backend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T3 · new user-sheet table `spending_plans` (database), new endpoints
- **Worktree:** `.worktrees/spending-plans/` · **Branch:** `feat/spending-plans`
- **Docs:** `Tasks/_plans/Cross-spending-planner.md`
- **Depends on:** none
- **Touches:** new `src/services/sheetDb/schemas/user/spendingPlans.ts`, `src/services/sheetDb/adapter.ts` (register schema), new `src/controllers/plans/*`, new `src/routes/plans.ts`, `src/index.ts` (mount), new `tests/plans.test.ts`

## Goal
Store one planned amount per (period, start_date) and serve the plans overlapping a date range.

## Gates (T3: all gates)
- [x] G1 scope  - [x] G2 static (type-check clean, lint 0 errors, `lsdb validate` ok)  - [x] G3 tests (new: normalisation, upsert, overlap edges, 400s, delete; 15 pass)  - [ ] G4 run it
- [x] G5 code review (strict, fresh agent; pass)  - [x] G6 security (fresh agent; pass)  - [x] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review (skipped: user asked to merge directly on 2026-12-08)  - [ ] G10 release plan (new tab auto-synced to every user sheet: rollback = revert; an empty tab left behind is harmless)  - [x] G11 changelog

## Done when (acceptance checks)
- [ ] Table `spending_plans`: period day|week|month, start_date, amount ≥ 0, note?
- [ ] `POST /api/v1/plans` upserts; start_date normalised (day / Monday of week / 1st of month) so a re-save updates instead of duplicating
- [ ] `GET /api/v1/plans?from&to` returns every plan overlapping the range (a week or month that starts before `from` included); 400 on bad dates or range > 400 days
- [ ] `DELETE /api/v1/plans/:id`; 404 for unknown id
- [ ] Tests: normalisation, upsert, overlap query edges (month boundary, week across months)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built: commits `57894bb`.
- G4 not run yet: it would add columns or tabs to real Google Sheets, so it waits for the user's go-ahead.
- 2026-12-08 G5/G6 review (fresh agent): both pass. Should-fix items fixed in `1d62869`: concurrent upserts could leave duplicate rows (now healed on read and write), a row deleted between find and update returned 500 (now 404), plans tab added to the cache warm list, stable tie-sort. 19 tests pass. Remaining: G4 (needs the user's go-ahead), G8, G9, G11.
