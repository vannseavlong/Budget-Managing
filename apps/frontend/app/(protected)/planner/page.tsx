'use client';

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { PlannerHeader } from '@/components/planner/PlannerHeader';
import { MonthGrid, type DayStats } from '@/components/planner/MonthGrid';
import { MiniCalendarRail } from '@/components/planner/MiniCalendarRail';
import { SetPlanDialog } from '@/components/planner/SetPlanDialog';
import { DaySheet } from '@/components/planner/DaySheet';
import {
  formatMoney,
  formatMonthTitle,
  sourceHint,
} from '@/components/planner/format';
import { usePlans } from '@/hooks/usePlans';
import { useTransactions } from '@/hooks/useTransactions';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { errorMessage, showToast } from '@/hooks/useToast';
import {
  addDays,
  addMonths,
  dayKey,
  findPlan,
  hasPlanBetween,
  indexPlans,
  monthGrid,
  periodStartKey,
  planTone,
  plannedBetween,
  resolveDailyPlan,
  spentBetween,
  spentByDay,
  startOfWeek,
  transactionDayKey,
} from '@/lib/plan-math';
import type { Plan, PlanPeriod } from '@/types/plans';

/** Periods the Set plan dialog offers in Month view. */
const DIALOG_PERIODS: PlanPeriod[] = ['day', 'month'];

