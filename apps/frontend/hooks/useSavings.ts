import useSWR, { useSWRConfig } from 'swr';
import { SavingsService } from '@/lib/savings-service';
import type {
  CreateSavingsEntryRequest,
  CreateSavingsGoalRequest,
  SavingsGoal,
  SavingsGoalWithEntries,
  SavingsStatus,
  UpdateSavingsEntryRequest,
  UpdateSavingsGoalRequest,
} from '@/types/savings';

const SAVINGS = 'savings';
const NO_GOALS: SavingsGoal[] = [];

const listKey = (status: SavingsStatus) => [SAVINGS, 'list', status] as const;
const goalKey = (id: string) => [SAVINGS, 'goal', id] as const;

const isSavingsKey = (key: unknown) => Array.isArray(key) && key[0] === SAVINGS;

/**
 * Caches a "count as spending" expense lives in: transaction lists, and
 * categories (the first one creates the "Savings" category).
 */
const isSpendingKey = (key: unknown) =>
  key === 'categories' ||
  (Array.isArray(key) &&
    (key[0] === 'transactions' || key[0] === 'transactions-range'));

function loadError(data: unknown, error: unknown): string | null {
  // Only a failed first load is reported; a failed background refresh
  // keeps showing the data we have.
  if (data !== undefined || !error) return null;
  return error instanceof Error ? error.message : 'Failed to load';
}

/**
 * Savings pots with one status, plus every write. Writes patch the shown
 * list with the server's goal right away (a pot whose status changed leaves
 * this list), then revalidate every savings list and pot so balances, the
 * other status tabs and open entry lists catch up.
 */
export function useSavingsGoals(status: SavingsStatus) {
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useSWR<SavingsGoal[]>(listKey(status), () =>
    SavingsService.getGoals(status)
  );

  const refreshAll = () => mutateAll(isSavingsKey);
  // Entry writes and pot deletes may add, change or remove linked expenses.
  const refreshSpending = () => mutateAll(isSpendingKey);

  const applyGoal = (goal: SavingsGoal) => {
    mutate(
      (prev = []) => {
        const others = prev.filter((g) => g.id !== goal.id);
        if (goal.status !== status) return others;
        return prev.some((g) => g.id === goal.id)
          ? prev.map((g) => (g.id === goal.id ? goal : g))
          : [...prev, goal];
      },
      { revalidate: false }
    );
    void refreshAll();
  };

  const createGoal = async (payload: CreateSavingsGoalRequest) => {
    const created = await SavingsService.createGoal(payload);
    applyGoal(created);
    return created;
  };

  const updateGoal = async (id: string, payload: UpdateSavingsGoalRequest) => {
    const updated = await SavingsService.updateGoal(id, payload);
    applyGoal(updated);
    return updated;
  };

  const deleteGoal = async (id: string) => {
    const result = await SavingsService.deleteGoal(id);
    mutate((prev = []) => prev.filter((g) => g.id !== id), {
      revalidate: false,
    });
    void refreshAll();
    if (result.deleted_transactions > 0) void refreshSpending();
    return result;
  };

  const createEntry = async (
    goalId: string,
    payload: CreateSavingsEntryRequest
  ) => {
    const result = await SavingsService.createEntry(goalId, payload);
    applyGoal(result.goal);
    if (result.transaction) void refreshSpending();
    return result;
  };

  const updateEntry = async (
    goalId: string,
    entryId: string,
    payload: UpdateSavingsEntryRequest
  ) => {
    const result = await SavingsService.updateEntry(goalId, entryId, payload);
    applyGoal(result.goal);
    if (result.entry.transaction_id) void refreshSpending();
    return result;
  };

  const deleteEntry = async (goalId: string, entryId: string) => {
    const result = await SavingsService.deleteEntry(goalId, entryId);
    applyGoal(result.goal);
    if (result.deleted_transaction) void refreshSpending();
    return result;
  };

  return {
    goals: data ?? NO_GOALS,
    loading: data === undefined && !error,
    error: loadError(data, error),
    refetch: () => mutate(),
    createGoal,
    updateGoal,
    deleteGoal,
    createEntry,
    updateEntry,
    deleteEntry,
  };
}

/** One pot with its entries (newest first); pass null to skip loading. */
export function useSavingsGoal(id: string | null) {
  const { data, error, mutate } = useSWR<SavingsGoalWithEntries>(
    id ? goalKey(id) : null,
    () => SavingsService.getGoal(id as string)
  );
  return {
    goal: data ?? null,
    loading: id !== null && data === undefined && !error,
    error: loadError(data, error),
    refetch: () => mutate(),
  };
}

export default useSavingsGoals;
