import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { createTransactionRecord } from '../../services/transactions/createTransactionRecord';
import { logger } from '../../utils/logger';
import {
  toTransactionResponse,
  TransactionRecord,
} from '../transactions/mapper';
import { totalsFor } from './calc';
import {
  dayToTimestamp,
  ensureSavingsCategory,
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
  SheetUser,
  syncStatus,
} from './store';
import {
  LsdbRecord,
  createSavingsEntrySchema,
  toSavingsEntryResponse,
  toSavingsGoalResponse,
} from './types';

type Table = Awaited<ReturnType<typeof savingsTables>>['entries'];

/** Undo a half-written "count as spending" entry. Logs, never throws. */
async function rollBack(
  user: SheetUser,
  entries: Table,
  entryId: string,
  transactionId: string | undefined
): Promise<void> {
  try {
    if (transactionId) {
      const transactions = await getUserTable(
        user.email,
        user.spreadsheetId,
        'transactions'
      );
      await transactions.delete({ where: { _id: transactionId } });
    }
    await entries.delete({ where: { _id: entryId } });
  } catch (rollbackError) {
    logger.error(
      `Failed to roll back savings entry ${entryId}:`,
      rollbackError
    );
  }
}

/**
 * POST /api/v1/savings/:id/entries — a deposit or withdrawal.
 *
 * - Withdrawals can't take the balance below 0 (409).
 * - Archived pots take no new entries (409); un-archive first.
 * - `count_as_spending` (deposits only, default false) also creates an
 *   expense (`source = savings`, `source_id` = entry id) in the user's
 *   "Savings" category, created on first use. If that fails, the entry is
 *   removed again so the two never drift apart.
 * - Crossing the target flips the pot to `achieved` (and back).
 */
export async function createSavingsEntry(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = createSavingsEntrySchema.parse(req.body);
    const { goals, entries } = await savingsTables(user);

    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');
    if (goal.status === 'archived') {
      res.status(409).json({
        success: false,
        message: 'This savings goal is archived; un-archive it first',
      });
      return;
    }

    const goalEntries = await entriesOf(entries, goal._id);
    const { balance } = totalsFor(goalEntries);
    if (body.type === 'withdrawal' && body.amount > balance) {
      res.status(409).json({
        success: false,
        message: `Withdrawal exceeds the balance (${balance})`,
      });
      return;
    }

    let entry = (await entries.create({
      goal_id: goal._id,
      type: body.type,
      amount: body.amount,
      date: body.date,
      note: body.note ?? '',
      transaction_id: '',
    })) as LsdbRecord;

    let transaction: (Record<string, unknown> & { _id: string }) | null = null;
    if (body.count_as_spending) {
      try {
        const category = await ensureSavingsCategory(user);
        transaction = await createTransactionRecord(user, {
          name: `Savings: ${String(goal.name)}`,
          amount: body.amount,
          category_id: category._id,
          category_name: category.name,
          date: dayToTimestamp(body.date),
          notes: body.note,
          source: 'savings',
          source_id: entry._id,
        });
        await entries.update({
          where: { _id: entry._id },
          data: { transaction_id: transaction._id },
        });
        entry = { ...entry, transaction_id: transaction._id };
      } catch (error) {
        await rollBack(user, entries, entry._id, transaction?._id);
        throw error;
      }
    }

    const allEntries = [...goalEntries, entry];
    const updatedGoal = await syncStatus(goals, goal, allEntries);

    res.status(201).json({
      success: true,
      data: {
        entry: toSavingsEntryResponse(entry),
        goal: toSavingsGoalResponse(updatedGoal, allEntries),
        transaction: transaction
          ? toTransactionResponse(transaction as TransactionRecord, user.email)
          : null,
      },
      message: 'Savings entry created successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to create savings entry');
  }
}
