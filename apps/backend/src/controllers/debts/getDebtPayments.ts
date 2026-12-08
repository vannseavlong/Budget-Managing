import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { debtTables, findDebt, notFound, paymentsOf, sendError } from './store';
import { sortPayments, toDebtPaymentResponse } from './types';

/** GET /api/v1/debts/:id/payments — a debt's payments, newest first. */
export async function getDebtPayments(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { debts, payments } = await debtTables(user);
    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');

    const debtPayments = await paymentsOf(payments, debt._id);
    res.status(200).json({
      success: true,
      data: sortPayments(debtPayments).map(toDebtPaymentResponse),
      message: 'Debt payments retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get debt payments');
  }
}
