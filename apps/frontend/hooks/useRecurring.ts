import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { RecurringService, type RunAllResult } from '@/lib/recurring-service';
import type {
  CreateRecurringRuleRequest,
  RecurringRule,
  UpdateRecurringRuleRequest,
} from '@/types/recurring';

const RECURRING = 'recurring';
const RULES_KEY = [RECURRING, 'rules'] as const;
const NO_RULES: RecurringRule[] = [];

const isRecurringKey = (key: unknown) =>
  Array.isArray(key) && key[0] === RECURRING;

/** Caches generated transactions show up in: Tracker, Dashboard, Planner, Summary, Goals. */
const isTransactionsKey = (key: unknown) =>
  Array.isArray(key) &&
  (key[0] === 'transactions' || key[0] === 'transactions-range');

const byName = (a: RecurringRule, b: RecurringRule) =>
  a.name.localeCompare(b.name);

/**
 * Rule writes and the catch-up run, without loading the rules list (the
 * Tracker add form and the layout runner use these). Every write revalidates
 * the rules list; a run that created rows revalidates the transaction caches.
 */
export function useRecurringActions() {
  const { mutate: mutateAll } = useSWRConfig();

  const refreshRules = useCallback(
    () => mutateAll(isRecurringKey),
    [mutateAll]
  );
  const refreshTransactions = useCallback(
    () => mutateAll(isTransactionsKey),
    [mutateAll]
  );

  const createRule = useCallback(
    async (payload: CreateRecurringRuleRequest) => {
      const created = await RecurringService.createRule(payload);
      void refreshRules();
      return created;
    },
    [refreshRules]
  );

  /**
   * Creates every due occurrence (see RecurringService.runAll). Never
   * throws; refreshes the rules (their next dates moved) and, when rows were
   * created, every transaction list.
   */
  const runDue = useCallback(async (): Promise<RunAllResult> => {
    const result = await RecurringService.runAll();
    if (result.created > 0) void refreshTransactions();
    void refreshRules();
    return result;
  }, [refreshRules, refreshTransactions]);

  return { createRule, runDue, refreshRules, refreshTransactions };
}

/**
 * The user's recurring rules (by name), plus every write. Writes patch the
 * list with the server's rule right away, then revalidate it.
 */
export function useRecurring() {
  const { data, error, mutate } = useSWR<RecurringRule[]>(RULES_KEY, () =>
    RecurringService.getRules()
  );
  const { createRule, refreshRules } = useRecurringActions();

  const applyRule = (rule: RecurringRule) => {
    mutate(
      (prev = []) =>
        [...prev.filter((r) => r.id !== rule.id), rule].sort(byName),
      { revalidate: false }
    );
    void refreshRules();
  };

  const create = async (payload: CreateRecurringRuleRequest) => {
    const created = await createRule(payload);
    applyRule(created);
    return created;
  };

  const updateRule = async (
    id: string,
    payload: UpdateRecurringRuleRequest
  ) => {
    const updated = await RecurringService.updateRule(id, payload);
    applyRule(updated);
    return updated;
  };

  const deleteRule = async (id: string) => {
    const result = await RecurringService.deleteRule(id);
    mutate((prev = []) => prev.filter((r) => r.id !== id), {
      revalidate: false,
    });
    void refreshRules();
    return result;
  };

  return {
    rules: data ?? NO_RULES,
    loading: data === undefined && !error,
    // Only a failed first load is reported; a failed refresh keeps the list.
    error:
      data === undefined && error
        ? error instanceof Error
          ? error.message
          : 'Failed to load'
        : null,
    refetch: () => mutate(),
    createRule: create,
    updateRule,
    deleteRule,
  };
}

export default useRecurring;
