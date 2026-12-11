'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useTransactions } from '@/hooks/useTransactions';
import {
  transactionsInRange,
  totalAmount,
  categoryBreakdown,
} from '@/lib/transaction-stats';
import { usePeriod } from '@/hooks/usePeriod';
import { monthOfPeriod } from '@/components/providers/period-provider';
import {
  type DateRangeValue,
  periodLabel,
  previousRange,
  wholeMonthOf,
} from '@/lib/date-range';
import { useIncomeSum } from '@/hooks/useIncomes';
import { usePendingAction } from '@/hooks/usePendingAction';
import { errorMessage, useToast } from '@/hooks/useToast';
import { sendTelegramReport } from '@/lib/telegram-report';
import { QueryError } from '@/components/common/QueryError';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { SummaryTrends } from '@/components/summary/SummaryTrends';
import {
  Download,
  Send,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  PieChart,
  FileText,
  Info,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { TREND_COLORS } from '@/lib/summary-trends';

// Same chart palette as the Spending Trends chart and the Dashboard, so a
// category's dot reads the same in light and dark mode.
const CATEGORY_COLORS = TREND_COLORS;

export default function SummaryPage() {
  const { user } = useAuth();
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions();
  const { toast } = useToast();
  const router = useRouter();

  // Shared with Tracker and Dashboard. Spending follows the range; income
  // and the trends are monthly, so they use the month the range ends in,
  // and the budget cards only compare when the range is a whole month.
  const { period, setPeriod } = usePeriod();
  const selected = useMemo(() => monthOfPeriod(period), [period]);
  const isWholeMonth = wholeMonthOf(period) !== null;
  const label = periodLabel(period);
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => setCurrentPage(1), [period]);
  const itemsPerPage = 10;
  const {
    total: incomeSum,
    loading: incomeLoading,
    error: incomeError,
    refetch: refetchIncome,
  } = useIncomeSum(selected.year, selected.month);

  const monthTransactions = useMemo(
    () => transactionsInRange(transactions, period),
    [transactions, period]
  );

  // Same-length period just before (the month before for a whole month);
  // null for All time, which has nothing to compare with.
  const previous = useMemo(() => previousRange(period), [period]);
  const lastMonthTotal = useMemo(
    () =>
      previous ? totalAmount(transactionsInRange(transactions, previous)) : 0,
    [transactions, previous]
  );

  const totalSpent = totalAmount(monthTransactions);
  const activeDays = new Set(
    monthTransactions.map((t) => new Date(t.date).toDateString())
  ).size;
  const dailyAverage = activeDays > 0 ? totalSpent / activeDays : 0;
  const vsLastMonthPct =
    lastMonthTotal > 0
      ? ((totalSpent - lastMonthTotal) / lastMonthTotal) * 100
      : totalSpent > 0
        ? 100
        : 0;

  const hasBudget = isWholeMonth && incomeSum !== undefined && incomeSum > 0;
  const noBudgetNote = isWholeMonth
    ? 'Set an income for this month to track this'
    : 'Budgets are monthly. Pick a month to compare.';
  const remaining = hasBudget ? (incomeSum as number) - totalSpent : null;
  const percentOfBudget = hasBudget
    ? (totalSpent / (incomeSum as number)) * 100
    : null;

  const categories = categoryBreakdown(monthTransactions).slice(0, 5);

  const totalTransactions = monthTransactions.length;
  const totalPages = Math.ceil(totalTransactions / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentTransactions = monthTransactions
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(startIndex, endIndex);

  // Downloads this month's transactions as a CSV file
  const handleExport = () => {
    const escape = (value: string | number) => {
      const text = String(value ?? '');
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = monthTransactions
      .slice()
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((t) =>
        [
          t.date,
          t.name,
          t.category_name || 'Uncategorized',
          t.amount.toFixed(2),
        ]
          .map(escape)
          .join(',')
      );
    const csv = ['Date,Item,Category,Amount', ...rows].join('\n');
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `transactions-${exportSuffix(period)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'Export ready',
      description: `${monthTransactions.length} transactions downloaded.`,
    });
  };

  const [handleSendToTelegram, sendingToTelegram] = usePendingAction(
    async () => {
      const lines = [
        `<b>📊 Spending Summary - ${label}</b>`,
        '',
        `<b>Total Spent:</b> $${totalSpent.toFixed(2)}`,
        hasBudget
          ? `<b>Income:</b> $${(incomeSum as number).toFixed(2)} (${(percentOfBudget as number).toFixed(1)}% used)`
          : '<b>Income:</b> not set',
        `<b>Transactions:</b> ${monthTransactions.length}`,
        `<b>Daily Average:</b> $${dailyAverage.toFixed(2)}`,
      ];
      if (categories.length > 0) {
        lines.push('', '<b>Top Categories:</b>');
        for (const c of categories) {
          lines.push(`- ${c.name}: $${c.amount.toFixed(2)}`);
        }
      }
      lines.push('', `<i>Generated at ${new Date().toLocaleString()}</i>`);

      try {
        const result = await sendTelegramReport(lines.join('\n'), {
          month: selected.month,
          year: selected.year,
          ...(period.preset === 'all'
            ? {}
            : { from: dayKey(period.from), to: dayKey(period.to) }),
        });
        if (result === 'not_connected') {
          toast({
            title: 'Telegram Not Connected',
            description: 'Please connect your Telegram account first.',
            variant: 'destructive',
          });
          router.push('/settings');
          return;
        }
        toast({
          title: 'Sent to Telegram',
          description: `Your ${label} summary has been sent.`,
        });
      } catch (err) {
        toast({
          title: 'Failed to Send',
          description: errorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
    }
  );

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages || 1)));
  };

  // Wait for spending and income together so the cards don't show
  // "No budget set" / $0 first and then change.
  const loading = transactionsLoading || incomeLoading;
  const loadError = transactionsError ?? incomeError;

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg md:text-xl font-semibold text-foreground">
            Hello, {user?.name || 'Demo User'} 👋
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Detailed breakdown of your spending
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <DateRangePicker value={period} onChange={setPeriod} align="end" />
        </div>
      </div>

      {loading ? (
        <SummarySkeleton />
      ) : loadError ? (
        <QueryError
          message={loadError}
          onRetry={() => Promise.all([refetchTransactions(), refetchIncome()])}
        />
      ) : (
        <div className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
                <CardTitle className="truncate text-xs sm:text-sm font-medium">
                  Total Spent
                </CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="truncate text-xl sm:text-2xl font-bold tabular-nums">
                  ${totalSpent.toFixed(2)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {percentOfBudget !== null
                    ? `${percentOfBudget.toFixed(1)}% of budget`
                    : isWholeMonth
                      ? 'No budget set for this month'
                      : 'Budgets are monthly'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
                <CardTitle className="truncate text-xs sm:text-sm font-medium">
                  Remaining
                </CardTitle>
                <TrendingUp className="h-4 w-4 text-success" />
              </CardHeader>
              <CardContent>
                <div
                  className={`truncate text-xl sm:text-2xl font-bold tabular-nums ${remaining !== null && remaining < 0 ? 'text-destructive' : 'text-success'}`}
                >
                  {remaining !== null ? `$${remaining.toFixed(2)}` : '—'}
                </div>
                <p className="text-xs text-muted-foreground">
                  {remaining === null
                    ? noBudgetNote
                    : remaining < 0
                      ? 'Over budget'
                      : 'Under budget'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
                <CardTitle className="truncate text-xs sm:text-sm font-medium">
                  Daily Average
                </CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="truncate text-xl sm:text-2xl font-bold tabular-nums">
                  ${dailyAverage.toFixed(2)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {activeDays} active day{activeDays !== 1 ? 's' : ''}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
                <CardTitle className="truncate text-xs sm:text-sm font-medium">
                  {isWholeMonth ? 'vs Last Month' : 'vs Previous Period'}
                </CardTitle>
                {vsLastMonthPct >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-destructive" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-success" />
                )}
              </CardHeader>
              <CardContent>
                <div
                  className={`truncate text-xl sm:text-2xl font-bold tabular-nums ${vsLastMonthPct >= 0 ? 'text-destructive' : 'text-success'}`}
                >
                  {previous ? (
                    <>
                      {vsLastMonthPct >= 0 ? '↗' : '↘'}{' '}
                      {Math.abs(vsLastMonthPct).toFixed(1)}%
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {!previous
                    ? 'Nothing to compare for all time'
                    : vsLastMonthPct >= 0
                      ? 'Increase'
                      : 'Decrease'}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Top Spending Categories */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart className="h-5 w-5" />
                Top Spending Categories
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {categories.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No spending recorded for {label}.
                </p>
              ) : (
                categories.map((category, index) => (
                  <div key={category.name} className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <span className="text-sm font-medium">
                          {index + 1}.
                        </span>
                        <div
                          className="w-3 h-3 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                          }}
                        />
                        <span className="truncate font-medium">
                          {category.name}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
                        <span className="text-sm font-medium tabular-nums">
                          ${category.amount.toFixed(2)}
                        </span>
                        <span className="text-xs sm:text-sm text-muted-foreground tabular-nums">
                          ({category.percentage.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <Progress value={category.percentage} className="h-2" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <SummaryTrends year={selected.year} month={selected.month} />

          {/* All Transactions */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                All Transactions ({totalTransactions})
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExport}
                  disabled={totalTransactions === 0}
                  className="flex flex-1 items-center gap-2 sm:flex-none"
                >
                  <Download className="h-4 w-4" />
                  Export
                </Button>
                <Button
                  size="sm"
                  onClick={handleSendToTelegram}
                  loading={sendingToTelegram}
                  className="flex flex-1 items-center gap-2 sm:flex-none"
                >
                  <Send className="h-4 w-4" />
                  {sendingToTelegram ? 'Sending…' : 'Send to Telegram'}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {/* Table Header (lg+) */}
              <div className="hidden lg:grid grid-cols-12 gap-4 py-3 border-b font-medium text-sm">
                <div className="col-span-3">Item Name</div>
                <div className="col-span-2">Amount</div>
                <div className="col-span-3">Category</div>
                <div className="col-span-2">Date</div>
                <div className="col-span-2">Time</div>
              </div>

              {/* Table Body */}
              <div className="divide-y">
                {currentTransactions.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    No transactions for {label}.
                  </div>
                ) : (
                  currentTransactions.map((transaction) => (
                    <div
                      key={transaction.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-3 items-center text-sm lg:grid-cols-12 lg:gap-4 lg:text-base"
                    >
                      <div className="min-w-0 truncate font-medium lg:col-span-3 lg:whitespace-normal">
                        {transaction.name}
                      </div>
                      <div className="text-right font-semibold tabular-nums lg:col-span-2 lg:text-left">
                        ${transaction.amount.toFixed(2)}
                      </div>
                      <div className="col-span-2 min-w-0 truncate text-xs text-muted-foreground lg:col-span-3 lg:text-base">
                        {transaction.category_name || 'Uncategorized'}
                      </div>
                      <div className="hidden text-muted-foreground lg:block lg:col-span-2">
                        {new Date(transaction.date).toLocaleDateString(
                          'en-US',
                          {
                            month: '2-digit',
                            day: '2-digit',
                          }
                        )}
                      </div>
                      <div className="hidden text-muted-foreground lg:block lg:col-span-2">
                        {transaction.time ||
                          new Date(transaction.date).toLocaleTimeString(
                            'en-US',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                            }
                          )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-col gap-3 mt-4 pt-4 border-t sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm text-muted-foreground text-center sm:text-left">
                    Showing {startIndex + 1} to{' '}
                    {Math.min(endIndex, totalTransactions)} of{' '}
                    {totalTransactions} transactions
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => goToPage(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <span className="text-sm font-medium">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => goToPage(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Automatic Telegram Report */}
      <Card className="bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="h-5 w-5 bg-blue-600 dark:bg-blue-500 rounded-full flex items-center justify-center shrink-0 mt-0.5">
              <Info className="h-3 w-3 text-white" />
            </div>
            <div>
              <h3 className="font-medium text-blue-900 dark:text-blue-300 mb-1">
                Automatic Telegram Report
              </h3>
              <p className="text-sm text-blue-700 dark:text-blue-300/90">
                Your monthly summary will be automatically sent to Telegram on
                the last day of each month if you haven&apos;t already sent it
                manually.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Spending Insights */}
      {!loading && totalSpent > 0 && (
        <Card className="bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-900">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="h-5 w-5 bg-green-600 dark:bg-green-500 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                <TrendingUp className="h-3 w-3 text-white" />
              </div>
              <div>
                <h3 className="font-medium text-green-900 dark:text-green-300 mb-1">
                  Spending Insights
                </h3>
                <p className="text-sm text-green-700 dark:text-green-300/90">
                  {percentOfBudget !== null &&
                    `You're using ${percentOfBudget.toFixed(1)}% of your budget. `}
                  {categories[0] &&
                    `Your biggest expense is ${categories[0].name} at $${categories[0].amount.toFixed(2)}. `}
                  {previous &&
                    `Your spending ${vsLastMonthPct >= 0 ? 'increased' : 'decreased'} by ${Math.abs(vsLastMonthPct).toFixed(1)}% compared to ${isWholeMonth ? 'last month' : 'the previous period'}.`}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** CSV file name part: `2026-12` for a month, else the days or `all-time`. */
function exportSuffix(period: DateRangeValue): string {
  if (period.preset === 'all') return 'all-time';
  const whole = wholeMonthOf(period);
  if (whole) return `${whole.year}-${pad(whole.month)}`;
  return `${dayKey(period.from)}_${dayKey(period.to)}`;
}

function SummarySkeleton() {
  return (
    <div className="space-y-4 md:space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
