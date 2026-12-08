import { defineTable, string, number, boolean, date } from 'longcelot-sheet-db';

export default defineTable({
  name: 'goals',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    name: string().required(),
    limit_amount: number().required().min(0),
    period: string().enum(['daily', 'weekly', 'monthly', 'yearly']).required(),
    notify_telegram: boolean().default(false),
    last_notified_at: date(),
    // Highest Telegram alert level (80 or 100) sent at `last_notified_at`.
    // Added 2026-12 (Backend-goal-alerts); empty = none sent. Only counts
    // while `last_notified_at` is inside the goal's current period, so it
    // resets on its own each period (services/goals/checkGoalAlerts.ts).
    last_alert_level: number(),
  },
});
