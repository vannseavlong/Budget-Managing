import useSWR, { useSWRConfig } from 'swr';
import { DebtsService } from '@/lib/debts-service';
import type {
  CreateDebtPaymentRequest,
  CreateDebtRequest,
  Debt,
  DebtStatus,
  DebtWithPayments,
  UpdateDebtPaymentRequest,
  UpdateDebtRequest,
} from '@/types/debts';

const DEBTS = 'debts';
const NO_DEBTS: Debt[] = [];

const listKey = (status: DebtStatus) => [DEBTS, 'list', status] as const;
const debtKey = (id: string) => [DEBTS, 'debt', id] as const;

const isDebtsKey = (key: unknown) => Array.isArray(key) && key[0] === DEBTS;

/**
 * Caches a "count as spending" expense lives in: transaction lists, and
 * categories (the first one creates the "Debt payments" category).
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
 * Debts with one status, plus every write. Writes patch the shown list with
 * the server's debt right away (a debt whose status changed leaves this
 * list), then revalidate every debt list and debt so balances, the other
 * status tabs and open payment lists catch up.
 */
export function useDebts(status: DebtStatus) {
  const { mutate: mutateAll } = useSWRConfig();
  const { data, error, mutate } = useSWR<Debt[]>(listKey(status), () =>
    DebtsService.getDebts(status)
  );

  const refreshAll = () => mutateAll(isDebtsKey);
  // Payment writes and debt deletes may add, change or remove linked expenses.
  const refreshSpending = () => mutateAll(isSpendingKey);

  const applyDebt = (debt: Debt) => {
    mutate(
      (prev = []) => {
        const others = prev.filter((d) => d.id !== debt.id);
        if (debt.status !== status) return others;
        return prev.some((d) => d.id === debt.id)
          ? prev.map((d) => (d.id === debt.id ? debt : d))
          : [...prev, debt];
      },
      { revalidate: false }
    );
    void refreshAll();
  };

  const createDebt = async (payload: CreateDebtRequest) => {
    const created = await DebtsService.createDebt(payload);
    applyDebt(created);
    return created;
  };

  const updateDebt = async (id: string, payload: UpdateDebtRequest) => {
    const updated = await DebtsService.updateDebt(id, payload);
    applyDebt(updated);
    return updated;
  };

  const deleteDebt = async (id: string) => {
    const result = await DebtsService.deleteDebt(id);
    mutate((prev = []) => prev.filter((d) => d.id !== id), {
      revalidate: false,
    });
    void refreshAll();
    if (result.deleted_transactions > 0) void refreshSpending();
    return result;
  };

  const createPayment = async (
    debtId: string,
    payload: CreateDebtPaymentRequest
  ) => {
    const result = await DebtsService.createPayment(debtId, payload);
    applyDebt(result.debt);
    if (result.transaction) void refreshSpending();
    return result;
  };

  const updatePayment = async (
    debtId: string,
    paymentId: string,
    payload: UpdateDebtPaymentRequest
  ) => {
    const result = await DebtsService.updatePayment(debtId, paymentId, payload);
    applyDebt(result.debt);
    if (result.payment.transaction_id) void refreshSpending();
    return result;
  };

  const deletePayment = async (debtId: string, paymentId: string) => {
    const result = await DebtsService.deletePayment(debtId, paymentId);
    applyDebt(result.debt);
    if (result.deleted_transaction) void refreshSpending();
    return result;
  };

  return {
    debts: data ?? NO_DEBTS,
    loading: data === undefined && !error,
    error: loadError(data, error),
    refetch: () => mutate(),
    createDebt,
    updateDebt,
    deleteDebt,
    createPayment,
    updatePayment,
    deletePayment,
  };
}

/** One debt with its payments (newest first); pass null to skip loading. */
export function useDebt(id: string | null) {
  const { data, error, mutate } = useSWR<DebtWithPayments>(
    id ? debtKey(id) : null,
    () => DebtsService.getDebt(id as string)
  );
  return {
    debt: data ?? null,
    loading: id !== null && data === undefined && !error,
    error: loadError(data, error),
    refetch: () => mutate(),
  };
}

export default useDebts;
