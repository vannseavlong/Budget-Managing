import { defineTable, string, number } from 'longcelot-sheet-db';

/**
 * Savings pots (2026-12, Backend-savings; plan:
 * Tasks/_plans/Cross-savings-debt.md). The balance is never stored: it is
 * derived from `savings_entries` (Σ deposits − Σ withdrawals).
 *
 * `target_date` is a plain `YYYY-MM-DD` string like
 * `spending_plans.start_date`: it names a calendar day, and a timestamp
 * would shift it across timezones. `status` is kept in step with the
 * balance by every write (controllers/savings/calc.ts); only `archived` is
 * set by the user.
 */
export default defineTable({
  name: 'savings_goals',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    name: string().required().min(1).max(100),
    emoji: string(),
    target_amount: number().required().min(0),
    target_date: string().pattern(/^\d{4}-\d{2}-\d{2}$/),
    status: string()
      .enum(['active', 'achieved', 'archived'])
      .required()
      .default('active'),
  },
});
