import useSWR, { unstable_serialize, useSWRConfig } from 'swr';
import { PlansService } from '@/lib/plans-service';
import type { Plan, UpsertPlanRequest } from '@/types/plans';

const NO_PLANS: Plan[] = [];

/**
 * Spending plans overlapping `from`..`to` (inclusive `YYYY-MM-DD`).
 * Saves and deletes update every cached plans range in place (the
 * dashboard chart, for one, keeps its own range).
 */
export function usePlans(from: string, to: string) {
  const { mutate: mutateAll, cache } = useSWRConfig();
  const key = ['plans', from, to];
  const { data, error, mutate } = useSWR<Plan[]>(
    key,
    () => PlansService.getPlans(from, to),
    // Keep the last month on screen while ‹ › loads the next one
    { keepPreviousData: true }
  );
  const plans = data ?? NO_PLANS;
  // Loading only until the first data (or a final error) arrives; later
  // revalidations keep showing the data we have.
  const loading = data === undefined && !error;
  // keepPreviousData: rows on screen that belong to the previous key while
  // this key's first load is still in flight. Don't present them as fact.
  const hasOwnData = cache.get(unstable_serialize(key))?.data !== undefined;
  const isStale = data !== undefined && !hasOwnData;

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
    isStale,
    // A failed refresh of data this range already has keeps showing it.
    // A failed load of a new range is reported even though the previous
    // range is still on screen (keepPreviousData).
    error:
      error && !hasOwnData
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
