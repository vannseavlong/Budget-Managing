'use client';

import React, { useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import useBudget from '@/hooks/useBudget';
import { useCategories } from '@/hooks/useCategories';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage, useToast } from '@/hooks/useToast';
import { useMonthIncomes } from '@/hooks/useIncomes';
import { usePendingAction, usePendingIds } from '@/hooks/usePendingAction';
import { QueryError } from '@/components/common/QueryError';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { BudgetTable } from '@/components/common/BudgetTable';
import { EditBudgetItemDialog } from '@/components/common/EditBudgetItemDialog';
import { MonthlyIncomeCard } from '@/components/budget/MonthlyIncomeCard';
import { MonthYearPicker } from '@/components/common/MonthYearPicker';
import { usePeriod } from '@/hooks/usePeriod';
import {
  monthOfPeriod,
  periodForMonth,
} from '@/components/providers/period-provider';
import { SendToTelegramButton } from '@/components/budget/SendToTelegramButton';
import {
  CopyBudgetDialog,
  CopyBudgetEmptyState,
} from '@/components/budget/CopyBudget';
import { useCopyBudget } from '@/hooks/useCopyBudget';
import { Plus, ChevronDown, MoreHorizontal } from 'lucide-react';

interface BudgetItem {
  id: string;
  name: string;
  cost: number;
  spent: number;
  status: 'Spent' | 'Not Yet';
}

