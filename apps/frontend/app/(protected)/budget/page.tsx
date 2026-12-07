'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import useBudget from '@/hooks/useBudget';
import { useCategories } from '@/hooks/useCategories';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/useToast';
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
import { SendToTelegramButton } from '@/components/budget/SendToTelegramButton';
import { Plus, ChevronDown } from 'lucide-react';
import BudgetsService from '@/lib/budgets-service';

interface BudgetItem {
  id: string;
  name: string;
  cost: number;
  spent: number;
  status: 'Spent' | 'Not Yet';
}

export default function BudgetPage() {
  const { user } = useAuth();
  // Selected month/year, shared shape with the dashboard's MonthYearPicker
  const [selectedMonth, setSelectedMonth] = useState<{
    year: number;
    month: number;
  }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const {
    budgets,
    selectedBudget,
    items,
    createBudget,
    createBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
    selectBudget,
  } = useBudget();
  const { toast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [expectedCost, setExpectedCost] = useState<string>('');
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [incomeTotal, setIncomeTotal] = useState(0);

  // Keep hook-driven items in sync with local state for the table
  // map hook items (UiBudgetItem) into BudgetItem shape used by the table
  // Ui shape coming from hook: { id, name, cost, status }
  // Update local budgetItems when hook items change
  useEffect(() => {
    if (items && items.length) {
      setBudgetItems(
        items.map((it) => ({
          id: it.id,
          name: it.name,
          cost: it.cost,
          spent: it.spent,
          status: it.status,
        }))
      );
    } else {
      setBudgetItems([]);
    }
  }, [items]);

  // Dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);

  // Use categories hook to get real categories (id + name)
  const { categories: apiCategories } = useCategories();

  // Helper to get category name from id
  const getCategoryName = (id: string) =>
    apiCategories.find((c) => c.id === id)?.name;

  // initial items are loaded from the hook

  const totalAllocated = budgetItems.reduce((sum, item) => sum + item.cost, 0);
  // Effective income is the sum of this month's income sources
  // (budget_incomes), not the legacy single budgets.income field.
  const effectiveIncome = incomeTotal;
  const remainingBudget = effectiveIncome - totalAllocated;
  const allocationPercentage =
    effectiveIncome > 0 ? (totalAllocated / effectiveIncome) * 100 : 0;

  const loadIncomeTotal = useCallback(async () => {
    const { year, month } = selectedMonth;
    try {
      const sum = await BudgetsService.getIncomeSum(year, month);
      setIncomeTotal(sum);
    } catch (err) {
      console.error('Failed to load income total:', err);
      setIncomeTotal(0);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadIncomeTotal();
  }, [loadIncomeTotal]);

  const handleAddBudgetItem = async () => {
    // Ensure we have a budget container for this month; create one
    // automatically if not (budget items just need a budget_id to attach
    // to — income for the month is tracked separately in budget_incomes).
    let budgetId = selectedBudget?.id;

    if (!budgetId) {
      const { year, month } = selectedMonth;
      try {
        const created = await createBudget({ year, month, income: 0 });
        budgetId = created.id;
      } catch (err: any) {
        console.error(err);
        toast({
          title: 'Failed to prepare budget for this month',
          description: err?.message || String(err),
          variant: 'destructive',
        });
        return;
      }
    }

    if (budgetId && selectedCategory && expectedCost) {
      try {
        await createBudgetItem({
          budget_id: budgetId,
          category_id: selectedCategory,
          category_name: getCategoryName(selectedCategory) || selectedCategory,
          amount: parseFloat(expectedCost),
        });
        setSelectedCategory('');
        setExpectedCost('');
        toast({ title: 'Budget item added' });
      } catch (err: any) {
        console.error(err);
        const msg = err?.response?.data?.message || err?.message || String(err);
        toast({
          title: 'Failed to add item',
          description: msg,
          variant: 'destructive',
        });
      }
    }
  };

  const toggleItemStatus = async (id: string) => {
    const item = budgetItems.find((i) => i.id === id);
    if (!item) return;
    const newStatus = item.status === 'Spent' ? 'Not Yet' : 'Spent';
    const spent = newStatus === 'Spent' ? item.cost : 0;
    try {
      await updateBudgetItem(id, { spent });
    } catch (err: any) {
      console.error(err);
    }
  };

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
      setEditingItem(null);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await deleteBudgetItem(id);
    } catch (err: any) {
      console.error(err);
    }
  };

  // When selected month changes, load the budget for that month. If the
  // newly selected month has no budget yet, clear the selection instead of
  // leaving whatever budget (and its items) was previously selected —
  // otherwise switching to an empty month shows the previous month's
  // allocated items as if they belonged to the new one.
  React.useEffect(() => {
    const loadBudgetForMonth = async () => {
      const { year, month } = selectedMonth;
      const budgets = await BudgetsService.getBudgets({ year, month });
      if (budgets && budgets.length > 0) {
        selectBudget(budgets[0].id);
      } else {
        selectBudget(null);
      }
    };
    loadBudgetForMonth();
  }, [selectedMonth]);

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
            budget={selectedBudget}
            budgetItems={items.map((it) => ({
              id: it.id,
              budget_id: selectedBudget?.id || '',
              category_id: '',
              category_name: it.name,
              amount: it.cost,
              spent: it.spent,
            }))}
            incomeTotal={incomeTotal}
          />
          <MonthYearPicker
            value={selectedMonth}
            onChange={(next) => next && setSelectedMonth(next)}
            className="w-full sm:w-auto"
          />
        </div>
      </div>

      {/* Monthly Income and Budget Allocation - Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Monthly Income */}
        <MonthlyIncomeCard
          selectedMonth={`${selectedMonth.year}-${String(selectedMonth.month).padStart(2, '0')}`}
          onIncomeChange={loadIncomeTotal}
        />

        {/* Budget Allocation */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <CardTitle>Budget Allocation</CardTitle>
              <span className="text-sm font-medium text-muted-foreground">
                ${remainingBudget} left
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                <span className="font-medium tabular-nums">
                  ${totalAllocated.toLocaleString()} / $
                  {effectiveIncome.toLocaleString()}
                </span>
                <span className="text-muted-foreground">
                  {Math.round(allocationPercentage)}% allocated
                </span>
              </div>
              <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${Math.min(allocationPercentage, 100)}%` }}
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
                  >
                    <span className="truncate">
                      {getCategoryName(selectedCategory) || 'Select category'}
                    </span>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 max-h-72 overflow-y-auto">
                  {apiCategories.map((category) => (
                    <DropdownMenuItem
                      key={category.id}
                      onClick={() => setSelectedCategory(category.id)}
                    >
                      {category.name}
                    </DropdownMenuItem>
                  ))}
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
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <Button
                className="w-full"
                onClick={handleAddBudgetItem}
                disabled={!selectedCategory || !expectedCost}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Allocated Budget Items */}
      <Card>
        <CardHeader>
          <CardTitle>Allocated Budget Items</CardTitle>
        </CardHeader>
        <CardContent>
          <BudgetTable
            items={budgetItems}
            onToggleStatus={toggleItemStatus}
            onEdit={handleEditItem}
            onDelete={handleDeleteItem}
            pageSize={4}
          />
        </CardContent>
      </Card>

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
