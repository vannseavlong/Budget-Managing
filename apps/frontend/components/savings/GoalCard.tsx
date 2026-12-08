'use client';

import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Edit,
  MoreHorizontal,
  PartyPopper,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CircularProgress } from '@/components/ui/circular-progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { SavingsEntry, SavingsGoal } from '@/types/savings';
import { EntryList } from './EntryList';
import { formatDay, formatMoney, savingsGoalDisplay } from './format';

interface GoalCardProps {
  goal: SavingsGoal;
  pending: boolean;
  expanded: boolean;
  onToggleEntries: () => void;
  onAddEntry: () => void;
  onEdit: () => void;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
  isEntryPending: (entryId: string) => boolean;
  onEditEntry: (entry: SavingsEntry) => void;
  onDeleteEntry: (entry: SavingsEntry) => void;
}

/** One savings pot: balance vs target, progress ring, actions, entries. */
export function GoalCard({
  goal,
  pending,
  expanded,
  onToggleEntries,
  onAddEntry,
  onEdit,
  onArchive,
  onDelete,
  isEntryPending,
  onEditEntry,
  onDeleteEntry,
}: GoalCardProps) {
  const view = savingsGoalDisplay(goal);
  const archived = goal.status === 'archived';

  return (
    <Card
      aria-busy={pending || undefined}
      className={cn(
        'relative transition-opacity',
        pending && 'opacity-60',
        view.achieved && 'border-green-300 dark:border-green-800'
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-lg"
            >
              {goal.emoji || '💰'}
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base leading-snug break-words sm:text-lg">
                {goal.name}
              </CardTitle>
              {goal.target_date && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <CalendarClock className="h-3 w-3" />
                  By {formatDay(goal.target_date)}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {archived && (
              <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                Archived
              </span>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild disabled={pending}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Pot actions"
                  loading={pending}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onEdit} className="cursor-pointer">
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onArchive(!archived)}
                  className="cursor-pointer"
                >
                  {archived ? (
                    <ArchiveRestore className="mr-2 h-4 w-4" />
                  ) : (
                    <Archive className="mr-2 h-4 w-4" />
                  )}
                  {archived ? 'Un-archive' : 'Archive'}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onDelete}
                  className="cursor-pointer text-red-600 hover:text-red-700"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <CircularProgress
            value={view.ring}
            size={84}
            strokeWidth={7}
            className={cn(
              'shrink-0 [&_circle:first-of-type]:stroke-muted',
              // The round line cap would draw a dot on an empty ring.
              view.ring === 0 && '[&_circle:last-of-type]:opacity-0',
              view.achieved
                ? '[&_circle:last-of-type]:stroke-green-500'
                : '[&_circle:last-of-type]:stroke-primary'
            )}
          >
            <span className="text-sm font-semibold tabular-nums">
              {view.percent}
            </span>
          </CircularProgress>
          <div className="min-w-0 space-y-1">
            <p className="flex flex-wrap items-baseline gap-x-1">
              <span className="text-2xl font-bold tabular-nums">
                {formatMoney(goal.balance)}
              </span>
              <span className="text-muted-foreground tabular-nums">
                / {formatMoney(goal.target_amount)}
              </span>
            </p>
            <p className="text-sm text-muted-foreground">{view.remaining}</p>
            {view.monthly && (
              <p className="text-sm font-medium">{view.monthly}</p>
            )}
          </div>
        </div>

        {view.achieved && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/40">
            <PartyPopper className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-700 dark:text-green-400">
              Goal reached! Archive it when you&apos;ve spent it, or keep
              saving.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {archived ? (
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onArchive(false)}
              disabled={pending}
            >
              <ArchiveRestore className="h-4 w-4" />
              Un-archive to add money
            </Button>
          ) : (
            <Button className="flex-1" onClick={onAddEntry} disabled={pending}>
              <Plus className="h-4 w-4" />
              Add / withdraw
            </Button>
          )}
          <Button
            variant="outline"
            onClick={onToggleEntries}
            aria-expanded={expanded}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            {goal.entry_count === 1 ? '1 entry' : `${goal.entry_count} entries`}
          </Button>
        </div>

        {expanded && (
          <EntryList
            goalId={goal.id}
            isPending={isEntryPending}
            onEdit={onEditEntry}
            onDelete={onDeleteEntry}
          />
        )}
      </CardContent>
    </Card>
  );
}
