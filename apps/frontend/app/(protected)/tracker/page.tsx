'use client';

import { useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAuth } from '@/hooks/useAuth';
import { useCategories } from '@/hooks/useCategories';
import { useTransactions } from '@/hooks/useTransactions';
import { usePeriod } from '@/hooks/usePeriod';
import { startOfPeriod, sumSince } from '@/lib/transaction-stats';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ChevronDown,
  Plus,
  TrendingUp,
  DollarSign,
  Upload,
} from 'lucide-react';
import { TransactionTable } from '@/components/common/TransactionTable';
import { EditTransactionDialog } from '@/components/common/EditTransactionDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { errorMessage, useToast } from '@/hooks/useToast';
import { usePendingAction, usePendingIds } from '@/hooks/usePendingAction';
import { useRecurringActions } from '@/hooks/useRecurring';
import { RecurringList } from '@/components/recurring/RecurringList';
import { ImportDialog } from '@/components/import/ImportDialog';
import { releaseRecurringRun } from '@/components/recurring/RecurringRunner';
import {
  FREQUENCY_LABELS,
  describeFirstRun,
  isDueButNotCreated,
  isDay,
} from '@/components/recurring/format';
import { shortDayLabel, timestampForDay, todayDay } from '@/lib/money-format';
import { recurringErrorMessage } from '@/lib/recurring-service';
import type { RecurringFrequency } from '@/types/recurring';
import { DatePicker } from '@/components/ui/date-picker';

type Repeat = 'none' | RecurringFrequency;

const REPEAT_OPTIONS: { value: Repeat; label: string }[] = [
  { value: 'none', label: "Doesn't repeat" },
  ...(Object.entries(FREQUENCY_LABELS) as [RecurringFrequency, string][]).map(
    ([value, label]) => ({ value, label })
  ),
];

type TrackerTab = 'transactions' | 'recurring';

const TABS: { value: TrackerTab; label: string }[] = [
  { value: 'transactions', label: 'Transactions' },
  { value: 'recurring', label: 'Recurring' },
];

interface UiTransaction {
  id: string;
  itemName: string;
  amount: number;
  category: string;
  date: string;
  time: string;
}

