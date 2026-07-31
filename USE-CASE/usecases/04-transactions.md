# Use Case Diagram — Transactions

Source: `apps/backend/src/routes/transactions.ts`, `controllers/transactions/*`.

```mermaid
flowchart LR
    User(["👤 User"])

    subgraph SYS["Budget Manager — Transactions"]
        UC1(["Log Transaction"])
        UC2(["View Transactions"])
        UC3(["Update Transaction"])
        UC4(["Delete Transaction"])
        UC5(["View Transaction Summary"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5

    UC1 -. "«include»\nmust pick a" .-> Category
    Category(["Category\n(see 02-categories.md)"])
```

## Use cases

| ID | Use case | Actor | Notes |
|----|----------|-------|-------|
| UC1 | Log Transaction | User | `POST /api/v1/transactions`. Every transaction is a **spend** — there is no income-vs-expense flag on a transaction (income is tracked separately, see [03-budget-management.md](03-budget-management.md) UC8). |
| UC2 | View Transactions | User | `GET /api/v1/transactions`. Powers Tracker, Dashboard, Summary, Goals pages. |
| UC3 | Update Transaction | User | `PUT /api/v1/transactions/:id`. |
| UC4 | Delete Transaction | User | `DELETE /api/v1/transactions/:id` (soft delete). |
| UC5 | View Transaction Summary | User | `GET /api/v1/transactions/summary?period=`. Aggregates by day/week/month/year. |
