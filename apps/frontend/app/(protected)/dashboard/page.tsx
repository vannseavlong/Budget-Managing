'use client';

import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useProtectedRoute } from '@/hooks/useProtectedRoute';
import { useTransactions } from '@/hooks/useTransactions';
import {
  transactionsInRange,
  totalAmount,
  categoryBreakdown,
  monthlyTrend,
  monthLabel,
} from '@/lib/transaction-stats';
import { usePeriod } from '@/hooks/usePeriod';
import { monthOfPeriod } from '@/components/providers/period-provider';
import { periodLabel, wholeMonthOf } from '@/lib/date-range';
import { useIncomeSum } from '@/hooks/useIncomes';
import { QueryError } from '@/components/common/QueryError';
import { DashboardHeroCard } from '@/components/common/DashboardHeroCard';
import { DashboardSkeleton } from '@/components/common/DashboardSkeleton';
import { DashboardStatCard } from '@/components/common/DashboardStatCard';
import { DashboardChartCard } from '@/components/common/DashboardChartCard';
import { SpendingPieChart } from '@/components/charts/SpendingPieChart';
import { MonthlyTrendChart } from '@/components/charts/MonthlyTrendChart';
import { PlanVsActualCard } from '@/components/charts/PlanVsActualChart';
import { usePlanVsActual } from '@/hooks/usePlanVsActual';
import { useMonthSavingsDebt } from '@/hooks/useMonthSavingsDebt';
import { DashboardSavingsDebtCard } from '@/components/common/DashboardSavingsDebtCard';
import { DollarSign, Receipt, TrendingUp } from 'lucide-react';
import { DateRangePicker } from '@/components/common/DateRangePicker';

const CATEGORY_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export default function DashboardPage() {
  const { user } = useAuth();
  useProtectedRoute();
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions();

  // Shared with Tracker and Summary. Spending follows the range; income,
  // the plan chart and savings/debt are monthly, so they show the month the
  // range ends in (this month for All time), and the budget hero compares
  // against income only when the range is a whole month.
  const { period, setPeriod } = usePeriod();
  const selected = useMemo(() => {
    const { year, month } = monthOfPeriod(period);
    return { year, month, label: monthLabel(year, month) };
  }, [period]);
  const isWholeMonth = wholeMonthOf(period) !== null;
  const rangeLabel = periodLabel(period);

  const {
    total: incomeSum,
    loading: incomeLoading,
    error: incomeError,
    refetch: refetchIncome,
  } = useIncomeSum(selected.year, selected.month);

  const planChart = usePlanVsActual(selected.year, selected.month);
  // Loads alongside the rest; shows its own skeleton and errors in its row.
  const savingsDebt = useMonthSavingsDebt(selected.year, selected.month);

  const monthTransactions = useMemo(
    () => transactionsInRange(transactions, period),
    [transactions, period]
  );

  const totalSpent = totalAmount(monthTransactions);
  const activeDays = new Set(
    monthTransactions.map((t) => new Date(t.date).toDateString())
  ).size;
  const dailyAverage = activeDays > 0 ? totalSpent / activeDays : 0;

  const breakdown = categoryBreakdown(monthTransactions).slice(0, 4);
  const spendingData = breakdown.map((entry, index) => ({
    name: entry.name,
    value: entry.amount,
    percentage: Math.round(entry.percentage),
    color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
  }));

  const monthlyData = monthlyTrend(transactions, 4);

  const hasBudget = isWholeMonth && incomeSum !== undefined && incomeSum > 0;
  const remaining = hasBudget ? (incomeSum as number) - totalSpent : null;
  const percentage = hasBudget
    ? Math.min((totalSpent / (incomeSum as number)) * 100, 100)
    : 0;

  // Wait for both spending and income before showing numbers, so the
  // hero card never shows "Not set" / $0 and then jumps to the real values.
  // The plan chart loads in the same pass (its errors stay in its card).
  const loading = transactionsLoading || incomeLoading || planChart.loading;
  const loadError = transactionsError ?? incomeError;

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg md:text-xl font-semibold text-foreground">
            Hello, {user?.name || 'Demo User'} 👋
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <DateRangePicker value={period} onChange={setPeriod} align="end" />
        </div>
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : loadError ? (
        <QueryError
          message={loadError}
          onRetry={() => Promise.all([refetchTransactions(), refetchIncome()])}
        />
      ) : (
        <div className="space-y-4 md:space-y-6">
          {/* Hero Card */}
          <DashboardHeroCard
            title={isWholeMonth ? 'Monthly Budget' : `Spent · ${rangeLabel}`}
            amount={`$${totalSpent.toFixed(2)}`}
            totalBudget={
              hasBudget
                ? `$${(incomeSum as number).toFixed(0)}`
                : isWholeMonth
                  ? 'Not set'
                  : '—'
            }
            remaining={
              remaining !== null
                ? `$${Math.abs(remaining).toFixed(2)} ${remaining < 0 ? 'over' : 'remaining'}`
                : isWholeMonth
                  ? 'Set an income for this month to track this'
                  : 'Budgets are monthly. Pick a month to compare with income.'
            }
            percentage={Math.round(percentage)}
            className="col-span-full"
          />

          {/* Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            <DashboardStatCard
              title="Daily Average"
              value={`$${dailyAverage.toFixed(0)}`}
              icon={DollarSign}
            />
            <DashboardStatCard
              title="Transactions"
              value={monthTransactions.length}
              icon={Receipt}
            />
            <DashboardStatCard
              title="Top Category"
              value={breakdown[0]?.name || 'None yet'}
              icon={TrendingUp}
              className="col-span-2 lg:col-span-1"
            />
          </div>

          {/* Saved / Debt paid this month */}
          <DashboardSavingsDebtCard state={savingsDebt} />

          {/* Plan vs Actual */}
          <PlanVsActualCard
            series={planChart.series}
            monthLabel={selected.label}
            error={planChart.error}
            onRetry={planChart.refetch}
          />

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            {/* Spending by Category */}
            <DashboardChartCard title="Spending by Category">
              {spendingData.length === 0 ? (
                <div className="h-70 md:h-80 flex items-center justify-center text-sm text-muted-foreground">
                  No spending recorded for {rangeLabel}.
                </div>
              ) : (
                <SpendingPieChart data={spendingData} />
              )}
            </DashboardChartCard>

            {/* Monthly Trend */}
            <DashboardChartCard title="Monthly Trend">
              <MonthlyTrendChart data={monthlyData} />
            </DashboardChartCard>
          </div>
        </div>
      )}
    </div>
  );
}
