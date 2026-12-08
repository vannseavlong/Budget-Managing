import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { MAX_AMOUNT, roundCents } from '../../utils/money';
import { totalsFor } from './calc';
import {
  conflict,
  debtTables,
  findDebt,
  notFound,
  paymentsOf,
  sameName,
  sendError,
} from './store';
import {
  LsdbRecord,
  statusFor,
  toDebtResponse,
  updateDebtSchema,
} from './types';

/**
 * PUT /api/v1/debts/:id — partial update.
 *
 * - `balance` is what is owed now (e.g. from a statement, interest
 *   included). The balance is derived, so this stores
 *   `opening_balance = balance + Σ payments` and keeps the payments.
 * - `status: 'archived'` archives; `status: 'active'` un-archives, after
 *   which the debt is `paid_off` again if nothing is owed.
 * - `apr`, `min_payment` and `due_day` take null to clear.
 */
export async function updateDebt(req: Request, res: Response): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = updateDebtSchema.parse(req.body);
    const { debts, payments } = await debtTables(user);

    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');

    if (body.name !== undefined && !sameName(debt.name, body.name)) {
      const all = (await debts.findMany({})) as LsdbRecord[];
      if (all.some((d) => d._id !== debt._id && sameName(d.name, body.name!))) {
        return conflict(res, 'A debt with this name already exists');
      }
    }

    const debtPayments = await paymentsOf(payments, debt._id);

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.kind !== undefined) data.kind = body.kind;
    if (body.original_amount !== undefined)
      data.original_amount = body.original_amount;
    if (body.balance !== undefined) {
      const { paid } = totalsFor(0, debtPayments);
      const opening = roundCents(body.balance + paid);
      // Reads cap amounts at MAX_AMOUNT, so a larger opening balance would
      // not read back as the balance the user just entered.
      if (opening > MAX_AMOUNT) {
        return conflict(
          res,
          `Balance plus payments made can be at most ${MAX_AMOUNT}`
        );
      }
      data.opening_balance = opening;
    }
    if (body.apr !== undefined) data.apr = body.apr;
    if (body.min_payment !== undefined) data.min_payment = body.min_payment;
    if (body.due_day !== undefined) data.due_day = body.due_day;

    const next: LsdbRecord = { ...debt, ...data };
    if (body.status !== undefined) next.status = body.status;
    data.status = statusFor(next, debtPayments);

    await debts.update({ where: { _id: debt._id }, data });
    const updated = await findDebt(debts, debt._id);
    if (!updated) return notFound(res, 'Debt');

    res.status(200).json({
      success: true,
      data: toDebtResponse(updated, debtPayments),
      message: 'Debt updated successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to update debt');
  }
}
