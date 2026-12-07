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
import { MoreVertical, Pencil, Trash2, Plus, Check, X } from 'lucide-react';
import type { BudgetIncome } from '@/lib/budgets-service';
import { useMonthIncomes } from '@/hooks/useIncomes';
import { usePendingAction, usePendingIds } from '@/hooks/usePendingAction';
import { errorMessage, useToast } from '@/hooks/useToast';

interface MonthlyIncomeCardProps {
  year: number;
  month: number;
}

export function MonthlyIncomeCard({ year, month }: MonthlyIncomeCardProps) {
  const { incomes, total, loading, createIncome, updateIncome, deleteIncome } =
    useMonthIncomes(year, month);
  const [source, setSource] = useState('');
  const [amount, setAmount] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSource, setEditSource] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const { toast } = useToast();
  const rowActions = usePendingIds();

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
      await createIncome({ amount: parsedAmount, source: source.trim() });
      toast({ title: 'Income source added' });
      setSource('');
      setAmount('');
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
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditSource('');
    setEditAmount('');
  };

  const handleUpdate = (id: string) =>
    rowActions.run(id, async () => {
      const parsedAmount = parseAmount(editAmount);
      if (parsedAmount === null) return;
      try {
        await updateIncome(id, {
          amount: parsedAmount,
          source: editSource.trim(),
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
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg">
          💰 Monthly Income
        </CardTitle>
        {loading ? (
          <Skeleton className="h-5 w-20" />
        ) : (
          <span className="text-sm font-semibold tabular-nums">
            ${total.toFixed(2)}
          </span>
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
              <div className="space-y-2">
                {incomes.map((income) => {
                  const busy = rowActions.isPending(income.id);
                  return editingId === income.id ? (
                    <div
                      key={income.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <Input
                        value={editSource}
                        onChange={(e) => setEditSource(e.target.value)}
                        placeholder="Source"
                        disabled={busy}
                        className="basis-full sm:basis-0 sm:flex-1"
                      />
                      <div className="relative min-w-0 flex-1 sm:w-28 sm:flex-none">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                          $
                        </span>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          placeholder="0"
                          disabled={busy}
                          className="pl-6"
                        />
                      </div>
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
                  ) : (
                    <div
                      key={income.id}
                      aria-busy={busy || undefined}
                      className={`flex items-center justify-between rounded-md border px-3 py-2 transition-opacity ${busy ? 'opacity-60' : ''}`}
                    >
                      <span className="text-sm font-medium">
                        {income.source || 'Income'}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-sm tabular-nums">
                          ${Number(income.amount).toFixed(2)}
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild disabled={busy}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-10 p-0 md:size-8"
                              aria-label="Income actions"
                              loading={busy}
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
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add new income source */}
            <form
              className="flex flex-wrap items-center gap-2 pt-3 border-t"
              onSubmit={(e) => {
                e.preventDefault();
                if (amount) void handleAdd();
              }}
            >
              <Input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Source (e.g. Salary)"
                disabled={adding}
                className="basis-full sm:basis-0 sm:flex-1"
              />
              <div className="relative min-w-0 flex-1 sm:w-28 sm:flex-none">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                  $
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  disabled={adding}
                  className="pl-6"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="size-10 p-0 md:size-9"
                aria-label="Add income source"
                loading={adding}
                disabled={!amount}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}
