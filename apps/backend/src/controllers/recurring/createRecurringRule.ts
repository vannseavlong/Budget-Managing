import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import {
  conflict,
  findCategory,
  invalidCategory,
  rulesTable,
  sendError,
} from './store';
import {
  LsdbRecord,
  MAX_RULES_PER_USER,
  createRuleSchema,
  toRuleResponse,
} from './types';

/**
 * POST /api/v1/recurring — `category_id` must be one of the user's
 * categories; `category_name` is copied from it (a client name is ignored).
 * At most MAX_RULES_PER_USER rules (paused and ended ones count).
 */
export async function createRecurringRule(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = createRuleSchema.parse(req.body);
    const rules = await rulesTable(user);

    const existing = await rules.findMany({});
    if (existing.length >= MAX_RULES_PER_USER) {
      return conflict(
        res,
        `You can have at most ${MAX_RULES_PER_USER} recurring rules`
      );
    }

    const category = await findCategory(user, body.category_id);
    if (!category) return invalidCategory(res);

    const created = (await rules.create({
      name: body.name,
      amount: body.amount,
      category_id: category._id,
      category_name: category.name,
      frequency: body.frequency,
      start_date: body.start_date,
      // null, not '': an empty cell.
      end_date: body.end_date ?? null,
      active: body.active,
      last_generated_date: null,
      notes: body.notes || null,
    })) as LsdbRecord;

    res.status(201).json({
      success: true,
      data: toRuleResponse(created),
      message: 'Recurring rule created successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to create recurring rule');
  }
}
