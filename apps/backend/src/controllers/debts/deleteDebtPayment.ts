import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  debtTables,
  deleteExpensesOfPayment,
  findDebt,
  notFound,
  paymentsOf,
  sendError,
  syncStatus,
} from './store';
import { toDebtResponse } from './types';

/**
 * DELETE /api/v1/debts/:id/payments/:paymentId — deletes the payment and
 * its linked expense, if any. The balance goes back up, so a paid-off
 * debt becomes active again.
 */
export async function deleteDebtPayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { debts, payments } = await debtTables(user);

    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');
    const debtPayments = await paymentsOf(payments, debt._id);
    const payment = debtPayments.find((p) => p._id === req.params.paymentId);
    if (!payment) return notFound(res, 'Payment');

    const deletedTransaction =
      (await deleteExpensesOfPayment(user, payment._id)) > 0;
    await payments.delete({ where: { _id: payment._id } });
    const remaining = debtPayments.filter((p) => p._id !== payment._id);
    const updatedDebt = await syncStatus(debts, debt, remaining);

    res.status(200).json({
      success: true,
      data: {
        debt: toDebtResponse(updatedDebt, remaining),
        deleted_transaction: deletedTransaction,
      },
      message: 'Debt payment deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete debt payment');
  }
}
