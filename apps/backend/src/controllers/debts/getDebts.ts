import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { debtTables, sendError } from './store';
import { LsdbRecord, listDebtsQuerySchema, toDebtResponse } from './types';

/**
 * GET /api/v1/debts?status= — the user's debts with derived balance,
 * progress and payoff. Two reads in all (debts + every payment), grouped
 * here, since lsdb's `where` can't do `IN`.
 */
export async function getDebts(req: Request, res: Response): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { status } = listDebtsQuerySchema.parse(req.query);
    const tables = await debtTables(user);
    const [debts, payments] = (await Promise.all([
      tables.debts.findMany({}),
      tables.payments.findMany({}),
    ])) as [LsdbRecord[], LsdbRecord[]];

    const byDebt = new Map<string, LsdbRecord[]>();
    for (const payment of payments) {
      const key = String(payment.debt_id);
      const list = byDebt.get(key);
      if (list) list.push(payment);
      else byDebt.set(key, [payment]);
    }

    const now = new Date();
    const data = debts
      .map((debt) => toDebtResponse(debt, byDebt.get(debt._id) ?? [], now))
      .filter((debt) => !status || debt.status === status);

    res.status(200).json({
      success: true,
      data,
      message: 'Debts retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get debts');
  }
}
