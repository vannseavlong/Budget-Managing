# Use Case Diagram — Budget Management

Source: `apps/backend/src/routes/budgets.ts`, `controllers/budgets/*`.

```mermaid
flowchart LR
    User(["👤 User"])

    subgraph SYS["Budget Manager — Budgets"]
        UC1(["Create Budget"])
        UC2(["View Budgets"])
        UC3(["Update Budget"])
        UC4(["Delete Budget"])
        UC5(["Add Budget Item"])
        UC6(["Update Budget Item"])
        UC7(["Delete Budget Item"])
        UC8(["Record Income"])
        UC9(["Update Income"])
        UC10(["Delete Income"])
        UC11(["View Income Summary"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6
    User --> UC7
    User --> UC8
    User --> UC9
    User --> UC10
    User --> UC11

    UC5 -. "«include»" .-> UC1
    UC11 -. "«include»" .-> UC8
```

## Use cases

| ID | Use case | Actor | Notes |
|----|----------|-------|-------|
| UC1 | Create Budget | User | `POST /api/v1/budgets`. One budget per year/month, carries a top-level `income` figure. |
| UC2 | View Budgets | User | `GET /api/v1/budgets`. |
| UC3 | Update Budget | User | `PUT /api/v1/budgets/:id`. |
| UC4 | Delete Budget | User | `DELETE /api/v1/budgets/:id` (soft delete). |
| UC5 | Add Budget Item | User | `POST /api/v1/budgets/items`. Allocates a category-level amount against a budget. |
| UC6 | Update Budget Item | User | `PUT /api/v1/budgets/items/:id`. Also used to record `spent` as transactions come in. |
| UC7 | Delete Budget Item | User | `DELETE /api/v1/budgets/items/:id`. |
| UC8 | Record Income | User | `POST /api/v1/budgets/incomes`. Separate `budget_incomes` table, scoped by year/month — this is where "income" actually lives (not on transactions, see [04-transactions.md](04-transactions.md)). |
| UC9 | Update Income | User | `PUT /api/v1/budgets/incomes/:id`. |
| UC10 | Delete Income | User | `DELETE /api/v1/budgets/incomes/:id`. |
| UC11 | View Income Summary | User | `GET /api/v1/budgets/incomes/sum?year&month`, `GET /api/v1/budgets/incomes`. Powers the Dashboard's income figure. |
