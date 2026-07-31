# Use Case Diagram — Categories

Source: `apps/backend/src/routes/categories.ts`, `controllers/categories/*`.

```mermaid
flowchart LR
    User(["👤 User"])

    subgraph SYS["Budget Manager — Categories"]
        UC1(["Create Category"])
        UC2(["View Categories"])
        UC3(["Update Category"])
        UC4(["Delete Category"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
```

## Use cases

| ID | Use case | Actor | Notes |
|----|----------|-------|-------|
| UC1 | Create Category | User | `POST /api/v1/categories`. Name + emoji. |
| UC2 | View Categories | User | `GET /api/v1/categories`, `GET /:id`. Consumed by Tracker, Budget, and Categories pages. |
| UC3 | Update Category | User | `PUT /api/v1/categories/:id`. |
| UC4 | Delete Category | User | `DELETE /api/v1/categories/:id`. |

Categories are referenced by both **Transactions** (`category_id`) and
**Budget Items** (`category_id`) — see
[04-transactions.md](04-transactions.md) and
[03-budget-management.md](03-budget-management.md).
