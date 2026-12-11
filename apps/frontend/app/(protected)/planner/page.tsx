'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { PlannerHeader } from '@/components/planner/PlannerHeader';
import { MonthGrid, type DayStats } from '@/components/planner/MonthGrid';
import { MiniCalendarRail } from '@/components/planner/MiniCalendarRail';
import { SetPlanDialog } from '@/components/planner/SetPlanDialog';
import { DaySheet } from '@/components/planner/DaySheet';
import { WeekView } from '@/components/planner/WeekView';
import { DayView } from '@/components/planner/DayView';
import {
  formatLongDate,
  formatMoney,
  formatMonthTitle,
  formatShortDate,
  formatWeekTitle,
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
  parseDayKey,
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

/** Periods the Set plan dialog can switch between. */
const DIALOG_PERIODS: PlanPeriod[] = ['day', 'week', 'month'];

/** The `?view=` search param keeps the view across reloads and links. */
const VIEW_PARAM = 'view';
const DEFAULT_VIEW: PlanPeriod = 'month';

function parseView(value: string | null): PlanPeriod {
  return value === 'day' || value === 'week' || value === 'month'
    ? value
    : DEFAULT_VIEW;
}

/** Write the view into the URL without a navigation or a history entry. */
function writeViewParam(view: PlanPeriod) {
  const url = new URL(window.location.href);
  url.searchParams.set(VIEW_PARAM, view);
  window.history.replaceState(window.history.state, '', url);
}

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
  // useSearchParams needs a Suspense boundary to build.
  return (
    <Suspense fallback={null}>
      <PlannerContent />
    </Suspense>
  );
}

