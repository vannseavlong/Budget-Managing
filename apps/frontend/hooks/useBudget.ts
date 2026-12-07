import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import BudgetsService, { Budget } from '@/lib/budgets-service';

type UiBudgetItem = {
  id: string;
  name: string;
  cost: number;
  spent: number;
  status: 'Spent' | 'Not Yet';
};

// Stable reference for "no data yet". A fresh `= []` default in the SWR
// destructure below would be a new array every render, which makes any
// consumer effect depending on `items` re-fire (and setState) forever.
const NO_ITEMS: UiBudgetItem[] = [];

async function fetchBudgetItems(budgetId: string): Promise<UiBudgetItem[]> {
  // Try to fetch items; if empty, retry once after a short delay to
  // tolerate eventual consistency in Google Sheets reads.
  let resp = await BudgetsService.getBudgetItems(budgetId);
  if ((!resp || resp.length === 0) && process.env.NODE_ENV !== 'test') {
    await new Promise((r) => setTimeout(r, 300));
    resp = await BudgetsService.getBudgetItems(budgetId);
  }

  return (resp || []).map(
    (it) =>
      ({
        id: it.id,
        name: it.category_name,
        cost: Number(it.amount) || 0,
        spent: Number(it.spent) || 0,
        status:
          Number(it.spent) && Number(it.spent) > 0 ? 'Spent' : 'Not Yet',
      }) as UiBudgetItem
  );
}

export function useBudget() {
  const {
    data: budgets = [],
    error: budgetsError,
    isLoading: budgetsLoading,
    mutate: mutateBudgets,
  } = useSWR<Budget[]>('budgets', () => BudgetsService.getBudgets());

  const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(
    null
  );
  const [mutationError, setMutationError] = useState<string | null>(null);

  // Select the latest budget once, on first load only. This must not
  // re-fire every time selectedBudgetId goes back to null (e.g. a caller
  // explicitly clearing selection because the current month has no
  // budget yet) — otherwise it would immediately re-select some other
  // month's budget and its items would keep showing up as "leftover"
  // records on months that don't actually have a budget.
  const hasAutoSelected = useRef(false);
  useEffect(() => {
    if (budgets.length > 0 && !hasAutoSelected.current) {
      setSelectedBudgetId(budgets[0].id);
      hasAutoSelected.current = true;
    }
  }, [budgets]);

  const selectedBudget =
    budgets.find((b) => b.id === selectedBudgetId) || null;

  const {
    data: items = NO_ITEMS,
    error: itemsError,
    isLoading: itemsLoading,
    mutate: mutateItems,
  } = useSWR<UiBudgetItem[]>(
    selectedBudgetId ? ['budget-items', selectedBudgetId] : null,
    () => fetchBudgetItems(selectedBudgetId as string)
  );

  const loading = budgetsLoading || itemsLoading;
  const fetchErrorMessage =
    (budgetsError instanceof Error && budgetsError.message) ||
    (itemsError instanceof Error && itemsError.message) ||
    null;
  const error = mutationError ?? fetchErrorMessage;

  const loadBudgets = async (filters?: { year?: number; month?: number }) => {
    try {
      if (filters) {
        const resp = await BudgetsService.getBudgets(filters);
        await mutateBudgets(resp, { revalidate: false });
      } else {
        await mutateBudgets();
      }
      setMutationError(null);
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to load budgets'
      );
    }
  };

  const loadBudgetItems = async (budgetId?: string) => {
    const id = budgetId || selectedBudgetId;
    if (!id) return;
    try {
      if (id === selectedBudgetId) {
        await mutateItems();
      } else {
        await mutateItems(fetchBudgetItems(id));
      }
      setMutationError(null);
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to load budget items'
      );
    }
  };

  const selectBudget = (id: string | null) => {
    setSelectedBudgetId(id);
  };

  const createBudgetItem = async (payload: {
    budget_id: string;
    category_id: string;
    category_name: string;
    amount: number;
  }) => {
    try {
      const created = await BudgetsService.createBudgetItem(payload);

      // Ensure selectedBudget is the budget we just added an item to, and
      // refresh budgets (in case a new budget was just created elsewhere).
      const fresh = await BudgetsService.getBudgets();
      await mutateBudgets(fresh, { revalidate: false });
      if (fresh.some((b) => b.id === payload.budget_id)) {
        setSelectedBudgetId(payload.budget_id);
      }

      await mutateItems(fetchBudgetItems(payload.budget_id));
      setMutationError(null);
      return created;
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to create budget item'
      );
      throw err;
    }
  };

  const updateBudgetItem = async (id: string, payload: any) => {
    try {
      const updated = await BudgetsService.updateBudgetItem(id, payload);
      if (selectedBudgetId) await mutateItems();
      setMutationError(null);
      return updated;
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to update budget item'
      );
      throw err;
    }
  };

  const deleteBudgetItem = async (id: string) => {
    try {
      await BudgetsService.deleteBudgetItem(id);
      if (selectedBudgetId) await mutateItems();
      setMutationError(null);
      return true;
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to delete budget item'
      );
      throw err;
    }
  };

  const createBudget = async (payload: {
    year: number;
    month: number;
    income: number;
  }) => {
    try {
      const created = await BudgetsService.createBudget(payload);
      await mutateBudgets((prev = []) => [...prev, created], {
        revalidate: false,
      });
      setSelectedBudgetId(created.id);
      setMutationError(null);
      return created;
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Failed to create budget'
      );
      throw err;
    }
  };

  return {
    budgets,
    selectedBudget,
    items,
    loading,
    error,
    loadBudgets,
    selectBudget,
    loadBudgetItems,
    createBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
    createBudget,
  };
}

export default useBudget;
