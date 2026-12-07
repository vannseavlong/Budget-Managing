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
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/backend run type-check` + lint)  - [ ] G3 tests (new + edge cases, jest in `apps/backend/tests`)  - [ ] G4 run it
- [ ] G5 code review (strict, fresh agent)  - [ ] G6 security (fresh agent)  - [ ] G7 docs sync (`docs/BACKEND_REBUILD_PLAN.md` §5/§7, `apps/backend/ER-DIAGRAM.md`)
- [ ] G8 PR message  - [ ] G9 human review  - [ ] G10 release plan (new tab auto-synced to every user sheet: rollback = revert; an empty tab left behind is harmless)  - [ ] G11 changelog

## Done when (acceptance checks)
- [ ] Table `spending_plans`: period day|week|month, start_date, amount ≥ 0, note?
- [ ] `POST /api/v1/plans` upserts; start_date normalised (day / Monday of week / 1st of month) so a re-save updates instead of duplicating
- [ ] `GET /api/v1/plans?from&to` returns every plan overlapping the range (a week or month that starts before `from` included); 400 on bad dates or range > 400 days
- [ ] `DELETE /api/v1/plans/:id`; 404 for unknown id
- [ ] Tests: normalisation, upsert, overlap query edges (month boundary, week across months)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
