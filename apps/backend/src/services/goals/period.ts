import type { GoalPeriod } from '../../controllers/goals/types';

/**
 * Start of the goal period that contains `now`, in UTC.
 *
 * Port of the frontend's `startOfPeriod` (apps/frontend/lib/
 * transaction-stats.ts), which the goals page uses for its progress bars:
 * daily = midnight, weekly = Monday (decided 2026-12-08), monthly = the
 * 1st, yearly = 1 January. The frontend uses the browser's local time; the
 * server has no user time zone, so it uses UTC.
 */
export function startOfPeriod(period: GoalPeriod, now: Date): Date {
  const start = new Date(now.getTime());
  start.setUTCHours(0, 0, 0, 0);

  switch (period) {
    case 'daily':
      return start;
    case 'weekly':
      // getUTCDay(): Sunday = 0 … Saturday = 6. Monday-based offset.
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      return start;
    case 'monthly':
      start.setUTCDate(1);
      return start;
    case 'yearly':
      start.setUTCMonth(0, 1);
      return start;
  }
}

/** Start of the period after the one that contains `now` (exclusive end). */
export function startOfNextPeriod(period: GoalPeriod, now: Date): Date {
  const next = startOfPeriod(period, now);
  switch (period) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + 1);
      return next;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      return next;
    case 'monthly':
      next.setUTCMonth(next.getUTCMonth() + 1);
      return next;
    case 'yearly':
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      return next;
  }
}

/**
 * Sum of `amount` for transactions dated in [since, until). Future-dated
 * entries (e.g. next month's rent) fall outside and do not count.
 */
export function sumSince(
  transactions: { date?: unknown; amount?: unknown }[],
  since: Date,
  until?: Date
): number {
  const from = since.getTime();
  const to = until ? until.getTime() : Infinity;
  let total = 0;
  for (const t of transactions) {
    const at = Date.parse(String(t.date ?? ''));
    const amount = Number(t.amount);
    if (Number.isNaN(at) || at < from || at >= to) continue;
    if (!Number.isFinite(amount)) continue;
    total += amount;
  }
  // Round to cents so float noise (0.1 + 0.2) cannot flip a threshold.
  return Math.round(total * 100) / 100;
}
