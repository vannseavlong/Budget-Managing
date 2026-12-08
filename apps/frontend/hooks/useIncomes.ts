import { useEffect, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import BudgetsService, {
  BudgetIncome,
  IncomeStatus,
} from '@/lib/budgets-service';

const NO_INCOMES: BudgetIncome[] = [];

/** What a row shows: the stored status, or 'overdue' (derived, never stored). */
export type IncomeDisplayStatus = IncomeStatus | 'overdue';

/** Today as YYYY-MM-DD in the user's own time zone. */
export function localToday(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Today's date that stays right when the tab is left open past midnight:
 * re-read whenever the window regains focus or becomes visible.
 */
export function useLocalToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

/** Missing or unknown statuses (older rows) count as received. */
export function incomeStatusOf(income: Pick<BudgetIncome, 'status'>) {
  return income.status === 'pending' || income.status === 'cancelled'
    ? income.status
    : 'received';
}

/**
 * A pending income whose expected date is already past shows as overdue.
 * Due today is not overdue yet.
 */
export function incomeDisplayStatus(
  income: Pick<BudgetIncome, 'status' | 'expected_date'>,
  today = localToday()
): IncomeDisplayStatus {
  const status = incomeStatusOf(income);
  if (
    status === 'pending' &&
    income.expected_date &&
    income.expected_date.slice(0, 10) < today
  ) {
    return 'overdue';
  }
  return status;
}

/** Received and pending totals; cancelled incomes count in neither. */
export function sumIncomesByStatus(incomes: BudgetIncome[]) {
  let received = 0;
  let pending = 0;
  for (const income of incomes) {
    const amount = Number(income.amount) || 0;
    const status = incomeStatusOf(income);
    if (status === 'received') received += amount;
    else if (status === 'pending') pending += amount;
  }
  return { received, pending };
}

export interface IncomeInput {
  amount: number;
  source: string;
  status?: IncomeStatus;
  expected_date?: string | null;
}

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
  // Cache-scoped (respects an SWRConfig provider), not bound to the key
  const { mutate: cacheMutate } = useSWRConfig();

  const incomes = data ?? NO_INCOMES;
  const { received, pending } = sumIncomesByStatus(incomes);

  // Keep the dashboard/summary total in step without blocking on it
  const refreshSum = () => {
    void cacheMutate(incomeSumKey(year, month));
  };

  const createIncome = async (payload: IncomeInput) => {
    const created = await BudgetsService.createIncome({
      year,
      month,
      ...payload,
    });
    await cacheMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) => [...prev, created],
      { revalidate: false }
    );
    refreshSum();
    return created;
  };

  const updateIncome = async (id: string, payload: IncomeInput) => {
    const updated = await BudgetsService.updateIncome(id, {
      year,
      month,
      ...payload,
    });
    await cacheMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) =>
        prev.map((i) => (i.id === id ? { ...i, ...payload, ...updated } : i)),
      { revalidate: false }
    );
    refreshSum();
    return updated;
  };

  /**
   * One tap: keeps amount, source and expected date as they are. The update
   * endpoint requires `amount` and stores a missing `source` as '', so both
   * are sent back from the list as loaded.
   */
  const markReceived = (income: BudgetIncome) =>
    updateIncome(income.id, {
      amount: Number(income.amount) || 0,
      source: income.source || '',
      status: 'received',
    });

  const deleteIncome = async (id: string) => {
    await BudgetsService.deleteIncome(id);
    await cacheMutate<BudgetIncome[]>(
      incomesKey,
      (prev = []) => prev.filter((i) => i.id !== id),
      { revalidate: false }
    );
    refreshSum();
  };

  return {
    incomes,
    /** Money actually in (the server's `total`). */
    received,
    /** Still expected this month; cancelled is in neither. */
    pending,
    /** received + pending: what the month's budget is planned against. */
    expected: received + pending,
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
    markReceived,
    deleteIncome,
  };
}
