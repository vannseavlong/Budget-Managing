# User Flow — Setting Up a Budget & Tracking Spending

Source: `app/(protected)/{budget,tracker,dashboard}/page.tsx`,
`hooks/useBudget.ts`, `hooks/useTransactions.ts`,
`controllers/{categories,budgets,transactions}/*`.

```mermaid
flowchart TD
    Start(["New month begins"])
    Start --> HaveCat{"Categories\nalready exist?"}
    HaveCat -->|No| CreateCat["Create categories\n(e.g. Food, Transport, Bills)"]
    HaveCat -->|Yes| HaveBudget
    CreateCat --> HaveBudget{"Budget for this\nyear/month exists?"}

    HaveBudget -->|No| CreateBudget["Create Budget\n(year, month)"]
    HaveBudget -->|Yes| SelectBudget["Select existing budget"]
    CreateBudget --> RecordIncome["Record Income\n(budget_incomes: year, month, amount, source)"]
    SelectBudget --> AddItems

    RecordIncome --> AddItems["Add Budget Items\n(one per category, allocated amount)"]
    AddItems --> Ready(["Budget is set up for the month"])

    Ready --> LogTxn["Log a Transaction\n(name, amount, category, date)"]
    LogTxn --> UpdateSpent["Budget item's 'spent'\nupdated to reflect it"]
    UpdateSpent --> More{"More spending\nthis month?"}
    More -->|Yes| LogTxn
    More -->|No| ViewDash["View Dashboard /\nTracker / Summary"]

    ViewDash --> Breakdown["See: income vs spend,\ncategory breakdown, trend chart"]
    Breakdown --> Optional{"Want a mobile\ncheck-in?"}
    Optional -->|Yes| TelegramSummary["Send /summary to\nTelegram bot\n(if connected)"]
    Optional -->|No| End(["Cycle repeats next month"])
    TelegramSummary --> End
```

## Key points

- **Income is not a transaction.** It lives in `budget_incomes`, scoped by
  year/month — a transaction is always a spend (see
  [04-transactions.md](../usecases/04-transactions.md)).
- **Budget items are the category-level plan**; transactions are the
  actual spend. Nothing in the backend currently *auto-reconciles* a
  budget item's `spent` field from transaction totals on every write — the
  frontend computes and displays the comparison; check
  `hooks/useBudget.ts` before assuming otherwise if this changes.
- The Telegram `/summary` step is optional and only works if the user has
  completed [02-telegram-connect.md](02-telegram-connect.md) first.
