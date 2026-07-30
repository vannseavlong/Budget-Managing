import useSWR from 'swr';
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

export function useTransactions(filters?: TransactionFilters) {
  const perPage = filters?.per_page ?? ALL_TRANSACTIONS_PER_PAGE;
  const categoryId = filters?.category_id;
  const dateFrom = filters?.date_from;
  const dateTo = filters?.date_to;

  const key = ['transactions', perPage, categoryId, dateFrom, dateTo];

  const {
    data: transactions = [],
    error,
    isLoading,
    mutate,
  } = useSWR<Transaction[]>(key, () =>
    TransactionsService.getTransactions({
      per_page: perPage,
      category_id: categoryId,
      date_from: dateFrom,
      date_to: dateTo,
    })
  );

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
    loading: isLoading,
    error: error instanceof Error ? error.message : null,
    refetch: () => mutate(),
    createTransaction,
    updateTransaction,
    deleteTransaction,
  };
}

export default useTransactions;
