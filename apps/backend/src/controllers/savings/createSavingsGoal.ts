import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  MAX_GOALS_PER_USER,
  sameName,
  savingsTables,
  sendError,
} from './store';
import {
  LsdbRecord,
  createSavingsGoalSchema,
  toSavingsGoalResponse,
} from './types';

/**
 * POST /api/v1/savings — names are unique per user, ignoring case; at most
 * MAX_GOALS_PER_USER live goals (archived ones count).
 */
export async function createSavingsGoal(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = createSavingsGoalSchema.parse(req.body);
    const { goals } = await savingsTables(user);

    const existing = (await goals.findMany({})) as LsdbRecord[];
    if (existing.length >= MAX_GOALS_PER_USER) {
      res.status(409).json({
        success: false,
        message: `You can have at most ${MAX_GOALS_PER_USER} savings goals`,
      });
      return;
    }
    if (existing.some((g) => sameName(g.name, body.name))) {
      res.status(409).json({
        success: false,
        message: 'A savings goal with this name already exists',
      });
      return;
    }

    const created = (await goals.create({
      name: body.name,
      emoji: body.emoji || '',
      target_amount: body.target_amount,
      // null, not '': '' would fail the column's YYYY-MM-DD pattern.
      target_date: body.target_date ?? null,
      status: 'active',
    })) as LsdbRecord;

    res.status(201).json({
      success: true,
      data: toSavingsGoalResponse(created, []),
      message: 'Savings goal created successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to create savings goal');
  }
}
