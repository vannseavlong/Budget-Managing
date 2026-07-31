# User Flow — Connecting a Telegram Account

Source: `TelegramConnectionCard.tsx`, `lib/telegram-service.ts`,
`controllers/telegram/{handleWebhook,connectionStore}.ts`.

```mermaid
flowchart TD
    Start(["User opens Settings\n(Linked Accounts card)"])
    Start --> Click["Taps 'Connect to Telegram'"]
    Click --> BuildLink["Frontend builds deep link:\nt.me/<bot>?start=connect_<email\nwith '@'→'_at_', '.'→'_dot_'>"]
    BuildLink --> OpenTG["Telegram app opens,\nchat with bot starts"]
    OpenTG --> TapStart["User taps Start"]
    TapStart --> Webhook["Telegram calls\nPOST /telegram/webhook"]

    Webhook --> Decode["Decode email from\nthe connect_ param"]
    Decode --> Resolve["resolveActorSheetId(email)\nvia admin.users registry"]
    Resolve --> Found{"Account found?"}

    Found -->|No| Fail["Reply: '❌ No account\nfound for that email'"]

    Found -->|Yes| WriteConn["Upsert row in THIS user's\nown telegram_connections sheet\n(chat_id, username, status)"]
    WriteConn --> StampAdmin["Best-effort: stamp chat_id\nonto the shared admin.users row\n(needed for /status, /summary later)"]
    StampAdmin --> Success["Reply: '🎉 Connection Successful!'"]
    Success --> Delay["2s later: reply with\n'Return to Budget Manager' button"]
    Delay --> ReturnApp["User taps button →\n/settings?telegram_connected=true"]
    ReturnApp --> Refresh["Settings page refetches\n/auth/profile, shows connected"]

    Fail --> End1(["Bot exchange ends"])
    Refresh --> End2(["Linked Accounts card\nshows Telegram connected"])
```

## Why the admin-registry stamp matters

`/status` and `/summary` are commands the user types **directly in
Telegram**, with nothing but a `chat_id` to go on — no JWT, no email.
`resolveUserByChatId()` looks that `chat_id` up in the *shared* admin
`users` registry (not the per-user Sheet, which the webhook has no way to
find without already knowing which one). If that stamp step silently
fails or the admin Sheet's header doesn't exactly match the schema's
`chat_id` column name, connection still succeeds (the user-facing message
is correct) but `/status`/`/summary` will incorrectly claim the account
isn't linked — a real failure mode hit and fixed during development (the
admin actor is exempt from lsdb's `onSchemaMismatch: 'auto-sync'`, so a
new column on the admin schema has to be pushed with `npx lsdb sync`
manually rather than happening automatically on first use).

## Related use cases

[06-telegram-integration.md](../usecases/06-telegram-integration.md) UC1
(Connect), UC3 (`/status`), UC4 (`/summary`).
