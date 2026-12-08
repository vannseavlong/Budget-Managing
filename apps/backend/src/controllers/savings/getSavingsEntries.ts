import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  entriesOf,
  findGoal,
  notFound,
  savingsTables,
  sendError,
} from './store';
import { sortEntries, toSavingsEntryResponse } from './types';

/** GET /api/v1/savings/:id/entries — a pot's entries, newest first. */
export async function getSavingsEntries(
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
      data: sortEntries(goalEntries).map(toSavingsEntryResponse),
      message: 'Savings entries retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get savings entries');
  }
}
