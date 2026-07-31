# Use Case Diagram — Full System Overview

Every actor and every use case across the app in one picture. Each
subsystem is detailed in its own file (linked in [README.md](../README.md));
this is the "zoom out" view.

```mermaid
flowchart LR
    User(["👤 User"])
    Admin(["🛠️ Admin"])
    Bot(["🤖 Telegram"])
    Google(["☁️ Google\n(OAuth + Sheets)"])
    Email(["✉️ Email (SMTP)"])

    subgraph AUTH["Authentication"]
        A1(["Register (Email/Password)"])
        A2(["Register / Login (Google)"])
        A3(["Login (Email/Password)"])
        A4(["Verify Email"])
        A5(["Refresh Token"])
        A6(["View Profile"])
        A7(["Logout"])
    end

    subgraph CAT["Categories"]
        C1(["Create / View / Update /\nDelete Category"])
    end

    subgraph BUD["Budget Management"]
        B1(["Create / View / Update /\nDelete Budget"])
        B2(["Add / Update / Delete\nBudget Item"])
        B3(["Record / View Income"])
    end

    subgraph TXN["Transactions"]
        T1(["Log / View / Update /\nDelete Transaction"])
        T2(["View Transaction Summary"])
    end

    subgraph GOAL["Goals"]
        G1(["Create / View / Update /\nDelete Goal"])
    end

    subgraph TG["Telegram Integration"]
        TG1(["Connect / Disconnect Account"])
        TG2(["Bot Commands\n(/status /summary /help)"])
        TG3(["Send Manual Message"])
        TG4(["Configure Webhook"])
    end

    subgraph SET["Settings & Sheets"]
        S1(["Update Preferences"])
        S2(["Connect / Sync / Disconnect Sheet"])
    end

    subgraph ADM["Admin"]
        AD1(["View Aggregate Stats"])
    end

    User --> A1 & A2 & A3 & A4 & A5 & A6 & A7
    User --> C1
    User --> B1 & B2 & B3
    User --> T1 & T2
    User --> G1
    User --> TG1 & TG3
    User --> S1 & S2
    Admin --> AD1
    Admin -. also a User for .-> A2

    A2 --> Google
    S2 --> Google
    A1 -. sends link .-> Email
    A4 -. clicks link from .-> Email

    Bot --> TG1
    Bot --> TG2
    TG4 --> Bot

    T1 -. uses .-> C1
    B2 -. uses .-> C1
```

## Reading this diagram

- **User** is the primary actor for almost everything; an **Admin** is
  just a User whose account has `role: admin`.
- **Telegram** is drawn as an actor because the webhook is the thing
  *calling into* the backend for `/start`, `/status`, `/summary` — from
  the system's point of view, Telegram-the-platform is initiating those
  use cases on the bot user's behalf.
- **Google** covers both OAuth (login) and Sheets (storage) — two
  different Google APIs, one external actor conceptually.
- Full per-use-case detail, including the *(not yet implemented)* goal/budget
  alert use cases, is in the individual subsystem files.
