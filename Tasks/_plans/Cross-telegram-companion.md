# Plan: Telegram as a daily companion (quick-add + goal alerts)

- **Date:** 2026-12-08 · **Status:** approved by user, wave 1 · decisions final
- **Tasks:** `Tasks/2-todo/Backend-telegram-quick-add.md` → `Tasks/2-todo/Backend-goal-alerts.md`

## Goal
Log a spend by texting the bot (`coffee 3.5`), and get a Telegram message when a
spending goal reaches 80% / 100% of its limit. The second part makes the
existing "notify via Telegram" goal toggle actually do something.

## Flow
1. User sends `coffee 3.5` (or `3.5 coffee #food`, or `/add 12 lunch #food`) to the bot. **exists** (webhook receives it, `controllers/telegram/handleWebhook.ts`)
2. Backend verifies the webhook really came from Telegram (`X-Telegram-Bot-Api-Secret-Token`). **new**: today the webhook accepts any POST. It must be fixed before the webhook writes data.
3. Resolve chat → user with `resolveUserByChatId()`. **exists** (`controllers/telegram/connectionStore.ts`)
4. Parse amount, name and optional `#category`. **new** (`services/telegram/parseQuickAdd.ts`)
5. Resolve the category: `#tag` matches a category name (case-insensitive); else the category of the user's most recent transaction with the same name; else the user's most-used category. **new**
6. Create the transaction through a shared service used by both the web endpoint and the bot. **change**: extract `services/transactions/createTransactionRecord.ts` from `controllers/transactions/createTransaction.ts`.
7. Reply `✅ Saved $3.50 · Coffee → 🍔 Food` with inline buttons **[Undo] [Change category]**. **new**: `callback_query` handling. Undo = soft delete (transactions already have `softDelete: true`). Change category = a second keyboard of categories.
8. After any transaction is created (web or bot), check goals in the background. **new** (`services/goals/checkGoalAlerts.ts`)
9. For each goal with `notify_telegram = true` (and the user's master `settings.telegram_notifications = true`), sum spend in the goal's current period. If it crosses 80% or 100% and that level wasn't already sent this period, send a message and record `last_notified_at` + `last_alert_level`. **new**

What can fail: chat not linked (reply with the connect hint, like `/summary` does today), unparseable text (reply with examples), no categories yet (reply "create a category in the app first"), a Sheets quota error (reply "couldn't save, try again", log it), or the Telegram send fails (log it; never fail the transaction create).

## Interfaces and states
- **Bot messages:** quick-add, `/add`, `/help` (updated with examples), callback buttons `u:<txId>` (undo), `c:<txId>` (show categories), `s:<txId>:<categoryIndex>` (set category). All stay within Telegram's 64-byte `callback_data` limit.
- **Undo window:** 15 minutes, and only for the chat that created the transaction (`source = telegram`, `source_id = <chat_id>:<message_id>`).
- **Alert message:** `⚠️ "Food & drinks" weekly limit: $82 of $100 (82%)` / `🚨 … limit reached: $104 of $100`.
- No new web endpoints. `configureWebhook.ts` starts passing `secret_token`.

## Data and contracts
- `transactions`: add `source` (enum `manual|telegram|recurring|import|savings|debt`, default `manual`) and `source_id` (string, optional). These are added once here so the recurring, import, savings and debt features can reuse them. lsdb `auto-sync` adds the columns to existing sheets, and existing rows read as `manual`.
- `goals`: add `last_alert_level` (number, optional: 80 or 100).
- New env: `TELEGRAM_WEBHOOK_SECRET` (render.yaml + `.env.example`).

## Gaps and decisions
- **Webhook has no authenticity check** (gap found in code). Decision: verify `secret_token` with a constant-time compare and reject with 401. This blocks quick-add.
- **Week start:** the frontend `startOfPeriod('weekly')` uses Sunday. The alert period math must match the goals page exactly, so the backend ports the same helper. If the week-start open question in the period plan goes to Monday, both change together (see `Cross-period-filter.md`).
- **Alert trigger:** decided to run on transaction create, not on a schedule (the backend has no job runner). Deleting or editing a transaction never sends an alert.
- **Quota:** the alert check reads `goals` + `transactions` once per create. The 60 s read cache in `adapter.ts` keeps this cheap. Run it after the HTTP response or bot reply is sent.

## Open questions: resolved 2026-12-08 (user approved every recommendation below)
1. Should quick-add with no `#tag` and no history ask first instead of guessing? **Recommend:** save immediately and offer [Change category]. Saving fast is the point of quick-add.
2. Should alerts also fire at 50%? **Recommend:** no, 80/100 only. It can be added later as a per-goal setting.

## Task breakdown
| Task | Repo | Depends on | Tier | Size |
|---|---|---|---|---|
| Backend-telegram-quick-add | apps/backend | none | T3 | 2 d |
| Backend-goal-alerts | apps/backend | quick-add (shared create service, transactions schema) | T3 | 1 d |

## Out of scope
Receipt photos via the bot, editing amounts from Telegram, a daily digest message, and a frontend hint card for quick-add (backlog).
