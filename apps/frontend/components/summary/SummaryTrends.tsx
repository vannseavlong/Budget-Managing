'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, BarChart3, Scale } from 'lucide-react';
import { useTransactionsInRange } from '@/hooks/useTransactionsInRange';
import { useMonthBudgetItems } from '@/hooks/useMonthBudgetItems';
import {
  biggestChanges,
  budgetVsActual,
  categoryTrend,
  monthWindowRange,
  previousMonth,
  type BudgetVsActual,
  type CategoryChange,
  type MonthRef,
} from '@/lib/summary-trends';
import { monthLabel } from '@/lib/transaction-stats';
import { CategoryTrendChart } from '@/components/charts/CategoryTrendChart';
import { QueryError } from '@/components/common/QueryError';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export const TREND_MONTHS = 6;

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

interface SummaryTrendsProps {
  year: number;
  /** 1-12 */
  month: number;
}

/**
 * Summary page trends for the selected month: 6-month spend by category,
 * budget vs actual, and the biggest changes against last month. Loads its
 * own 6-month window, paging through the backend's 500-row pages; if the
 * page limit is reached first, a note says older months may be incomplete.
 * A failed budget load only affects the Budget vs Actual card.
 */
export function SummaryTrends({ year, month }: SummaryTrendsProps) {
  const ref: MonthRef = useMemo(() => ({ year, month }), [year, month]);
  const range = useMemo(() => monthWindowRange(ref, TREND_MONTHS), [ref]);

  const {
    transactions,
    incomplete,
    loading: txLoading,
    error: txError,
    refetch: refetchTx,
  } = useTransactionsInRange(range);
  const {
    items,
    loading: budgetLoading,
    error: budgetError,
    refetch: refetchBudget,
  } = useMonthBudgetItems(year, month);

  const trend = useMemo(
    () => categoryTrend(transactions, ref, TREND_MONTHS),
    [transactions, ref]
  );
  const comparison = useMemo(
    () => budgetVsActual(items, transactions, ref),
    [items, transactions, ref]
  );
  const changes = useMemo(
    () => biggestChanges(transactions, ref),
    [transactions, ref]
  );

  if (txLoading) return <TrendsSkeleton />;
  if (txError) return <QueryError message={txError} onRetry={refetchTx} />;

  const label = monthLabel(year, month);
  const prev = previousMonth(ref);

  return (
    <div className="space-y-4 md:space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Spending Trends
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Last {TREND_MONTHS} months by category
          </p>
        </CardHeader>
        <CardContent>
          {trend.series.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No spending in the {TREND_MONTHS} months up to {label}.
            </p>
          ) : (
            <CategoryTrendChart trend={trend} />
          )}
          {incomplete && (
            <p className="mt-3 text-xs text-muted-foreground">
              You have a lot of transactions in this period, so older months may
              be incomplete.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <BudgetVsActualCard
          comparison={comparison}
          label={label}
          loading={budgetLoading}
          error={budgetError}
          onRetry={refetchBudget}
        />
        <BiggestChangesCard
          changes={changes}
          prevLabel={monthLabel(prev.year, prev.month)}
        />
      </div>
    </div>
  );
}

function BudgetVsActualCard({
  comparison,
  label,
  loading,
  error,
  onRetry,
}: {
  comparison: BudgetVsActual;
  label: string;
  loading: boolean;
  error: string | null;
  onRetry: () => Promise<unknown>;
}) {
  const { rows, totalBudget, budgetedActual, unbudgetedActual } = comparison;
  const hasBudget = rows.some((r) => r.budget !== null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scale className="h-5 w-5" />
          Budget vs Actual
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div role="status" aria-label="Loading budget">
            <Skeleton className="h-40 rounded-lg" />
            <span className="sr-only">Loading budget…</span>
          </div>
        ) : error ? (
          <QueryError message={error} onRetry={onRetry} />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No budget or spending for {label}.{' '}
            <Link href="/budget" className="underline underline-offset-2">
              Set up a budget
            </Link>
          </p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Budget vs actual by category for {label}
              </caption>
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-medium">
                    Category
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">
                    Budget
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">
                    Actual
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">
                    Variance
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.name}>
                    <th scope="row" className="px-2 py-2 text-left font-medium">
                      <span className="block max-w-28 truncate sm:max-w-none">
                        {row.name}
                      </span>
                    </th>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {row.budget === null ? '—' : money(row.budget)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {money(row.actual)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Variance value={row.variance} />
                    </td>
                  </tr>
                ))}
              </tbody>
              {hasBudget && (
                <tfoot>
                  <tr className="border-t font-semibold">
                    <th scope="row" className="px-2 py-2 text-left">
                      Budgeted total
                    </th>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {money(totalBudget)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {money(budgetedActual)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Variance value={totalBudget - budgetedActual} />
                    </td>
                  </tr>
                  {unbudgetedActual > 0 && (
                    <tr className="text-muted-foreground">
                      <th
                        scope="row"
                        className="px-2 py-2 text-left font-medium"
                      >
                        Not budgeted
                      </th>
                      <td className="px-2 py-2 text-right">—</td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {money(unbudgetedActual)}
                      </td>
                      <td className="px-2 py-2" />
                    </tr>
                  )}
                </tfoot>
              )}
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Amount plus a word, so over/under isn't told by colour alone. */
function Variance({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-xs text-muted-foreground">Not budgeted</span>;
  }
  const over = value < 0;
  return (
    <span
      className={`inline-flex flex-col items-end leading-tight ${over ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}
    >
      <span className="tabular-nums">{money(value)}</span>
      <span className="text-[11px]">{over ? 'over' : 'left'}</span>
    </span>
  );
}

function BiggestChangesCard({
  changes,
  prevLabel,
}: {
  changes: CategoryChange[];
  prevLabel: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ArrowUpRight className="h-5 w-5" />
          Biggest Changes
        </CardTitle>
        <p className="text-sm text-muted-foreground">vs {prevLabel}</p>
      </CardHeader>
      <CardContent>
        {changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No category changed compared with {prevLabel}.
          </p>
        ) : (
          <ul
            className="divide-y"
            aria-label={`Biggest changes vs ${prevLabel}`}
          >
            {changes.map((c) => {
              const up = c.change > 0;
              const Icon = up ? ArrowUpRight : ArrowDownRight;
              const tone = up
                ? 'text-red-600 dark:text-red-400'
                : 'text-green-600 dark:text-green-400';
              return (
                <li
                  key={c.name}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${tone}`} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {money(c.previous)} → {money(c.current)}
                      </p>
                    </div>
                  </div>
                  <div className={`shrink-0 text-right ${tone}`}>
                    <p className="font-semibold tabular-nums">
                      {up ? '+' : '−'}
                      {money(c.change)}
                    </p>
                    <p className="text-xs tabular-nums">
                      {c.percent === null
                        ? 'new'
                        : `${up ? '+' : '−'}${Math.abs(c.percent).toFixed(0)}%`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function TrendsSkeleton() {
  return (
    <div
      className="space-y-4 md:space-y-6"
      role="status"
      aria-busy="true"
      aria-label="Loading trends"
    >
      <span className="sr-only">Loading trends…</span>
      <Skeleton className="h-96 rounded-xl" />
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
