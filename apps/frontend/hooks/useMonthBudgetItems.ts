import useSWR from 'swr';
import BudgetsService, { Budget, BudgetItem } from '@/lib/budgets-service';

const NO_ITEMS: BudgetItem[] = [];

/**
 * Read-only budget items for one month, with their category ids (the
 * budget page's `useBudget` maps items to a UI shape without them). Shares
 * the `['budgets', year, month]` cache entry with `useBudget`; the items
 * use their own key because the stored shape differs.
 */
export function useMonthBudgetItems(year: number, month: number) {
  const {
    data: budgets,
    error: budgetsError,
    mutate: mutateBudgets,
  } = useSWR<Budget[]>(['budgets', year, month], () =>
    BudgetsService.getBudgets({ year, month })
  );
  const budget = budgets?.[0] ?? null;

  const {
    data: itemsData,
    error: itemsError,
    mutate: mutateItems,
  } = useSWR<BudgetItem[]>(
    budget ? ['summary-budget-items', budget.id] : null,
    () => BudgetsService.getBudgetItems(budget!.id)
  );

  const loading =
    (budgets === undefined && !budgetsError) ||
    (budget !== null && itemsData === undefined && !itemsError);
  const fetchError =
    (budgets === undefined && budgetsError) ||
    (budget !== null && itemsData === undefined && itemsError) ||
    null;

  return {
    budget,
    items: itemsData ?? NO_ITEMS,
    loading,
    error: fetchError
      ? fetchError instanceof Error
        ? fetchError.message
        : 'Failed to load budget'
      : null,
    refetch: async () => {
      await mutateBudgets();
      if (budget) await mutateItems();
    },
  };
}

export default useMonthBudgetItems;
