import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import {
  daysBetweenInclusive,
  overlapsRange,
  parseDay,
  PlanPeriod,
} from './planDates';
import { listPlansQuerySchema, MAX_RANGE_DAYS, toPlanResponse } from './types';

/**
 * GET /api/v1/plans?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Returns every plan whose period overlaps the range, including a week or
 * month that starts before `from`. lsdb `where` is exact-match only, so
 * the overlap filter runs here after findMany().
 */
export async function getPlans(req: Request, res: Response): Promise<void> {
  try {
    const parsed = listPlansQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'from and to must be valid YYYY-MM-DD dates',
        errors: parsed.error.issues,
      });
      return;
    }

    const from = parseDay(parsed.data.from)!;
    const to = parseDay(parsed.data.to)!;
    if (to < from) {
      res
        .status(400)
        .json({ success: false, message: 'to must not be before from' });
      return;
    }
    if (daysBetweenInclusive(from, to) > MAX_RANGE_DAYS) {
      res.status(400).json({
        success: false,
        message: `Range must be at most ${MAX_RANGE_DAYS} days`,
      });
      return;
    }

    const { email, spreadsheetId } = (req as AuthenticatedRequest).user!;
    const plansTable = await getUserTable(
      email,
      spreadsheetId,
      'spending_plans'
    );
    const records = await plansTable.findMany({});

    // Keep one plan per (period, start_date), the most recently updated,
    // in case a save race left a duplicate (see upsertPlan.ts).
    const latest = new Map<string, any>();
    for (const r of records as any[]) {
      const start = parseDay(String(r.start_date));
      if (!start || !overlapsRange(r.period as PlanPeriod, start, from, to)) {
        continue;
      }
      const key = `${r.period}|${r.start_date}`;
      const seen = latest.get(key);
      if (
        !seen ||
        String(r._updated_at ?? '') > String(seen._updated_at ?? '')
      ) {
        latest.set(key, r);
      }
    }

    const order: Record<PlanPeriod, number> = { month: 0, week: 1, day: 2 };
    const plans = [...latest.values()]
      .map((r) => toPlanResponse(r))
      .sort(
        (a, b) =>
          a.start_date.localeCompare(b.start_date) ||
          order[a.period] - order[b.period]
      );

    res.status(200).json({ success: true, data: plans });
  } catch (error) {
    logger.error('Error getting spending plans:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to get spending plans' });
  }
}
