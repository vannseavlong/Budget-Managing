import { z } from 'zod';
import { mapTimestamps } from '../../utils/response';
import { parseDay } from '../plans/planDates';
import {
  MAX_AMOUNT,
  SavingsEntryType,
  SavingsStatus,
  monthlyPlan,
  progressPercent,
  resolveStatus,
  roundCents,
  totalsFor,
  utcToday,
} from './calc';

/** Positive, finite, at most MAX_AMOUNT, rounded to cents (≥ 0.01 after rounding). */
const money = z
  .number()
  .finite()
  .positive('Amount must be positive')
  .max(MAX_AMOUNT, `Amount must be at most ${MAX_AMOUNT}`)
  .transform(roundCents)
  .refine((v) => v >= 0.01, 'Amount must be at least 0.01');

const day = z
  .string()
  .refine((v) => parseDay(v) !== null, 'must be a valid YYYY-MM-DD date');

const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters');

const emoji = z.string().trim().max(16, 'Emoji must be at most 16 characters');
const note = z.string().trim().max(500, 'Note must be at most 500 characters');

export const createSavingsGoalSchema = z.object({
  name,
  emoji: emoji.optional(),
  target_amount: money,
  target_date: day.optional(),
});

export const updateSavingsGoalSchema = z
  .object({
    name: name.optional(),
    emoji: emoji.nullable().optional(),
    target_amount: money.optional(),
    // null clears the target date.
    target_date: day.nullable().optional(),
    // `achieved` is derived from the balance, never set directly.
    // `active` on an archived pot un-archives it.
    status: z.enum(['active', 'archived']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const createSavingsEntrySchema = z
  .object({
    type: z.enum(['deposit', 'withdrawal']),
    amount: money,
    date: day,
    note: note.optional(),
    // Also record the deposit as an expense (category "Savings").
    count_as_spending: z.boolean().default(false),
  })
  .refine((v) => !(v.count_as_spending && v.type === 'withdrawal'), {
    message: 'Only deposits can count as spending',
    path: ['count_as_spending'],
  });

export const updateSavingsEntrySchema = z
  .object({
    amount: money.optional(),
    date: day.optional(),
    // null or '' clears the note.
    note: note.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const listSavingsGoalsQuerySchema = z.object({
  status: z.enum(['active', 'achieved', 'archived']).optional(),
});

export type CreateSavingsGoalRequest = z.infer<typeof createSavingsGoalSchema>;
export type UpdateSavingsGoalRequest = z.infer<typeof updateSavingsGoalSchema>;
export type CreateSavingsEntryRequest = z.infer<
  typeof createSavingsEntrySchema
>;
export type UpdateSavingsEntryRequest = z.infer<
  typeof updateSavingsEntrySchema
>;

export type LsdbRecord = Record<string, unknown> & {
  _id: string;
  _created_at?: string;
  _updated_at?: string;
};

export interface SavingsGoalResponse {
  id: string;
  name: string;
  emoji: string | null;
  target_amount: number;
  target_date: string | null;
  status: SavingsStatus;
  balance: number;
  total_deposited: number;
  total_withdrawn: number;
  /** target − balance, never below 0. */
  remaining: number;
  /** balance / target × 100, one decimal, may exceed 100. */
  progress: number;
  /** Null without a target date, once achieved, or when archived. */
  months_left: number | null;
  monthly_needed: number | null;
  entry_count: number;
  created_at: string | undefined;
  updated_at: string | undefined;
}

export interface SavingsEntryResponse {
  id: string;
  goal_id: string;
  type: SavingsEntryType;
  amount: number;
  date: string;
  note: string | null;
  transaction_id: string | null;
  created_at: string | undefined;
  updated_at: string | undefined;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : String(value);

/** The status a goal should have, given its entries (see calc.resolveStatus). */
export function statusFor(goal: LsdbRecord, entries: LsdbRecord[]) {
  return resolveStatus(
    goal.status,
    totalsFor(entries).balance,
    Number(goal.target_amount) || 0
  );
}

/** `entries` must be this goal's (non-deleted) entries. */
export function toSavingsGoalResponse(
  goal: LsdbRecord,
  entries: LsdbRecord[],
  now: Date = new Date()
): SavingsGoalResponse {
  const target = roundCents(Number(goal.target_amount) || 0);
  const totals = totalsFor(entries);
  const status = resolveStatus(goal.status, totals.balance, target);
  const remaining = roundCents(Math.max(target - totals.balance, 0));
  const targetDate = text(goal.target_date);
  return {
    id: goal._id,
    name: String(goal.name ?? ''),
    emoji: text(goal.emoji),
    target_amount: target,
    target_date: targetDate,
    status,
    ...totals,
    remaining,
    progress: progressPercent(totals.balance, target),
    ...monthlyPlan(
      targetDate ? parseDay(targetDate) : null,
      remaining,
      status,
      utcToday(now)
    ),
    ...mapTimestamps(goal, 'snake'),
  };
}

export function toSavingsEntryResponse(
  entry: LsdbRecord
): SavingsEntryResponse {
  return {
    id: entry._id,
    goal_id: String(entry.goal_id),
    type: entry.type as SavingsEntryType,
    amount: roundCents(Number(entry.amount) || 0),
    date: String(entry.date ?? ''),
    note: text(entry.note),
    transaction_id: text(entry.transaction_id),
    ...mapTimestamps(entry, 'snake'),
  };
}

/** Newest first: by date, then by creation time. */
export function sortEntries(entries: LsdbRecord[]): LsdbRecord[] {
  return [...entries].sort(
    (a, b) =>
      String(b.date).localeCompare(String(a.date)) ||
      String(b._created_at ?? '').localeCompare(String(a._created_at ?? ''))
  );
}
