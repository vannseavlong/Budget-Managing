import { defineTable, string, number } from 'longcelot-sheet-db';

/**
 * Payments towards a debt (2026-12, Backend-debts). `amount` is always
 * positive. `transaction_id` points at the linked expense created by
 * "Count as spending" (`transactions.source = 'debt'`, `source_id` = this
 * row's `_id`); deleting the payment deletes that transaction too.
 */
export default defineTable({
  name: 'debt_payments',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    debt_id: string().required().ref('debts._id'),
    amount: number().required().min(0),
    date: string()
      .required()
      .pattern(/^\d{4}-\d{2}-\d{2}$/),
    note: string().max(500),
    transaction_id: string(),
  },
});