export default function BudgetPage() {
  const { user } = useAuth();
  // A budget is a monthly plan, so this page keeps a month picker, but it
  // reads and writes the period shared with Tracker, Dashboard and Summary:
  // a range that is not a whole month opens the month it ends in.
  const { period, setPeriod } = usePeriod();
  const selectedMonth = useMemo(() => monthOfPeriod(period), [period]);
  const setSelectedMonth = (next: { year: number; month: number }) =>
    setPeriod(periodForMonth(next.year, next.month));
  const { year, month } = selectedMonth;
  const {
    budget,
    items: budgetItems,
    loading: budgetLoading,
    error: budgetError,
    refetch: refetchBudget,
    createBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
  } = useBudget({ year, month });
  const {
    expected: expectedIncome,
    loading: incomesLoading,
    error: incomesError,
    refetch: refetchIncomes,
  } = useMonthIncomes(year, month);
  const { toast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [expectedCost, setExpectedCost] = useState<string>('');
  const rowActions = usePendingIds();
  // One guard for the empty-state button and the dialog: the backend also
  // refuses a second copy while one runs (409).
  const [copyBudget, copyingBudget] = useCopyBudget();
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);

  // Dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);

  // Use categories hook to get real categories (id + name)
  const {
    categories: apiCategories,
    loading: categoriesLoading,
    loadError: categoriesError,
    refreshCategories,
  } = useCategories();

  // Helper to get category name from id
  const getCategoryName = (id: string) =>
    apiCategories.find((c) => c.id === id)?.name;

  // One skeleton until everything the page shows has loaded, instead of
  // rendering $0 totals first and filling them in piece by piece.
  const loading = budgetLoading || incomesLoading;
  const loadError = budgetError ?? incomesError;
  const isEmptyMonth = budgetItems.length === 0;

  const totalAllocated = budgetItems.reduce((sum, item) => sum + item.cost, 0);
  // The month is planned against expected income: received + pending
  // (cancelled excluded), from this month's budget_incomes rows, not the
  // legacy budgets.income field. A copied month whose incomes are all still
  // pending must not read as $0 income.
  const effectiveIncome = expectedIncome;
  const remainingBudget = effectiveIncome - totalAllocated;
  const allocationPercentage =
    effectiveIncome > 0 ? (totalAllocated / effectiveIncome) * 100 : 0;

  const [handleAddBudgetItem, addingItem] = usePendingAction(async () => {
    if (!selectedCategory || !expectedCost) return;
    try {
      // Creates this month's budget first if it doesn't have one yet
      await createBudgetItem({
        category_id: selectedCategory,
        category_name: getCategoryName(selectedCategory) || selectedCategory,
        amount: parseFloat(expectedCost),
      });
      setSelectedCategory('');
      setExpectedCost('');
      toast({ title: 'Budget item added' });
    } catch (err) {
      console.error(err);
      toast({
        title: 'Failed to add item',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
    }
  });

  const toggleItemStatus = (id: string) =>
    rowActions.run(id, async () => {
      const item = budgetItems.find((i) => i.id === id);
      if (!item) return;
      const newStatus = item.status === 'Spent' ? 'Not Yet' : 'Spent';
      const spent = newStatus === 'Spent' ? item.cost : 0;
      try {
        await updateBudgetItem(id, { spent });
      } catch (err) {
        console.error(err);
        toast({
          title: 'Failed to update item',
          description: errorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });

  const handleEditItem = (id: string) => {
    // Find the item to edit
    const itemToEdit = budgetItems.find((item) => item.id === id);
    if (itemToEdit) {
      setEditingItem(itemToEdit);
      setEditDialogOpen(true);
    }
  };

  const handleSaveEditedItem = async (
    id: string,
    category: string,
    cost: number
  ) => {
    try {
      await updateBudgetItem(id, { category_name: category, amount: cost });
      toast({ title: 'Budget item updated' });
    } catch (err) {
      console.error(err);
      toast({
        title: 'Failed to update item',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const handleDeleteItem = (id: string) =>
    rowActions.run(id, async () => {
      try {
        await deleteBudgetItem(id);
        toast({ title: 'Budget item deleted' });
      } catch (err) {
        console.error(err);
        toast({
          title: 'Failed to delete item',
          description: errorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg md:text-xl font-semibold text-foreground">
            Hello, {user?.name || 'Demo User'} 👋
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Set your monthly income and allocate spending by category
          </p>
        </div>
        {/* Month Selector and Send to Telegram */}
        <div className="grid grid-cols-2 items-center gap-2 sm:flex">
          <SendToTelegramButton
            budget={loading ? null : budget}
            budgetItems={budgetItems.map((it) => ({
              id: it.id,
              budget_id: budget?.id || '',
              category_id: '',
              category_name: it.name,
              amount: it.cost,
              spent: it.spent,
            }))}
            incomeTotal={expectedIncome}
          />
          <MonthYearPicker
            value={selectedMonth}
            onChange={(next) => next && setSelectedMonth(next)}
            className="w-full sm:w-auto"
          />
        </div>
      </div>

      {loading ? (
        <BudgetPageSkeleton />
      ) : loadError ? (
        <QueryError
          message={loadError}
          onRetry={() => Promise.all([refetchBudget(), refetchIncomes()])}
        />
      ) : (
        <>
          {/* Monthly Income and Budget Allocation - Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            {/* Monthly Income */}
            <MonthlyIncomeCard year={year} month={month} />

            {/* Budget Allocation */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <CardTitle>Budget Allocation</CardTitle>
                  <span className="text-sm font-medium text-muted-foreground">
                    ${remainingBudget.toLocaleString()} left
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                    <span className="font-medium tabular-nums">
                      ${totalAllocated.toLocaleString()} / $
                      {effectiveIncome.toLocaleString()}{' '}
                      <span className="font-normal text-muted-foreground">
                        expected income
                      </span>
                    </span>
                    <span className="text-muted-foreground">
                      {Math.round(allocationPercentage)}% allocated
                    </span>
                  </div>
                  <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{
                        width: `${Math.min(allocationPercentage, 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Budget Categories Form */}
          <Card>
            <CardHeader>
              <CardTitle>Budget Categories</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-6">
                  <Label
                    htmlFor="category"
                    className="text-sm font-medium text-foreground"
                  >
                    Category
                  </Label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full justify-between mt-1"
                        id="category"
                        disabled={addingItem || categoriesLoading}
                      >
                        <span className="truncate">
                          {categoriesLoading
                            ? 'Loading categories…'
                            : getCategoryName(selectedCategory) ||
                              'Select category'}
                        </span>
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 max-h-72 overflow-y-auto">
                      {categoriesError ? (
                        <DropdownMenuItem
                          onClick={() => void refreshCategories()}
                        >
                          Couldn&apos;t load categories — tap to retry
                        </DropdownMenuItem>
                      ) : (
                        apiCategories.map((category) => (
                          <DropdownMenuItem
                            key={category.id}
                            onClick={() => setSelectedCategory(category.id)}
                          >
                            {category.name}
                          </DropdownMenuItem>
                        ))
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="md:col-span-4">
                  <Label
                    htmlFor="cost"
                    className="text-sm font-medium text-foreground"
                  >
                    Expected Cost
                  </Label>
                  <div className="flex items-center mt-1">
                    <span className="text-sm mr-2">$</span>
                    <Input
                      id="cost"
                      type="number"
                      inputMode="decimal"
                      value={expectedCost}
                      onChange={(e) => setExpectedCost(e.target.value)}
                      placeholder="0"
                      disabled={addingItem}
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <Button
                    className="w-full"
                    onClick={handleAddBudgetItem}
                    loading={addingItem}
                    disabled={!selectedCategory || !expectedCost}
                  >
                    <Plus className="h-4 w-4" />
                    {addingItem ? 'Adding…' : 'Add'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Allocated Budget Items */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>Allocated Budget Items</CardTitle>
                {isEmptyMonth && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label="Budget actions"
                        disabled={copyingBudget}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => setCopyDialogOpen(true)}
                      >
                        Copy from another month…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isEmptyMonth && (
                <CopyBudgetEmptyState
                  key={`${year}-${month}`}
                  target={selectedMonth}
                  copying={copyingBudget}
                  onCopy={copyBudget}
                />
              )}
              <BudgetTable
                items={budgetItems}
                onToggleStatus={toggleItemStatus}
                onEdit={handleEditItem}
                onDelete={handleDeleteItem}
                isPending={rowActions.isPending}
                pageSize={4}
              />
            </CardContent>
          </Card>
        </>
      )}

      {copyDialogOpen && (
        <CopyBudgetDialog
          open
          onOpenChange={setCopyDialogOpen}
          target={selectedMonth}
          copying={copyingBudget}
          onCopy={copyBudget}
        />
      )}

      {/* Edit Budget Item Dialog */}
      <EditBudgetItemDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        item={editingItem}
        onSave={handleSaveEditedItem}
        categories={apiCategories.map((c) => c.name)}
      />
    </div>
  );
}

function BudgetPageSkeleton() {
  return (
    <div className="space-y-4 md:space-y-6" aria-busy="true">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
      <Skeleton className="h-40 rounded-xl md:h-32" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
