# Plan: spending planner calendar + plan-vs-actual chart

- **Date:** 2026-12-08 · **Status:** approved by user, wave 1 · decisions final
- **Design:** user's reference screenshot (calendar with Day/Week/Month toggle), attached in the 2026-12-08 planning chat. Layout reference only; use the app's own shadcn styling and brand.
- **Tasks:** `Backend-spending-plans` → `Frontend-planner-month` → `Frontend-planner-week-day`; `Frontend-dashboard-plan-chart` (after `Frontend-shared-period` + `Frontend-planner-month`)

## Goal
A calendar where the user sets how much they plan to spend for a day, a week or a month,
the same way a goal sets a limit. Each cell shows plan vs. what was actually spent, and the
Dashboard gets a line chart comparing actual spend with the plan across the month.

## Design notes (from the reference)
- Header: month/period title, ‹ Today › navigation, segmented **Day / Week / Month** toggle on the right.
- Left rail (desktop only): mini month calendar for jumping to a date, today outlined, selected day filled. Below it, the reference's "Upcoming Order" slot becomes **"This week's plan"** (planned vs. spent so far).
- Month view: 7-column grid of day cells; days outside the month greyed. Each cell shows the planned amount, the spent amount and a thin progress bar (green under plan, amber ≥ 80%, red over).
- Floating **+** button (bottom right) opens "Set plan" for the selected day/week/month.
- **Mobile:** no left rail. Month view cells show only a coloured dot + spent amount (tap a cell for the day sheet). Week view becomes a vertical list of 7 days.

## Flow
1. User opens **Planner** (`/planner`, new nav item between Goals and Categories). **new**
2. Page loads plans for the visible range: `GET /api/v1/plans?from&to`. Actual spend comes from the transactions it already loads (`hooks/useTransactions.ts`). **new / exists**
3. User taps a day (Day view), a week row (Week view) or the month title (Month view), or uses +, and a "Set plan" dialog opens: amount, optional note, with Remove if a plan exists. Same dialog pattern as `EditGoalDialog.tsx`. **new**
4. Save → `POST /api/v1/plans { period, start_date, amount, note }`. This upserts: one plan per (period, start_date), with `start_date` normalised to the day, the Monday of the week, or the 1st of the month. **new**
5. Dashboard: a **Plan vs Actual** card for the selected month draws two cumulative lines by day (planned so far vs. spent so far), with today marked. **new**

## Data and contracts
- New user table `spending_plans`: `period` (enum `day|week|month`), `start_date` (date, normalised), `amount` (number ≥ 0), `note` (string, optional). `timestamps: true`, no soft delete.
- Endpoints: `GET /api/v1/plans?from=YYYY-MM-DD&to=YYYY-MM-DD` (returns plans overlapping the range), `POST /api/v1/plans` (upsert), `DELETE /api/v1/plans/:id`.
- **Daily plan resolution** (shared helper `lib/plan-math.ts`, unit-tested): for each day, use its day plan if set; else its week plan ÷ 7; else its month plan ÷ days in month; else 0. More specific wins, nothing is double-counted. Cells and the chart both use this helper.

## Gaps and decisions
- **Planner vs. Goals:** goals are limits with alerts, and plans are a calendar budget. Keep both in v1 (see open question 1).
- Week = Monday-first (follows `Cross-period-filter.md` open question 1).
- Plans are total spend, not per category, in v1.
- `lib/api-config.ts` and `components/layout/Sidebar.tsx` are edited here. `api-config.ts` is also appended to by `Frontend-budget-copy`, an accepted tiny overlap (rebase).

## Open questions: resolved 2026-12-08 (user approved every recommendation below)
1. Should planner plans eventually replace goals? **Recommend:** keep both for now. Once the planner is in use, decide whether goals become "plans with alerts".
2. Should the chart be cumulative or per day? **Recommend:** cumulative. It shows whether you're ahead or behind at a glance, and per-day bars are noisy.
3. Per-category plans? **Recommend:** later (backlog), if v1 gets used.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Backend-spending-plans | apps/backend | none | T3 | 1 d |
| Frontend-planner-month | apps/frontend | Backend-spending-plans | T2 | 2 d |
| Frontend-planner-week-day | apps/frontend | Frontend-planner-month | T2 | 1.5 d |
| Frontend-dashboard-plan-chart | apps/frontend | Frontend-shared-period, Frontend-planner-month | T2 | 1 d |

## Out of scope
Per-category plans, plan alerts via Telegram, copying a plan to the next week or month, drag to resize.
