import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { createTransactionRecord } from '../../services/transactions/createTransactionRecord';
import { dayToTimestamp } from '../../utils/money';
import { logger } from '../../utils/logger';
import { safeError } from '../../utils/safeError';
import {
  toTransactionResponse,
  TransactionRecord,
} from '../transactions/mapper';
import { totalsFor } from './calc';
import {
  MAX_PAYMENTS_PER_DEBT,
  SheetUser,
  conflict,
  debtTables,
  deleteExpensesOfPayment,
  ensureDebtCategory,
  findDebt,
  notFound,
  paymentsOf,
  sendError,
  syncStatus,
} from './store';
import {
  LsdbRecord,
  createDebtPaymentSchema,
  toDebtPaymentResponse,
  toDebtResponse,
} from './types';

type Table = Awaited<ReturnType<typeof debtTables>>['payments'];

/**
 * Undo a half-written "count as spending" payment: its expense (looked up
 * by back-link, so one appended by a create that then threw is caught
 * too), then the payment. Logs, never throws.
 */
async function rollBack(
  user: SheetUser,
  payments: Table,
  paymentId: string
): Promise<void> {
  try {
    await deleteExpensesOfPayment(user, paymentId);
  } catch (error) {
    logger.error(
      `Failed to roll back expense of debt payment ${paymentId}`,
      safeError(error)
    );
  }
  try {
    await payments.delete({ where: { _id: paymentId } });
  } catch (error) {
    logger.error(
      `Failed to roll back debt payment ${paymentId}`,
      safeError(error)
    );
  }
}

/**
 * POST /api/v1/debts/:id/payments — record a payment.
 *
 * - A payment can't exceed the balance (409), so a paid-off debt takes none.
 * - Archived debts take no new payments (409); un-archive first.
 * - `count_as_spending` (default true) also creates an expense
 *   (`source = debt`, `source_id` = payment id) in the user's "Debt
 *   payments" category, created on first use. If that fails, the payment
 *   is removed again so the two never drift apart.
 * - Reaching 0 flips the debt to `paid_off`.
 */
export async function createDebtPayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = createDebtPaymentSchema.parse(req.body);
    const { debts, payments } = await debtTables(user);

    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');
    if (debt.status === 'archived') {
      return conflict(res, 'This debt is archived; un-archive it first');
    }

    const debtPayments = await paymentsOf(payments, debt._id);
    if (debtPayments.length >= MAX_PAYMENTS_PER_DEBT) {
      return conflict(
        res,
        `A debt can have at most ${MAX_PAYMENTS_PER_DEBT} payments`
      );
    }
    const { balance } = totalsFor(debt.opening_balance, debtPayments);
    if (body.amount > balance) {
      return conflict(
        res,
        `Payment exceeds the balance (${Math.max(balance, 0)})`
      );
    }

    let payment = (await payments.create({
      debt_id: debt._id,
      amount: body.amount,
      date: body.date,
      note: body.note ?? '',
      transaction_id: '',
    })) as LsdbRecord;

    let transaction: (Record<string, unknown> & { _id: string }) | null = null;
    if (body.count_as_spending) {
      try {
        const category = await ensureDebtCategory(user);
        transaction = await createTransactionRecord(user, {
          name: `Debt: ${String(debt.name).slice(0, 100)}`,
          amount: body.amount,
          category_id: category._id,
          category_name: category.name,
          date: dayToTimestamp(body.date),
          notes: body.note,
          source: 'debt',
          source_id: payment._id,
        });
        await payments.update({
          where: { _id: payment._id },
          data: { transaction_id: transaction._id },
        });
        payment = { ...payment, transaction_id: transaction._id };
      } catch (error) {
        await rollBack(user, payments, payment._id);
        throw error;
      }
    }

    const allPayments = [...debtPayments, payment];
    const updatedDebt = await syncStatus(debts, debt, allPayments);

    res.status(201).json({
      success: true,
      data: {
        payment: toDebtPaymentResponse(payment),
        debt: toDebtResponse(updatedDebt, allPayments),
        transaction: transaction
          ? toTransactionResponse(transaction as TransactionRecord, user.email)
          : null,
      },
      message: 'Debt payment created successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to create debt payment');
  }
}
