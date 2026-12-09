import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { formatDay } from '../plans/planDates';
import { utcToday } from '../../utils/money';
import {
  findCategory,
  findRule,
  invalidCategory,
  notFound,
  rulesTable,
  sendError,
  withRulesLock,
} from './store';
import {
  isActive,
  scheduleOf,
  toRuleResponse,
  updateRuleSchema,
} from './types';

const DAY_MS = 86_400_000;

/**
 * PUT /api/v1/recurring/:id — partial update. Changes apply to occurrences
 * not generated yet; transactions already created keep their name, amount
 * and category. The schedule always continues after `last_generated_date`,
 * so changing `frequency` or `start_date` never backfills before it.
 *
 * - `end_date` and `notes` take null to clear; the merged rule must still
 *   have `end_date` ≥ `start_date`.
 * - `active: false` pauses. Resuming (`active: true` on a paused rule) skips
 *   every occurrence not generated yet before today: `last_generated_date`
 *   moves to yesterday (UTC) if it was earlier, so today's is still made.
 *   (Usually that is just the paused period, since the app runs on open.)
 * - 409 while a run or another edit of this sheet's rules is going
 *   (see rulesBusy).
 */
export async function updateRecurringRule(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = updateRuleSchema.parse(req.body);
    await withRulesLock(res, user.spreadsheetId, async () => {
      const rules = await rulesTable(user);

      const rule = await findRule(rules, req.params.id);
      if (!rule) return notFound(res);

      const data: Record<string, unknown> = {};
      if (body.category_id !== undefined) {
        const category = await findCategory(user, body.category_id);
        if (!category) return invalidCategory(res);
        data.category_id = category._id;
        data.category_name = category.name;
      }
      if (body.name !== undefined) data.name = body.name;
      if (body.amount !== undefined) data.amount = body.amount;
      if (body.frequency !== undefined) data.frequency = body.frequency;
      if (body.start_date !== undefined) data.start_date = body.start_date;
      if (body.end_date !== undefined) data.end_date = body.end_date;
      if (body.notes !== undefined) data.notes = body.notes || null;

      const schedule = { ...scheduleOf(rule), ...data } as ReturnType<
        typeof scheduleOf
      >;
      if (schedule.end_date && schedule.end_date < schedule.start_date) {
        res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: [
            {
              path: ['end_date'],
              message: 'End date must be on or after the start date',
            },
          ],
        });
        return;
      }

      if (body.active !== undefined) {
        data.active = body.active;
        if (body.active && !isActive(rule)) {
          const yesterday = formatDay(new Date(utcToday().getTime() - DAY_MS));
          const last = schedule.last_generated_date;
          if (!last || last < yesterday) data.last_generated_date = yesterday;
        }
      }

      await rules.update({ where: { _id: rule._id }, data });
      const updated = await findRule(rules, rule._id);
      if (!updated) return notFound(res);

      res.status(200).json({
        success: true,
        data: toRuleResponse(updated),
        message: 'Recurring rule updated successfully',
      });
    });
  } catch (error) {
    sendError(res, error, 'Failed to update recurring rule');
  }
}
