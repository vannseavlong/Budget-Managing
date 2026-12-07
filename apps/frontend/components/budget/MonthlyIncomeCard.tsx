'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoreVertical, Pencil, Trash2, Plus, Check, X } from 'lucide-react';
import BudgetsService, { BudgetIncome } from '@/lib/budgets-service';
import { useToast } from '@/hooks/useToast';

interface MonthlyIncomeCardProps {
  selectedMonth: string; // YYYY-MM format
  onIncomeChange?: () => void;
}

export function MonthlyIncomeCard({
  selectedMonth,
  onIncomeChange,
}: MonthlyIncomeCardProps) {
  const [incomes, setIncomes] = useState<BudgetIncome[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [source, setSource] = useState('');
  const [amount, setAmount] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSource, setEditSource] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const { toast } = useToast();

  const [year, month] = selectedMonth.split('-').map(Number);

  const loadIncomes = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await BudgetsService.getIncomes({ year, month });
      setIncomes(data);
    } catch (error: any) {
      console.error('Failed to load incomes:', error);
      setIncomes([]);
    } finally {
      setIsLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadIncomes();
  }, [loadIncomes]);

  const total = incomes.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  const resetAddForm = () => {
    setSource('');
    setAmount('');
  };

  const handleAdd = async () => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      toast({
        title: 'Enter a valid income amount',
        variant: 'destructive',
      });
      return;
    }

    try {
      await BudgetsService.createIncome({
        year,
        month,
        amount: parsedAmount,
        source: source.trim(),
      });
      toast({ title: 'Income source added' });
      resetAddForm();
      await loadIncomes();
      onIncomeChange?.();
    } catch (error: any) {
      toast({
        title: 'Failed to add income',
        description: error?.message || String(error),
        variant: 'destructive',
      });
    }
  };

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

  const handleUpdate = async (id: string) => {
    const parsedAmount = parseFloat(editAmount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      toast({
        title: 'Enter a valid income amount',
        variant: 'destructive',
      });
      return;
    }

    try {
      await BudgetsService.updateIncome(id, {
        year,
        month,
        amount: parsedAmount,
        source: editSource.trim(),
      });
      toast({ title: 'Income updated' });
      cancelEdit();
      await loadIncomes();
      onIncomeChange?.();
    } catch (error: any) {
      toast({
        title: 'Failed to update income',
        description: error?.message || String(error),
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this income source?')) {
      return;
    }

    try {
      await BudgetsService.deleteIncome(id);
      toast({ title: 'Income deleted' });
      if (editingId === id) cancelEdit();
      await loadIncomes();
      onIncomeChange?.();
    } catch (error: any) {
      toast({
        title: 'Failed to delete income',
        description: error?.message || String(error),
        variant: 'destructive',
      });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg">
          💰 Monthly Income
        </CardTitle>
        <span className="text-sm font-semibold">${total.toFixed(2)}</span>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="text-center py-4 text-muted-foreground">
            Loading...
          </div>
        ) : (
          <>
            {incomes.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                No income sources yet for this month.
              </div>
            ) : (
              <div className="space-y-2">
                {incomes.map((income) =>
                  editingId === income.id ? (
                    <div key={income.id} className="flex flex-wrap items-center gap-2">
                      <Input
                        value={editSource}
                        onChange={(e) => setEditSource(e.target.value)}
                        placeholder="Source"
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
                          className="pl-6"
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="size-10 p-0 md:size-8"
                        onClick={() => handleUpdate(income.id)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="size-10 p-0 md:size-8"
                        onClick={cancelEdit}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div
                      key={income.id}
                      className="flex items-center justify-between rounded-md border px-3 py-2"
                    >
                      <span className="text-sm font-medium">
                        {income.source || 'Income'}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-sm">
                          ${Number(income.amount).toFixed(2)}
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-10 p-0 md:size-8"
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
                  )
                )}
              </div>
            )}

            {/* Add new income source */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t">
              <Input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Source (e.g. Salary)"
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
                  className="pl-6"
                />
              </div>
              <Button size="sm" className="size-10 p-0 md:size-9" onClick={handleAdd} disabled={!amount}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
