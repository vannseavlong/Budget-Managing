# Use Case Diagram — Admin

Source: `apps/backend/src/routes/admin.ts`, `controllers/admin/*`.

```mermaid
flowchart LR
    Admin(["🛠️ Admin"])

    subgraph SYS["Budget Manager — Admin"]
        UC1(["View Aggregate Stats"])
    end

    Admin --> UC1
```

## Use cases

| ID | Use case | Actor | Notes |
|----|----------|-------|-------|
| UC1 | View Aggregate Stats | Admin | `GET /api/v1/admin/stats` (`requireAdmin`). Total users, active users within a rolling window — computed from `last_login_at` on the shared admin `users` registry. No per-user financial data is exposed here; admin never reads a user's own Sheet. |

`role: 'admin'` is computed from an `ADMIN_EMAILS` allowlist at
login/register time, not stored as a separate permission system.
