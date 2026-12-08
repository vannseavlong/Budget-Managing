import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { debtTables, findDebt, notFound, paymentsOf, sendError } from './store';
import { LsdbRecord } from './types';

/**
 * DELETE /api/v1/debts/:id — deletes the debt, its payments and their
 * linked "count as spending" expenses (all soft deletes). To keep the
 * history, archive instead (PUT status: 'archived').
 *
 * The debt expenses are read once and matched in memory (by back-link
 * `source_id`, so a hand-edited `transaction_id` can't point the delete
 * at an unrelated row); the payments go in one `delete` by `debt_id`. The
 * debt row goes last, so a retry after a part-way failure finds the debt
 * again and finishes the job.
 */
export async function deleteDebt(req: Request, res: Response): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { debts, payments } = await debtTables(user);
    const debt = await findDebt(debts, req.params.id);
    if (!debt) return notFound(res, 'Debt');

    const debtPayments = await paymentsOf(payments, debt._id);
    const paymentIds = new Set(debtPayments.map((p) => p._id));

    const transactions = await getUserTable(
      user.email,
      user.spreadsheetId,
      'transactions'
    );
    const linked = (
      (await transactions.findMany({
        where: { source: 'debt' },
      })) as LsdbRecord[]
    ).filter((t) => paymentIds.has(String(t.source_id)));
    for (const t of linked) {
      await transactions.delete({ where: { _id: t._id } });
    }

    if (debtPayments.length > 0) {
      await payments.delete({ where: { debt_id: debt._id } });
    }
    await debts.delete({ where: { _id: debt._id } });

    res.status(200).json({
      success: true,
      data: {
        deleted_payments: debtPayments.length,
        deleted_transactions: linked.length,
      },
      message: 'Debt deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete debt');
  }
}
