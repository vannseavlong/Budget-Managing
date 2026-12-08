/**
 * Data for the dashboard's Plan vs Actual chart: cumulative planned and
 * spent amounts for each day of one month. Uses the planner's daily plan
 * resolution (lib/plan-math), so the chart and the calendar always agree.
 */
import {
  dayKey,
  daysInMonth,
  hasPlanBetween,
  indexPlans,
  resolveDailyPlan,
  spentByDay,
  type PlanLike,
} from '@/lib/plan-math';
import type { Transaction } from '@/types/transactions';

export interface PlanVsActualPoint {
  /** Day of the month, 1-31. */
  day: number;
  /** `YYYY-MM-DD`. */
  date: string;
  /** Planned spend from the 1st up to and including this day. */
  planned: number;
  /**
   * Spent from the 1st up to and including this day, or null for days
   * after today (the line stops at today).
   */
  actual: number | null;
}

export interface PlanVsActualSeries {
  points: PlanVsActualPoint[];
  /** True when any plan covers at least one day of the month. */
  hasPlan: boolean;
  /** Today's day of the month when the month is the current one. */
  todayDay: number | null;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * @param monthIndex 0-11
 * @param now the current time; days after its local day get no actual value
 */
export function buildPlanVsActualSeries(
  year: number,
  monthIndex: number,
  plans: PlanLike[],
  transactions: Pick<Transaction, 'date' | 'amount'>[],
  now: Date = new Date()
): PlanVsActualSeries {
  const index = indexPlans(plans);
  const spent = spentByDay(transactions);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = daysInMonth(year, monthIndex);

  const points: PlanVsActualPoint[] = [];
  let planned = 0;
  let actual = 0;
  for (let day = 1; day <= days; day++) {
    const date = new Date(year, monthIndex, day);
    const key = dayKey(date);
    planned += resolveDailyPlan(index, date).amount;
    actual += spent.get(key) ?? 0;
    points.push({
      day,
      date: key,
      planned: cents(planned),
      actual: date <= today ? cents(actual) : null,
    });
  }

  const isCurrentMonth =
    year === today.getFullYear() && monthIndex === today.getMonth();

  return {
    points,
    hasPlan: hasPlanBetween(
      index,
      new Date(year, monthIndex, 1),
      new Date(year, monthIndex, days)
    ),
    todayDay: isCurrentMonth ? today.getDate() : null,
  };
}

/**
 * Day-of-month ticks for the x axis: fewer on narrow screens so labels
 * never overlap at 360 px. Always includes the 1st and the last day.
 */
export function dayTicks(days: number, compact: boolean): number[] {
  const inner = compact ? [8, 15, 22] : [5, 10, 15, 20, 25];
  // Drop an inner tick that would crowd the last day's label
  const gap = compact ? 4 : 3;
  return [1, ...inner.filter((d) => d <= days - gap), days];
}
