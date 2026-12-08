import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  MAX_DEBTS_PER_USER,
  conflict,
  debtTables,
  sameName,
  sendError,
} from './store';
import { LsdbRecord, createDebtSchema, toDebtResponse } from './types';

/**
 * POST /api/v1/debts — names are unique per user, ignoring case; at most
 * MAX_DEBTS_PER_USER debts (archived and paid-off ones count). `balance`
 * (what is owed today) defaults to `original_amount`; a 0 balance starts
 * the debt as paid off.
 */
export async function createDebt(req: Request, res: Response): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = createDebtSchema.parse(req.body);
    const { debts } = await debtTables(user);

    const existing = (await debts.findMany({})) as LsdbRecord[];
    if (existing.length >= MAX_DEBTS_PER_USER) {
      return conflict(res, `You can have at most ${MAX_DEBTS_PER_USER} debts`);
    }
    if (existing.some((d) => sameName(d.name, body.name))) {
      return conflict(res, 'A debt with this name already exists');
    }

    const openingBalance = body.balance ?? body.original_amount;
    const created = (await debts.create({
      name: body.name,
      kind: body.kind,
      original_amount: body.original_amount,
      opening_balance: openingBalance,
      // null, not '': an empty cell, not a 0.
      apr: body.apr ?? null,
      min_payment: body.min_payment ?? null,
      due_day: body.due_day ?? null,
      status: openingBalance > 0 ? 'active' : 'paid_off',
    })) as LsdbRecord;

    res.status(201).json({
      success: true,
      data: toDebtResponse(created, []),
      message: 'Debt created successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to create debt');
  }
}
