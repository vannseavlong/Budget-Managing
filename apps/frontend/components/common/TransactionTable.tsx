'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { type DateRangeValue, isInRange, presetRange } from '@/lib/date-range';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Edit,
  Trash2,
  Search,
  ChevronDown,
} from 'lucide-react';

interface Transaction {
  id: string;
  itemName: string;
  amount: number;
  category: string;
  date: string;
  time: string;
}

interface TransactionTableProps {
  transactions: Transaction[];
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  pageSize?: number;
  searchable?: boolean;
  filterable?: boolean;
  categories?: string[];
  /** Show placeholder rows until the first data has loaded */
  loading?: boolean;
  /** True while an action (delete…) is running for that transaction */
  isPending?: (id: string) => boolean;
  /**
   * The period to show. Pass it with `onPeriodChange` to control it (the
   * Tracker passes the shared period); otherwise the table keeps its own,
   * starting at this month.
   */
  period?: DateRangeValue;
  onPeriodChange?: (period: DateRangeValue) => void;
}

/**
 * A `YYYY-MM-DD` date is a local calendar day; `new Date('YYYY-MM-DD')`
 * would read it as UTC midnight and shift it a day west of UTC.
 */
function toLocalDay(date: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date(date);
}

export function TransactionTable({
  transactions,
  onEdit,
  onDelete,
  pageSize = 10,
  searchable = true,
  filterable = true,
  categories = [],
  loading = false,
  isPending = () => false,
  period: periodProp,
  onPeriodChange,
}: TransactionTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [ownPeriod, setOwnPeriod] = useState<DateRangeValue>(() =>
    presetRange('this-month')
  );
  const period = periodProp ?? ownPeriod;
  const setPeriod = (next: DateRangeValue) => {
    if (periodProp === undefined) setOwnPeriod(next);
    onPeriodChange?.(next);
  };

  // Jump back to the first page whenever a filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, period]);

  // Filter transactions: period first, then search and category
  const periodTransactions = transactions.filter((transaction) =>
    isInRange(toLocalDay(transaction.date), period)
  );
  const filtersActive =
    searchTerm !== '' || selectedCategory !== 'All Categories';
  const filteredTransactions = periodTransactions.filter((transaction) => {
    const matchesSearch =
      searchTerm === '' ||
      transaction.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      transaction.category.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory =
      selectedCategory === 'All Categories' ||
      transaction.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const emptyAction = (label: string, onClick: () => void) => (
    <Button variant="link" size="sm" className="h-auto p-0" onClick={onClick}>
      {label}
    </Button>
  );

  // Say which filter emptied the list, with a way out of it. "Show all
  // time" only when the period alone is the reason; search/category get
  // "Clear filters" and leave the shared period alone.
  const emptyState =
    transactions.length > 0 &&
    periodTransactions.length === 0 &&
    period.preset !== 'all' ? (
      <span className="flex flex-col items-center gap-1">
        <span>No transactions in this period.</span>
        {emptyAction('Show all time', () => setPeriod(presetRange('all')))}
      </span>
    ) : filtersActive ? (
      <span className="flex flex-col items-center gap-1">
        <span>No matching transactions.</span>
        {emptyAction('Clear filters', () => {
          setSearchTerm('');
          setSelectedCategory('All Categories');
        })}
      </span>
    ) : (
      'No transactions found.'
    );

  const totalPages = Math.ceil(filteredTransactions.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentTransactions = filteredTransactions.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const ActionDropdown = ({ transaction }: { transaction: Transaction }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={isPending(transaction.id)}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Transaction actions"
          loading={isPending(transaction.id)}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {onEdit && (
          <DropdownMenuItem
            onClick={() => onEdit(transaction.id)}
            className="cursor-pointer"
          >
            <Edit className="h-4 w-4 mr-2" />
            Edit
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem
            onClick={() => onDelete(transaction.id)}
            variant="destructive"
            className="cursor-pointer"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="w-full space-y-4">
      {/* Search and Filters */}
      {(searchable || filterable) && (
        <div className="flex flex-col md:flex-row gap-3 md:gap-4 md:items-center justify-between">
          {searchable && (
            <div className="relative w-full md:max-w-sm md:flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search..."
                aria-label="Search transactions"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          )}

          {filterable && (
            <div className="grid grid-cols-2 gap-2 md:flex">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="flex min-w-0 items-center justify-between gap-2"
                  >
                    <span className="truncate">{selectedCategory}</span>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="max-h-72 overflow-y-auto">
                  <DropdownMenuItem
                    onClick={() => setSelectedCategory('All Categories')}
                  >
                    All Categories
                  </DropdownMenuItem>
                  {categories.map((category) => (
                    <DropdownMenuItem
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                    >
                      {category}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DateRangePicker
                value={period}
                onChange={setPeriod}
                // Own row on phones: the range label needs the width.
                className="col-span-2 min-w-0 md:col-span-1"
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile List View */}
      <ul
        className="lg:hidden divide-y rounded-md border"
        aria-busy={loading || undefined}
      >
        {loading ? (
          Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 py-3 pl-3 pr-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
              <Skeleton className="h-4 w-14" />
            </li>
          ))
        ) : currentTransactions.length ? (
          currentTransactions.map((transaction) => (
            <li
              key={transaction.id}
              aria-busy={isPending(transaction.id) || undefined}
              className={`flex items-center gap-3 py-2.5 pl-3 pr-1 transition-opacity ${isPending(transaction.id) ? 'opacity-60' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{transaction.itemName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {transaction.category}
                  {' · '}
                  {transaction.date}
                  {transaction.time ? ` · ${transaction.time}` : ''}
                </p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">
                ${transaction.amount.toFixed(2)}
              </span>
              <ActionDropdown transaction={transaction} />
            </li>
          ))
        ) : (
          <li className="py-10 text-center text-sm text-muted-foreground">
            {emptyState}
          </li>
        )}
      </ul>

      {/* Desktop Table View */}
      <div className="hidden lg:block rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Time</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={loading || undefined}>
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  {[32, 24, 20, 16, 16, 8].map((w, j) => (
                    <TableCell key={j}>
                      <Skeleton
                        className={`h-4 ${j >= 4 ? 'ml-auto' : ''}`}
                        style={{ width: `${w * 4}px` }}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : currentTransactions.length ? (
              currentTransactions.map((transaction) => (
                <TableRow
                  key={transaction.id}
                  aria-busy={isPending(transaction.id) || undefined}
                  className={`transition-opacity ${isPending(transaction.id) ? 'opacity-60' : ''}`}
                >
                  <TableCell className="font-medium">
                    {transaction.itemName}
                  </TableCell>
                  <TableCell>{transaction.category}</TableCell>
                  <TableCell>{transaction.date}</TableCell>
                  <TableCell>{transaction.time}</TableCell>
                  <TableCell className="text-right font-semibold">
                    ${transaction.amount.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right">
                    <ActionDropdown transaction={transaction} />
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center">
                  {emptyState}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {!loading && filteredTransactions.length > 0 && (
        <div className="flex flex-col gap-3 py-2 sm:flex-row sm:items-center sm:justify-between md:py-4">
          <div className="text-sm text-muted-foreground text-center sm:text-left">
            Showing {startIndex + 1} to{' '}
            {Math.min(endIndex, filteredTransactions.length)} of{' '}
            {filteredTransactions.length} transactions
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <p className="shrink-0 text-sm font-medium">
                Page {currentPage} of {totalPages}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
