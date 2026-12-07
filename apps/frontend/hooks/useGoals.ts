import useSWR from 'swr';
import { GoalsService } from '@/lib/goals-service';
import type { Goal, CreateGoalRequest, UpdateGoalRequest } from '@/types/goals';

const GOALS_KEY = 'goals';

const NO_GOALS: Goal[] = [];

export function useGoals() {
  const { data, error, mutate } = useSWR<Goal[]>(GOALS_KEY, () =>
    GoalsService.getGoals()
  );
  const goals = data ?? NO_GOALS;
  // Loading only until the first data (or a final error) arrives; later
  // revalidations keep showing the data we have.
  const loading = data === undefined && !error;

  const createGoal = async (payload: CreateGoalRequest) => {
    const created = await GoalsService.createGoal(payload);
    mutate((prev = []) => [...prev, created], { revalidate: false });
    return created;
  };

  const updateGoal = async (id: string, payload: UpdateGoalRequest) => {
    const updated = await GoalsService.updateGoal(id, payload);
    mutate((prev = []) => prev.map((g) => (g.id === id ? updated : g)), {
      revalidate: false,
    });
    return updated;
  };

  const deleteGoal = async (id: string) => {
    await GoalsService.deleteGoal(id);
    mutate((prev = []) => prev.filter((g) => g.id !== id), {
      revalidate: false,
    });
  };

  return {
    goals,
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
    createGoal,
    updateGoal,
    deleteGoal,
  };
}

export default useGoals;
