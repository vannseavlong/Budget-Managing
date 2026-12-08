import useSWR, { useSWRConfig } from 'swr';
import { PlansService } from '@/lib/plans-service';
import type { Plan, UpsertPlanRequest } from '@/types/plans';

const NO_PLANS: Plan[] = [];

/**
 * Spending plans overlapping `from`..`to` (inclusive `YYYY-MM-DD`).
 * Saves and deletes update every cached plans range in place (the
 * dashboard chart, for one, keeps its own range).
 */
export function usePlans(from: string, to: string) {
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useSWR<Plan[]>(
    ['plans', from, to],
    () => PlansService.getPlans(from, to),
    // Keep the last month on screen while ‹ › loads the next one
    { keepPreviousData: true }
  );
  const plans = data ?? NO_PLANS;
  // Loading only until the first data (or a final error) arrives; later
  // revalidations keep showing the data we have.
  const loading = data === undefined && !error;

  const updateAllRanges = (update: (prev: Plan[]) => Plan[]) =>
    mutateAll<Plan[]>(
      (key) => Array.isArray(key) && key[0] === 'plans',
      (prev) => (prev ? update(prev) : prev),
      { revalidate: false }
    );

  /** Creates or replaces the plan for (period, start of period). */
  const savePlan = async (payload: UpsertPlanRequest) => {
    const saved = await PlansService.upsertPlan(payload);
    // Every cached range gets the plan; a range it doesn't overlap just
    // carries it harmlessly (plan-math only looks plans up by date).
    updateAllRanges((prev) => [
      ...prev.filter(
        (p) =>
          p.id !== saved.id &&
          !(p.period === saved.period && p.start_date === saved.start_date)
      ),
      saved,
    ]);
    return saved;
  };

  const deletePlan = async (id: string) => {
    await PlansService.deletePlan(id);
    updateAllRanges((prev) => prev.filter((p) => p.id !== id));
  };

  return {
    plans,
    loading,
    // Only a failed first load is reported; if we already have data, a
    // failed background refresh keeps showing it.
    error:
      data === undefined && error
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
    savePlan,
    deletePlan,
  };
}

export default usePlans;
