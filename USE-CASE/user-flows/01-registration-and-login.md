# User Flow — Registration & Login

Covers both auth methods and where email verification sits in the flow.
Source: `login-card.tsx`, `signup-card.tsx`, `AuthContext.tsx`,
`auth-service.ts`, `controllers/auth/{register,login,googleCallback,verifyEmail}.ts`.

```mermaid
flowchart TD
    Start(["User opens /login or /signup"])
    Choice{"Choose method"}

    Start --> Choice

    %% Google branch
    Choice -->|Continue with Google| GRedirect["Redirect to Google OAuth"]
    GRedirect --> GConsent["User grants consent"]
    GConsent --> GCallback["Backend /auth/callback"]
    GCallback --> GExisting{"Email already\nregistered?"}
    GExisting -->|No| GCreate["createUserSheet()\n+ admin.users row"]
    GExisting -->|Yes| GLink["Use existing account\n(link if password-only)"]
    GCreate --> GToken["Issue access + refresh JWT"]
    GLink --> GToken
    GToken --> Dashboard(["Redirect to /dashboard"])

    %% Password branch
    Choice -->|Email + Password| PForm{"Have an account?"}
    PForm -->|No, sign up| PRegister["POST /auth/register\n(name, email, password)"]
    PRegister --> PStrength{"Password strength OK?"}
    PStrength -->|No| PError1["400 — show errors"]
    PError1 --> PForm
    PStrength -->|Yes| PExisting{"Email already has\na password?"}
    PExisting -->|Yes| PConflict["409 — account exists"]
    PConflict --> PForm
    PExisting -->|No, Google-only| PBackfill["Backfill password_hash\nonto existing account"]
    PExisting -->|No, brand new| PCreate["createUserSheet()\n+ admin.users row"]
    PBackfill --> PVerifyToken
    PCreate --> PVerifyToken["Sign 24h email-verify JWT\n(fire-and-forget email)"]
    PVerifyToken --> PToken["Issue access + refresh JWT\n(account usable immediately)"]

    PForm -->|Yes, log in| PLogin["POST /auth/login\n(email, password)"]
    PLogin --> PValid{"Password matches\nhash?"}
    PValid -->|No| PAuthErr["401 — invalid credentials"]
    PAuthErr --> PForm
    PValid -->|Yes| PToken

    PToken --> Dashboard

    %% Email verification side-path
    PVerifyToken -. "email arrives async" .-> EmailClick["User clicks link\nin their inbox"]
    EmailClick --> VerifyPage["/verify-email?token=..."]
    VerifyPage --> VerifyCall["POST /auth/verify-email"]
    VerifyCall --> VerifyValid{"Token valid\n& not expired?"}
    VerifyValid -->|Yes| VerifySet["email_verified = true"]
    VerifyValid -->|No| VerifyFail["Show error,\nlink to /login"]
    VerifySet --> VerifyDone(["Settings page banner clears"])
```

## Key points

- **Password accounts are usable immediately** — verification is
  informational (a Settings banner), not a login gate. This was a
  deliberate choice to avoid users getting locked out by SMTP delivery
  issues.
- **Account linking is by email, not by method.** If `a@b.com` first
  signed up via Google and later registers with a password using the same
  email, the password gets attached to the *same* `users` row/Sheet rather
  than creating a second account.
- Both branches converge on the same JWT issuance (`signAccessToken` /
  `signRefreshToken`) and land on `/dashboard`.
