import { z } from 'zod';
import { withId, mapTimestamps } from '../../utils/response';
import { parseDay, PlanPeriod } from './planDates';

export const PLAN_PERIODS = ['day', 'week', 'month'] as const;

/** Longest range GET /plans accepts (a bit over a year of calendar). */
export const MAX_RANGE_DAYS = 400;

const daySchema = z
  .string()
  .refine((v) => parseDay(v) !== null, 'must be a valid YYYY-MM-DD date');

export const upsertPlanSchema = z.object({
  period: z.enum(PLAN_PERIODS),
  // Any day inside the period; the server normalises it.
  start_date: daySchema,
  amount: z.number().nonnegative('Amount must be non-negative').max(1e12),
  note: z.string().max(500).optional(),
});

export const listPlansQuerySchema = z.object({
  from: daySchema,
  to: daySchema,
});

export type UpsertPlanRequest = z.infer<typeof upsertPlanSchema>;

export interface PlanResponse {
  id: string;
  period: PlanPeriod;
  start_date: string;
  amount: number;
  note: string;
  created_at: string | undefined;
  updated_at: string | undefined;
}

type LsdbRecord = Record<string, unknown> & {
  _id: string;
  _created_at?: string;
  _updated_at?: string;
};

export function toPlanResponse(record: LsdbRecord): PlanResponse {
  const mapped = withId(record) as unknown as Omit<
    PlanResponse,
    'created_at' | 'updated_at'
  >;
  return {
    id: mapped.id,
    period: mapped.period,
    start_date: String(mapped.start_date),
    amount: Number(mapped.amount) || 0,
    note: mapped.note || '',
    ...mapTimestamps(record, 'snake'),
  };
}
