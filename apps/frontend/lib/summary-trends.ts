/**
 * Aggregation for the Summary page's trends: a 6-month stacked spend by
 * category, budget vs actual for one month, and the biggest category
 * changes against the month before.
 *
 * Months are local calendar months, the same as `isSameMonth` in
 * transaction-stats: a transaction stored as `2026-11-30T20:00:00Z` belongs
 * to December for a user in Tokyo. All of this runs in the browser; the
 * backend has no aggregate endpoint for it.
 */
import type { BudgetItem } from '@/lib/budgets-service';
import type { Transaction } from '@/types/transactions';

/** month is 1-12. */
export interface MonthRef {
  year: number;
  month: number;
}

export const UNCATEGORIZED = 'Uncategorized';
export const OTHER_NAME = 'Other';

/** Categorical series colours, in fixed order (top category first). */
export const TREND_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];
/** "Other" is a neutral, not a sixth hue. */
export const OTHER_COLOR = 'var(--muted-foreground)';

const categoryName = (t: Transaction) =>
  t.category_name?.trim() || UNCATEGORIZED;

/** Local calendar month of a transaction date, or null if unparseable. */
export function monthOf(date: string): MonthRef | null {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

const monthId = ({ year, month }: MonthRef) => year * 12 + (month - 1);

/** `count` months ending with (and including) `end`, oldest first. */
export function trailingMonths(end: MonthRef, count: number): MonthRef[] {
  const months: MonthRef[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(end.year, end.month - 1 - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return months;
}

export function previousMonth(ref: MonthRef): MonthRef {
  return trailingMonths(ref, 2)[0];
}

/**
 * ISO bounds for loading `count` months ending with `end`: from local
 * midnight on the first day to the last millisecond of the last day.
 */
export function monthWindowRange(
  end: MonthRef,
  count: number
): { date_from: string; date_to: string } {
  const first = trailingMonths(end, count)[0];
  const from = new Date(first.year, first.month - 1, 1);
  const to = new Date(end.year, end.month, 1, 0, 0, 0, -1);
  return { date_from: from.toISOString(), date_to: to.toISOString() };
}

/**
 * Spend per category name for every transaction in `ref`'s month. Grouping
 * is by the name stored on each transaction, so a category renamed within
 * the window shows as two series (old and new name).
 */
export function spendByCategory(
  transactions: Transaction[],
  ref: MonthRef
): Map<string, number> {
  const target = monthId(ref);
  const totals = new Map<string, number>();
  for (const t of transactions) {
    const m = monthOf(t.date);
    if (!m || monthId(m) !== target) continue;
    const name = categoryName(t);
    totals.set(name, (totals.get(name) ?? 0) + (Number(t.amount) || 0));
  }
  return totals;
}

export interface TrendSeries {
  /** Safe recharts dataKey (category names may contain dots). */
  key: string;
  name: string;
  color: string;
}

export interface TrendRow {
  year: number;
  month: number;
  /** Axis label, e.g. `Jul`. */
  label: string;
  /** Tooltip label, e.g. `July 2026`. */
  fullLabel: string;
  total: number;
  [seriesKey: string]: number | string;
}

export interface CategoryTrend {
  series: TrendSeries[];
  rows: TrendRow[];
}

/**
 * Spend per month for `count` months ending with `end`, split into the
 * window's top `topN` categories (by total over the whole window) and
 * "Other". Months with no spending are kept as zero rows. Series with no
 * spending at all in the window are left out.
 */
export function categoryTrend(
  transactions: Transaction[],
  end: MonthRef,
  count = 6,
  topN = 5
): CategoryTrend {
  const months = trailingMonths(end, count);
  const perMonth = months.map((m) => spendByCategory(transactions, m));

  const windowTotals = new Map<string, number>();
  for (const totals of perMonth) {
    for (const [name, amount] of totals) {
      windowTotals.set(name, (windowTotals.get(name) ?? 0) + amount);
    }
  }

  const top = Array.from(windowTotals.entries())
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topN)
    .map(([name]) => name);
  const topSet = new Set(top);

  const series: TrendSeries[] = top.map((name, i) => ({
    key: `c${i}`,
    name,
    color: TREND_COLORS[i % TREND_COLORS.length],
  }));

  const rows: TrendRow[] = months.map((m, i) => {
    const date = new Date(m.year, m.month - 1, 1);
    const row: TrendRow = {
      year: m.year,
      month: m.month,
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      fullLabel: date.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
      total: 0,
      other: 0,
    };
    series.forEach((s) => (row[s.key] = 0));
    for (const [name, amount] of perMonth[i]) {
      const s = topSet.has(name) ? series[top.indexOf(name)] : null;
      if (s) row[s.key] = (row[s.key] as number) + amount;
      else row.other = (row.other as number) + amount;
      row.total += amount;
    }
    return row;
  });

  if (rows.some((r) => (r.other as number) > 0)) {
    series.push({ key: 'other', name: OTHER_NAME, color: OTHER_COLOR });
  }

  return { series, rows };
}

export interface BudgetVsActualRow {
  name: string;
  /** null for a category with spending but no budget item. */
  budget: number | null;
  actual: number;
  /** budget - actual: positive is left to spend, negative is over. */
  variance: number | null;
}

export interface BudgetVsActual {
  rows: BudgetVsActualRow[];
  /** Sum of budgets. */
  totalBudget: number;
  /** Spending in budgeted categories (pairs with totalBudget). */
  budgetedActual: number;
  /** Spending in categories with no budget item. */
  unbudgetedActual: number;
}

const normalize = (name: string) => name.trim().toLowerCase();

/**
 * Compares a month's budget items with its transactions. A transaction
 * matches an item by category id, else by category name (case-insensitive).
 * Spending in categories with no budget item gets its own row with a null
 * budget. Budgeted rows come first (largest budget first), then unbudgeted
 * (largest spend first).
 */
export function budgetVsActual(
  items: Pick<BudgetItem, 'category_id' | 'category_name' | 'amount'>[],
  transactions: Transaction[],
  ref: MonthRef
): BudgetVsActual {
  const budgeted: BudgetVsActualRow[] = [];
  const byId = new Map<string, BudgetVsActualRow>();
  const byName = new Map<string, BudgetVsActualRow>();

  for (const item of items) {
    const name = item.category_name?.trim() || UNCATEGORIZED;
    const existing =
      (item.category_id && byId.get(item.category_id)) ||
      byName.get(normalize(name));
    const amount = Number(item.amount) || 0;
    if (existing) {
      existing.budget = (existing.budget ?? 0) + amount;
      // Same category under another id: its transactions belong here too
      if (item.category_id && !byId.has(item.category_id)) {
        byId.set(item.category_id, existing);
      }
    } else {
      const row: BudgetVsActualRow = {
        name,
        budget: amount,
        actual: 0,
        variance: null,
      };
      budgeted.push(row);
      byName.set(normalize(name), row);
      if (item.category_id) byId.set(item.category_id, row);
    }
  }

  const unbudgeted = new Map<string, BudgetVsActualRow>();
  const target = monthId(ref);
  for (const t of transactions) {
    const m = monthOf(t.date);
    if (!m || monthId(m) !== target) continue;
    const name = categoryName(t);
    let row =
      (t.category_id && byId.get(t.category_id)) ||
      byName.get(normalize(name)) ||
      unbudgeted.get(normalize(name));
    if (!row) {
      row = { name, budget: null, actual: 0, variance: null };
      unbudgeted.set(normalize(name), row);
    }
    row.actual += Number(t.amount) || 0;
  }

  for (const row of budgeted) row.variance = (row.budget ?? 0) - row.actual;

  const rows = [
    ...budgeted.sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0)),
    ...Array.from(unbudgeted.values()).sort((a, b) => b.actual - a.actual),
  ];

  const sum = (
    list: BudgetVsActualRow[],
    pick: (r: BudgetVsActualRow) => number
  ) => list.reduce((total, r) => total + pick(r), 0);
  return {
    rows,
    totalBudget: sum(budgeted, (r) => r.budget ?? 0),
    budgetedActual: sum(budgeted, (r) => r.actual),
    unbudgetedActual: sum(Array.from(unbudgeted.values()), (r) => r.actual),
  };
}

export interface CategoryChange {
  name: string;
  current: number;
  previous: number;
  /** current - previous */
  change: number;
  /** Percent change, or null when there was no spending last month. */
  percent: number | null;
}

/**
 * The `n` categories whose spend changed most (up or down, by absolute
 * amount) between the month before `ref` and `ref`. Unchanged categories
 * are left out.
 */
export function biggestChanges(
  transactions: Transaction[],
  ref: MonthRef,
  n = 3
): CategoryChange[] {
  const current = spendByCategory(transactions, ref);
  const previous = spendByCategory(transactions, previousMonth(ref));
  const names = new Set([...current.keys(), ...previous.keys()]);

  return Array.from(names)
    .map((name) => {
      const cur = current.get(name) ?? 0;
      const prev = previous.get(name) ?? 0;
      return {
        name,
        current: cur,
        previous: prev,
        change: cur - prev,
        percent: prev > 0 ? ((cur - prev) / prev) * 100 : null,
      };
    })
    .filter((c) => Math.abs(c.change) >= 0.005)
    .sort(
      (a, b) =>
        Math.abs(b.change) - Math.abs(a.change) || a.name.localeCompare(b.name)
    )
    .slice(0, n);
}
