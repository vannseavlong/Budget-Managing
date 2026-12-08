import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { findRule, notFound, rulesTable, sendError } from './store';
import { toRuleResponse } from './types';

/** GET /api/v1/recurring/:id */
export async function getRecurringRule(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const rule = await findRule(await rulesTable(user), req.params.id);
    if (!rule) return notFound(res);
    res.status(200).json({
      success: true,
      data: toRuleResponse(rule),
      message: 'Recurring rule retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get recurring rule');
  }
}
