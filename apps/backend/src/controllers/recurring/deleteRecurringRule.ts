import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  RUN_IN_PROGRESS_MESSAGE,
  conflict,
  findRule,
  notFound,
  rulesTable,
  runsInProgress,
  sendError,
} from './store';

/**
 * DELETE /api/v1/recurring/:id — soft-deletes the rule. Transactions it
 * already generated stay (they are ordinary expenses now).
 */
export async function deleteRecurringRule(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    if (runsInProgress.isRunning(user.spreadsheetId)) {
      return conflict(res, RUN_IN_PROGRESS_MESSAGE);
    }
    const rules = await rulesTable(user);
    const rule = await findRule(rules, req.params.id);
    if (!rule) return notFound(res);

    await rules.delete({ where: { _id: rule._id } });
    res.status(200).json({
      success: true,
      data: { id: rule._id },
      message: 'Recurring rule deleted successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete recurring rule');
  }
}
