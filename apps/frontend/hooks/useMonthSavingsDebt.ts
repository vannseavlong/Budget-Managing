import useSWR from 'swr';
import { SavingsService } from '@/lib/savings-service';
import { DebtsService } from '@/lib/debts-service';
import {
  MAX_CONCURRENT_REQUESTS,
  activeDebtSummary,
  createLimiter,
  idsToFetch,
  paidInMonth,
  savedInMonth,
  tooManyToFetch,
} from '@/lib/savings-debt-month';
import type { SavingsEntry, SavingsGoal } from '@/types/savings';
import type { Debt, DebtPayment } from '@/types/debts';

// Keys start with 'savings' / 'debts', so every write on the Savings and
// Debts pages (which revalidate those prefixes) refreshes this row too.
const POTS_KEY = ['savings', 'list', 'all'] as const;
const DEBTS_KEY = ['debts', 'list', 'all'] as const;

// One limit shared by entry and payment requests.
const limit = createLimiter(MAX_CONCURRENT_REQUESTS);

function fetchEach<T>(
  ids: readonly string[],
  load: (id: string) => Promise<T[]>
): Promise<T[]> {
  return Promise.all(ids.map((id) => limit(() => load(id)))).then((lists) =>
    lists.flat()
  );
}

export type MonthSavingsDebt =
  | { status: 'loading' }
  | { status: 'error'; error: string; retry: () => Promise<unknown> }
  | {
      status: 'ready';
      potCount: number;
      debtCount: number;
      /** Null when there are too many pots + debts to fetch per item. */
      saved: number | null;
      debtPaid: number | null;
      activeDebts: number;
      owed: number;
    };

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Failed to load';

/**
 * "Saved this month" and "Debt paid this month" for a 1-12 month. The list
 * endpoints carry no entries or payments, so each pot's entries and each
 * debt's payments are fetched (4 at a time) and cached per set of items,
 * not per month: switching months reuses them. Writes on the Savings and
 * Debts pages revalidate the 'savings' / 'debts' keys, so these refresh.
 */
export function useMonthSavingsDebt(
  year: number,
  month: number
): MonthSavingsDebt {
  const pots = useSWR<SavingsGoal[]>(POTS_KEY, () => SavingsService.getGoals());
  const debts = useSWR<Debt[]>(DEBTS_KEY, () => DebtsService.getDebts());

  const listsReady = pots.data !== undefined && debts.data !== undefined;
  const tooMany =
    listsReady &&
    tooManyToFetch(
      (pots.data as SavingsGoal[]).length,
      (debts.data as Debt[]).length
    );

  const potIds =
    listsReady && !tooMany ? idsToFetch(pots.data as SavingsGoal[]) : [];
  const debtIds =
    listsReady && !tooMany ? idsToFetch(debts.data as Debt[]) : [];

  const entries = useSWR<SavingsEntry[]>(
    potIds.length > 0 ? ['savings', 'month-entries', ...potIds] : null,
    () => fetchEach(potIds, (id) => SavingsService.getEntries(id))
  );
  const payments = useSWR<DebtPayment[]>(
    debtIds.length > 0 ? ['debts', 'month-payments', ...debtIds] : null,
    () => fetchEach(debtIds, (id) => DebtsService.getPayments(id))
  );

  // Only a failed first load is an error; a failed background refresh keeps
  // showing the numbers we have.
  const failed = [pots, debts, entries, payments].filter(
    (q) => q.data === undefined && q.error
  );
  if (failed.length > 0) {
    return {
      status: 'error',
      error: message(failed[0].error),
      retry: () => Promise.all(failed.map((q) => q.mutate())),
    };
  }

  if (!listsReady) return { status: 'loading' };
  const potList = pots.data as SavingsGoal[];
  const debtList = debts.data as Debt[];
  const { count, owed } = activeDebtSummary(debtList);
  const base = {
    status: 'ready' as const,
    potCount: potList.length,
    debtCount: debtList.length,
    activeDebts: count,
    owed,
  };

  if (tooMany) return { ...base, saved: null, debtPaid: null };

  if (
    (potIds.length > 0 && entries.data === undefined) ||
    (debtIds.length > 0 && payments.data === undefined)
  ) {
    return { status: 'loading' };
  }

  return {
    ...base,
    saved: savedInMonth(entries.data ?? [], year, month),
    debtPaid: paidInMonth(payments.data ?? [], year, month),
  };
}

export default useMonthSavingsDebt;
