/**
 * Data for the dashboard's Plan vs Actual chart: each day's own planned and
 * spent amounts for one month (not running totals, so the spent line goes
 * up and down with daily spending). Uses the planner's daily plan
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
  /** Planned spend for this day alone. */
  planned: number;
  /**
   * Spent on this day alone, or null for days after today (the line stops
   * at today).
   */
  actual: number | null;
}

export interface MonthToDate {
  /** Last day with spending data (today, or the month's last day). */
  through: PlanVsActualPoint & { actual: number };
  /** Sums from the 1st up to and including `through`. */
  planned: number;
  actual: number;
}

export interface PlanVsActualSeries {
  points: PlanVsActualPoint[];
  /**
   * The month's total plan. Summed from the exact daily plans and rounded
   * once, so it matches the Planner (summing the rounded points drifts by
   * cents: $100 over 31 days would read $100.13).
   */
  monthPlan: number;
  /** Month-to-date totals, or null before the month has started. */
  toDate: MonthToDate | null;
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
  // Exact running sums for the totals; points are rounded for display only.
  let monthPlan = 0;
  let plannedToDate = 0;
  let actualToDate = 0;
  let through: MonthToDate['through'] | null = null;
  for (let day = 1; day <= days; day++) {
    const date = new Date(year, monthIndex, day);
    const key = dayKey(date);
    const planned = resolveDailyPlan(index, date).amount;
    monthPlan += planned;
    const point: PlanVsActualPoint = {
      day,
      date: key,
      planned: cents(planned),
      actual: null,
    };
    if (date <= today) {
      const actual = spent.get(key) ?? 0;
      plannedToDate += planned;
      actualToDate += actual;
      point.actual = cents(actual);
      through = { ...point, actual: point.actual };
    }
    points.push(point);
  }

  const isCurrentMonth =
    year === today.getFullYear() && monthIndex === today.getMonth();

  return {
    points,
    monthPlan: cents(monthPlan),
    toDate: through
      ? {
          through,
          planned: cents(plannedToDate),
          actual: cents(actualToDate),
        }
      : null,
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
