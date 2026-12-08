import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { totalsFor } from './calc';
import {
  deleteLinkedTransaction,
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
  syncStatus,
} from './store';
import { toSavingsGoalResponse } from './types';

/**
 * DELETE /api/v1/savings/:id/entries/:entryId — deletes the entry and its
 * linked expense, if any. 409 if removing a deposit would leave the
 * balance below 0 (delete the later withdrawal first).
 */
export async function deleteSavingsEntry(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { goals, entries } = await savingsTables(user);

    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');
    const goalEntries = await entriesOf(entries, goal._id);
    const entry = goalEntries.find((e) => e._id === req.params.entryId);
    if (!entry) return notFound(res, 'Entry');

    const remaining = goalEntries.filter((e) => e._id !== entry._id);
    if (totalsFor(remaining).balance < 0) {
      res.status(409).json({
        success: false,
        message: 'Deleting this entry would make the savings balance negative',
      });
      return;
    }

    const deletedTransaction = await deleteLinkedTransaction(user, entry);
    await entries.delete({ where: { _id: entry._id } });
    const updatedGoal = await syncStatus(goals, goal, remaining);

    res.status(200).json({
      success: true,
      data: {
        goal: toSavingsGoalResponse(updatedGoal, remaining),
        deleted_transaction: deletedTransaction,
      },
      message: 'Savings entry deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete savings entry');
  }
}
