import { formatDay, parseDay } from '../plans/planDates';

/**
 * Occurrence dates of a recurring rule. Pure calendar math on UTC days
 * (`YYYY-MM-DD`), so the server's timezone never moves a day.
 *
 * Every occurrence is computed from `start_date` and its index, never from
 * the previous occurrence, so month-end rules don't drift:
 * - weekly: start + 7n days;
 * - monthly: the start's day of month, or the month's last day when it is
 *   shorter (Jan 31 → Feb 28/29 → Mar 31);
 * - yearly: the same month and day, Feb 29 → Feb 28 in non-leap years.
 */
export type Frequency = 'weekly' | 'monthly' | 'yearly';
export const FREQUENCIES: readonly Frequency[] = [
  'weekly',
  'monthly',
  'yearly',
];

export interface ScheduleRule {
  frequency: Frequency;
  start_date: string;
  end_date: string | null;
  last_generated_date: string | null;
}

const DAY_MS = 86_400_000;

const daysInMonth = (year: number, month0: number) =>
  new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

/** A day in `year`/`month0`, clamped to the month's length. */
function clampedDay(year: number, month0: number, day: number): Date {
  return new Date(
    Date.UTC(year, month0, Math.min(day, daysInMonth(year, month0)))
  );
}

/** The n-th occurrence (n ≥ 0; n = 0 is `start`). */
export function occurrence(start: Date, frequency: Frequency, n: number): Date {
  switch (frequency) {
    case 'weekly':
      return new Date(start.getTime() + 7 * n * DAY_MS);
    case 'monthly': {
      const months = start.getUTCMonth() + n;
      return clampedDay(
        start.getUTCFullYear() + Math.floor(months / 12),
        months % 12,
        start.getUTCDate()
      );
    }
    case 'yearly':
      return clampedDay(
        start.getUTCFullYear() + n,
        start.getUTCMonth(),
        start.getUTCDate()
      );
  }
}

/** Index of the first occurrence strictly after `after` (0 when null or before start). */
export function firstIndexAfter(
  start: Date,
  frequency: Frequency,
  after: Date | null
): number {
  if (!after || after < start) return 0;
  let n: number;
  switch (frequency) {
    case 'weekly':
      return Math.floor((after.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
    case 'monthly':
      // The occurrence in `after`'s own month, or the next one.
      n =
        (after.getUTCFullYear() - start.getUTCFullYear()) * 12 +
        (after.getUTCMonth() - start.getUTCMonth());
      break;
    case 'yearly':
      n = after.getUTCFullYear() - start.getUTCFullYear();
      break;
  }
  return occurrence(start, frequency, n) <= after ? n + 1 : n;
}

interface ParsedRule {
  start: Date;
  end: Date | null;
  after: Date | null;
}

/** Null when a stored date doesn't parse (a hand-edited cell). */
function parseRule(rule: ScheduleRule): ParsedRule | null {
  if (!FREQUENCIES.includes(rule.frequency)) return null;
  const start = parseDay(rule.start_date);
  const end = rule.end_date ? parseDay(rule.end_date) : null;
  const after = rule.last_generated_date
    ? parseDay(rule.last_generated_date)
    : null;
  if (!start) return null;
  if (rule.end_date && !end) return null;
  if (rule.last_generated_date && !after) return null;
  return { start, end, after };
}

/** True when a rule's stored dates parse; `due`/`next` treat others as empty. */
export function isValidSchedule(rule: ScheduleRule): boolean {
  return parseRule(rule) !== null;
}

/**
 * The next occurrence still to generate: the first one after
 * `last_generated_date` (or `start_date` itself), null once past `end_date`.
 * It can lie in the past when a run is overdue.
 */
export function nextOccurrence(rule: ScheduleRule): string | null {
  const parsed = parseRule(rule);
  if (!parsed) return null;
  const next = occurrence(
    parsed.start,
    rule.frequency,
    firstIndexAfter(parsed.start, rule.frequency, parsed.after)
  );
  return parsed.end && next > parsed.end ? null : formatDay(next);
}

/**
 * The occurrences due by `today` (inclusive) and not past `end_date`, oldest
 * first, at most `limit`. `more` is true when the limit cut the list short.
 */
export function dueOccurrences(
  rule: ScheduleRule,
  today: Date,
  limit: number
): { days: string[]; more: boolean } {
  const parsed = parseRule(rule);
  if (!parsed || limit <= 0) return { days: [], more: false };
  const until = parsed.end && parsed.end < today ? parsed.end : today;
  const days: string[] = [];
  let n = firstIndexAfter(parsed.start, rule.frequency, parsed.after);
  for (;;) {
    const at = occurrence(parsed.start, rule.frequency, n);
    if (at > until) return { days, more: false };
    if (days.length === limit) return { days, more: true };
    days.push(formatDay(at));
    n += 1;
  }
}
