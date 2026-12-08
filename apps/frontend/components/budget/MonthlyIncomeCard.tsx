'use client';

import { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  MoreVertical,
  Pencil,
  Trash2,
  Plus,
  Check,
  X,
  CircleCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BudgetIncome, IncomeStatus } from '@/lib/budgets-service';
import {
  incomeDisplayStatus,
  incomeStatusOf,
  useLocalToday,
  useMonthIncomes,
  type IncomeDisplayStatus,
  type IncomeInput,
} from '@/hooks/useIncomes';
import { usePendingAction, usePendingIds } from '@/hooks/usePendingAction';
import { errorMessage, useToast } from '@/hooks/useToast';

interface MonthlyIncomeCardProps {
  year: number;
  month: number;
}

const STATUS_OPTIONS: { value: IncomeStatus; label: string }[] = [
  { value: 'received', label: 'Received' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
];

const BADGES: Record<
  IncomeDisplayStatus,
  { label: string; className: string }
> = {
  received: {
    label: 'Received',
    className:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  pending: {
    label: 'Pending',
    className:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  overdue: {
    label: 'Overdue',
    className:
      'bg-red-500/15 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-muted text-muted-foreground',
  },
};

function StatusBadge({ status }: { status: IncomeDisplayStatus }) {
  const badge = BADGES[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        badge.className
      )}
    >
      {badge.label}
    </span>
  );
}

/** Native select, styled like <Input> (a full listbox is overkill here). */
function StatusSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: IncomeStatus;
  onChange: (value: IncomeStatus) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as IncomeStatus)}
      disabled={disabled}
      className="border-input dark:bg-input/30 h-10 w-full min-w-0 rounded-md border bg-transparent px-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:text-sm"
    >
      {STATUS_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** "Dec 15" from YYYY-MM-DD, read as a local calendar date. */
function formatExpectedDate(value: string) {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return value;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

const money = (value: number) => `$${value.toFixed(2)}`;

/**
 * The expected date only means something while an income is pending. For
 * other statuses it is left out of the request, so the stored value stays.
 */
function statusPayload(
  status: IncomeStatus,
  expectedDate: string,
  clearEmpty: boolean
): Pick<IncomeInput, 'status' | 'expected_date'> {
  if (status !== 'pending') return { status };
  if (expectedDate) return { status, expected_date: expectedDate };
  return clearEmpty ? { status, expected_date: null } : { status };
}

export function MonthlyIncomeCard({ year, month }: MonthlyIncomeCardProps) {
  const {
    incomes,
    received,
    pending,
    loading,
    createIncome,
    updateIncome,
    markReceived,
    deleteIncome,
  } = useMonthIncomes(year, month);
  const [source, setSource] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<IncomeStatus>('received');
  const [expectedDate, setExpectedDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSource, setEditSource] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editStatus, setEditStatus] = useState<IncomeStatus>('received');
  const [editDate, setEditDate] = useState('');
  const { toast } = useToast();
  const rowActions = usePendingIds();
  const marking = usePendingIds();
  const today = useLocalToday();

  const parseAmount = (value: string) => {
    const parsed = parseFloat(value);
    if (isNaN(parsed) || parsed < 0) {
      toast({ title: 'Enter a valid income amount', variant: 'destructive' });
      return null;
    }
    return parsed;
  };

  const [handleAdd, adding] = usePendingAction(async () => {
    const parsedAmount = parseAmount(amount);
    if (parsedAmount === null) return;
    try {
      await createIncome({
        amount: parsedAmount,
        source: source.trim(),
        ...statusPayload(status, expectedDate, false),
      });
      toast({ title: 'Income source added' });
      setSource('');
      setAmount('');
      setStatus('received');
      setExpectedDate('');
    } catch (error) {
      toast({
        title: 'Failed to add income',
        description: errorMessage(error, 'Please try again.'),
        variant: 'destructive',
      });
    }
  });

  const startEdit = (income: BudgetIncome) => {
    setEditingId(income.id);
    setEditSource(income.source || '');
    setEditAmount(String(income.amount));
    setEditStatus(incomeStatusOf(income));
    setEditDate(income.expected_date?.slice(0, 10) ?? '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditSource('');
    setEditAmount('');
    setEditStatus('received');
    setEditDate('');
  };

  const handleUpdate = (id: string) =>
    rowActions.run(id, async () => {
      const parsedAmount = parseAmount(editAmount);
      if (parsedAmount === null) return;
      try {
        await updateIncome(id, {
          amount: parsedAmount,
          source: editSource.trim(),
          ...statusPayload(editStatus, editDate, true),
        });
        toast({ title: 'Income updated' });
        cancelEdit();
      } catch (error) {
        toast({
          title: 'Failed to update income',
          description: errorMessage(error, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });

  const handleMarkReceived = (income: BudgetIncome) =>
    rowActions.run(income.id, () =>
      marking.run(income.id, async () => {
        try {
          await markReceived(income);
          toast({ title: 'Marked as received' });
        } catch (error) {
          toast({
            title: 'Failed to mark income received',
            description: errorMessage(error, 'Please try again.'),
            variant: 'destructive',
          });
        }
      })
    );

  const handleDelete = (id: string) => {
    if (!confirm('Are you sure you want to delete this income source?')) {
      return;
    }
    return rowActions.run(id, async () => {
      try {
        await deleteIncome(id);
        toast({ title: 'Income deleted' });
        if (editingId === id) cancelEdit();
      } catch (error) {
        toast({
          title: 'Failed to delete income',
          description: errorMessage(error, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 space-y-0 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg">
          💰 Monthly Income
        </CardTitle>
        {loading ? (
          <Skeleton className="h-5 w-40" />
        ) : (
          <p className="text-sm tabular-nums" data-testid="income-totals">
            <span className="text-muted-foreground">Received </span>
            <span className="font-semibold">{money(received)}</span>
            <span className="text-muted-foreground"> · Pending </span>
            <span className="font-semibold">{money(pending)}</span>
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="mt-3 h-10 w-full" />
          </div>
        ) : (
          <>
            {incomes.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                No income sources yet for this month.
              </div>
            ) : (
              <ul className="space-y-2">
                {incomes.map((income) => {
                  const busy = rowActions.isPending(income.id);
                  if (editingId === income.id) {
                    return (
                      <li
                        key={income.id}
                        className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_8.5rem]"
                      >
                        <Input
                          value={editSource}
                          onChange={(e) => setEditSource(e.target.value)}
                          placeholder="Source"
                          aria-label="Edit source"
                          disabled={busy}
                          className="col-span-2 sm:col-span-1"
                        />
                        <div className="relative min-w-0">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                            $
                          </span>
                          <Input
                            type="number"
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            placeholder="0"
                            aria-label="Edit amount"
                            disabled={busy}
                            className="pl-6"
                          />
                        </div>
                        <StatusSelect
                          label="Edit status"
                          value={editStatus}
                          onChange={setEditStatus}
                          disabled={busy}
                        />
                        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-3">
                          {editStatus === 'pending' && (
                            <label className="flex min-w-0 basis-full items-center gap-2 text-sm text-muted-foreground sm:basis-0 sm:flex-1">
                              <span className="shrink-0">Expected</span>
                              <Input
                                type="date"
                                value={editDate}
                                onChange={(e) => setEditDate(e.target.value)}
                                aria-label="Edit expected date"
                                disabled={busy}
                              />
                            </label>
                          )}
                          <div className="ml-auto flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-10 p-0 md:size-8"
                              aria-label="Save income"
                              loading={busy}
                              onClick={() => handleUpdate(income.id)}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-10 p-0 md:size-8"
                              aria-label="Cancel editing"
                              disabled={busy}
                              onClick={cancelEdit}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  }

                  const display = incomeDisplayStatus(income, today);
                  const cancelled = display === 'cancelled';
                  const awaiting =
                    display === 'pending' || display === 'overdue';
                  const name = income.source || 'Income';
                  return (
                    <li
                      key={income.id}
                      aria-busy={busy || undefined}
                      className={cn(
                        'flex items-center gap-2 rounded-md border px-3 py-2 transition-opacity',
                        busy && 'opacity-60'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className={cn(
                            'truncate text-sm font-medium',
                            cancelled && 'text-muted-foreground line-through'
                          )}
                        >
                          {name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          <StatusBadge status={display} />
                          {awaiting && income.expected_date && (
                            <span>
                              Expected{' '}
                              {formatExpectedDate(income.expected_date)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-sm tabular-nums',
                          cancelled && 'text-muted-foreground line-through'
                        )}
                      >
                        {money(Number(income.amount) || 0)}
                      </span>
                      <div className="flex items-center">
                        {awaiting && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="size-10 p-0 text-emerald-700 md:size-8 dark:text-emerald-300"
                            aria-label={`Mark ${name} received`}
                            title="Mark received"
                            loading={marking.isPending(income.id)}
                            disabled={busy}
                            onClick={() => handleMarkReceived(income)}
                          >
                            <CircleCheck className="h-4 w-4" />
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild disabled={busy}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-10 p-0 md:size-8"
                              aria-label="Income actions"
                              loading={busy && !marking.isPending(income.id)}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => startEdit(income)}>
                              <Pencil className="h-4 w-4 mr-2" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDelete(income.id)}
                              className="text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Add new income source */}
            <form
              className="grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-[minmax(0,1fr)_7rem_8.5rem]"
              onSubmit={(e) => {
                e.preventDefault();
                if (amount) void handleAdd();
              }}
            >
              <Input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Source (e.g. Salary)"
                aria-label="Source"
                disabled={adding}
                className="col-span-2 sm:col-span-1"
              />
              <div className="relative min-w-0">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                  $
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  aria-label="Amount"
                  disabled={adding}
                  className="pl-6"
                />
              </div>
              <StatusSelect
                label="Status"
                value={status}
                onChange={setStatus}
                disabled={adding}
              />
              <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-3">
                {status === 'pending' && (
                  <label className="flex min-w-0 basis-full items-center gap-2 text-sm text-muted-foreground sm:basis-0 sm:flex-1">
                    <span className="shrink-0">Expected</span>
                    <Input
                      type="date"
                      value={expectedDate}
                      onChange={(e) => setExpectedDate(e.target.value)}
                      aria-label="Expected date"
                      disabled={adding}
                    />
                  </label>
                )}
                <Button
                  type="submit"
                  size="sm"
                  className="ml-auto h-10 w-full sm:w-auto md:h-9"
                  loading={adding}
                  disabled={!amount}
                >
                  <Plus className="h-4 w-4" />
                  Add income
                </Button>
              </div>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}