function endOfDay(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999
  );
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export default function PlannerPage() {
  const today = startOfToday();
  const todayKey = dayKey(today);
  const isDesktop = useMediaQuery('(min-width: 768px)');

  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selected, setSelected] = useState(today);
  const [planTarget, setPlanTarget] = useState<{
    period: PlanPeriod;
    date: Date;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const weeks = useMemo(
    () => monthGrid(month.getFullYear(), month.getMonth()),
    [month]
  );
  const gridFrom = weeks[0][0];
  const gridTo = weeks[weeks.length - 1][6];

  const {
    plans,
    loading: plansLoading,
    error: plansError,
    refetch: refetchPlans,
    savePlan,
    deletePlan,
  } = usePlans(dayKey(gridFrom), dayKey(gridTo));
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions(
    {
      // The grid's exact local days, so older months aren't cut off by
      // the newest-500 default
      date_from: gridFrom.toISOString(),
      date_to: endOfDay(gridTo).toISOString(),
    },
    { keepPreviousData: true }
  );

  const index = useMemo(() => indexPlans(plans), [plans]);
  const spent = useMemo(() => spentByDay(transactions), [transactions]);

  const getStats = (date: Date): DayStats => {
    const resolved = resolveDailyPlan(index, date);
    const daySpent = spent.get(dayKey(date)) ?? 0;
    return {
      planned: resolved.amount,
      spent: daySpent,
      source: resolved.source,
      tone: planTone(daySpent, resolved.amount, resolved.source !== null),
    };
  };

  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const monthPlanned = plannedBetween(index, month, monthEnd);
  const monthSpent = spentBetween(spent, month, monthEnd);
  const monthHasPlan = hasPlanBetween(index, month, monthEnd);

  const weekFrom = startOfWeek(selected);
  const weekTo = addDays(weekFrom, 6);
  const weekPlanned = plannedBetween(index, weekFrom, weekTo);
  const weekSpent = spentBetween(spent, weekFrom, weekTo);
  const weekHasPlan = hasPlanBetween(index, weekFrom, weekTo);
  const shortDay = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  /** Show a month; select today in the current month, else its 1st. */
  const showMonth = (date: Date) => {
    const first = new Date(date.getFullYear(), date.getMonth(), 1);
    setMonth(first);
    setSelected(
      first.getFullYear() === today.getFullYear() &&
        first.getMonth() === today.getMonth()
        ? today
        : first
    );
  };

  const selectDate = (date: Date) => {
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setSelected(date);
  };

  const handleDayClick = (date: Date) => {
    setSelected(date);
    if (isDesktop) setPlanTarget({ period: 'day', date });
    else setSheetOpen(true);
  };

  const handleSave = async (amount: number, note: string) => {
    if (!planTarget) return;
    try {
      await savePlan({
        period: planTarget.period,
        start_date: periodStartKey(planTarget.period, planTarget.date),
        amount,
        note,
      });
      showToast({ title: 'Plan saved' });
    } catch (err) {
      showToast({
        title: 'Failed to save plan',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const handleRemove = async (plan: Plan) => {
    try {
      await deletePlan(plan.id);
      showToast({ title: 'Plan removed' });
    } catch (err) {
      showToast({
        title: 'Failed to remove plan',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const error = plansError ?? transactionsError;
  const loading = plansLoading || transactionsLoading;

  const targetPlan = planTarget
    ? findPlan(index, planTarget.period, planTarget.date)
    : undefined;
  const targetHint =
    planTarget?.period === 'day'
      ? (() => {
          const r = resolveDailyPlan(index, planTarget.date);
          return r.source
            ? `Now ${formatMoney(r.amount)} from the ${sourceHint(r.source).toLowerCase()}. A day plan replaces it for this day.`
            : undefined;
        })()
      : undefined;

  const selectedKey = dayKey(selected);
  const selectedTransactions = transactions.filter(
    (t) => transactionDayKey(t.date) === selectedKey
  );

  const subtitle =
    loading || error
      ? 'Plan how much you want to spend'
      : monthHasPlan
        ? `Planned ${formatMoney(monthPlanned)} · Spent ${formatMoney(monthSpent)}`
        : `No plan yet · Spent ${formatMoney(monthSpent)}`;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:space-y-6 md:p-6">
      <PlannerHeader
        title={formatMonthTitle(month)}
        subtitle={subtitle}
        view="month"
        enabledViews={['month']}
        onViewChange={() => undefined}
        onPrev={() => showMonth(addMonths(month, -1))}
        onNext={() => showMonth(addMonths(month, 1))}
        onToday={() => showMonth(today)}
        onTitleClick={() => setPlanTarget({ period: 'month', date: month })}
      />

      <div className="lg:flex lg:items-start lg:gap-6">
        <aside className="hidden w-72 shrink-0 lg:block">
          <MiniCalendarRail
            month={month}
            selected={selected}
            onSelect={selectDate}
            onMonthChange={showMonth}
            week={{
              label: `${shortDay(weekFrom)} – ${shortDay(weekTo)}`,
              planned: weekPlanned,
              spent: weekSpent,
              hasPlan: weekHasPlan,
              tone: planTone(weekSpent, weekPlanned, weekHasPlan),
            }}
          />
        </aside>

        <div className="min-w-0 flex-1">
          {error ? (
            <QueryError
              message={error}
              onRetry={() =>
                Promise.all([refetchPlans(), refetchTransactions()])
              }
            />
          ) : loading ? (
            <div aria-busy="true" className="space-y-2">
              <Skeleton className="h-8 rounded-lg" />
              <Skeleton className="h-[22rem] rounded-xl md:h-[32rem]" />
            </div>
          ) : (
            <MonthGrid
              weeks={weeks}
              monthIndex={month.getMonth()}
              todayKey={todayKey}
              selectedKey={selectedKey}
              getStats={getStats}
              onDayClick={handleDayClick}
              compact={!isDesktop}
            />
          )}
        </div>
      </div>

      {/* Floating "Set plan" button, clear of the mobile bottom nav */}
      <Button
        size="icon-lg"
        aria-label="Set plan"
        onClick={() => setPlanTarget({ period: 'day', date: selected })}
        disabled={loading || !!error}
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 rounded-full shadow-lg md:bottom-6 md:right-6"
      >
        <Plus className="h-5 w-5" />
      </Button>

      {!isDesktop && (
        <DaySheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          date={selected}
          stats={getStats(selected)}
          transactions={selectedTransactions}
          onSetPlan={() => {
            setSheetOpen(false);
            setPlanTarget({ period: 'day', date: selected });
          }}
        />
      )}

      <SetPlanDialog
        open={planTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPlanTarget(null);
        }}
        date={planTarget?.date ?? selected}
        period={planTarget?.period ?? 'day'}
        periods={DIALOG_PERIODS}
        onPeriodChange={(period) =>
          setPlanTarget((t) => (t ? { ...t, period } : t))
        }
        plan={targetPlan}
        hint={targetHint}
        onSave={handleSave}
        onRemove={handleRemove}
      />
    </div>
  );
}
