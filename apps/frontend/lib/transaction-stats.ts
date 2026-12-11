/**
 * Shared client-side aggregation helpers for transaction data — used by
 * the goals, dashboard, and summary pages so period math (today/this
 * week/this month/this year) and category grouping stay consistent
 * across all three instead of each reimplementing it.
 *
 * Deliberately doesn't use the backend's /transactions/summary endpoint:
 * that endpoint splits totals into total_income/total_expenses by the
 * sign of `amount`, but createTransactionSchema requires a positive
 * amount for every entry — this app has no income-vs-expense concept on
 * a transaction (income lives separately in the budgets/incomes table),
 * so every transaction is an expense and that split doesn't apply here.
 */
import type { Goal, GoalPeriod } from '@/types/goals';
import type { Transaction } from '@/types/transactions';
import { type DateRangeValue, isInRange } from '@/lib/date-range';

export function startOfPeriod(period: GoalPeriod, now: Date): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  switch (period) {
    case 'daily':
      return start;
    case 'weekly':
      // Weeks start on Monday everywhere (decided 2026-12-08).
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      return start;
    case 'monthly':
      start.setDate(1);
      return start;
    case 'yearly':
      start.setMonth(0, 1);
      return start;
  }
}

/** Start of the period after the one that contains `now` (exclusive end). */
export function startOfNextPeriod(period: GoalPeriod, now: Date): Date {
  const next = startOfPeriod(period, now);
  switch (period) {
    case 'daily':
      next.setDate(next.getDate() + 1);
      return next;
    case 'weekly':
      next.setDate(next.getDate() + 7);
      return next;
    case 'monthly':
      next.setMonth(next.getMonth() + 1);
      return next;
    case 'yearly':
      next.setFullYear(next.getFullYear() + 1);
      return next;
  }
}

/**
 * Sum of `amount` for transactions dated in [since, until). Without
 * `until` there is no upper bound. Matches the backend goal alerts.
 */
export function sumSince(
  transactions: Transaction[],
  since: Date,
  until?: Date
): number {
  return transactions
    .filter((t) => {
      const d = new Date(t.date);
      return d >= since && (!until || d < until);
    })
    .reduce((sum, t) => sum + t.amount, 0);
}

export function goalProgress(
  goal: Goal,
  transactions: Transaction[],
  now: Date = new Date()
) {
  const since = startOfPeriod(goal.period, now);
  // Future-dated entries (e.g. next month's rent) don't count yet.
  const until = startOfNextPeriod(goal.period, now);
  const currentAmount = sumSince(transactions, since, until);
  const exceeded = currentAmount > goal.limit_amount;
  return {
    currentAmount,
    exceeded,
    percentage: Math.min((currentAmount / goal.limit_amount) * 100, 100),
  };
}

export function isSameMonth(dateStr: string, year: number, month: number) {
  const d = new Date(dateStr);
  return d.getFullYear() === year && d.getMonth() + 1 === month;
}

export function transactionsInMonth(
  transactions: Transaction[],
  year: number,
  month: number
): Transaction[] {
  return transactions.filter((t) => isSameMonth(t.date, year, month));
}

/** Transactions dated inside the range (inclusive local days). */
export function transactionsInRange(
  transactions: Transaction[],
  range: DateRangeValue
): Transaction[] {
  if (range.preset === 'all') return transactions;
  return transactions.filter((t) => isInRange(t.date, range));
}

export function totalAmount(transactions: Transaction[]): number {
  return transactions.reduce((sum, t) => sum + t.amount, 0);
}

export interface CategoryBreakdownEntry {
  name: string;
  amount: number;
  percentage: number;
}

/** Groups transactions by category_name, sorted by amount descending. */
export function categoryBreakdown(
  transactions: Transaction[]
): CategoryBreakdownEntry[] {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    const name = t.category_name || 'Uncategorized';
    totals.set(name, (totals.get(name) || 0) + t.amount);
  }

  const grandTotal = totalAmount(transactions);
  return Array.from(totals.entries())
    .map(([name, amount]) => ({
      name,
      amount,
      percentage: grandTotal > 0 ? (amount / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthOption {
  year: number;
  month: number;
  label: string;
}

/** Trailing `count` months (including the current one), newest first. */
export function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function currentMonthOption(now: Date = new Date()): MonthOption {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    label: monthLabel(now.getFullYear(), now.getMonth() + 1),
  };
}

/** Sum per calendar month for the trailing `months` months, oldest first. */
export function monthlyTrend(
  transactions: Transaction[],
  months: number,
  now: Date = new Date()
): { month: string; amount: number }[] {
  const result: { month: string; amount: number }[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const amount = totalAmount(
      transactionsInMonth(transactions, d.getFullYear(), d.getMonth() + 1)
    );
    result.push({
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      amount,
    });
  }

  return result;
}
