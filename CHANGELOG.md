# Changelog

Merges to `develop` across all projects, newest first. Tags: `[Backend]`/`[Frontend]`, plus `[Cross]` for work that spans projects. Format and rules: `Tasks/README.md`.

## 2026-12-11 · [Frontend] feat(frontend): Settings looks like a settings page
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-settings-rework.md
- Branch/PR: feat/settings-rework · PR to main
- What changed: each Settings section is now one card with an icon, title and description in its header and tighter label-left, control-right rows (no separate heading column); from `lg` a sticky section menu (Profile … About) sits beside a 48rem column of cards and highlights the section in view; phones get a single column of cards
- Needs: visual check on the preview
## 2026-12-11 · [Frontend] feat(frontend): consistent Settings layout
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-settings-layout.md
- Branch/PR: feat/settings-layout · PR to main
- What changed: Settings uses the app's `max-w-7xl` width and a plain "Settings" heading; every section uses new shared `SettingsSection`/`SettingsRow` (heading and description in a left column from `lg`, a card of label-left, control-right rows); new Profile section (avatar, name, email, sign-in method, admin badge); theme is a Light/Dark/System segmented control sharing `lib/theme-options.ts` with the account menu; Currency and Language use shadcn `Select`; Telegram card restyled with a status badge instead of a disabled switch; "Open sheet" links to the user's Google Sheet; the fake notifications switch and export button are removed and "Clear all data" is shown disabled
- Needs: visual check on a phone in both themes
## 2026-12-11 · [Cross] feat(admin): overview sections and system status
- Owner: SNLRLONG
- Task: Tasks/4-testing/Cross-admin-sections.md
- Branch/PR: feat/admin-sections · PR #27 to main
- What changed: new admin-only `GET /api/v1/admin/overview` (active 7/30 days, new users vs previous 30 days, last sign-in buckets, signups per month, sign-in methods, Telegram links, email verification; counts only) and `GET /api/v1/admin/system` (uptime, version, environment, integrations configured as booleans); the Admin page gets KPI cards, a signups chart, breakdown cards and a system status card, with skeletons, retry and refresh
- Needs: check against real accounts on the preview; backend deploy for the new routes

## 2026-12-11 · [Frontend] fix(frontend): light/dark theme contrast audit
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-theme-contrast.md
- Branch/PR: fix/theme-contrast-audit · PR to main
- What changed: new `success` and `warning` theme tokens and `color-scheme` per theme (native date/file inputs and scrollbars follow dark mode); Budget "Spent" buttons were dark-on-dark in dark mode and now use button variants; menu Delete items use the destructive variant; Summary KPIs, trend icons and "Send to Telegram" drop hard-coded red/green/blue, and its category dots use the chart palette so they match the trends chart; donut slices are separated by the card colour instead of white; toasts use the popover surface; loading spinners use the primary colour; paired `red/green/amber` text classes moved onto the tokens
- Needs: visual check on a phone in both themes

## 2026-12-11 · [Frontend] feat(frontend): shadcn date picker on every date field
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-shadcn-date-picker.md
- Branch/PR: feat/shadcn-date-picker · PR to main
- What changed: new shared `DatePicker` (`components/ui/date-picker.tsx`: shadcn `Calendar` in a `Popover`, month/year picked from shadcn `Select`, Today and optional Clear) replaces every native date input: Tracker Date / Starts on, recurring start and end, income expected date (add and edit), savings entry and target dates, debt payment date. The shared `Calendar` nav bar no longer blocks clicks on the caption dropdowns
- Needs: check on a real phone (light + dark)
## 2026-12-11 · [Frontend] fix(frontend): softer today outline in the Planner
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-planner-today-ring.md
- Branch/PR: fix/planner-today-ring · PR to main
- What changed: today's cell in the Planner Month and Week views uses a 1px outline at 30% of the primary colour instead of a 2px full-strength one (near-white in dark mode); the Month day number is bold for today so it still stands out
- Needs: visual check in light and dark

## 2026-12-11 · [Frontend] feat(frontend): date range picker on Dashboard and Summary
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-date-range-everywhere.md
- Branch/PR: feat/date-range-everywhere
- What changed: Dashboard and Summary use the Tracker's date range picker on the shared period instead of a month picker; spending figures, the Summary list, CSV export and the Telegram report follow the range; income, Plan vs Actual, savings/debt and trends use the month the range ends in, and budget-vs-income is shown only for whole months; Summary compares with the previous period of the same length; Budget keeps its month picker but follows the shared period
- Needs: visual check on a phone

