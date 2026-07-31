# Use Case Diagram — Goals

Source: `apps/backend/src/routes/goals.ts`, `controllers/goals/*`.

```mermaid
flowchart LR
    User(["👤 User"])

    subgraph SYS["Budget Manager — Goals"]
        UC1(["Create Goal"])
        UC2(["View Goals"])
        UC3(["Update Goal"])
        UC4(["Delete Goal"])
        UC5(["Receive Goal Alert\n(not yet implemented)"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    UC5 -.-> User
```

## Use cases

| ID | Use case | Actor | Notes |
|----|----------|-------|-------|
| UC1 | Create Goal | User | `POST /api/v1/goals`. Name, `limit_amount`, `period` (daily/weekly/monthly/yearly), optional `notify_telegram` flag. |
| UC2 | View Goals | User | `GET /api/v1/goals`. |
| UC3 | Update Goal | User | `PUT /api/v1/goals/:id`. |
| UC4 | Delete Goal | User | `DELETE /api/v1/goals/:id` (soft delete). |
| UC5 | Receive Goal Alert | User | **Not implemented.** `notify_telegram` / `last_notified_at` exist on the schema and are settable, but nothing in the backend currently evaluates spend-vs-limit and fires a Telegram message — there is no scheduled job. Shown with a dashed connector to flag it as scaffolded-only. |
