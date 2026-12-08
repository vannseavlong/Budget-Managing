import { defineTable, string, number } from 'longcelot-sheet-db';

/**
 * Deposits into and withdrawals from a savings pot (2026-12,
 * Backend-savings). `amount` is always positive; `type` gives the sign.
 * `transaction_id` points at the linked expense created by "Count as
 * spending" (`transactions.source = 'savings'`, `source_id` = this row's
 * `_id`); deleting the entry deletes that transaction too.
 */
export default defineTable({
  name: 'savings_entries',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    goal_id: string().required().ref('savings_goals._id'),
    type: string().enum(['deposit', 'withdrawal']).required(),
    amount: number().required().min(0),
    date: string()
      .required()
      .pattern(/^\d{4}-\d{2}-\d{2}$/),
    note: string().max(500),
    transaction_id: string(),
  },
});
