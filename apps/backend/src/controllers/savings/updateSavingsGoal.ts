import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  entriesOf,
  findGoal,
  notFound,
  sameName,
  savingsTables,
  sendError,
} from './store';
import {
  LsdbRecord,
  statusFor,
  toSavingsGoalResponse,
  updateSavingsGoalSchema,
} from './types';

/**
 * PUT /api/v1/savings/:id — partial update. `status: 'archived'` archives;
 * `status: 'active'` un-archives, after which the pot is `achieved` again
 * if its balance covers the target. A new target re-derives the status.
 */
export async function updateSavingsGoal(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = updateSavingsGoalSchema.parse(req.body);
    const { goals, entries } = await savingsTables(user);

    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');

    if (body.name !== undefined && !sameName(goal.name, body.name)) {
      const all = (await goals.findMany({})) as LsdbRecord[];
      if (all.some((g) => g._id !== goal._id && sameName(g.name, body.name!))) {
        res.status(409).json({
          success: false,
          message: 'A savings goal with this name already exists',
        });
        return;
      }
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.emoji !== undefined) data.emoji = body.emoji || null;
    if (body.target_amount !== undefined)
      data.target_amount = body.target_amount;
    if (body.target_date !== undefined) data.target_date = body.target_date;

    const goalEntries = await entriesOf(entries, goal._id);
    const next: LsdbRecord = { ...goal, ...data };
    if (body.status === 'archived') next.status = 'archived';
    else if (body.status === 'active') next.status = 'active';
    data.status = statusFor(next, goalEntries);

    await goals.update({ where: { _id: goal._id }, data });
    const updated = await findGoal(goals, goal._id);
    if (!updated) return notFound(res, 'Savings goal');

    res.status(200).json({
      success: true,
      data: toSavingsGoalResponse(updated, goalEntries),
      message: 'Savings goal updated successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to update savings goal');
  }
}
