/**
 * Calendar and plan math for the planner (and the dashboard plan chart).
 *
 * Everything works in local calendar days, keyed as `YYYY-MM-DD` strings
 * (the same format the plans API uses for `start_date`). Weeks start on
 * Monday (decided 2026-12-08).
 *
 * Daily plan resolution: a day's own plan wins; else its week plan ÷ 7;
 * else its month plan ÷ days in that month; else nothing. The more
 * specific plan replaces the broader one for that day, so nothing is
 * counted twice.
 */
import type { Plan, PlanPeriod } from '@/types/plans';
import type { Transaction } from '@/types/transactions';

/** The fields of a plan that the math needs. */
export type PlanLike = Pick<Plan, 'period' | 'start_date' | 'amount'> &
  Partial<Pick<Plan, 'id' | 'note' | 'updated_at'>>;

export type PlanIndex<P extends PlanLike = PlanLike> = Map<string, P>;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as `YYYY-MM-DD`. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `YYYY-MM-DD` to a local Date at the start of that day. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

/** monthIndex is 0-11. */
export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** The Monday of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

/** The canonical first day of the period containing `date`. */
export function periodStart(period: PlanPeriod, date: Date): Date {
  switch (period) {
    case 'day':
      return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    case 'week':
      return startOfWeek(date);
    case 'month':
      return new Date(date.getFullYear(), date.getMonth(), 1);
  }
}

export function periodStartKey(period: PlanPeriod, date: Date): string {
  return dayKey(periodStart(period, date));
}

/**
 * Weeks (Monday to Sunday) covering a month, as rows of 7 days. Days from
 * the previous/next month fill the first and last rows.
 */
export function monthGrid(year: number, monthIndex: number): Date[][] {
  const first = new Date(year, monthIndex, 1);
  const last = new Date(year, monthIndex + 1, 0);
  const weeks: Date[][] = [];
  for (
    let start = startOfWeek(first);
    start <= last;
    start = addDays(start, 7)
  ) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

const indexKey = (period: PlanPeriod, startKey: string) =>
  `${period}|${startKey}`;

/**
 * Plans keyed by (period, start). If the server ever returns two for the
 * same period, the most recently updated one wins.
 */
export function indexPlans<P extends PlanLike>(plans: P[]): PlanIndex<P> {
  const index: PlanIndex<P> = new Map();
  for (const plan of plans) {
    const key = indexKey(plan.period, plan.start_date);
    const seen = index.get(key);
    if (!seen || (plan.updated_at ?? '') > (seen.updated_at ?? '')) {
      index.set(key, plan);
    }
  }
  return index;
}

/** The plan set for the period of the given kind that contains `date`. */
export function findPlan<P extends PlanLike>(
  index: PlanIndex<P>,
  period: PlanPeriod,
  date: Date
): P | undefined {
  return index.get(indexKey(period, periodStartKey(period, date)));
}

export interface ResolvedDayPlan<P extends PlanLike = PlanLike> {
  /** Planned spend for this one day. */
  amount: number;
  /** Which plan it came from, or null when no plan covers the day. */
  source: PlanPeriod | null;
  plan?: P;
}

export function resolveDailyPlan<P extends PlanLike>(
  index: PlanIndex<P>,
  date: Date
): ResolvedDayPlan<P> {
  const day = findPlan(index, 'day', date);
  if (day) return { amount: day.amount, source: 'day', plan: day };
  const week = findPlan(index, 'week', date);
  if (week) return { amount: week.amount / 7, source: 'week', plan: week };
  const month = findPlan(index, 'month', date);
  if (month) {
    return {
      amount: month.amount / daysInMonth(date.getFullYear(), date.getMonth()),
      source: 'month',
      plan: month,
    };
  }
  return { amount: 0, source: null };
}

/** Sum of resolved daily plans from `from` to `to`, both inclusive. */
export function plannedBetween(index: PlanIndex, from: Date, to: Date): number {
  let total = 0;
  for (let d = periodStart('day', from); d <= to; d = addDays(d, 1)) {
    total += resolveDailyPlan(index, d).amount;
  }
  return total;
}

/** True when any plan covers at least one day in the range. */
export function hasPlanBetween(
  index: PlanIndex,
  from: Date,
  to: Date
): boolean {
  for (let d = periodStart('day', from); d <= to; d = addDays(d, 1)) {
    if (resolveDailyPlan(index, d).source) return true;
  }
  return false;
}

/**
 * The local day a transaction belongs to. A bare `YYYY-MM-DD` is taken as
 * that day as-is (new Date() would read it as UTC midnight and can shift
 * it back a day); a full timestamp is converted to local time.
 */
export function transactionDayKey(date: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? null : dayKey(parsed);
}

/** Total spent per local day. Every transaction is an expense. */
export function spentByDay(
  transactions: Pick<Transaction, 'date' | 'amount'>[]
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    const key = transactionDayKey(t.date);
    if (!key) continue;
    totals.set(key, (totals.get(key) ?? 0) + (Number(t.amount) || 0));
  }
  return totals;
}

export function spentBetween(
  spent: Map<string, number>,
  from: Date,
  to: Date
): number {
  let total = 0;
  for (let d = periodStart('day', from); d <= to; d = addDays(d, 1)) {
    total += spent.get(dayKey(d)) ?? 0;
  }
  return total;
}

/** none: no plan · ok: under 80% · warn: 80-100% · over: above the plan. */
export type PlanTone = 'none' | 'ok' | 'warn' | 'over';

export function planTone(
  spent: number,
  planned: number,
  hasPlan: boolean
): PlanTone {
  if (!hasPlan) return 'none';
  if (planned <= 0) return spent > 0 ? 'over' : 'ok';
  const ratio = spent / planned;
  if (ratio > 1) return 'over';
  if (ratio >= 0.8) return 'warn';
  return 'ok';
}

/** Progress bar fill, 0-100. */
export function planPercent(spent: number, planned: number): number {
  if (planned <= 0) return spent > 0 ? 100 : 0;
  return Math.min((spent / planned) * 100, 100);
}
