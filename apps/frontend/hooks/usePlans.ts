import useSWR from 'swr';
import { PlansService } from '@/lib/plans-service';
import type { Plan, UpsertPlanRequest } from '@/types/plans';

const NO_PLANS: Plan[] = [];

/**
 * Spending plans overlapping `from`..`to` (inclusive `YYYY-MM-DD`).
 * Saves and deletes update the cached list in place.
 */
export function usePlans(from: string, to: string) {
  const { data, error, mutate } = useSWR<Plan[]>(['plans', from, to], () =>
    PlansService.getPlans(from, to)
  );
  const plans = data ?? NO_PLANS;
  // Loading only until the first data (or a final error) arrives; later
  // revalidations keep showing the data we have.
  const loading = data === undefined && !error;

  /** Creates or replaces the plan for (period, start of period). */
  const savePlan = async (payload: UpsertPlanRequest) => {
    const saved = await PlansService.upsertPlan(payload);
    mutate(
      (prev = []) => [
        ...prev.filter(
          (p) =>
            p.id !== saved.id &&
            !(p.period === saved.period && p.start_date === saved.start_date)
        ),
        saved,
      ],
      { revalidate: false }
    );
    return saved;
  };

  const deletePlan = async (id: string) => {
    await PlansService.deletePlan(id);
    mutate((prev = []) => prev.filter((p) => p.id !== id), {
      revalidate: false,
    });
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
