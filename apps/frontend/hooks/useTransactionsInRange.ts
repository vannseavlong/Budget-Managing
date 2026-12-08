import useSWR from 'swr';
import { TransactionsService } from '@/lib/transactions-service';
import type { Transaction } from '@/types/transactions';

/** The backend's max page size. */
const PER_PAGE = 500;

/** 10 pages x 500 rows: well past a personal budget's half year. */
export const MAX_RANGE_PAGES = 10;

const NO_TRANSACTIONS: Transaction[] = [];

/**
 * Read-only: every transaction between two ISO timestamps, paging through
 * the backend's 500-row pages (newest first) until there are no more or
 * MAX_RANGE_PAGES is reached. `incomplete` is true when pages were left
 * unread, i.e. the oldest rows of the range are missing.
 */
export function useTransactionsInRange(range: {
  date_from: string;
  date_to: string;
}) {
  const { data, error, mutate } = useSWR(
    ['transactions-range', range.date_from, range.date_to],
    () =>
      TransactionsService.getAllTransactions(
        { ...range, per_page: PER_PAGE },
        MAX_RANGE_PAGES
      )
  );

  return {
    transactions: data?.transactions ?? NO_TRANSACTIONS,
    incomplete: data ? !data.complete : false,
    loading: data === undefined && !error,
    // Only a failed first load is reported.
    error:
      data === undefined && error
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
  };
}

export default useTransactionsInRange;
