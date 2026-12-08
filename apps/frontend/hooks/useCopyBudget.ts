import { useSWRConfig } from 'swr';
import BudgetsService, { BudgetIncome, MonthRef } from '@/lib/budgets-service';
import { toUiItem, UiBudgetItem } from '@/hooks/useBudget';
import { errorMessage, useToast } from '@/hooks/useToast';
import { usePendingAction } from '@/hooks/usePendingAction';

/** "November 2026" */
export function monthLabel({ year, month }: MonthRef): string {
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function previousMonth({ year, month }: MonthRef): MonthRef {
  return month === 1
    ? { year: year - 1, month: 12 }
    : { year, month: month - 1 };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Must match the busy message in the backend's copyBudget controller
const COPY_RUNNING = 'A budget copy is already in progress';

/**
 * Copies a month's budget into another month, refreshes every cached view
 * of the target month (budget, items, incomes, income sum) and toasts the
 * outcome. Returns `[copy, copying]`; a second call while one is running is
 * ignored, and `copy` resolves to true only when the copy succeeded.
 */
export function useCopyBudget() {
  const { mutate } = useSWRConfig();
  const { toast } = useToast();

  const [copy, copying] = usePendingAction(
    async (
      from: MonthRef,
      to: MonthRef,
      includeIncomes: boolean
    ): Promise<boolean> => {
      // Keys of the month this copy targets, not the one shown when it ends
      const budgetsKey = ['budgets', to.year, to.month] as const;
      const incomesKey = ['incomes', to.year, to.month] as const;
      const incomeSumKey = ['income-sum', to.year, to.month] as const;

      try {
        const result = await BudgetsService.copyBudget({
          from,
          to,
          includeIncomes,
        });

        // Seed from the response: a Sheets read right after the write can
        // still miss the new rows.
        await mutate<UiBudgetItem[]>(
          ['budget-items', result.budget.id],
          result.items.map(toUiItem),
          { revalidate: false }
        );
        await mutate(budgetsKey, [result.budget], { revalidate: false });
        if (result.incomes.length > 0) {
          await mutate<BudgetIncome[]>(
            incomesKey,
            (prev = []) => [...prev, ...result.incomes],
            { revalidate: false }
          );
        } else if (includeIncomes && result.incomes_skipped) {
          // The month's incomes may come from an earlier attempt this page
          // has not loaded yet.
          void mutate(incomesKey);
        }
        // Dashboard / summary total for that month
        void mutate(incomeSumKey);

        const details: string[] = [];
        if (result.incomes.length > 0) {
          details.push(
            `${plural(result.incomes.length, 'income')} added as pending.`
          );
        }
        if (includeIncomes && result.incomes_skipped) {
          details.push(
            `Incomes were not copied: ${monthLabel(to)} already has incomes.`
          );
        }
        toast({
          title: `Copied ${plural(result.items.length, 'item')} from ${monthLabel(from)}`,
          description: details.join(' ') || undefined,
        });
        return true;
      } catch (err) {
        console.error(err);
        const status = (err as { response?: { status?: number } } | null)
          ?.response?.status;
        const message = errorMessage(err, '');
        if (status === 404) {
          toast({
            title: 'Nothing to copy',
            description: `${monthLabel(from)} has no budget items.`,
            variant: 'destructive',
          });
        } else if (status === 409 && message === COPY_RUNNING) {
          toast({
            title: 'A copy is already running',
            description: 'Wait for it to finish, then check this month again.',
            variant: 'destructive',
          });
        } else if (status === 409) {
          toast({
            title: `${monthLabel(to)} already has a budget`,
            description: 'Copying only works into a month with no items.',
            variant: 'destructive',
          });
          // Items were added elsewhere (another tab or device): show them
          void mutate(budgetsKey);
          void mutate((key) => Array.isArray(key) && key[0] === 'budget-items');
        } else if (status === 400 && /more than/i.test(message)) {
          toast({
            title: 'Too many rows to copy',
            description: message,
            variant: 'destructive',
          });
        } else if (status === undefined || status >= 500) {
          // Timeout, network error or a partial write: the copy may have
          // landed, so show the month as the server has it.
          toast({
            title: 'The copy may not have finished',
            description: 'Refreshing this month to show what was copied.',
            variant: 'destructive',
          });
          void mutate(budgetsKey);
          void mutate(incomesKey);
          void mutate(incomeSumKey);
          void mutate((key) => Array.isArray(key) && key[0] === 'budget-items');
        } else {
          toast({
            title: 'Failed to copy budget',
            description: message || 'Please try again.',
            variant: 'destructive',
          });
        }
        return false;
      }
    }
  );

  return [copy, copying] as const;
}
