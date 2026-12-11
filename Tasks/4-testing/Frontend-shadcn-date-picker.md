# Replace native date inputs with a shared shadcn date picker

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · new shared UI component, edits the shared `Calendar`, call sites across 6 files
- **Claimed by:** none (Claude Code, 2026-12-11, PR open)
- **Worktree:** none (cloud session clone) · **Branch:** `feat/shadcn-date-picker`
- **Started / updated:** 2026-12-11 / 2026-12-11
- **Docs:** user request 2026-12-11 ("all the date picker and drop down component across all page using shadcn component, not default browser UI")
- **Depends on:** Frontend-shadcn-controls (dropdowns were already moved to shadcn `Select` there)
- **Touches:** new `components/ui/date-picker.tsx`, `components/ui/calendar.tsx` (nav click-through), Tracker page, `MonthlyIncomeCard`, `RecurringRuleDialog`, Savings `EntryDialog` / `GoalDialog`, Debts `PaymentDialog`, new `test-utils/date.ts`, their tests

## Goal
No browser-native date picker anywhere: every date field opens the shadcn `Calendar` in a `Popover`, with month and year chosen from shadcn `Select`s.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (type-check 0 errors, prettier on changed files)  - [x] G3 tests (512/512; new `DatePicker.test.tsx`, 6 suites moved to `pickDate`)
- [x] G4 run it (preview page in local `next dev` + headless Chrome: open, pick month/year by mouse and keyboard, pick a day, Clear/Today, 360 px). Not run against the logged-in app (needs Google OAuth + backend)
- [x] G5 code review (code-review skill on the diff)  - [x] G8 PR message  - [x] G11 changelog
- G6 not required: no auth, data or input-handling change on the server side. G7: no contract touched. G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [x] No `type="date"` input outside `components/ui/` (Tracker Date / Starts on, recurring start/end, income expected date add + edit, savings entry date, savings target date, debt payment date)
- [x] Values stay `YYYY-MM-DD` strings, so state, validation and API payloads are unchanged
- [x] Optional dates (recurring end, income expected, savings target) have Clear; required ones do not; all have Today
- [x] `min` respected (recurring end date cannot be before the start)
- [x] Month/year caption dropdowns are shadcn `Select`, clickable (calendar nav no longer covers them)
- [x] Keyboard: trigger is a labelled button, calendar takes focus on open, arrows move days, Esc closes
- [x] Root `CHANGELOG.md` entry added
- [ ] Branch removed after merge
