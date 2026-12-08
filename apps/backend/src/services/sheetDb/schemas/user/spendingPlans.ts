import { defineTable, string, number } from 'longcelot-sheet-db';

/**
 * One planned spend amount per (period, start_date), set from the Planner
 * calendar. `start_date` is a plain `YYYY-MM-DD` string, not a date()
 * column: it names a calendar day, and a timestamp would shift it across
 * timezones. It is always normalised (day itself / Monday of the week /
 * 1st of the month) by controllers/plans/planDates.ts, so the pair is
 * unique and saving again updates instead of duplicating.
 */
export default defineTable({
  name: 'spending_plans',
  actor: 'user',
  timestamps: true,
  columns: {
    period: string().enum(['day', 'week', 'month']).required(),
    start_date: string()
      .required()
      .pattern(/^\d{4}-\d{2}-\d{2}$/),
    amount: number().required().min(0),
    note: string(),
  },
});