function PlannerContent() {
  const today = startOfToday();
  const todayKey = dayKey(today);
  const isDesktop = useMediaQuery('(min-width: 768px)');

  const viewParam = parseView(useSearchParams().get(VIEW_PARAM));
  const [view, setViewState] = useState<PlanPeriod>(viewParam);
  // Follow the URL when it changes underneath us (back/forward, a link).
  useEffect(() => setViewState(viewParam), [viewParam]);
  const setView = (next: PlanPeriod) => {
    setViewState(next);
    writeViewParam(next);
  };
  // The one selected day; every view shows the period that contains it, so
  // it carries across view switches.
  const [selected, setSelected] = useState(today);
  const month = useMemo(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1),
    [selected]
  );
  const [planTarget, setPlanTarget] = useState<{
    period: PlanPeriod;
    date: Date;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const weeks = useMemo(
    () => monthGrid(month.getFullYear(), month.getMonth()),
    [month]
  );
  const weekFrom = startOfWeek(selected);
  const weekTo = addDays(weekFrom, 6);
  const weekKey = dayKey(weekFrom);
  const weekDays = useMemo(() => {
    const monday = parseDayKey(weekKey);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [weekKey]);

  // Every view loads the whole month grid around the selected day: the
  // week and the day (and the rail's "This week's plan") always fall inside
  // it, and stepping within a month needs no new request.
  const rangeFrom = weeks[0][0];
  const rangeTo = weeks[weeks.length - 1][6];

  const {
    plans,
    loading: plansLoading,
    isStale: plansStale,
    error: plansError,
    refetch: refetchPlans,
    savePlan,
    deletePlan,
  } = usePlans(dayKey(rangeFrom), dayKey(rangeTo));
  const {
    transactions,
    loading: transactionsLoading,
    isStale: transactionsStale,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions(
    {
      // The grid's local days (so older months aren't cut off by the
      // newest-500 default), padded a day each side: the API compares bare
      // YYYY-MM-DD dates as UTC midnight, which drops edge days west of
      // UTC. spentByDay buckets by exact local day, so the extra rows are
      // simply never shown.
      date_from: addDays(rangeFrom, -1).toISOString(),
      date_to: endOfDay(addDays(rangeTo, 1)).toISOString(),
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

  const weekPlanned = plannedBetween(index, weekFrom, weekTo);
  const weekSpent = spentBetween(spent, weekFrom, weekTo);
  const weekHasPlan = hasPlanBetween(index, weekFrom, weekTo);

  /** Show a month; select today in the current month, else its 1st. */
  const showMonth = (date: Date) => {
    const first = new Date(date.getFullYear(), date.getMonth(), 1);
    setSelected(
      first.getFullYear() === today.getFullYear() &&
        first.getMonth() === today.getMonth()
        ? today
        : first
    );
  };

  const step = (direction: 1 | -1) => {
    if (view === 'month') showMonth(addMonths(month, direction));
    else setSelected(addDays(selected, direction * (view === 'week' ? 7 : 1)));
  };

  const goToday = () => setSelected(today);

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
  // Stale: the previous month is still on screen while this one loads.
  // Show the skeleton rather than its numbers under the new title.
  const loading =
    plansLoading || transactionsLoading || plansStale || transactionsStale;

  const targetPlan = planTarget
    ? findPlan(index, planTarget.period, planTarget.date)
    : undefined;
  const targetHint = (() => {
    if (planTarget?.period === 'day') {
      const r = resolveDailyPlan(index, planTarget.date);
      return r.source
        ? `Now ${formatMoney(r.amount)} from the ${sourceHint(r.source).toLowerCase()}. A day plan replaces it for this day.`
        : undefined;
    }
    if (planTarget?.period === 'week') {
      const from = startOfWeek(planTarget.date);
      const to = addDays(from, 6);
      return hasPlanBetween(index, from, to)
        ? `Now ${formatMoney(plannedBetween(index, from, to))} this week from other plans. A week plan replaces the month plan here; day plans still win.`
        : undefined;
    }
    return undefined;
  })();

  const selectedKey = dayKey(selected);
  const selectedTransactions = transactions.filter(
    (t) => transactionDayKey(t.date) === selectedKey
  );

  const selectedStats = getStats(selected);
  const summary =
    view === 'month'
      ? { planned: monthPlanned, spent: monthSpent, hasPlan: monthHasPlan }
      : view === 'week'
        ? { planned: weekPlanned, spent: weekSpent, hasPlan: weekHasPlan }
        : {
            planned: selectedStats.planned,
            spent: selectedStats.spent,
            hasPlan: selectedStats.source !== null,
          };
  const subtitle =
    loading || error
      ? 'Plan how much you want to spend'
      : summary.hasPlan
        ? `Planned ${formatMoney(summary.planned)} · Spent ${formatMoney(summary.spent)}`
        : `No plan yet · Spent ${formatMoney(summary.spent)}`;

  const title =
    view === 'month'
      ? formatMonthTitle(month)
      : view === 'week'
        ? formatWeekTitle(weekFrom)
        : formatLongDate(selected);

  const openDayPlan = () => setPlanTarget({ period: 'day', date: selected });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:space-y-6 md:p-6">
      <PlannerHeader
        title={title}
        subtitle={subtitle}
        view={view}
        onViewChange={setView}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onToday={goToday}
        onTitleClick={() => setPlanTarget({ period: view, date: selected })}
        titleDisabled={loading || !!error}
      />

      <div className="lg:flex lg:items-start lg:gap-6">
        <aside className="hidden w-72 shrink-0 lg:block">
          <MiniCalendarRail
            month={month}
            selected={selected}
            onSelect={setSelected}
            onMonthChange={showMonth}
            loading={loading || !!error}
            week={{
              label: `${formatShortDate(weekFrom)} – ${formatShortDate(weekTo)}`,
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
            view === 'month' ? (
              <div aria-busy="true" className="space-y-2">
                <Skeleton className="h-8 rounded-lg" />
                <Skeleton className="h-[22rem] rounded-xl md:h-[32rem]" />
              </div>
            ) : view === 'week' ? (
              <div aria-busy="true" className="space-y-3">
                <Skeleton className="h-[26rem] rounded-xl md:h-44" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
            ) : (
              <div aria-busy="true" className="space-y-3">
                <Skeleton className="h-44 rounded-xl" />
                <Skeleton className="h-48 rounded-xl" />
              </div>
            )
          ) : view === 'week' ? (
            <WeekView
              days={weekDays}
              todayKey={todayKey}
              selectedKey={selectedKey}
              getStats={getStats}
              onDayClick={handleDayClick}
              total={{
                planned: weekPlanned,
                spent: weekSpent,
                hasPlan: weekHasPlan,
                tone: planTone(weekSpent, weekPlanned, weekHasPlan),
              }}
              weekPlan={findPlan(index, 'week', selected)}
              onSetWeekPlan={() =>
                setPlanTarget({ period: 'week', date: selected })
              }
              compact={!isDesktop}
            />
          ) : view === 'day' ? (
            <DayView
              stats={selectedStats}
              dayPlan={findPlan(index, 'day', selected)}
              transactions={selectedTransactions}
              onSetPlan={openDayPlan}
            />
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
        onClick={() =>
          setPlanTarget({
            period: view === 'week' ? 'week' : 'day',
            date: selected,
          })
        }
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
          stats={selectedStats}
          transactions={selectedTransactions}
          onSetPlan={() => {
            setSheetOpen(false);
            openDayPlan();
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
