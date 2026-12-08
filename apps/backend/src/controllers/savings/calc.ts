/**
 * Pure money/progress math for savings pots. No I/O, so it's unit-tested
 * directly (tests/savings.test.ts).
 */
export type SavingsStatus = 'active' | 'achieved' | 'archived';
export type SavingsEntryType = 'deposit' | 'withdrawal';

/** Largest single amount or target accepted (sanity cap, not a business rule). */
export const MAX_AMOUNT = 1_000_000_000;

const DAY_MS = 86_400_000;

// toPrecision(15) drops binary noise first, so 1.005 rounds to 1.01 and
// 0.1 + 0.2 to 0.3.
const cents = (value: number) => Number((value * 100).toPrecision(15));

export function roundCents(value: number): number {
  return Math.round(cents(value)) / 100;
}

export function ceilCents(value: number): number {
  return Math.ceil(cents(value)) / 100;
}

/** A `savings_entries` row: only `type` and `amount` are read. */
export type EntryLike = Record<string, unknown>;

export interface GoalTotals {
  total_deposited: number;
  total_withdrawn: number;
  balance: number;
  entry_count: number;
}

/** Sums valid rows only; `entry_count` counts the rows summed. */
export function totalsFor(entries: EntryLike[]): GoalTotals {
  let deposited = 0;
  let withdrawn = 0;
  let count = 0;
  for (const entry of entries) {
    const raw = Number(entry.amount);
    if (!Number.isFinite(raw) || raw <= 0) continue;
    // A hand-edited 1e308 cell must not turn the sums into Infinity.
    const amount = Math.min(raw, MAX_AMOUNT);
    if (entry.type === 'deposit') deposited += amount;
    else if (entry.type === 'withdrawal') withdrawn += amount;
    else continue;
    count++;
  }
  deposited = roundCents(deposited);
  withdrawn = roundCents(withdrawn);
  return {
    total_deposited: deposited,
    total_withdrawn: withdrawn,
    balance: roundCents(deposited - withdrawn),
    entry_count: count,
  };
}

/**
 * `archived` is the user's choice and sticks; otherwise the pot is
 * `achieved` while its balance covers the target and `active` below it.
 */
export function resolveStatus(
  stored: unknown,
  balance: number,
  target: number
): SavingsStatus {
  if (stored === 'archived') return 'archived';
  return target > 0 && balance >= target ? 'achieved' : 'active';
}

/** Balance as a percentage of the target, one decimal, not capped at 100. */
export function progressPercent(balance: number, target: number): number {
  if (target <= 0) return balance > 0 ? 100 : 0;
  return Math.round((Math.max(balance, 0) / target) * 1000) / 10;
}

/**
 * Calendar months left until `targetDate`, counting a part month as a
 * whole one (Dec 8 → Jan 8 is 1, Dec 8 → Jan 20 is 2). 0 once the date has
 * passed or is today.
 */
export function monthsUntil(targetDate: Date, today: Date): number {
  if (targetDate.getTime() - today.getTime() < DAY_MS) return 0;
  const ty = targetDate.getUTCFullYear();
  const tm = targetDate.getUTCMonth();
  const td = targetDate.getUTCDate();
  const cy = today.getUTCFullYear();
  const cm = today.getUTCMonth();
  const cd = today.getUTCDate();
  let whole = (ty - cy) * 12 + (tm - cm);
  if (td < cd) whole -= 1;
  const remainder = td !== cd;
  return Math.max(1, whole + (remainder ? 1 : 0));
}

/**
 * "Save $X/month to reach it". Null without a target date, once the target
 * is reached, or for archived pots. Past the date, the whole remainder is
 * due now (`months_left` 0).
 */
export function monthlyPlan(
  targetDate: Date | null,
  remaining: number,
  status: SavingsStatus,
  today: Date
): { months_left: number | null; monthly_needed: number | null } {
  if (!targetDate || remaining <= 0 || status !== 'active') {
    return { months_left: null, monthly_needed: null };
  }
  const months = monthsUntil(targetDate, today);
  return {
    months_left: months,
    monthly_needed: months === 0 ? remaining : ceilCents(remaining / months),
  };
}

/** Today's date at 00:00 UTC, the same day convention as the stored dates. */
export function utcToday(now: Date = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}