## 2026-12-11 · [Frontend] feat(frontend): Planner view in the URL, theme switch in account menu, Goals renamed Spend Limits
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-planner-view-url.md
- Branch/PR: feat/planner-view-url · PR to main
- What changed: the Planner's Day/Week/Month switch writes `?view=day|week|month` (replaceState, no history entry), so a reload or shared link opens the same view; a missing or unknown value falls back to Month. The account menu gets an Appearance submenu (Light, Dark, System). "Goals" is renamed "Spend Limits" in the nav, page, dialogs and toasts (route `/goals` and API unchanged)
- Needs: none

## 2026-12-09 · [Frontend] refactor(frontend): shared shadcn form controls
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-shadcn-controls.md
- Branch/PR: refactor/shadcn-controls · merged locally to main
- What changed: new shadcn `Select`, `Checkbox`, `RadioGroup`, `Toggle` and `ToggleGroup` (with a `segmented` style) in `components/ui/`; every native dropdown, checkbox and radio (Tracker Repeat, income status, recurring category, CSV import) and the Savings/Debts/Tracker/Planner tab switches use them; More, account menu, Planner title and emoji pickers use `Button`. Planner day cells and the dev-only debug page keep plain buttons
- Needs: check on a real phone (light + dark)

## 2026-12-09 · [Frontend] feat(frontend): daily amounts in Plan vs Actual
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-plan-chart-daily.md
- Branch/PR: feat/plan-chart-daily · merged locally to main
- What changed: the Dashboard chart shows each day's own planned and spent amounts instead of running totals, with straight lines and a dot on the latest day; the tooltip compares that day with its plan; month and month-to-date totals in the screen-reader summary are summed exactly (no cent drift)
- Needs: visual check (phone width, light theme)

## 2026-12-09 · [Frontend] feat(frontend): pick the date when adding a transaction
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-tracker-date.md
- Branch/PR: feat/tracker-date · merged locally to main
- What changed: Tracker's add form has a Date field (default today; "Starts on" when repeating), so a forgotten spend is saved on the day it happened at the current time of day; the toast names the day; the form is two rows of three below 1536 px
- Needs: none

## 2026-12-09 · [Frontend] fix(frontend): phone navigation, account menu and Summary width
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-mobile-nav-account-menu.md
- Branch/PR: fix/mobile-nav-account-menu · merged locally to main
- What changed: Summary no longer renders at half width on phones (a hidden screen-reader table was 742 px wide); the bottom bar's Settings tab became More, listing Goals, Savings, Debts, Planner, Categories, Settings and Admin; the phone header lost its non-working search and bell; one account menu (email, Profile, Admin, Logout) opens from the phone avatar and the desktop sidebar profile
- Needs: check on a real phone (light + dark)

## 2026-12-09 · [Frontend] feat(frontend): bank CSV import in Tracker
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-csv-import.md
- Branch/PR: feat/csv-import · merged locally to main
- What changed: Tracker → Import CSV: the file is parsed in the browser (never uploaded; max 2 MB, 50 columns, 500 rows per import), columns are auto-detected and mapped (signed amount or debit/credit, several date and amount formats), mappings are remembered per bank header, and a preview suggests categories from past transactions and unticks duplicates; credits are skipped; partial failures can be retried safely
- Needs: new dependency `papaparse` (lockfile updated); first check with a real login (desktop + 360 px, light + dark; import a 3-row and a 500-row file, then the same file again)

## 2026-12-09 · [Frontend] feat(frontend): saved and debt paid this month on the dashboard
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-dashboard-savings-debt.md
- Branch/PR: feat/dashboard-savings-debt · merged locally to main
- What changed: Dashboard row for the selected month: "Saved this month" (deposits − withdrawals across pots) and "Debt paid this month" with debts still owed, each linking to its page; empty states; over 20 pots + debts shows links instead of fetching
- Needs: visual check (desktop + 360 px, light + dark)

