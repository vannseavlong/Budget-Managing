import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
} from './store';
import {
  sortEntries,
  toSavingsEntryResponse,
  toSavingsGoalResponse,
} from './types';

/** GET /api/v1/savings/:id — one pot plus its entries, newest first. */
export async function getSavingsGoal(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { goals, entries } = await savingsTables(user);
    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');

    const goalEntries = await entriesOf(entries, goal._id);
    res.status(200).json({
      success: true,
      data: {
        ...toSavingsGoalResponse(goal, goalEntries),
        entries: sortEntries(goalEntries).map(toSavingsEntryResponse),
      },
      message: 'Savings goal retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get savings goal');
  }
}
