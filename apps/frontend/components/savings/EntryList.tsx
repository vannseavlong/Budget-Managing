'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit,
  Receipt,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { useSavingsGoal } from '@/hooks/useSavings';
import type { SavingsEntry } from '@/types/savings';
import { formatDay, formatMoney } from './format';

interface EntryListProps {
  goalId: string;
  isPending: (entryId: string) => boolean;
  onEdit: (entry: SavingsEntry) => void;
  onDelete: (entry: SavingsEntry) => void;
}

/** A pot's deposits and withdrawals, newest first. */
export function EntryList({
  goalId,
  isPending,
  onEdit,
  onDelete,
}: EntryListProps) {
  const { goal, loading, error, refetch } = useSavingsGoal(goalId);

  if (error) return <QueryError message={error} onRetry={refetch} />;
  if (loading || !goal) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-12 rounded-lg" />
        <Skeleton className="h-12 rounded-lg" />
      </div>
    );
  }
  if (goal.entries.length === 0) {
    return (
      <p className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
        No deposits or withdrawals yet.
      </p>
    );
  }

  return (
    <ul className="divide-y rounded-lg border" aria-label="Entries">
      {goal.entries.map((entry) => {
        const deposit = entry.type === 'deposit';
        const pending = isPending(entry.id);
        return (
          <li
            key={entry.id}
            aria-busy={pending || undefined}
            className={`flex items-center gap-3 p-3 transition-opacity ${pending ? 'opacity-60' : ''}`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                deposit
                  ? 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-400'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
              }`}
            >
              {deposit ? (
                <ArrowDownLeft className="h-4 w-4" />
              ) : (
                <ArrowUpRight className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium tabular-nums">
                {deposit ? '+' : '−'}
                {formatMoney(entry.amount)}
                <span className="ml-2 font-normal text-muted-foreground">
                  {deposit ? 'Deposit' : 'Withdrawal'}
                </span>
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDay(entry.date)}
                {entry.note ? ` · ${entry.note}` : ''}
              </p>
              {entry.transaction_id && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Receipt className="h-3 w-3" />
                  Counted as spending
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit entry"
                disabled={pending}
                onClick={() => onEdit(entry)}
              >
                <Edit className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete entry"
                loading={pending}
                onClick={() => onDelete(entry)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
