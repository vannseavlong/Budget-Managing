import { defineTable, string, number, date } from 'longcelot-sheet-db';

export default defineTable({
  name: 'budget_incomes',
  actor: 'user',
  timestamps: true,
  columns: {
    year: number().required(),
    month: number().required(),
    amount: number().required().min(0),
    source: string(),
    // Added 2026-12: rows written before this column existed have an empty
    // cell, which mappers.ts reads as 'received' (their old meaning).
    status: string()
      .enum(['pending', 'received', 'cancelled'])
      .default('received'),
    expected_date: date(),
  },
});
