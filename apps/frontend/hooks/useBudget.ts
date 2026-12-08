import useSWR, { mutate as globalMutate } from 'swr';
import BudgetsService, { Budget } from '@/lib/budgets-service';
import { rawBudgetItemsKey } from '@/hooks/useMonthBudgetItems';

/** Drops the Summary page's raw copy of a budget's items so it reloads. */
const dropRawItems = (budgetId: string) =>
  globalMutate(rawBudgetItemsKey(budgetId), undefined, { revalidate: true });

export type UiBudgetItem = {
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

  return (resp || []).map(toUiItem);
}

export function toUiItem(it: {
  id: string;
  category_name: string;
  amount: number | string;
  spent?: number | string;
}): UiBudgetItem {
  const spent = Number(it.spent) || 0;
  return {
    id: it.id,
    name: it.category_name,
    cost: Number(it.amount) || 0,
    spent,
    status: spent > 0 ? 'Spent' : 'Not Yet',
  };
}

/** Applies a saved update to an item without refetching the list. */
function applyUpdate(
  item: UiBudgetItem,
  payload: { category_name?: string; amount?: number; spent?: number }
): UiBudgetItem {
  return toUiItem({
    id: item.id,
    category_name: payload.category_name ?? item.name,
    amount: payload.amount ?? item.cost,
    spent: payload.spent ?? item.spent,
  });
}

/**
 * The budget for one month and its allocated items.
 *
 * `loading` stays true from the first render until both the month's budget
 * and (if it has one) its items have loaded, so the page shows one skeleton
 * and never a "0 items / $0" state in between. Switching months shows the
 * skeleton again for months not loaded before; saved changes refresh in the
 * background without bringing it back.
 */
export function useBudget({ year, month }: { year: number; month: number }) {
  const budgetsKey = ['budgets', year, month] as const;
  const {
    data: budgets,
    error: budgetsError,
    mutate: mutateBudgets,
  } = useSWR<Budget[]>(budgetsKey, () =>
    BudgetsService.getBudgets({ year, month })
  );

  const budget = budgets?.[0] ?? null;
  const itemsKey = budget ? (['budget-items', budget.id] as const) : null;

  const {
    data: itemsData,
    error: itemsError,
    mutate: mutateItems,
  } = useSWR<UiBudgetItem[]>(itemsKey, () => fetchBudgetItems(budget!.id));

  const items = itemsData ?? NO_ITEMS;
  const budgetsLoading = budgets === undefined && !budgetsError;
  const itemsLoading =
    budget !== null && itemsData === undefined && !itemsError;
  const loading = budgetsLoading || itemsLoading;

  // Only a failed first load is reported; a failed background refresh
  // keeps showing the data we already have.
  const fetchError =
    (budgets === undefined && budgetsError) ||
    (budget !== null && itemsData === undefined && itemsError) ||
    null;
  const error = fetchError
    ? fetchError instanceof Error
      ? fetchError.message
      : 'Failed to load budget'
    : null;

  const refetch = async () => {
    await mutateBudgets();
    if (budget) await mutateItems();
  };

  /** Returns this month's budget, creating an empty one if there is none. */
  const ensureBudget = async (): Promise<Budget> => {
    if (budget) return budget;
    const created = await BudgetsService.createBudget({
      year,
      month,
      income: 0,
    });
    // Seed its (empty) items so the list doesn't flash a skeleton
    await globalMutate(['budget-items', created.id], NO_ITEMS, {
      revalidate: false,
    });
    // Keys are captured for the month this action started in: the bound
    // `mutate` from useSWR follows the *current* key, which would be wrong
    // if the user switched months while the request was in flight.
    await globalMutate(budgetsKey, [created], { revalidate: false });
    return created;
  };

  const createBudgetItem = async (payload: {
    category_id: string;
    category_name: string;
    amount: number;
  }) => {
    const target = await ensureBudget();
    const created = await BudgetsService.createBudgetItem({
      budget_id: target.id,
      ...payload,
    });
    // Add it locally: the item is saved, so a failed refetch here must not
    // be reported as a failed add (the user would retry and duplicate it).
    await globalMutate<UiBudgetItem[]>(
      ['budget-items', target.id],
      (prev = []) => [...prev, toUiItem({ ...payload, ...created })],
      { revalidate: false }
    );
    void dropRawItems(target.id);
    return created;
  };

  const updateBudgetItem = async (
    id: string,
    payload: { category_name?: string; amount?: number; spent?: number }
  ) => {
    const key = itemsKey;
    const updated = await BudgetsService.updateBudgetItem(id, payload);
    if (key) {
      await globalMutate<UiBudgetItem[]>(
        key,
        (prev = []) =>
          prev.map((it) => (it.id === id ? applyUpdate(it, payload) : it)),
        { revalidate: false }
      );
      void dropRawItems(key[1]);
    }
    return updated;
  };

  const deleteBudgetItem = async (id: string) => {
    const key = itemsKey;
    await BudgetsService.deleteBudgetItem(id);
    if (key) {
      await globalMutate<UiBudgetItem[]>(
        key,
        (prev = []) => prev.filter((it) => it.id !== id),
        { revalidate: false }
      );
      void dropRawItems(key[1]);
    }
    return true;
  };

  return {
    budget,
    items,
    loading,
    error,
    refetch,
    createBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
  };
}

export default useBudget;
