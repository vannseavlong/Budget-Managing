import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { rulesTable, sendError } from './store';
import { LsdbRecord, sortRules, toRuleResponse } from './types';

/** GET /api/v1/recurring — the user's rules, by name, with `next_date`. */
export async function getRecurringRules(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const rules = (await (await rulesTable(user)).findMany({})) as LsdbRecord[];
    res.status(200).json({
      success: true,
      data: sortRules(rules).map(toRuleResponse),
      message: 'Recurring rules retrieved successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to get recurring rules');
  }
}
