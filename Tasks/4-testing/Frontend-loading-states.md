# Loading states for buttons and page skeletons

- **Repo:** Budget-Managing (`apps/frontend`)
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared modules (`components/ui/button.tsx`, `lib/http-client.ts`, data hooks), refactor over 5 files / ~300+ changed lines
- **Claimed by:** Claude (project thread "Add button loading states and skeletons")
- **Worktree:** `.worktrees/loading-states/` · **Branch:** `feat/loading-states`
- **Started / updated:** 2026-12-07 / 2026-12-07
- **Docs:** none
- **Depends on:** none
- **Touches:** `apps/frontend/app/(protected)/{dashboard,budget,tracker,summary,goals,categories}/page.tsx`, `apps/frontend/app/layout.tsx`, `apps/frontend/components/{ui,common,budget,layout}/*`, `apps/frontend/hooks/*`, `apps/frontend/lib/{http-client,telegram-report}.ts`, `apps/frontend/__tests__/*`

## Goal
Give users feedback after every click (spinner, disabled, no double submit, success/error toast) and make each page show one skeleton until its data is ready, with no flash of $0/empty values and no skeleton coming back after content.

## Findings
- Budget page had no skeleton: it rendered `$0 / $0`, "0% allocated" and an empty list, then filled in piece by piece (budget → selected budget id in an effect → items; income loaded separately into `useState(0)`).
- Dashboard and Summary waited for transactions only; income loaded separately so cards showed "Not set" / "No budget set" first.
- A failed/slow first request (cold-start backend, 10s timeout) made SWR return `isLoading: false` with no data, so pages showed zeros; SWR's retry then flipped `isLoading` back to true, so the skeleton came back before the data.
- ProtectedRoute showed a full-screen spinner right before each page's skeleton.
- Most actions had no pending state; dialogs closed immediately without waiting for the save; errors went to `alert()` and successes only to `console.log`; Summary's Export and Send to Telegram buttons did nothing.
- Edit dialogs reset their fields on every keystroke (render-time sync compared current values to the item's).

## Gates
- [x] G1 scope: frontend only, within Touches
- [x] G2 static: `tsc --noEmit` clean; prettier applied to new files and files rewritten here (budget, dashboard, summary pages; useBudget/useGoals/useToast). Files that weren't prettier-clean on main and only got small edits were left as-is to keep the diff reviewable.
- [x] G3 tests: 39/39 pass, 8 new (Button loading, usePendingAction/usePendingIds, useBudget "loading never drops before items arrive", no-budget month, load error)
- [x] G4 run it: Playwright at 390px against a mock API with 1.5s latency, sampling every 50ms. main: Budget `content → content → content` (zeros then values), Categories no skeleton, Summary content changed after first paint. This branch: every page `skeleton → content` once. One 503 then success: stays on skeleton. Persistent failure: skeleton → error card with Try again. Triple-click Add Transaction sends 1 POST; double-click add income sends 1 POST; deleting a row shows a row spinner. No console errors.
- [x] G5 code review: separate review run; 5 findings (month switch during save wrote to the wrong month's cache, add reported as failed if the follow-up refetch failed, Button asChild dropped `disabled`, categories load error silent on Tracker/Budget, ref written during render), all fixed and re-checked
- Skipped G6: no auth, data-model or input-handling changes (GET retry only re-sends idempotent reads)
- Skipped G7: no contracts or architecture docs affected
- [x] G8 PR message
- [ ] G9 human review (optional for T2)
- [x] G11 changelog (added in this PR)

## Done when (acceptance checks)
- [x] Every async button shows a spinner, is disabled while pending and can't double submit
- [x] Dialogs stay open with a spinner until the save succeeds; stay open on error
- [x] Success and error feedback as in-app toasts (no `alert()`)
- [x] Each page shows one skeleton until all its data is ready; no $0 flash; no skeleton after content
- [x] A failed first load shows an error with retry instead of zeros
- [x] Mobile layout unchanged at 390px
- [x] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
