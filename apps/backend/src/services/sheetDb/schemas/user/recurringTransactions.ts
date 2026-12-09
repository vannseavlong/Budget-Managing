import { defineTable, string, number, boolean } from 'longcelot-sheet-db';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Recurring expense rules (2026-12, Backend-recurring; plan:
 * Tasks/_plans/Cross-recurring-import-trends.md §1). There is no job
 * runner: `POST /recurring/run` (called by the app once per session)
 * creates every due occurrence as a transaction with `source = recurring`,
 * `source_id = <rule _id>:<YYYY-MM-DD>`, then advances
 * `last_generated_date`. Schedule rules: controllers/recurring/schedule.ts.
 *
 * `category_name` is a copy of the category's name when the rule was saved
 * (display only); generated rows take the category's current name.
 */
export default defineTable({
  name: 'recurring_transactions',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    name: string().required().min(1).max(100),
    amount: number().required().min(0.01),
    category_id: string().required().ref('categories._id'),
    category_name: string(),
    frequency: string().enum(['weekly', 'monthly', 'yearly']).required(),
    start_date: string().required().pattern(DAY),
    end_date: string().pattern(DAY),
    // Empty reads as active; lsdb reads only TRUE/1 as true, so a
    // hand-typed `yes` pauses the rule.
    active: boolean().default(true),
    // The last occurrence already generated (or skipped as existing).
    last_generated_date: string().pattern(DAY),
    notes: string().max(500),
  },
});