/** Local calendar day (`YYYY-MM-DD`), so the period filter and the shown
 * date agree with the user's own day rather than UTC. */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatTime(iso: string, fallback?: string): string {
  if (fallback) return fallback;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export default function TrackerPage() {
  const { user } = useAuth();
  const {
    categories: apiCategories,
    loading: categoriesLoading,
    loadError: categoriesError,
    refreshCategories,
  } = useCategories();
  const {
    transactions: apiTransactions,
    loading: transactionsLoading,
    error,
    refetch,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  } = useTransactions();

  const [itemName, setItemName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Select Category');
  const [repeat, setRepeat] = useState<Repeat>('none');
  // The spend's day, or a recurring rule's first day: today by default.
  const [entryDate, setEntryDate] = useState(() => todayDay());
  const [tab, setTab] = useState<TrackerTab>('transactions');
  const { createRule, runDue } = useRecurringActions();
  const [editingTransaction, setEditingTransaction] =
    useState<UiTransaction | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const { toast } = useToast();
  const rowActions = usePendingIds();
  const { period, setPeriod } = usePeriod();

  const categoryNames = useMemo(
    () => apiCategories.map((c) => c.name),
    [apiCategories]
  );

  const categoryIdByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of apiCategories) map.set(c.name, c.id);
    return map;
  }, [apiCategories]);

  const transactions = useMemo<UiTransaction[]>(
    () =>
      apiTransactions.map((t) => ({
        id: t.id,
        itemName: t.name,
        amount: t.amount,
        category: t.category_name || 'Uncategorized',
        date: formatDate(t.date),
        time: formatTime(t.date, t.time),
      })),
    [apiTransactions]
  );

  const todayTotal = sumSince(
    apiTransactions,
    startOfPeriod('daily', new Date())
  );
  const todayCount = apiTransactions.filter(
    (t) => new Date(t.date) >= startOfPeriod('daily', new Date())
  ).length;

  const thisWeekTotal = sumSince(
    apiTransactions,
    startOfPeriod('weekly', new Date())
  );
  const thisWeekCount = apiTransactions.filter(
    (t) => new Date(t.date) >= startOfPeriod('weekly', new Date())
  ).length;

  const allTimeTotal = apiTransactions.reduce((sum, t) => sum + t.amount, 0);

  const [handleAddTransaction, isSubmitting] = usePendingAction(async () => {
    if (!itemName.trim() || !amount || category === 'Select Category') return;

    const categoryId = categoryIdByName.get(category);
    if (!categoryId) return;

    if (repeat !== 'none') {
      if (!isDay(entryDate)) return;
      // A rule, not a transaction: its first occurrence on the start date
      // would duplicate a manual row.
      try {
        const rule = await createRule({
          name: itemName.trim(),
          amount: parseFloat(amount),
          category_id: categoryId,
          frequency: repeat,
          start_date: entryDate,
        });
        setItemName('');
        setAmount('');
        setCategory('Select Category');
        setRepeat('none');
        setEntryDate(todayDay());
        const run = await runDue();
        toast({
          title: `Repeats ${FREQUENCY_LABELS[repeat].toLowerCase()}`,
          description: describeFirstRun(rule, run),
        });
        if (isDueButNotCreated(rule, run)) releaseRecurringRun();
      } catch (err) {
        console.error('Failed to add recurring transaction:', err);
        toast({
          title: 'Failed to add recurring transaction',
          description: recurringErrorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
      return;
    }

    const date = timestampForDay(entryDate);
    if (!date) return;
    try {
      await createTransaction({
        name: itemName.trim(),
        amount: parseFloat(amount),
        category_id: categoryId,
        category_name: category,
        date,
      });
      const isToday = entryDate === todayDay();
      setItemName('');
      setAmount('');
      setCategory('Select Category');
      setEntryDate(todayDay());
      toast({
        title: 'Transaction added',
        description: isToday
          ? undefined
          : `Added to ${shortDayLabel(entryDate)}`,
      });
    } catch (err) {
      console.error('Failed to add transaction:', err);
      toast({
        title: 'Failed to add transaction',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
    }
  });

  const handleEditTransaction = (id: string) => {
    const transaction = transactions.find((t) => t.id === id);
    if (transaction) {
      setEditingTransaction(transaction);
      setIsEditDialogOpen(true);
    }
  };

  const handleDeleteTransaction = (id: string) =>
    rowActions.run(id, async () => {
      try {
        await deleteTransaction(id);
        toast({ title: 'Transaction deleted' });
      } catch (err) {
        console.error('Failed to delete transaction:', err);
        toast({
          title: 'Failed to delete transaction',
          description: errorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });

  const handleSaveTransaction = async (
    id: string,
    newItemName: string,
    newAmount: number,
    newCategory: string
  ) => {
    const categoryId = categoryIdByName.get(newCategory);
    try {
      await updateTransaction(id, {
        name: newItemName,
        amount: newAmount,
        category_id: categoryId,
        category_name: newCategory,
      });
      toast({ title: 'Transaction updated' });
    } catch (err) {
      console.error('Failed to update transaction:', err);
      toast({
        title: 'Failed to update transaction',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const loading = transactionsLoading || categoriesLoading;

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg md:text-xl font-semibold text-foreground">
            Hello, {user?.name || 'Demo User'} 👋
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track and manage your daily expenses
          </p>
        </div>
        <Button
          variant="outline"
          className="shrink-0"
          onClick={() => setIsImportOpen(true)}
        >
          <Upload className="h-4 w-4" />
          Import CSV
        </Button>
      </div>

      {/* Summary Cards */}
      {error ? (
        <QueryError message={error} onRetry={refetch} />
      ) : loading ? (
        <div
          className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4"
          aria-busy="true"
        >
          <Skeleton className="col-span-2 h-24 rounded-xl lg:col-span-1 md:h-32" />
          <Skeleton className="h-24 rounded-xl md:h-32" />
          <Skeleton className="h-24 rounded-xl md:h-32" />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <Card className="relative col-span-2 overflow-hidden lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
              <CardTitle className="truncate text-xs sm:text-sm font-medium">
                Today&apos;s Total
              </CardTitle>
              <div className="h-8 w-8 shrink-0 bg-blue-100 dark:bg-blue-950/60 rounded-full flex items-center justify-center">
                <DollarSign className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="truncate text-xl sm:text-2xl font-bold tabular-nums">
                ${todayTotal.toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {todayCount} transaction{todayCount !== 1 ? 's' : ''} today
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
              <CardTitle className="truncate text-xs sm:text-sm font-medium">
                This Week
              </CardTitle>
              <div className="h-8 w-8 shrink-0 bg-green-100 dark:bg-green-950/60 rounded-full flex items-center justify-center">
                <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="truncate text-xl sm:text-2xl font-bold tabular-nums">
                ${thisWeekTotal.toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {thisWeekCount} transaction{thisWeekCount !== 1 ? 's' : ''} this
                week
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-0 sm:pb-2">
              <CardTitle className="truncate text-xs sm:text-sm font-medium">
                All Time
              </CardTitle>
              <div className="h-8 w-8 shrink-0 bg-purple-100 dark:bg-purple-950/60 rounded-full flex items-center justify-center">
                <DollarSign className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="truncate text-xl sm:text-2xl font-bold tabular-nums">
                ${allTimeTotal.toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {apiTransactions.length} total transaction
                {apiTransactions.length !== 1 ? 's' : ''}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add New Transaction Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" />
            Add New Transaction
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <div className="space-y-2">
              <label htmlFor="itemName" className="text-sm font-medium">
                Item Name
              </label>
              <Input
                id="itemName"
                placeholder="Enter item name"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="amount" className="text-sm font-medium">
                Amount
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">
                  $
                </span>
                <Input
                  id="amount"
                  type="number"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="pl-8"
                  step="0.01"
                  min="0"
                  disabled={isSubmitting}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between"
                    disabled={isSubmitting || categoriesLoading}
                  >
                    <span className="truncate">
                      {categoriesLoading ? 'Loading categories…' : category}
                    </span>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-48 max-h-72 overflow-y-auto">
                  {categoriesError ? (
                    <DropdownMenuItem onClick={() => void refreshCategories()}>
                      Couldn&apos;t load categories — tap to retry
                    </DropdownMenuItem>
                  ) : categoryNames.length === 0 ? (
                    <DropdownMenuItem disabled>
                      No categories yet — add one first
                    </DropdownMenuItem>
                  ) : (
                    categoryNames.map((cat) => (
                      <DropdownMenuItem
                        key={cat}
                        onClick={() => setCategory(cat)}
                      >
                        {cat}
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="space-y-2">
              <label htmlFor="repeat" className="text-sm font-medium">
                Repeat
              </label>
              <Select
                value={repeat}
                onValueChange={(next) => setRepeat(next as Repeat)}
                disabled={isSubmitting}
              >
                <SelectTrigger id="repeat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPEAT_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label htmlFor="entryDate" className="text-sm font-medium">
                {repeat !== 'none' ? 'Starts on' : 'Date'}
              </label>
              <DatePicker
                id="entryDate"
                value={entryDate}
                onChange={setEntryDate}
                disabled={isSubmitting}
                aria-invalid={isDay(entryDate) ? undefined : true}
              />
            </div>
            <div className="space-y-2 flex items-end">
              <Button
                onClick={handleAddTransaction}
                className="w-full"
                loading={isSubmitting}
                disabled={
                  !itemName.trim() ||
                  !amount ||
                  category === 'Select Category' ||
                  !isDay(entryDate)
                }
              >
                <Plus className="h-4 w-4" />
                {isSubmitting
                  ? 'Adding…'
                  : repeat !== 'none'
                    ? 'Add Recurring'
                    : 'Add Transaction'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ToggleGroup
        type="single"
        variant="segmented"
        size="sm"
        aria-label="Tracker view"
        value={tab}
        onValueChange={(next) => {
          if (next) setTab(next as TrackerTab);
        }}
      >
        {TABS.map((t) => (
          <ToggleGroupItem key={t.value} value={t.value} className="px-3">
            {t.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {tab === 'recurring' && (
        <Card>
          <CardHeader>
            <CardTitle>Recurring</CardTitle>
          </CardHeader>
          <CardContent>
            <RecurringList
              categories={apiCategories}
              categoriesLoading={categoriesLoading}
            />
          </CardContent>
        </Card>
      )}

      {/* Transaction History (hidden when loading failed; the error above has a retry) */}
      {tab === 'transactions' && !error && (
        <Card>
          <CardHeader>
            <CardTitle>Transaction History</CardTitle>
          </CardHeader>
          <CardContent>
            <TransactionTable
              transactions={transactions}
              onEdit={handleEditTransaction}
              onDelete={handleDeleteTransaction}
              categories={categoryNames}
              loading={transactionsLoading}
              isPending={rowActions.isPending}
              period={period}
              onPeriodChange={setPeriod}
              pageSize={10}
              searchable={true}
              filterable={true}
            />
          </CardContent>
        </Card>
      )}

      {/* Edit Transaction Dialog */}
      <EditTransactionDialog
        transaction={editingTransaction}
        open={isEditDialogOpen}
        onOpenChange={(open) => {
          setIsEditDialogOpen(open);
          if (!open) setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        categories={categoryNames}
      />

      <ImportDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        categories={apiCategories}
        recentTransactions={apiTransactions}
      />
    </div>
  );
}
