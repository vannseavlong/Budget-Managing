# Use Case Diagram — Telegram Integration

Source: `apps/backend/src/routes/telegram.ts`, `controllers/telegram/*`.

```mermaid
flowchart LR
    User(["👤 User"])
    Bot(["🤖 Telegram\n(webhook sender)"])
    Admin(["🛠️ Admin / Developer"])

    subgraph SYS["Budget Manager — Telegram"]
        UC1(["Connect Telegram Account"])
        UC2(["Disconnect Telegram Account"])
        UC3(["Check Connection Status\n(/status)"])
        UC4(["View Monthly Summary\n(/summary)"])
        UC5(["View Help\n(/help)"])
        UC6(["Toggle Telegram Notifications"])
        UC7(["Send Manual Message"])
        UC8(["Configure Webhook"])
        UC9(["Receive Budget/Goal Alert\n(not yet implemented)"])
    end

    User --> UC1
    User --> UC2
    User --> UC6
    User --> UC7
    Admin --> UC8

    Bot --> UC1
    Bot --> UC3
    Bot --> UC4
    Bot --> UC5
    UC9 -.-> Bot

    UC1 -. "«include»" .-> Bot
```

## Use cases

| ID | Use case | Actor(s) | Notes |
|----|----------|----------|-------|
| UC1 | Connect Telegram Account | User, Telegram | App builds a deep link (`t.me/<bot>?start=connect_<encoded-email>`) → user taps Start in Telegram → webhook decodes the email → `upsertTelegramConnectionByEmail` writes to that user's own `telegram_connections` table **and** stamps `chat_id` onto the shared admin `users` registry (needed so `/status`/`/summary` can resolve an account from a bare chat_id later). |
| UC2 | Disconnect Telegram Account | User | `POST /api/v1/telegram/disconnect` (authenticated). Removes the active `telegram_connections` row(s). |
| UC3 | Check Connection Status | Telegram (bot command) | `/status` in chat. Resolves via the admin registry's `chat_id` column. |
| UC4 | View Monthly Summary | Telegram (bot command) | `/summary` in chat. Income from `budget_incomes`, spend from `transactions`, both for the current month. |
| UC5 | View Help | Telegram (bot command) | `/help` — lists available commands. |
| UC6 | Toggle Telegram Notifications | User | `POST /api/v1/telegram/setup-notifications`. Flips `settings.telegram_notifications` — a preference flag only, see UC9. |
| UC7 | Send Manual Message | User | `POST /api/v1/telegram/send` (authenticated). Logs to `telegram_messages` (`pending` → `sent`/`failed`). Used by a "send test message" style action, not an automatic trigger. |
| UC8 | Configure Webhook | Admin/Developer | `POST /api/v1/telegram/configure` (any authenticated session). Calls Telegram's `setWebhook` + `setMyCommands`. Operational/setup use case, not end-user-facing. |
| UC9 | Receive Budget/Goal Alert | User | **Not implemented.** No scheduled job evaluates budgets or goals and pushes a message — see [05-goals.md](05-goals.md) UC5. |

## Bot commands implemented (`handleWebhook.ts`)

| Command | Behavior |
|---------|----------|
| `/start` | Bare → welcome message with a link to the app. `/start connect_<email>` → runs UC1. |
| `/help` | Lists commands. |
| `/status` | Runs UC3. |
| `/summary` | Runs UC4. |
