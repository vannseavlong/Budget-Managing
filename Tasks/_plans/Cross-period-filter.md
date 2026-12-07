# Plan: date range picker + shared period (Tracker defaults to this month)

- **Date:** 2026-12-08 · **Status:** approved by user, wave 1 · decisions final (frontend only)
- **Design:** user's reference screenshot (date range picker), attached in the 2026-12-08 planning chat
- **Tasks:** `Frontend-date-range-picker` → `Frontend-shared-period`

## Goal
Tracker opens on the current month instead of All time, and the selected period is
shared with the Dashboard (pick November on one page, the other shows November too).
Tracker filters with a proper date range picker.

## Design notes (from the reference)
- Trigger button: calendar icon + `01 Dec, 2026 - 08 Dec, 2026`.
- Popover, left column of presets: Today · Last 7 days · Last 30 days · Last 60 days · Last 90 days · Custom range (active preset highlighted).
- Two months side by side with prev/next arrows, Monday-first weeks, start/end days as filled circles, the days between on a light band, days outside the month greyed.
- Footer: summary `Dec 1 – Dec 8, 2026 · 8 days` · Reset · Cancel · **Apply** (nothing changes until Apply).
- **Additions (gap):** the reference has no "This month" preset, but this month is now the default, so add **This month** and **Last month** at the top of the list. Also keep **All time** as the last preset, so the old view is still one click away.
- **Mobile (project is mobile-first):** below `md`, show one month, presets as a horizontal chip row on top, and the footer fixed at the bottom of the popover (or a bottom sheet). No sideways scrolling at 360 px.

## Flow
1. User opens Tracker. **change**: the period comes from a shared `PeriodProvider` instead of local `selectedMonth` (`components/common/TransactionTable.tsx` today defaults to `null` = All time).
2. `PeriodProvider` (in the protected layout) holds `{ from, to, preset }`, defaults to this month, and keeps it in `sessionStorage` so a reload doesn't reset it. **new**
3. Tracker: the `DateRangePicker` replaces the `MonthYearPicker`; the table filters by `from ≤ date ≤ to` (inclusive, local days). **change**
4. Dashboard: keeps its `MonthYearPicker` (income and budget are monthly) but reads and writes the shared period. Picking a month sets the period to that whole month. If the shared period is not a whole month (e.g. Last 7 days), the Dashboard shows the month of `to`. **change** (`app/(protected)/dashboard/page.tsx`, which today has its own `useState(currentMonthOption())`)

## Interfaces and states
- `components/common/DateRangePicker.tsx` (new, built on the existing `components/ui/calendar.tsx` react-day-picker v9 + `popover.tsx`). Props: `value`, `onChange`, `presets?`, `align?`.
- `hooks/usePeriod.ts` + `components/providers/period-provider.tsx` (new).
- States: an empty range in the selected period shows "No transactions in this period" + a "Show all time" link. The skeleton behaviour from the loading-states work is unchanged.

## Gaps and decisions
- **Week start mismatch:** the reference is Monday-first, but `lib/transaction-stats.ts startOfPeriod('weekly')` (goals) uses Sunday. See open question 1.
- Dates use local days. Transactions store ISO strings, and the existing month filter already compares local dates, so keep that.

## Open questions: resolved 2026-12-08 (user approved every recommendation below)
1. Should weeks start on Monday everywhere (picker, goals, planner, Telegram alerts)? **Recommend:** yes, one rule everywhere. `Frontend-date-range-picker` changes `startOfPeriod('weekly')` to Monday with a test, and `Backend-goal-alerts` uses Monday. If the user says no, the picker still shows Monday-first and goals stay Sunday.
2. Should the Dashboard also get the range picker? **Recommend:** no. Its numbers are monthly (income, budget), so a month picker is the honest control.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Frontend-date-range-picker | apps/frontend | none | T2 | 1–1.5 d |
| Frontend-shared-period | apps/frontend | Frontend-date-range-picker | T2 | 1 d |

## Out of scope
Using the range picker on Summary/Budget pages, and URL-encoded periods for shareable links (backlog).
