import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  deleteLinkedTransaction,
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
} from './store';

/**
 * DELETE /api/v1/savings/:id — deletes the pot, its entries and their
 * linked "count as spending" transactions (all soft deletes). The goal
 * row goes last, so a retry after a part-way failure finishes the job.
 * To keep the history, archive instead (PUT status: 'archived').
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
    let deletedTransactions = 0;
    for (const entry of goalEntries) {
      if (await deleteLinkedTransaction(user, entry)) deletedTransactions++;
      await entries.delete({ where: { _id: entry._id } });
    }
    await goals.delete({ where: { _id: goal._id } });

    res.status(200).json({
      success: true,
      data: {
        deleted_entries: goalEntries.length,
        deleted_transactions: deletedTransactions,
      },
      message: 'Savings goal deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete savings goal');
  }
}
