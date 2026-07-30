import useSWR from 'swr';
import { GoalsService } from '@/lib/goals-service';
import type { Goal, CreateGoalRequest, UpdateGoalRequest } from '@/types/goals';

const GOALS_KEY = 'goals';

export function useGoals() {
  const {
    data: goals = [],
    error,
    isLoading,
    mutate,
  } = useSWR<Goal[]>(GOALS_KEY, () => GoalsService.getGoals());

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
    loading: isLoading,
    error: error instanceof Error ? error.message : null,
    refetch: () => mutate(),
    createGoal,
    updateGoal,
    deleteGoal,
  };
}

export default useGoals;
