/**
 * Calendar-day math for spending plans. Everything works on `YYYY-MM-DD`
 * strings through UTC dates, so the server's timezone never moves a day.
 * Weeks start on Monday (decided 2026-12-08, see
 * Tasks/_plans/Cross-period-filter.md).
 */
export type PlanPeriod = 'day' | 'week' | 'month';

const DAY_MS = 86_400_000;

export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Rejects 2026-02-30 and the like, which Date.UTC silently rolls over.
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The canonical start of the period containing `day`. */
export function normalizeStartDate(period: PlanPeriod, day: Date): Date {
  switch (period) {
    case 'day':
      return day;
    case 'week': {
      const daysSinceMonday = (day.getUTCDay() + 6) % 7;
      return new Date(day.getTime() - daysSinceMonday * DAY_MS);
    }
    case 'month':
      return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
  }
}

/** Last day (inclusive) of the period that starts on `start`. */
export function periodEnd(period: PlanPeriod, start: Date): Date {
  switch (period) {
    case 'day':
      return start;
    case 'week':
      return new Date(start.getTime() + 6 * DAY_MS);
    case 'month':
      return new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)
      );
  }
}

/** True when the plan's period shares at least one day with [from, to]. */
export function overlapsRange(
  period: PlanPeriod,
  start: Date,
  from: Date,
  to: Date
): boolean {
  return start <= to && periodEnd(period, start) >= from;
}

export function daysBetweenInclusive(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
}
