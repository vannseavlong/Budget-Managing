import useSWR, { mutate as globalMutate } from 'swr';
import BudgetsService, { BudgetIncome } from '@/lib/budgets-service';

const NO_INCOMES: BudgetIncome[] = [];

const incomeSumKey = (year: number, month: number) =>
  ['income-sum', year, month] as const;

/**
 * Total income for one month (dashboard, summary). `total` stays
 * `undefined` until it has loaded, so callers can show a skeleton instead
 * of a "not set" or zero value.
 */
export function useIncomeSum(year: number, month: number) {
  const { data, error, mutate } = useSWR<number>(
    incomeSumKey(year, month),
    () => BudgetsService.getIncomeSum(year, month)
  );

  return {
    total: data,
    loading: data === undefined && !error,
    error:
      data === undefined && error
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
  };
}

/** Income sources for one month, with create/update/delete. */
export function useMonthIncomes(year: number, month: number) {
  // Actions write to the key of the month they started in (the bound
  // `mutate` would follow the month the user may have switched to since).
  const incomesKey = ['incomes', year, month] as const;
  const { data, error, mutate } = useSWR<BudgetIncome[]>(incomesKey, () =>
    BudgetsService.getIncomes({ year, month })
  );

  const incomes = data ?? NO_INCOMES;
  const total = incomes.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  // Keep the dashboard/summary total in step without blocking on it
  const refreshSum = () => {
    void globalMutate(incomeSumKey(year, month));
  };

  const createIncome = async (payload: { amount: number; source: string }) => {
    const created = await BudgetsService.createIncome({
      year,
      month,
      ...payload,
    });
    await globalMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) => [...prev, created],
      { revalidate: false }
    );
    refreshSum();
    return created;
  };

  const updateIncome = async (
    id: string,
    payload: { amount: number; source: string }
  ) => {
    const updated = await BudgetsService.updateIncome(id, {
      year,
      month,
      ...payload,
    });
    await globalMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) =>
        prev.map((i) => (i.id === id ? { ...i, ...payload, ...updated } : i)),
      { revalidate: false }
    );
    refreshSum();
    return updated;
  };

  const deleteIncome = async (id: string) => {
    await BudgetsService.deleteIncome(id);
    await globalMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) => prev.filter((i) => i.id !== id),
      { revalidate: false }
    );
    refreshSum();
  };

  return {
    incomes,
    total,
    loading: data === undefined && !error,
    error:
      data === undefined && error
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
    createIncome,
    updateIncome,
    deleteIncome,
  };
}