## 2026-12-09 · [Frontend] feat(frontend): recurring transactions in Tracker
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-recurring.md
- Branch/PR: feat/recurring-ui · merged locally to main
- What changed: Tracker's add form has Repeat (weekly / monthly / yearly) that creates a rule instead of a one-off row; a Recurring tab lists rules with next date, edit, pause / resume and delete; on app open the due occurrences are added once per session (retry on busy, follows `has_more`) with an "Added N recurring transactions" toast
- Needs: first check with a real login (desktop + 360 px, light + dark; run twice, delete a generated row, reload). Generated rows have no "Repeats" marker yet: the transactions API doesn't return `source`

## 2026-12-09 · [Backend] feat(backend): recurring transactions
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-recurring.md
- Branch/PR: feat/recurring · merged locally to main
- What changed: `/api/v1/recurring` weekly/monthly/yearly rules in a new user-sheet tab, and `POST /api/v1/recurring/run` that catches up every due occurrence to today without duplicates (deleted occurrences stay deleted; month-end and Feb 29 dates handled); at most 500 rows per run with `has_more`; rule edits and runs on one sheet don't overlap (409); import now shares the run guard and per-user limiter
- Needs: keep the backend on a single Render instance; real-sheet check on a test account (run twice, delete a generated row, run again). Dark until Frontend-recurring ships

## 2026-12-09 · [Frontend] feat(frontend): debts page
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-debts.md
- Branch/PR: feat/debts-ui · merged locally to main
- What changed: New Debts page (sidebar, after Savings): add, edit, archive and delete debts; record payments with "Count as spending" on by default; update the balance from a statement; paid-off progress and "Paid off by <month>" estimate, or a warning when the minimum payment doesn't cover interest; money helpers shared with Savings in `lib/money-format.ts`
- Needs: first check with a real login (desktop + 360 px, light + dark); no mobile bottom-bar link yet

## 2026-12-08 · [Backend] feat(backend): bulk transactions import
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-transactions-import.md
- Branch/PR: feat/transactions-import · merged locally to main
- What changed: `POST /api/v1/transactions/import` takes up to 500 expense rows, checks category ownership server-side, skips duplicates (same date, amount and description, also within one request), writes in chunks of 50 so a retry is safe, and reports imported vs skipped; 10 imports per user per minute, one at a time
- Needs: keep the backend on a single Render instance (the in-flight guard and limit are per process); try a 3-row and a 500-row import on a test account. Dark until Frontend-csv-import ships

## 2026-12-08 · [Backend] feat(backend): debts API
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-debts.md
- Branch/PR: feat/debts · merged locally to main
- What changed: `/api/v1/debts` debts and payments in two new user-sheet tabs, with derived balance, paid-off status and a payoff estimate at the minimum payment (APR-aware); payments create a linked "Debt payments" expense by default; Tracker edits of debt-linked expenses return 409; savings and debts now share their money, linked-expense and error-logging helpers
- Needs: nothing to run (user tabs auto-create). Check Savings still loads after deploy. Dark until Frontend-debts ships

## 2026-12-08 · [Frontend] feat(frontend): savings page
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-savings.md
- Branch/PR: feat/savings-ui · merged locally to main
- What changed: New Savings page (sidebar, after Goals): create, edit, archive and delete pots; add deposits and withdrawals with optional "Count as spending"; balance, progress ring and "Save $X/month to reach it"; status tabs for active, achieved and archived
- Needs: first check with a real login (desktop + 360 px, light + dark); no mobile bottom-bar link yet

## 2026-12-08 · [Backend] feat(backend): savings goals API
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-savings.md
- Branch/PR: feat/savings · merged locally to main
- What changed: `/api/v1/savings` goals and deposit/withdrawal entries in two new user-sheet tabs, with balance, progress and "save $X/month"; optional linked expense for deposits; Tracker edits of savings-linked expenses return 409; caps of 100 goals and 2000 entries per goal; error logs no longer carry OAuth tokens
- Needs: nothing to run (user tabs auto-create). Dark until Frontend-savings ships

## 2026-12-08 · [Frontend] feat(frontend): summary trends
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-summary-trends.md
- Branch/PR: feat/summary-trends · merged locally to main
- What changed: Summary page shows 6 months of spending by top 5 categories + Other, a budget vs actual table for the month (budgeted total and unbudgeted spend apart), and the 3 biggest category changes vs last month
- Needs: visual check (desktop + 360 px, light + dark)

