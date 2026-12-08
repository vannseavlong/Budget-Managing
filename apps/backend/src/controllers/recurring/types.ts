import { z } from 'zod';
import { mapTimestamps } from '../../utils/response';
import {
  MAX_AMOUNT,
  day,
  money,
  roundCents,
  utcToday,
} from '../../utils/money';
import { parseDay } from '../plans/planDates';
import { FREQUENCIES, Frequency, nextOccurrence } from './schedule';

/** Sanity cap (one sheet tab; every run reads every rule). */
export const MAX_RULES_PER_USER = 200;
/** Per run: occurrences looked at per rule, and in total (the rest waits for the next run). */
export const MAX_OCCURRENCES_PER_RULE = 366;
export const MAX_OCCURRENCES_PER_RUN = 500;
/** How far from today (UTC) a new or changed `start_date` may lie, in days. */
export const START_DATE_WINDOW_DAYS = 366;

const DAY_MS = 86_400_000;

const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters');
const categoryId = z
  .string()
  .trim()
  .min(1, 'Category ID is required')
  .max(100, 'Category ID is too long');
const frequency = z.enum(FREQUENCIES as [Frequency, ...Frequency[]]);
const notes = z
  .string()
  .trim()
  .max(500, 'Notes must be at most 500 characters');

/**
 * `start_date` within START_DATE_WINDOW_DAYS of today: bounds how many past
 * occurrences one new rule can backfill (a weekly rule ≤ 53).
 */
const startDate = day.refine((value) => {
  const parsed = parseDay(value);
  // Zod runs this refine even after `day` failed.
  if (!parsed) return true;
  const at = parsed.getTime();
  const today = utcToday().getTime();
  const window = START_DATE_WINDOW_DAYS * DAY_MS;
  return at >= today - window && at <= today + window;
}, `Start date must be within ${START_DATE_WINDOW_DAYS} days of today`);

export const createRuleSchema = z
  .object({
    name,
    amount: money,
    category_id: categoryId,
    frequency,
    start_date: startDate,
    end_date: day.optional(),
    active: z.boolean().default(true),
    notes: notes.optional(),
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, {
    message: 'End date must be on or after the start date',
    path: ['end_date'],
  });

export const updateRuleSchema = z
  .object({
    name: name.optional(),
    amount: money.optional(),
    category_id: categoryId.optional(),
    frequency: frequency.optional(),
    start_date: startDate.optional(),
    // null clears.
    end_date: day.nullable().optional(),
    active: z.boolean().optional(),
    notes: notes.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export type CreateRuleRequest = z.infer<typeof createRuleSchema>;
export type UpdateRuleRequest = z.infer<typeof updateRuleSchema>;

export type LsdbRecord = Record<string, unknown> & {
  _id: string;
  _created_at?: string;
  _updated_at?: string;
};

export interface RecurringRuleResponse {
  id: string;
  name: string;
  amount: number;
  category_id: string;
  category_name: string;
  frequency: Frequency;
  start_date: string;
  end_date: string | null;
  active: boolean;
  last_generated_date: string | null;
  notes: string | null;
  /** Next occurrence to generate; null when paused or past end_date. */
  next_date: string | null;
  created_at: string | undefined;
  updated_at: string | undefined;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : String(value);

/** Empty or TRUE reads as active (the column defaults to true). */
export const isActive = (rule: LsdbRecord): boolean => rule.active !== false;

/** The stored amount, or null when it isn't a usable one (hand-edited cell). */
export function ruleAmount(rule: LsdbRecord): number | null {
  const n = roundCents(Number(rule.amount));
  return Number.isFinite(n) && n >= 0.01 && n <= MAX_AMOUNT ? n : null;
}

export function scheduleOf(rule: LsdbRecord) {
  return {
    frequency: String(rule.frequency ?? '') as Frequency,
    start_date: String(rule.start_date ?? ''),
    end_date: text(rule.end_date),
    last_generated_date: text(rule.last_generated_date),
  };
}

export function toRuleResponse(rule: LsdbRecord): RecurringRuleResponse {
  const schedule = scheduleOf(rule);
  const active = isActive(rule);
  return {
    id: rule._id,
    name: String(rule.name ?? ''),
    amount: ruleAmount(rule) ?? 0,
    category_id: String(rule.category_id ?? ''),
    category_name: String(rule.category_name ?? ''),
    frequency: schedule.frequency,
    start_date: schedule.start_date,
    end_date: schedule.end_date,
    active,
    last_generated_date: schedule.last_generated_date,
    notes: text(rule.notes),
    next_date: active ? nextOccurrence(schedule) : null,
    ...mapTimestamps(rule, 'snake'),
  };
}

/** By name (any case), then creation time. */
export function sortRules(rules: LsdbRecord[]): LsdbRecord[] {
  return [...rules].sort(
    (a, b) =>
      String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
        sensitivity: 'base',
      }) ||
      String(a._created_at ?? '').localeCompare(String(b._created_at ?? ''))
  );
}
