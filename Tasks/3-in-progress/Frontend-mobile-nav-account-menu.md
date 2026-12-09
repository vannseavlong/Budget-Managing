# Mobile nav "More" menu, shared account menu, Summary overflow fix

- **Repo:** apps/frontend
- **Owner:** SNLRLONG
- **Tier:** T2 · edits shared layout components (Topbar, Appbar, Sidebar) and a shared chart
- **Claimed by:** Claude Code (main session), 2026-12-09
- **Worktree:** `.worktrees/mobile-nav-account-menu/` · **Branch:** `fix/mobile-nav-account-menu`
- **Started / updated:** 2026-12-09 / 2026-12-09
- **Docs:** user request 2026-12-09 (phone screenshot of Summary rendered at half width)
- **Depends on:** none
- **Touches:** `components/charts/CategoryTrendChart.tsx`, `components/layout/Topbar.tsx`, `components/layout/Appbar.tsx`, `components/layout/Sidebar.tsx`, new `components/layout/AccountMenu.tsx`, new `components/layout/nav-items.ts`, new tests under `__tests__/components/`

## Goal
Summary fits a phone screen; phone users reach every page from the bottom bar; the phone header loses the dead search and bell icons; the desktop sidebar profile opens the same account menu as the phone avatar.

## Gates (T2)
- [ ] G1 scope  - [ ] G2 static (`pnpm --filter ./apps/frontend run type-check`)  - [ ] G3 tests (new, jest/jsdom)  - [ ] G4 run it (local, logged in, 390 px frame + desktop)
- [ ] G5 code review (fresh agent)  - [ ] G7 docs sync (none expected)
- [ ] G8 PR message  - [ ] G11 changelog
- G6 not required: no auth, data or input handling changes (logout reuses the existing handler). G9 optional. G10 not required for T2.

## Done when (acceptance checks)
- [ ] Summary at 390 px: document scroll width equals the viewport (cause: the trend chart's `sr-only` `<table>` ignored the 1 px width and was 742 px wide; it now sits inside an `sr-only` div)
- [ ] Phone header: no Search or Notifications buttons; avatar still opens the account menu
- [ ] Bottom bar: Home, Track, Budget, Summary, **More**; More opens a menu (upward) with Goals, Savings, Debts, Planner, Categories, Settings, and Admin for admins; More shows as active when the current page is one of them
- [ ] Shared `AccountMenu`: name, email, Profile (→ `/settings`), Admin (admins), Logout (with the existing pending state); used by the phone avatar and by the desktop sidebar profile block (the separate sidebar Logout button goes away)
- [ ] Sidebar and More menu use one shared list of nav items, so the two can't drift
- [ ] Root `CHANGELOG.md` entry added
- [ ] Worktree and branch removed after merge