## 2026-12-08 · [Frontend] feat(frontend): plan vs actual chart on the dashboard
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-dashboard-plan-chart.md
- Branch/PR: feat/dashboard-plan-chart · merged locally to main
- What changed: Dashboard card with cumulative planned vs. spent lines for the selected month, a Today marker, tooltip with over/under plan, screen-reader summary, "Open planner" link (the phone route to /planner) and a "Set a plan in Planner" empty state
- Needs: visual check (desktop + 360 px, light + dark)

## 2026-12-08 · [Frontend] feat(frontend): planner week and day views
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-planner-week-day.md
- Branch/PR: feat/planner-week-day · merged locally to main
- What changed: Planner Week view (Monday–Sunday plan vs. spent, week total, Set week plan) and Day view (plan, spent, remaining, the day's transactions); ‹ › and Today work in every view; no stale numbers while a new range loads
- Needs: visual check (desktop + 360 px, light + dark)

## 2026-12-08 · [Frontend] fix(frontend): goals count only their own period
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-goals-future-dates.md
- Branch/PR: fix/goals-future-dates · merged locally to main
- What changed: Goal progress counts only transactions in [period start, next period start), so spending logged early for next month no longer fills this month's goal

## 2026-12-08 · [Frontend] fix(frontend): settings loads the profile through the shared client
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-settings-cleanup.md
- Branch/PR: fix/settings-cleanup · merged locally to main
- What changed: The token-key bug and the old password modal were already gone; Settings now loads the profile via the shared http client (no `Bearer null`, refresh on 401, redirects to /login when the session cannot be refreshed)

## 2026-12-08 · [Frontend] chore(frontend): remove unused categories pages
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-categories-dedupe.md
- Branch/PR: chore/categories-dedupe · merged locally to main
- What changed: Deleted the unrouted `categories/page-new.tsx`, `new-page.tsx` and the `CategoriesList`/`CategoryForm` components only they used

## 2026-12-08 · [Frontend] feat(frontend): copy a budget from another month
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-budget-copy.md
- Branch/PR: feat/budget-copy-ui · merged locally to main
- What changed: An empty month on the Budget page offers "Copy from <last month>" (incomes as pending, on by default); a Budget actions menu copies from any month; clear toasts for every outcome
- Needs: visual check (desktop + 360 px)

## 2026-12-08 · [Frontend] feat(frontend): planner month view
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-planner-month.md
- Branch/PR: feat/planner-month · merged locally to main
- What changed: New /planner page with a Month grid of planned vs. spent per day, a Set plan dialog for day and month plans, and Planner in the sidebar
- Needs: visual check (desktop + 360 px)

## 2026-12-08 · [Frontend] feat(frontend): Tracker and Dashboard share one period
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-shared-period.md
- Branch/PR: feat/shared-period · merged locally to main
- What changed: Tracker opens on This month (no more All time default) with the new range picker; the period is shared with the Dashboard and kept for the browser session; Tracker dates use the local day
- Needs: visual check

## 2026-12-08 · [Backend] feat(backend): Telegram goal alerts
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-goal-alerts.md
- Branch/PR: feat/goal-alerts · merged locally to main
- What changed: after each new transaction the bot sends an alert when a goal reaches 80% and 100% of its period limit (once per level per period); goals get a `last_alert_level` column; changing a goal's limit or period resets it
- Needs: first request per user adds the goals column (auto-sync); a linked Telegram chat with notifications on

## 2026-12-08 · [Frontend] feat(frontend): income status on the budget page
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-income-status.md
- Branch/PR: feat/income-status-ui · merged locally to main
- What changed: incomes can be Received, Pending (with an expected date) or Cancelled; badges incl. a derived Overdue; one-tap Mark received; card shows received and pending separately; budget planning (Remaining, % allocated) uses expected income = received + pending
- Needs: visual check at 360 px and desktop

## 2026-12-08 · [Backend] feat(backend): copy a month's budget
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-budget-copy.md
- Branch/PR: feat/budget-copy · merged locally to main
- What changed: `POST /api/v1/budgets/copy` copies a month's budget items (spent reset to 0) and incomes (as pending, expected dates moved into the new month) to another month; refuses if the target already has items or a copy is running
- Needs: Frontend-budget-copy for the button

## 2026-12-08 · [Frontend] fix(frontend): connect Telegram with server-signed links
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-telegram-secure-linking.md
- Branch/PR: fix/telegram-secure-linking-ui · merged locally to main
- What changed: Connect asks the backend for a signed, single-use link instead of building `connect_<email>`; bot name comes from the backend (`/telegram/status` now returns `bot_username`), so the frontend needs no `NEXT_PUBLIC_TELEGRAM_*` settings; card rechecks status when you return to the tab, shows load errors with Try again, and no longer logs part of the JWT
- Needs: backend restart (status change); users with old links press Connect again

## 2026-12-08 · [Backend] feat(backend): Telegram quick-add
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-telegram-quick-add.md
- Branch/PR: feat/telegram-quick-add · merged locally to main
- What changed: send `coffee 3.5`, `12 lunch #food` or `/add 45,90 groceries #home` to the bot to log a spend, with Undo (15 min) and Change category buttons; transactions get `source` and `source_id` columns; redelivered updates are saved once; 20 entries per minute per chat
- Needs: a linked chat (see secure linking above); first request per user adds the two transaction columns (auto-sync)

## 2026-12-08 · [Frontend] feat(ui): date range picker with presets and Monday weeks
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-date-range-picker.md
- Branch/PR: feat/date-range-picker · merged locally to main
- What changed: new `DateRangePicker` (presets Today / Last 7-90 days / This and last month / Custom / All time, two months on desktop and one on phones, Apply / Cancel / Reset); calendar no longer remounts on every click; weekly stats now start on Monday
- Needs: visual check (desktop + 360 px, light + dark); not used by a page yet (Frontend-shared-period wires it in)

## 2026-12-08 · [Backend] feat(backend): spending plans API
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-spending-plans.md
- Branch/PR: feat/spending-plans · merged locally to main
- What changed: new `spending_plans` user tab and `GET/PUT/DELETE /api/v1/plans` for day, week (Monday start) and month spending plans, with duplicate healing
- Needs: first request per user adds the `spending_plans` tab (auto-sync)

## 2026-12-08 · [Backend] feat(backend): income status
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-income-status.md
- Branch/PR: feat/income-status · merged locally to main
- What changed: incomes get `status` (pending / received / cancelled, old rows read as received) and `expected_date`; income sum returns `{ total (received), received, pending }`; Telegram `/summary` counts received income only
- Needs: first request per user adds the two columns (auto-sync)

## 2026-12-08 · [Backend] fix(backend): secure Telegram account linking
- Owner: SNLRLONG
- Task: Tasks/4-testing/Backend-telegram-secure-linking.md
- Branch/PR: fix/telegram-secure-linking · merged locally to main
- What changed: signed, single-use 15-minute connect links (`GET /api/v1/telegram/link`); webhook requires `TELEGRAM_WEBHOOK_SECRET`; bot works in private chats only; `/send` only to your own chat; `/configure` admin-only; debug/test/fix-connection routes removed; chat ids no longer logged
- Needs: set `TELEGRAM_WEBHOOK_SECRET` (and optionally `TELEGRAM_LINK_SECRET`), re-run `/configure`; every existing Telegram user must reconnect; ship with Frontend-telegram-secure-linking or nobody can connect

## 2026-12-07 · [Frontend] feat(ui): button loading states and one-pass page skeletons
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-loading-states.md
- Branch/PR: feat/loading-states · #21
- What changed: `loading` prop on Button and pending/row-pending hooks wired into every action (no double submits); in-app toasts replace alert(); dialogs wait for the save; pages show one skeleton until all their data is ready (no $0 flash, no repeat skeleton); failed first loads show an error with retry; GETs retry transient failures; Summary Export (CSV) and Send to Telegram now work
- Needs: none

## 2026-12-07 · [Frontend] feat(ui): mobile-first responsive layout
- Owner: SNLRLONG
- Task: Tasks/4-testing/Frontend-mobile-first-responsive.md
- Branch/PR: feat/mobile-first-responsive · #19
- What changed: single app shell with document scrolling, safe-area aware top/bottom bars; phone-friendly list layouts for transactions, summary and categories; 40px+ tap targets, scrollable dialogs, no sideways scrolling at 360px
- Needs: none
