# Class Diagram — Domain Model

Derived directly from the lsdb table schemas in
`apps/backend/src/services/sheetDb/schemas/`. Every table gets `_id` and
(if `timestamps: true`) `_created_at`/`_updated_at` from lsdb automatically
— omitted below per-class for brevity, noted once in `LsdbRecord`.
Tables with `softDelete: true` also get `_deleted_at` — flagged per class.

```mermaid
classDiagram
    class LsdbRecord {
        <<abstract — every table extends this>>
        +string _id
        +DateTime _created_at
        +DateTime _updated_at
    }

    class AdminUser {
        <<admin actor — ONE shared Sheet>>
        +string user_id
        +string email
        +string role
        +string actor_sheet_id
        +string password_hash?
        +string google_sub?
        +string name
        +Date last_login_at?
        +string chat_id?
        +boolean email_verified
    }

    class UserSheet {
        <<per-user Google Sheet — one per AdminUser>>
    }

    class Category {
        +string name
        +string emoji?
        +string color?
    }

    class Transaction {
        <<soft-delete>>
        +string name
        +number amount
        +string category_id
        +string category_name?
        +Date date
        +string time?
        +string notes?
        +string receipt_url?
    }

    class Budget {
        <<soft-delete>>
        +number year
        +number month
        +number income
    }

    class BudgetItem {
        +string budget_id
        +string category_id
        +string category_name?
        +number amount
        +number spent
    }

    class BudgetIncome {
        +number year
        +number month
        +number amount
        +string source?
    }

    class Goal {
        <<soft-delete>>
        +string name
        +number limit_amount
        +string period
        +boolean notify_telegram
        +Date last_notified_at?
    }

    class TelegramConnection {
        +string chat_id
        +string telegram_username?
        +string status
        +Date connected_at?
    }

    class TelegramMessage {
        +string chat_id
        +json payload
        +string status
        +string error?
        +string telegram_message_id?
        +Date sent_at?
    }

    class Settings {
        <<one row per UserSheet>>
        +string currency
        +string language
        +boolean dark_mode
        +boolean telegram_notifications
        +boolean onboarding_complete
    }

    LsdbRecord <|-- AdminUser
    LsdbRecord <|-- Category
    LsdbRecord <|-- Transaction
    LsdbRecord <|-- Budget
    LsdbRecord <|-- BudgetItem
    LsdbRecord <|-- BudgetIncome
    LsdbRecord <|-- Goal
    LsdbRecord <|-- TelegramConnection
    LsdbRecord <|-- TelegramMessage
    LsdbRecord <|-- Settings

    AdminUser "1" --> "1" UserSheet : owns / actor_sheet_id
    UserSheet "1" *-- "0..*" Category
    UserSheet "1" *-- "0..*" Transaction
    UserSheet "1" *-- "0..*" Budget
    UserSheet "1" *-- "0..*" BudgetItem
    UserSheet "1" *-- "0..*" BudgetIncome
    UserSheet "1" *-- "0..*" Goal
    UserSheet "1" *-- "0..*" TelegramConnection
    UserSheet "1" *-- "0..*" TelegramMessage
    UserSheet "1" *-- "1" Settings

    Category "1" --> "0..*" Transaction : category_id
    Category "1" --> "0..*" BudgetItem : category_id (not FK-enforced)
    Budget "1" --> "0..*" BudgetItem : budget_id (FK-enforced, .ref)
```

## Enum-valued fields

| Class.field | Allowed values |
|-------------|-----------------|
| `AdminUser.role` | `admin`, `user` |
| `Goal.period` | `daily`, `weekly`, `monthly`, `yearly` |
| `TelegramConnection.status` | `connected`, `pending`, `disconnected` |
| `TelegramMessage.status` | `pending`, `sent`, `failed` |

## Notes

- **`AdminUser` vs `UserSheet`** isn't a real foreign-key relationship in
  the traditional sense — `AdminUser.actor_sheet_id` is a Google
  Spreadsheet ID, and every other class here is a *tab inside that
  specific spreadsheet*. There is no cross-user table; each user's data is
  physically isolated in their own Sheet. `AdminUser` itself lives in one
  single shared "admin" Sheet (`ADMIN_SHEET_ID`) alongside no other data.
- **FK enforcement**: `Transaction.category_id` and `BudgetItem.budget_id`
  use lsdb's `.ref()` and are validated at write time (a bad category/budget
  id throws `ValidationError`). `BudgetItem.category_id` is a plain string,
  not `.ref()`'d — the frontend is trusted to pass a valid one.
- **`amount` fields are `number().min(0)`** — always non-negative. There is
  no signed "income vs. expense" amount anywhere on `Transaction`; income
  is exclusively `BudgetIncome`.
- **Password vs Google fields on `AdminUser`** are both optional and
  independent: `password_hash` set → password login enabled;
  `google_sub` conceptually corresponds to having logged in via Google
  (Google login doesn't require `google_sub` to be persisted for every
  call — see [01-authentication.md](usecases/01-authentication.md)).
  Both can be set on the same row (account linking).
