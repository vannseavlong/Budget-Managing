import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import {
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
} from './store';
import { LsdbRecord } from './types';

/**
 * DELETE /api/v1/savings/:id — deletes the pot, its entries and their
 * linked "count as spending" expenses (all soft deletes). To keep the
 * history, archive instead (PUT status: 'archived').
 *
 * Cost: the savings expenses are read once and matched in memory (by
 * back-link `source_id`, so a hand-edited `transaction_id` can't point
 * the delete at an unrelated row); the entries go in one `delete` by
 * `goal_id`. The goal row goes last, so a retry after a part-way failure
 * finds the goal again and finishes the job.
 */
export async function deleteSavingsGoal(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { goals, entries } = await savingsTables(user);
    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');

    const goalEntries = await entriesOf(entries, goal._id);
    const entryIds = new Set(goalEntries.map((e) => e._id));

    const transactions = await getUserTable(
      user.email,
      user.spreadsheetId,
      'transactions'
    );
    const linked = (
      (await transactions.findMany({
        where: { source: 'savings' },
      })) as LsdbRecord[]
    ).filter((t) => entryIds.has(String(t.source_id)));
    for (const t of linked) {
      await transactions.delete({ where: { _id: t._id } });
    }

    if (goalEntries.length > 0) {
      await entries.delete({ where: { goal_id: goal._id } });
    }
    await goals.delete({ where: { _id: goal._id } });

    res.status(200).json({
      success: true,
      data: {
        deleted_entries: goalEntries.length,
        deleted_transactions: linked.length,
      },
      message: 'Savings goal deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete savings goal');
  }
}
