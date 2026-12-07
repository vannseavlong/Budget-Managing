'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  MonthYearPicker,
  type MonthYearValue,
} from '@/components/common/MonthYearPicker';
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
}: TransactionTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  // null = All Time; otherwise the month/year chosen with the shared picker
  const [selectedMonth, setSelectedMonth] = useState<MonthYearValue | null>(
    null
  );

  // Jump back to the first page whenever a filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedMonth]);

  // Filter transactions
  const filteredTransactions = transactions.filter((transaction) => {
    const matchesSearch =
      searchTerm === '' ||
      transaction.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      transaction.category.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory =
      selectedCategory === 'All Categories' ||
      transaction.category === selectedCategory;

    const matchesMonth =
      selectedMonth === null ||
      transaction.date.startsWith(
        `${selectedMonth.year}-${String(selectedMonth.month).padStart(2, '0')}`
      );

    return matchesSearch && matchesCategory && matchesMonth;
  });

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
            className="cursor-pointer text-red-600 focus:text-red-600"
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

              <MonthYearPicker
                value={selectedMonth}
                onChange={setSelectedMonth}
                allLabel="All Time"
                className="min-w-0 justify-between"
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
            No transactions found.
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
                  No transactions found.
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
