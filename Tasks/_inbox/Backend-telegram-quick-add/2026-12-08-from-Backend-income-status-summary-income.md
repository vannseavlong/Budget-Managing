From: Backend-income-status   To: Backend-telegram-quick-add   Date: 2026-12-08
Type: heads-up
Message: budget_incomes now has a `status` column (pending/received/cancelled). The Telegram `/summary` in `handleWebhook.ts` still sums every income row, so new pending/cancelled incomes would be counted. That file is in your lane: after income-status merges, switch `/summary` to `sumIncomes(records).received` from `controllers/budgets/mappers.ts`.
Needs reply: no
