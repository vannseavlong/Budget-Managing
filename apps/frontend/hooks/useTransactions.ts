import useSWR, { unstable_serialize, useSWRConfig } from 'swr';
import { TransactionsService } from '@/lib/transactions-service';
import type {
  Transaction,
  CreateTransactionRequest,
  UpdateTransactionRequest,
  TransactionFilters,
} from '@/types/transactions';

/**
 * A personal budget app's transaction volume comfortably fits lsdb's own
 * "hundreds to low-thousands of rows" comfort zone, so pages that need
 * "all of it" (dashboard, summary, goals progress) fetch once at the
 * backend's max page size instead of implementing real pagination.
 */
export const ALL_TRANSACTIONS_PER_PAGE = 500;

const NO_TRANSACTIONS: Transaction[] = [];

export function useTransactions(
  filters?: TransactionFilters,
  options?: { keepPreviousData?: boolean }
) {
  const perPage = filters?.per_page ?? ALL_TRANSACTIONS_PER_PAGE;
  const categoryId = filters?.category_id;
  const dateFrom = filters?.date_from;
  const dateTo = filters?.date_to;

  const key = ['transactions', perPage, categoryId, dateFrom, dateTo];

  const { cache } = useSWRConfig();
  const { data, error, mutate } = useSWR<Transaction[]>(
    key,
    () =>
      TransactionsService.getTransactions({
        per_page: perPage,
        category_id: categoryId,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    { keepPreviousData: options?.keepPreviousData ?? false }
  );
  const transactions = data ?? NO_TRANSACTIONS;
  // Loading only until the first data (or a final error) arrives; later
  // revalidations keep showing the data we have.
  const loading = data === undefined && !error;
  // keepPreviousData: rows on screen that belong to the previous key while
  // this key's first load is still in flight. Don't present them as fact.
  const hasOwnData = cache.get(unstable_serialize(key))?.data !== undefined;
  const isStale = data !== undefined && !hasOwnData;

  const createTransaction = async (payload: CreateTransactionRequest) => {
    const created = await TransactionsService.createTransaction(payload);
    mutate((prev = []) => [created, ...prev], { revalidate: false });
    return created;
  };

  const updateTransaction = async (
    id: string,
    payload: UpdateTransactionRequest
  ) => {
    const updated = await TransactionsService.updateTransaction(id, payload);
    mutate((prev = []) => prev.map((t) => (t.id === id ? updated : t)), {
      revalidate: false,
    });
    return updated;
  };

  const deleteTransaction = async (id: string) => {
    await TransactionsService.deleteTransaction(id);
    mutate((prev = []) => prev.filter((t) => t.id !== id), {
      revalidate: false,
    });
  };

  return {
    transactions,
    loading,
    isStale,
    // A failed refresh of data this key already has keeps showing it. A
    // failed load of a new key is reported even when keepPreviousData is
    // still showing the previous key's rows.
    error:
      error && !hasOwnData
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
    createTransaction,
    updateTransaction,
    deleteTransaction,
  };
}

export default useTransactions;
