'use client';

import { useState } from 'react';
import { PiggyBank, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { GoalCard } from '@/components/savings/GoalCard';
import {
  GoalDialog,
  type GoalFormValues,
} from '@/components/savings/GoalDialog';
import {
  EntryDialog,
  type EntryFormValues,
} from '@/components/savings/EntryDialog';
import { formatMoney } from '@/components/savings/format';
import { useSavingsGoals } from '@/hooks/useSavings';
import { errorMessage, useToast } from '@/hooks/useToast';
import { usePendingIds } from '@/hooks/usePendingAction';
import { isDuplicateNameError } from '@/lib/savings-service';
import { cn } from '@/lib/utils';
import type { SavingsEntry, SavingsGoal, SavingsStatus } from '@/types/savings';

const FILTERS: { value: SavingsStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'achieved', label: 'Achieved' },
  { value: 'archived', label: 'Archived' },
];

const EMPTY_TEXT: Record<SavingsStatus, string> = {
  active: 'No pots in progress.',
  achieved: 'No pots have reached their target yet.',
  archived: 'No archived pots.',
};

/** Why a pot left the current tab after an entry change, if it did. */
function statusNote(before: SavingsGoal, after: SavingsGoal): string | null {
  if (before.status === after.status) return null;
  if (after.status === 'achieved') {
    return `"${after.name}" reached its target! Moved to Achieved.`;
  }
  if (after.status === 'active') {
    return `"${after.name}" is below its target again. Moved to Active.`;
  }
  return null;
}

