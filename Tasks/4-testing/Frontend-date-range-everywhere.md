# Date range picker on every period-filtered page

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared modules (`lib/date-range.ts`, `lib/transaction-stats.ts`) and three screens
- **Claimed by:** Claude (project thread "Use date range picker everywhere")
- **Worktree:** cloud clone · **Branch:** `feat/date-range-everywhere`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** `Tasks/_plans/Cross-period-filter.md` (this reverses its open question 2 and its "out of scope" line, at the user's request on 2026-12-11)
- **Depends on:** Frontend-shared-period
- **Touches:** `app/(protected)/{dashboard,summary,budget}/page.tsx`, `lib/date-range.ts`, `lib/transaction-stats.ts`, their tests

## Goal
The user wants the Tracker's date range picker everywhere instead of month-only filtering. Dashboard and Summary now use it on the shared period. Budget stays a month picker (a budget is a monthly plan) but follows the shared period.

## Decisions
- Spending numbers (totals, daily average, transaction count, categories, Summary list, CSV export, Telegram report) follow the range.
- Income, Plan vs Actual, savings/debt and Summary trends are monthly APIs: they use the month the range ends in (this month for All time), as the Dashboard already did.
- Budget vs income (hero card, % of budget, Remaining) is shown only for a whole month; for other ranges it says "Budgets are monthly".
- Summary "vs Last Month" becomes "vs Previous Period" (same number of days just before) for non-month ranges, and "—" for All time.
- Planner is untouched: it plans by month/week/day, and PR 22 is changing it.

## Gates
- [x] G1 scope
- [x] G2 static: `pnpm run type-check` clean, prettier clean on changed files
- [x] G3 tests: 499/499 pass; new tests for `previousRange`, `periodLabel`, `transactionsInRange`, Summary on the shared range, Dashboard on a range
- [ ] G4 run it: not run against a live backend (protected pages need a signed-in Google account); covered by page tests
- [x] G5 code review: `/code-review` on the diff
- Skipped G6: no auth, data or input handling changes
- [x] G7 docs sync: this file + plan note
- [x] G8 PR message
- [ ] G9 human review
- [x] G11 changelog

## Done when (acceptance checks)
- [x] Dashboard and Summary show the date range picker, shared with Tracker
- [x] Budget's month follows the shared period
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
