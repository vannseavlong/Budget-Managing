'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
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
  X,
  Edit,
  Trash2,
} from 'lucide-react';

interface BudgetItem {
  id: string;
  name: string;
  cost: number;
  spent: number;
  status: 'Spent' | 'Not Yet';
}

interface BudgetTableProps {
  items: BudgetItem[];
  onToggleStatus: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  pageSize?: number;
  /** True while an action (toggle, delete…) is running for that item */
  isPending?: (id: string) => boolean;
}

export function BudgetTable({
  items,
  onToggleStatus,
  onEdit,
  onDelete,
  pageSize = 5,
  isPending = () => false,
}: BudgetTableProps) {
  const [currentPage, setCurrentPage] = useState(1);

  const totalPages = Math.ceil(items.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentItems = items.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const ActionDropdown = ({ item }: { item: BudgetItem }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={isPending(item.id)}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Item actions"
          loading={isPending(item.id)}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          onClick={() => onToggleStatus(item.id)}
          className="cursor-pointer"
        >
          <X className="h-4 w-4 mr-2" />
          Mark as {item.status === 'Spent' ? 'Not Spent' : 'Spent'}
        </DropdownMenuItem>
        {onEdit && (
          <DropdownMenuItem
            onClick={() => onEdit(item.id)}
            className="cursor-pointer"
          >
            <Edit className="h-4 w-4 mr-2" />
            Edit
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem
            onClick={() => onDelete(item.id)}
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
    <div className="w-full">
      {/* Mobile View */}
      <div className="md:hidden space-y-3">
        {currentItems.map((item) => (
          <div
            key={item.id}
            aria-busy={isPending(item.id) || undefined}
            className={`border rounded-lg p-3 transition-opacity ${isPending(item.id) ? 'opacity-60' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 truncate font-medium">{item.name}</h3>
              <ActionDropdown item={item} />
            </div>
            <div className="mt-1 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-semibold tabular-nums">
                  ${item.cost}
                </div>
                <div className="text-sm text-muted-foreground tabular-nums">
                  Spent: ${item.spent}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onToggleStatus(item.id)}
                disabled={isPending(item.id)}
                className={`shrink-0 text-xs px-3 ${
                  item.status === 'Spent'
                    ? 'bg-foreground text-background hover:bg-foreground/90'
                    : 'bg-muted text-foreground hover:bg-muted/70'
                }`}
              >
                {item.status}
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop View */}
      <div className="hidden md:block">
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item Name</TableHead>
                <TableHead>Cost</TableHead>
                <TableHead>Spent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentItems.length ? (
                currentItems.map((item) => (
                  <TableRow
                    key={item.id}
                    aria-busy={isPending(item.id) || undefined}
                    className={`transition-opacity ${isPending(item.id) ? 'opacity-60' : ''}`}
                  >
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell>${item.cost}</TableCell>
                    <TableCell>${item.spent}</TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onToggleStatus(item.id)}
                        disabled={isPending(item.id)}
                        className={`text-xs px-3 py-1 ${
                          item.status === 'Spent'
                            ? 'bg-foreground text-background hover:bg-foreground/90'
                            : 'bg-muted text-foreground hover:bg-muted/70'
                        }`}
                      >
                        {item.status}
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <ActionDropdown item={item} />
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    No budget items found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pagination */}
      {items.length > 0 && (
        <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-muted-foreground text-center sm:text-left">
            Showing {startIndex + 1} to {Math.min(endIndex, items.length)} of{' '}
            {items.length} items
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="shrink-0"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <p className="text-sm font-medium shrink-0">
                Page {currentPage} of {totalPages}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="shrink-0"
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
