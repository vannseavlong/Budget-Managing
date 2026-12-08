import { z } from 'zod';
import { parseDay } from '../controllers/plans/planDates';

/**
 * Money and calendar-day rules shared by the savings and debts APIs:
 * amounts are JSON numbers rounded to cents, days are `YYYY-MM-DD`.
 */

/** Largest single amount accepted (sanity cap, not a business rule). */
export const MAX_AMOUNT = 1_000_000_000;

// toPrecision(15) drops binary noise first, so 1.005 rounds to 1.01 and
// 0.1 + 0.2 to 0.3.
const cents = (value: number) => Number((value * 100).toPrecision(15));

export function roundCents(value: number): number {
  return Math.round(cents(value)) / 100;
}

export function ceilCents(value: number): number {
  return Math.ceil(cents(value)) / 100;
}

/** Positive, finite, at most MAX_AMOUNT, rounded to cents (≥ 0.01 after rounding). */
export const money = z
  .number()
  .finite()
  .positive('Amount must be positive')
  .max(MAX_AMOUNT, `Amount must be at most ${MAX_AMOUNT}`)
  .transform(roundCents)
  .refine((v) => v >= 0.01, 'Amount must be at least 0.01');

/** Like `money`, but 0 is allowed (a balance that is already cleared). */
export const moneyOrZero = z
  .number()
  .finite()
  .min(0, 'Amount must not be negative')
  .max(MAX_AMOUNT, `Amount must be at most ${MAX_AMOUNT}`)
  .transform(roundCents);

/** A real calendar day as `YYYY-MM-DD` (rejects 2026-02-30). */
export const day = z
  .string()
  .refine((v) => parseDay(v) !== null, 'must be a valid YYYY-MM-DD date');

/** Today's date at 00:00 UTC, the same day convention as the stored dates. */
export function utcToday(now: Date = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/** ISO timestamp for a `YYYY-MM-DD` day: noon UTC, so it stays on that day in UTC−11…UTC+11. */
export function dayToTimestamp(day: string): string {
  return `${day}T12:00:00.000Z`;
}
