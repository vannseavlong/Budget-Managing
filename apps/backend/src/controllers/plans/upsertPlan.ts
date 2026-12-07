import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import { formatDay, normalizeStartDate, parseDay } from './planDates';
import { toPlanResponse, upsertPlanSchema } from './types';

/**
 * POST /api/v1/plans — create or update the plan for one period.
 *
 * `start_date` may be any day inside the period; it is normalised to the
 * day itself, the Monday of its week, or the 1st of its month. A plan for
 * the same (period, start_date) is updated in place (200), otherwise one
 * is created (201).
 */
export async function upsertPlan(req: Request, res: Response): Promise<void> {
  try {
    const validated = upsertPlanSchema.parse(req.body);
    const start = formatDay(
      normalizeStartDate(validated.period, parseDay(validated.start_date)!)
    );

    const { email, spreadsheetId } = (req as AuthenticatedRequest).user!;
    const plansTable = await getUserTable(
      email,
      spreadsheetId,
      'spending_plans'
    );

    const data = {
      period: validated.period,
      start_date: start,
      amount: validated.amount,
      note: validated.note ?? '',
    };

    const existing = await plansTable.findOne({
      where: { period: validated.period, start_date: start },
    });

    if (existing) {
      await plansTable.update({ where: { _id: existing._id }, data });
      const updated = await plansTable.findOne({
        where: { _id: existing._id },
      });
      res.status(200).json({
        success: true,
        data: toPlanResponse(updated as any),
        message: 'Plan updated',
      });
      return;
    }

    const created = await plansTable.create(data);
    res.status(201).json({
      success: true,
      data: toPlanResponse(created as any),
      message: 'Plan created',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.issues,
      });
      return;
    }
    logger.error('Error saving spending plan:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to save spending plan' });
  }
}