const joinNotes = (...notes: (string | false | null | undefined)[]) =>
  notes.filter(Boolean).join(' ') || undefined;

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export default function SavingsPage() {
  const [status, setStatus] = useState<SavingsStatus>('active');
  const {
    goals,
    loading,
    error,
    refetch,
    createGoal,
    updateGoal,
    deleteGoal,
    createEntry,
    updateEntry,
    deleteEntry,
  } = useSavingsGoals(status);
  const { toast } = useToast();
  const goalActions = usePendingIds();
  const entryActions = usePendingIds();

  const [goalDialog, setGoalDialog] = useState<{
    open: boolean;
    goal: SavingsGoal | null;
  }>({ open: false, goal: null });
  const [entryDialog, setEntryDialog] = useState<{
    open: boolean;
    goal: SavingsGoal | null;
    entry: SavingsEntry | null;
  }>({ open: false, goal: null, entry: null });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const fail = (title: string, err: unknown) => {
    console.error(`${title}:`, err);
    toast({
      title,
      description: errorMessage(err, 'Please try again.'),
      variant: 'destructive',
    });
  };

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const saveGoal = async (values: GoalFormValues) => {
    const editing = goalDialog.goal;
    try {
      if (editing) {
        await updateGoal(editing.id, {
          name: values.name,
          emoji: values.emoji || null,
          target_amount: values.target_amount,
          target_date: values.target_date || null,
        });
        toast({ title: 'Pot updated' });
      } else {
        await createGoal({
          name: values.name,
          target_amount: values.target_amount,
          ...(values.emoji ? { emoji: values.emoji } : {}),
          ...(values.target_date ? { target_date: values.target_date } : {}),
        });
        toast({ title: 'Pot created' });
      }
    } catch (err) {
      // The dialog shows a duplicate name on the field itself.
      if (!isDuplicateNameError(err)) {
        fail(editing ? 'Failed to update pot' : 'Failed to create pot', err);
      }
      throw err;
    }
  };

  const setArchived = (goal: SavingsGoal, archived: boolean) =>
    goalActions.run(goal.id, async () => {
      try {
        await updateGoal(goal.id, {
          status: archived ? 'archived' : 'active',
        });
        toast({ title: archived ? 'Pot archived' : 'Pot restored' });
      } catch (err) {
        fail(archived ? 'Failed to archive pot' : 'Failed to restore pot', err);
      }
    });

  const removeGoal = (goal: SavingsGoal) => {
    const what =
      goal.entry_count > 0
        ? `"${goal.name}" and its ${count(goal.entry_count, 'entry', 'entries')}`
        : `"${goal.name}"`;
    if (
      !confirm(
        `Delete ${what}? Expenses created with "Count as spending" are removed from your budget too. This can't be undone; archive it instead to keep the history.`
      )
    ) {
      return;
    }
    return goalActions.run(goal.id, async () => {
      try {
        const result = await deleteGoal(goal.id);
        const parts = [count(result.deleted_entries, 'entry', 'entries')];
        if (result.deleted_transactions > 0) {
          parts.push(
            count(
              result.deleted_transactions,
              'linked expense',
              'linked expenses'
            )
          );
        }
        toast({
          title: 'Pot deleted',
          description: `Removed ${parts.join(' and ')}.`,
        });
      } catch (err) {
        fail('Failed to delete pot', err);
      }
    });
  };

  const saveEntry = async (values: EntryFormValues) => {
    const { goal, entry } = entryDialog;
    if (!goal) return;
    try {
      if (entry) {
        const result = await updateEntry(goal.id, entry.id, {
          amount: values.amount,
          date: values.date,
          note: values.note || null,
        });
        toast({
          title: 'Entry updated',
          description: joinNotes(statusNote(goal, result.goal)),
        });
      } else {
        const result = await createEntry(goal.id, {
          type: values.type,
          amount: values.amount,
          date: values.date,
          ...(values.note ? { note: values.note } : {}),
          ...(values.count_as_spending ? { count_as_spending: true } : {}),
        });
        const verb = values.type === 'deposit' ? 'Added' : 'Withdrew';
        toast({
          title: `${verb} ${formatMoney(values.amount)}`,
          description: joinNotes(
            result.transaction &&
              'Also recorded as an expense in your Savings category.',
            statusNote(goal, result.goal)
          ),
        });
      }
    } catch (err) {
      fail(entry ? 'Failed to update entry' : 'Failed to save entry', err);
      throw err;
    }
  };

  const removeEntry = (goal: SavingsGoal, entry: SavingsEntry) => {
    const kind = entry.type === 'deposit' ? 'deposit' : 'withdrawal';
    const linked = entry.transaction_id
      ? ' Its linked expense is removed from your budget too.'
      : '';
    if (
      !confirm(`Delete this ${formatMoney(entry.amount)} ${kind}?${linked}`)
    ) {
      return;
    }
    return entryActions.run(entry.id, async () => {
      try {
        const result = await deleteEntry(goal.id, entry.id);
        toast({
          title: 'Entry deleted',
          description: joinNotes(
            result.deleted_transaction && 'The linked expense was removed too.',
            statusNote(goal, result.goal)
          ),
        });
      } catch (err) {
        fail('Failed to delete entry', err);
      }
    });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:space-y-6 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-foreground md:text-xl">
            Savings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Put money aside in pots and watch them fill up
          </p>
        </div>
        <Button onClick={() => setGoalDialog({ open: true, goal: null })}>
          <Plus className="h-4 w-4" />
          New pot
        </Button>
      </div>

      <div
        role="group"
        aria-label="Pot status"
        className="inline-flex rounded-lg bg-muted p-1"
      >
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => setStatus(f.value)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              status === f.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <QueryError message={error} onRetry={refetch} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-busy="true">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : goals.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-muted/50 p-8 text-center text-sm text-muted-foreground">
          <PiggyBank className="h-8 w-8" />
          <p>{EMPTY_TEXT[status]}</p>
          {status === 'active' && (
            <Button onClick={() => setGoalDialog({ open: true, goal: null })}>
              <Plus className="h-4 w-4" />
              Create your first pot
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              pending={goalActions.isPending(goal.id)}
              expanded={expanded.has(goal.id)}
              onToggleEntries={() => toggleExpanded(goal.id)}
              onAddEntry={() =>
                setEntryDialog({ open: true, goal, entry: null })
              }
              onEdit={() => setGoalDialog({ open: true, goal })}
              onArchive={(archived) => setArchived(goal, archived)}
              onDelete={() => removeGoal(goal)}
              isEntryPending={entryActions.isPending}
              onEditEntry={(entry) =>
                setEntryDialog({ open: true, goal, entry })
              }
              onDeleteEntry={(entry) => removeEntry(goal, entry)}
            />
          ))}
        </div>
      )}

      <GoalDialog
        open={goalDialog.open}
        onOpenChange={(open) => setGoalDialog((d) => ({ ...d, open }))}
        goal={goalDialog.goal}
        onSave={saveGoal}
      />
      <EntryDialog
        open={entryDialog.open}
        onOpenChange={(open) => setEntryDialog((d) => ({ ...d, open }))}
        goalName={entryDialog.goal?.name ?? ''}
        balance={entryDialog.goal?.balance ?? 0}
        entry={entryDialog.entry}
        onSave={saveEntry}
      />
    </div>
  );
}
