import { useEffect, useMemo, useState } from 'react';
import { unstable_serialize, useSWRConfig } from 'swr';
import { usePlans } from '@/hooks/usePlans';
import { useTransactions } from '@/hooks/useTransactions';
import { dayKey, parseDayKey } from '@/lib/plan-math';
import { buildPlanVsActualSeries } from '@/lib/plan-chart';

/**
 * Today's local day as `YYYY-MM-DD`. Moves on at midnight, and is checked
 * again when the tab comes back into view (timers sleep with the device).
 */
export function useTodayKey(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));

  useEffect(() => {
    const update = () => setToday(dayKey(new Date()));
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1
    );
    const timer = window.setTimeout(
      update,
      nextMidnight.getTime() - now.getTime() + 1000
    );
    const onVisible = () => {
      if (document.visibilityState === 'visible') update();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', update);
    };
  }, [today]);

  return today;
}

/**
 * Plans and spending for one month, as the Plan vs Actual chart's series.
 * `month` is 1-12. Loads transactions for the month's exact local days
 * (like the planner), so an older month is never cut off by the
 * newest-rows default.
 */
export function usePlanVsActual(year: number, month: number) {
  const monthIndex = month - 1;
  const first = new Date(year, monthIndex, 1);
  const last = new Date(year, monthIndex + 1, 0);
  const from = dayKey(first);
  const to = dayKey(last);

  const {
    plans,
    error: plansError,
    refetch: refetchPlans,
  } = usePlans(from, to);
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refetch: refetchTransactions,
  } = useTransactions({
    // The backend filters by date before paging (newest first, at most
    // 500 a page), so the cap only bites past 500 transactions in one
    // month; the oldest days of such a month would be missing.
    date_from: first.toISOString(),
    date_to: new Date(year, monthIndex + 1, 0, 23, 59, 59, 999).toISOString(),
  });

  // usePlans keeps the previous range's plans on screen while a new one
  // loads; the chart counts as loading until this month's plans are in, so
  // it never draws another month's plans (or "no plans") for a moment.
  const { cache } = useSWRConfig();
  const plansLoaded =
    cache.get(unstable_serialize(['plans', from, to]))?.data !== undefined;

  const error = plansError ?? transactionsError;
  const loading = !error && (!plansLoaded || transactionsLoading);

  const todayKey = useTodayKey();
  const series = useMemo(
    () =>
      buildPlanVsActualSeries(
        year,
        monthIndex,
        plans,
        transactions,
        parseDayKey(todayKey)
      ),
    [year, monthIndex, plans, transactions, todayKey]
  );

  return {
    series,
    loading,
    error,
    refetch: () => Promise.all([refetchPlans(), refetchTransactions()]),
  };
}

export default usePlanVsActual;
