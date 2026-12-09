# Mobile nav "More" menu, shared account menu, Summary overflow fix

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared layout components (Topbar, Appbar, Sidebar) and a shared chart
- **Claimed by:** (released 2026-12-09, ready for merge)
- **Worktree:** `.worktrees/mobile-nav-account-menu/` · **Branch:** `fix/mobile-nav-account-menu`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 (phone screenshot of Summary rendered at half width)
- **Depends on:** none
- **Touches:** `components/charts/CategoryTrendChart.tsx`, `components/layout/Topbar.tsx`, `components/layout/Appbar.tsx`, `components/layout/Sidebar.tsx`, new `components/layout/AccountMenu.tsx`, new `components/layout/nav-items.ts`, new tests under `__tests__/components/`

## Goal
Summary fits a phone screen; phone users reach every page from the bottom bar; the phone header loses the dead search and bell icons; the desktop sidebar profile opens the same account menu as the phone avatar.

## Gates (T2)
- [x] G1 scope  - [x] G2 static (type-check clean, prettier clean)  - [x] G3 tests (16 new in `__tests__/components/LayoutNav.test.tsx`; full suite 477/477)  - [x] G4 run it (local, logged in: Summary in a 390 px frame, More menu and account menu at 390 px dark; desktop sidebar menu)
- [x] G5 code review (fresh agent: no must-fix; 3 should-fix and 4 nits fixed, see Notes)  - [x] G7 docs sync (nothing to update: no contract or doc change)
- [x] G8 commits (one line, no trailer)  - [x] G11 changelog
- G6 not required: no auth, data or input handling changes (logout reuses the existing handler). G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [x] Summary at 390 px: document scroll width equals the viewport (cause: the trend chart's `sr-only` `<table>` ignored the 1 px width and was 742 px wide; it now sits inside an `sr-only` div)
- [x] Phone header: no Search or Notifications buttons; avatar still opens the account menu
- [x] Bottom bar: Home, Track, Budget, Summary, **More**; More opens a menu (upward) with Goals, Savings, Debts, Planner, Categories, Settings, and Admin for admins; More shows as active when the current page is one of them
- [x] Shared `AccountMenu`: name, email, Profile (→ `/settings`), Admin (admins), Logout (with the existing pending state); used by the phone avatar and by the desktop sidebar profile block (the separate sidebar Logout button goes away)
- [x] Sidebar and More menu use one shared list of nav items, so the two can't drift
- [x] Root `CHANGELOG.md` entry added
- [x] Worktree and branch removed after merge (merged locally to main 2026-12-09)

## Notes
- Root cause of the half-width Summary: `CategoryTrendChart`'s screen-reader `<table className="sr-only">` was 742 px wide (tables ignore the 1 px width), so the page scrolled to 774 px and phones zoomed out to fit. Measured after the fix: scroll width 388 = viewport.
- G4 limits: dark theme only; light theme and a real phone not checked. The browser window couldn't be narrowed, so the phone view was a 390 px same-origin iframe.
- G5 fixes: bottom-bar tabs now live once in `nav-items.ts` (`BOTTOM_BAR_TABS`, used by Appbar and by the More filter); the sidebar account button's accessible name includes the visible name ("<name>, account menu"); pending logout tested (stays open, disabled, second click ignored); `aria-current` on sidebar links; "More pages, current section" when active; pointer cursor on menu links; console spy restored in tests.
- Left as before (pre-existing, not regressions): the logout fallback clears all of `localStorage`; after logout, ProtectedRoute's push to `/login` races the redirect to `/`, so `/login` can flash.
- Desktop logout is now two clicks (open menu, Logout), as requested.
