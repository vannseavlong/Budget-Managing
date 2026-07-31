# Use Case Diagram — Settings & Google Sheet Connection

Source: `apps/backend/src/routes/settings.ts`, `routes/sheets.ts`,
`controllers/settings/*`, `controllers/sheets/*`.

```mermaid
flowchart LR
    User(["👤 User"])
    Google(["☁️ Google Drive/Sheets"])

    subgraph SYS["Budget Manager — Settings & Sheets"]
        UC1(["View Settings"])
        UC2(["Update Preferences\n(currency, language, dark mode)"])
        UC3(["Connect Google Sheet"])
        UC4(["Sync Sheet Schema"])
        UC5(["Disconnect Sheet"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5

    UC3 --> Google
    UC4 --> Google
```

## Use cases

| ID | Use case | Actor(s) | Notes |
|----|----------|----------|-------|
| UC1 | View Settings | User | `GET /api/v1/settings`. Auto-creates a default row on first read. |
| UC2 | Update Preferences | User | `PUT /api/v1/settings`. `currency`, `language`, `dark_mode`, `telegram_notifications`. |
| UC3 | Connect Google Sheet | User | `GET`/`POST /api/v1/sheets/connect`. |
| UC4 | Sync Sheet Schema | User | `POST /api/v1/sheets/sync`. |
| UC5 | Disconnect Sheet | User | `POST /api/v1/sheets/disconnect`. |

Every user's budget data (categories, transactions, budgets, etc.) lives in
their **own** Google Sheet — see the `UserSheet` container in
[class-diagram.md](../class-diagram.md).
