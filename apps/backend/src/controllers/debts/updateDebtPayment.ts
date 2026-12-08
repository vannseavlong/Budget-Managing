import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { dayToTimestamp } from '../../utils/money';
import { totalsFor } from './calc';
import {
  conflict,
  debtTables,
  findDebt,
  linkedTransaction,
  notFound,
  paymentsOf,
  sendError,
  syncStatus,
} from './store';
import {
  LsdbRecord,
  toDebtPaymentResponse,
  toDebtResponse,
  updateDebtPaymentSchema,
} from './types';

/**
 * PUT /api/v1/debts/:id/payments/:paymentId — edit amount, date or note.
 * A linked expense gets the same amount/date/note. 409 if the edit would
 * pay more than is owed (balance below 0).
 */
export async function updateDebtPayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = updateDebtPaymentSchema.parse(req.body);
    const { debts, payments } = await debtTables(user);

    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');
    const debtPayments = await paymentsOf(payments, debt._id);
    const payment = debtPayments.find((p) => p._id === req.params.paymentId);
    if (!payment) return notFound(res, 'Payment');

    const data: Record<string, unknown> = {};
    if (body.amount !== undefined) data.amount = body.amount;
    if (body.date !== undefined) data.date = body.date;
    if (body.note !== undefined) data.note = body.note || '';

    const updatedPayment: LsdbRecord = { ...payment, ...data };
    const allPayments = debtPayments.map((p) =>
      p._id === payment._id ? updatedPayment : p
    );
    if (
      body.amount !== undefined &&
      totalsFor(debt.opening_balance, allPayments).balance < 0
    ) {
      return conflict(res, 'This change would pay more than the debt balance');
    }

    // Expense first: if it fails, nothing has changed and the PUT can be
    // retried; the reverse would leave the payment and its expense apart,
    // and the expense can't be fixed from Tracker (409).
    const linked = await linkedTransaction(user, payment);
    if (linked) {
      const txData: Record<string, unknown> = {};
      if (body.amount !== undefined) txData.amount = body.amount;
      if (body.date !== undefined) txData.date = dayToTimestamp(body.date);
      if (body.note !== undefined) txData.notes = body.note || '';
      await linked.table.update({
        where: { _id: linked.row._id },
        data: txData,
      });
    }
    await payments.update({ where: { _id: payment._id }, data });

    const updatedDebt = await syncStatus(debts, debt, allPayments);

    res.status(200).json({
      success: true,
      data: {
        payment: toDebtPaymentResponse(updatedPayment),
        debt: toDebtResponse(updatedDebt, allPayments),
      },
      message: 'Debt payment updated successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to update debt payment');
  }
}
