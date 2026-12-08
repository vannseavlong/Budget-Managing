import { defineTable, string, number } from 'longcelot-sheet-db';

/**
 * Debts the user owes (2026-12, Backend-debts; plan:
 * Tasks/_plans/Cross-savings-debt.md). The current balance is never
 * stored: it is `opening_balance` − Σ `debt_payments.amount`. v1 accrues no
 * interest; `apr` only feeds the payoff estimate. Setting the balance from
 * a statement rewrites `opening_balance` (= balance + Σ payments).
 *
 * `status` is kept in step with the balance by every write
 * (controllers/debts/calc.ts); only `archived` is set by the user.
 */
export default defineTable({
  name: 'debts',
  actor: 'user',
  timestamps: true,
  softDelete: true,
  columns: {
    name: string().required().min(1).max(100),
    kind: string()
      .enum(['loan', 'credit_card', 'personal', 'other'])
      .required()
      .default('other'),
    original_amount: number().required().min(0),
    opening_balance: number().required().min(0),
    // Annual percentage rate, e.g. 19.99 for 19.99 %.
    apr: number().min(0).max(1000),
    min_payment: number().min(0),
    due_day: number().min(1).max(31),
    status: string()
      .enum(['active', 'paid_off', 'archived'])
      .required()
      .default('active'),
  },
});
