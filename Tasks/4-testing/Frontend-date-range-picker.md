# DateRangePicker component (presets + two-month calendar)

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Claimed by:** Claude Code (main session), 2026-12-08
- **Started / updated:** 2026-12-08 / 2026-12-08
- **Tier:** T2 · new shared component
- **Worktree:** `.worktrees/date-range-picker/` · **Branch:** `feat/date-range-picker`
- **Docs:** `Tasks/_plans/Cross-period-filter.md` (design notes from the user's reference screenshot)
- **Depends on:** none
- **Touches:** new `components/common/DateRangePicker.tsx`, new `lib/date-range.ts` (preset math), `components/ui/calendar.tsx` (hoisted inline Root/Chevron/WeekNumber to module scope: they remounted the grid every render and dropped keyboard focus), new `hooks/useMediaQuery.ts`, `lib/transaction-stats.ts` (`startOfPeriod('weekly')` → Monday; approved 2026-12-08), new tests under `__tests__/`

## Goal
A reusable range picker matching the reference: preset list, two months, range highlight, summary footer, Reset / Cancel / Apply.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (type-check clean)  - [x] G3 tests (new: preset math, formatting, Monday weeks, Apply/Cancel/Reset/custom range, grid-identity regression; 57 pass)  - [ ] G4 run it (browser, desktop + 360 px, light + dark)
- [x] G5 code review (fresh agent; failed, fixed in `d8d0944`)  - [ ] G7 docs sync (if a contract or shared component changes)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth/data handling beyond existing validated endpoints. G9 optional. G10 not required for T2

## Done when (acceptance checks)
- [ ] Trigger shows `01 Dec, 2026 - 08 Dec, 2026` with a calendar icon
- [ ] Presets: This month, Last month, Today, Last 7/30/60/90 days, Custom range, All time; the active one highlighted
- [ ] Desktop: two months, Monday-first, filled start/end circles, light band between; mobile (< md): one month, presets as a chip row, sticky footer, no sideways scroll at 360 px
- [ ] Footer "Dec 1 – Dec 8, 2026 · 8 days"; nothing changes until Apply; Cancel restores; Reset goes back to This month
- [ ] Keyboard navigable (react-day-picker defaults), focus returns to trigger on close
- [ ] Unit tests for preset math (month edges, leap year, inclusive day count)
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge

## Notes (2026-12-08)
- Built: commit `8608038`.
- Fixed a shared-calendar bug: shadcn `Calendar` defined Root/Chevron/WeekNumber inline, which remounted the grid on every render and dropped keyboard focus. A regression test fails on the old code and passes on the fix.
- G4 pending: visual check against the reference at desktop and 360 px.
- 2026-12-08 G5 review (fresh agent): fail. Fixed in `d8d0944`: popover taller than a phone screen (now scrolls, footer always visible); range circles clipped in the first and last columns; outside days highlighted; Reset fallback; test gaps. 60 frontend tests pass. Remaining: G4 visual check (desktop + 360 px, light + dark), G8.
