'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { useRecurring, useRecurringActions } from '@/hooks/useRecurring';
import { usePendingIds } from '@/hooks/usePendingAction';
import { errorMessage, useToast } from '@/hooks/useToast';
import { hasFieldErrors } from '@/lib/recurring-service';
import { formatDay, formatMoney } from '@/lib/money-format';
import { cn } from '@/lib/utils';
import type { RecurringRule } from '@/types/recurring';
import {
  RecurringRuleDialog,
  type RecurringRuleFormValues,
} from './RecurringRuleDialog';
import {
  FREQUENCY_LABELS,
  describeFirstRun,
  isDueButNotCreated,
  nextLabel,
  ruleState,
} from './format';
import { releaseRecurringRun } from './RecurringRunner';

interface RecurringListProps {
  categories: { id: string; name: string }[];
  /** While true, rules aren't flagged for a missing category. */
  categoriesLoading?: boolean;
}

/**
 * The Recurring tab of Tracker: every rule with its next date, plus add,
 * edit, pause / resume and delete.
 */
export function RecurringList({
  categories,
  categoriesLoading = false,
}: RecurringListProps) {
  const { rules, loading, error, refetch, createRule, updateRule, deleteRule } =
    useRecurring();
  const { runDue } = useRecurringActions();
  const { toast } = useToast();
  const actions = usePendingIds();
  const [dialog, setDialog] = useState<{
    open: boolean;
    rule: RecurringRule | null;
  }>({ open: false, rule: null });

  const categoryIds = new Set(categories.map((c) => c.id));

  const fail = (title: string, err: unknown) => {
    console.error(`${title}:`, err);
    toast({
      title,
      description: errorMessage(err, 'Please try again.'),
      variant: 'destructive',
    });
  };

  const save = async (values: RecurringRuleFormValues) => {
    const editing = dialog.rule;
    try {
      if (editing) {
        // Only changed fields: an unchanged old start date would fail the
        // server's "within 366 days" check.
        const changes: Parameters<typeof updateRule>[1] = {};
        if (values.name !== editing.name) changes.name = values.name;
        if (values.amount !== editing.amount) changes.amount = values.amount;
        if (values.category_id !== editing.category_id) {
          changes.category_id = values.category_id;
        }
        if (values.frequency !== editing.frequency) {
          changes.frequency = values.frequency;
        }
        if (values.start_date !== editing.start_date) {
          changes.start_date = values.start_date;
        }
        if (values.end_date !== editing.end_date) {
          changes.end_date = values.end_date;
        }
        if (values.notes !== editing.notes) changes.notes = values.notes;
        if (Object.keys(changes).length > 0) {
          await updateRule(editing.id, changes);
        }
        toast({ title: 'Recurring transaction updated' });
      } else {
        const created = await createRule({
          name: values.name,
          amount: values.amount,
          category_id: values.category_id,
          frequency: values.frequency,
          start_date: values.start_date,
          ...(values.end_date ? { end_date: values.end_date } : {}),
          ...(values.notes ? { notes: values.notes } : {}),
        });
        // Its first occurrence comes from the rule: create what is due now.
        const run = await runDue();
        toast({
          title: 'Recurring transaction added',
          description: describeFirstRun(created, run),
        });
        if (isDueButNotCreated(created, run)) releaseRecurringRun();
      }
    } catch (err) {
      // The dialog shows field errors itself.
      if (!hasFieldErrors(err)) {
        fail(
          editing
            ? 'Failed to update recurring transaction'
            : 'Failed to add recurring transaction',
          err
        );
      }
      throw err;
    }
  };

  const setActive = (rule: RecurringRule, active: boolean) => {
    if (
      active &&
      !confirm(
        `Resume "${rule.name}"? Occurrences missed while it was paused are skipped; the next one is added on its date.`
      )
    ) {
      return;
    }
    return actions.run(rule.id, async () => {
      try {
        await updateRule(rule.id, { active });
        toast({
          title: active
            ? 'Recurring transaction resumed'
            : 'Recurring transaction paused',
        });
      } catch (err) {
        fail(active ? 'Failed to resume' : 'Failed to pause', err);
      }
    });
  };

  const remove = (rule: RecurringRule) => {
    if (
      !confirm(
        `Delete "${rule.name}"? No new ones are added. Transactions it already added stay in your history.`
      )
    ) {
      return;
    }
    return actions.run(rule.id, async () => {
      try {
        await deleteRule(rule.id);
        toast({ title: 'Recurring transaction deleted' });
      } catch (err) {
        fail('Failed to delete recurring transaction', err);
      }
    });
  };

  const openNew = () => setDialog({ open: true, rule: null });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Added to your transactions automatically when you open the app.
        </p>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" />
          New
        </Button>
      </div>

      {error ? (
        <QueryError message={error} onRetry={refetch} />
      ) : loading ? (
        <div
          className="space-y-2"
          aria-busy="true"
          aria-label="Loading recurring transactions"
        >
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
        </div>
      ) : rules.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-muted/50 p-8 text-center text-sm text-muted-foreground">
          <Repeat className="h-8 w-8" />
          <p>
            No recurring transactions yet. Rent, subscriptions and bills fit
            here.
          </p>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            Add your first one
          </Button>
        </div>
      ) : (
        <ul
          className="divide-y rounded-lg border"
          aria-label="Recurring transactions"
        >
          {rules.map((rule) => {
            const state = ruleState(rule);
            const pending = actions.isPending(rule.id);
            const missingCategory =
              !categoriesLoading && !categoryIds.has(rule.category_id);
            return (
              <li
                key={rule.id}
                className={cn(
                  'flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between',
                  state !== 'active' && 'opacity-75'
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="truncate font-medium">{rule.name}</span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(rule.amount)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {FREQUENCY_LABELS[rule.frequency]}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {missingCategory ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Category deleted: edit to pick one
                      </span>
                    ) : (
                      <span>{rule.category_name}</span>
                    )}
                    <span
                      className={cn(
                        state === 'paused' &&
                          'font-medium text-amber-700 dark:text-amber-400',
                        state === 'ended' && 'font-medium'
                      )}
                    >
                      {nextLabel(rule)}
                    </span>
                    {rule.end_date && state !== 'ended' && (
                      <span>Ends {formatDay(rule.end_date)}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDialog({ open: true, rule })}
                    disabled={pending}
                    aria-label={`Edit ${rule.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">Edit</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setActive(rule, !rule.active)}
                    loading={pending}
                    disabled={pending}
                    aria-label={`${rule.active ? 'Pause' : 'Resume'} ${rule.name}`}
                  >
                    {rule.active ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span className="sr-only sm:not-sr-only">
                      {rule.active ? 'Pause' : 'Resume'}
                    </span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    onClick={() => remove(rule)}
                    disabled={pending}
                    aria-label={`Delete ${rule.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">Delete</span>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <RecurringRuleDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        rule={dialog.rule}
        categories={categories}
        categoriesLoading={categoriesLoading}
        onSave={save}
      />
    </div>
  );
}

export default RecurringList;
