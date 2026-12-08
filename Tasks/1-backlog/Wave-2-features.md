# Wave 2 features (approved 2026-12-08, not yet split into task files)

Promote each row to its own `Tasks/2-todo/<Prefix>-<name>.md` from `_TEMPLATE.md` when wave 1 frees the files it touches. Scope, flow and acceptance detail live in the plans:
`Tasks/_plans/Cross-savings-debt.md`, `Tasks/_plans/Cross-recurring-import-trends.md`.

| Order | Task | Repo | Depends on | Tier · signals | Size |
|---|---|---|---|---|---|
| 1 | Backend-savings (started 2026-12-08) | apps/backend | Backend-telegram-quick-add (`transactions.source`) | T3 · new user-sheet tables | 1.5 d |
| 2 | Frontend-savings | apps/frontend | Backend-savings | T2 · new screen | 1.5 d |
| 3 | Backend-debts | apps/backend | Backend-savings (`adapter.ts`, `index.ts`) | T3 · new user-sheet tables | 1.5 d |
| 4 | Frontend-debts | apps/frontend | Backend-debts, Frontend-savings (`Sidebar.tsx`) | T2 · new screen | 1.5 d |
| 5 | Frontend-dashboard-savings-debt | apps/frontend | Frontend-debts, Frontend-dashboard-plan-chart | T2 · feature on shared screen | 0.5 d |
| 6 | Backend-recurring | apps/backend | Backend-telegram-quick-add; after Backend-debts | T3 · new table, bulk generated writes | 1.5 d |
| 7 | Frontend-recurring | apps/frontend | Backend-recurring, Frontend-shared-period | T2 · new feature | 1.5 d |
| 8 | Backend-transactions-import | apps/backend | Backend-telegram-quick-add | T3 · bulk user-input writes | 1 d |
| 9 | Frontend-csv-import | apps/frontend | Backend-transactions-import, Frontend-recurring | T2 · new dependency (`papaparse`) | 2 d |
| 10 | Frontend-summary-trends (started 2026-12-08) | apps/frontend | none, runs in parallel with anything | T2 · new feature | 1 d |

Small fixes found during planning (each one T1 task, can start any time):
- Frontend-settings-token-key (started as Frontend-settings-cleanup): `settings/page.tsx` reads `localStorage 'token'`, but the app stores `'auth_token'`.
- Frontend-remove-onboarding-password (started as Frontend-settings-cleanup): leftover OTP-era username/password modal on Settings.
- Frontend-categories-dedupe (started): delete the unused `categories/page-new.tsx` and `new-page.tsx` after confirming routing.
- ~~Backend-telegram-debug-routes~~: done in Backend-telegram-secure-linking (2026-12-08).
- Frontend-goals-future-dates (started): the goals page `sumSince` has no upper bound, so a transaction dated in a later period (e.g. next month's rent logged early) counts toward the current period. Bound it to `[periodStart, nextPeriodStart)` like the backend goal alerts. Found in the Backend-goal-alerts review.
