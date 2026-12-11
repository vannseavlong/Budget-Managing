# More Admin sections and views

- **Repo:** Budget-Managing (apps/backend, apps/frontend)
- **Owner:** SNLRLONG
- **Tier:** T3 · reads the account registry (personal data, reduced to counts) and adds admin-only routes (permissions); also T2 signals (new endpoints, new screen sections, new shadcn `Badge`)
- **Claimed by:** Claude
- **Worktree:** main checkout (single-task session) · **Branch:** `feat/admin-sections`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** `docs/BACKEND_REBUILD_PLAN.md` §4.7 (unchanged: admin responses stay aggregate counts only)
- **Depends on:** none (Settings work is a separate PR)
- **Touches:** `apps/backend/src/{routes/admin.ts,controllers/admin/*,services/admin/*}`, `apps/backend/tests/admin*.test.ts`, `apps/frontend/app/(protected)/admin/page.tsx`, `apps/frontend/components/admin/*`, `apps/frontend/components/ui/badge.tsx`, `apps/frontend/{hooks/useAdmin.ts,lib/admin-*.ts,lib/api-config.ts}`, `apps/frontend/__tests__/lib/admin-format.test.ts`

## Goal
The Admin page shows more aggregate views (activity, signups, sign-in methods, Telegram, email verification, system status) without ever showing a user's personal or budget data.

## Gates
- [x] G1 scope  - [x] G2 static (backend + frontend `tsc`, prettier)
- [x] G3 tests: backend 407/407 (new `adminOverview`, `adminRoutes`), frontend 517/517 (new `admin-format`)
- [x] G4 run it: Playwright + Chrome against `next dev` with a mocked API, light and dark, 360px and 1440px
- [x] G5 code review (fresh review; fixed: integration checks match what the services need, stale data kept on a failed refresh, `role === 'user'` same as `/stats`, Sheets timing covers only the read, generic 500 message)
- [x] G6 security review (fresh review, no findings)  - [x] G7 docs sync (no contract change to existing routes; new routes documented in code)
- [x] G8 PR message (first commit d14c384 has a body and trailers; force-push to reword it was not allowed here, so squash-merge to keep one line)
- [ ] G9 human review  - [x] G10 release plan (in PR)  - [x] G11 changelog

## Done when (acceptance checks)
- [x] `GET /api/v1/admin/overview` and `/system` are admin-only and return counts/booleans only
- [x] Admin page: KPI cards, signups by month, last sign-in, sign-in methods, Telegram, email verification, system status
- [x] Loading skeletons, error with retry, refresh keeps the last data
- [x] Mobile-first layout, light and dark
- [ ] Checked against real accounts on the preview
- [ ] Worktree and branch removed after merge
