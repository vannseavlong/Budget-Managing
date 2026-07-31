# Use Case Diagram — Authentication

Source: `apps/backend/src/routes/auth.ts`, `controllers/auth/*`,
`services/auth/*`.

```mermaid
flowchart LR
    User(["👤 User"])
    Google(["☁️ Google OAuth"])
    Email(["✉️ Email (SMTP)"])

    subgraph SYS["Budget Manager — Authentication"]
        UC1(["Register with Email + Password"])
        UC2(["Register / Login with Google"])
        UC3(["Login with Email + Password"])
        UC4(["Verify Email"])
        UC5(["Refresh Access Token"])
        UC6(["View Profile"])
        UC7(["Logout"])
        UC8(["Link Password to Existing Google Account"])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6
    User --> UC7

    UC2 --> Google
    UC1 -. sends link .-> Email
    UC4 -. clicks link from .-> Email

    UC1 -. "«extend» if email already\nhas a Google account" .-> UC8
```

## Use cases

| ID | Use case | Actor(s) | Notes |
|----|----------|----------|-------|
| UC1 | Register with Email + Password | User | `POST /api/v1/auth/register`. Hashes password via lsdb's `hashPassword`. Creates the user's own Sheet via `createUserSheet`. |
| UC2 | Register / Login with Google | User, Google | Google OAuth is both signup and login — first login creates the account. |
| UC3 | Login with Email + Password | User | `POST /api/v1/auth/login`. |
| UC4 | Verify Email | User, Email (SMTP) | `POST /api/v1/auth/verify-email`. Link sent by UC1, 24h-expiring JWT. **Not required to use the app** — non-blocking, only shown as a Settings banner if unverified. |
| UC5 | Refresh Access Token | User | `POST /api/v1/auth/refresh`. |
| UC6 | View Profile | User | `GET /api/v1/auth/profile`. |
| UC7 | Logout | User | `POST /api/v1/auth/logout`. |
| UC8 | Link Password to Existing Google Account | User | Registering with an email that already has a Google-only account backfills `password_hash` onto that same account instead of creating a duplicate. |
