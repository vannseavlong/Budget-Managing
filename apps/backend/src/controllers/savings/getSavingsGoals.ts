import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { savingsTables, sendError } from './store';
import {
  LsdbRecord,
  listSavingsGoalsQuerySchema,
  toSavingsGoalResponse,
} from './types';

/**
 * GET /api/v1/savings?status= — the user's savings pots with derived
 * balance and progress. Two reads in all (goals + every entry), grouped
 * here, since lsdb's `where` can't do `IN`.
 */
export async function getSavingsGoals(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { status } = listSavingsGoalsQuerySchema.parse(req.query);
    const tables = await savingsTables(user);
    const [goals, entries] = (await Promise.all([
      tables.goals.findMany({}),
      tables.entries.findMany({}),
    ])) as [LsdbRecord[], LsdbRecord[]];

    const byGoal = new Map<string, LsdbRecord[]>();
    for (const entry of entries) {
      const key = String(entry.goal_id);
      const list = byGoal.get(key);
      if (list) list.push(entry);
      else byGoal.set(key, [entry]);
    }

    const data = goals
      .map((goal) => toSavingsGoalResponse(goal, byGoal.get(goal._id) ?? []))
      .filter((goal) => !status || goal.status === status);

    res.status(200).json({
      success: true,
      data,
      message: 'Savings goals retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get savings goals');
  }
}
