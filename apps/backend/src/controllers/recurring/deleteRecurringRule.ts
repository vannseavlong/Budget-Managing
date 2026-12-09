import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  findRule,
  notFound,
  rulesTable,
  sendError,
  withRulesLock,
} from './store';

/**
 * DELETE /api/v1/recurring/:id — soft-deletes the rule. Transactions it
 * already generated stay (they are ordinary expenses now). 409 while a run
 * or another edit of this sheet's rules is going (see rulesBusy).
 */
export async function deleteRecurringRule(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    await withRulesLock(res, user.spreadsheetId, async () => {
      const rules = await rulesTable(user);
      const rule = await findRule(rules, req.params.id);
      if (!rule) return notFound(res);

      await rules.delete({ where: { _id: rule._id } });
      res.status(200).json({
        success: true,
        data: { id: rule._id },
        message: 'Recurring rule deleted successfully',
      });
    });
  } catch (error) {
    sendError(res, error, 'Failed to delete recurring rule');
  }
}
