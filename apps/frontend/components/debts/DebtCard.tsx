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
  TrendingDown,
  TriangleAlert,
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
import { formatMoney } from '@/lib/money-format';
import { cn } from '@/lib/utils';
import type { Debt, DebtPayment } from '@/types/debts';
import { PaymentList } from './PaymentList';
import { KIND_LABELS, debtDisplay } from './format';

interface DebtCardProps {
  debt: Debt;
  pending: boolean;
  expanded: boolean;
  onTogglePayments: () => void;
  onAddPayment: () => void;
  onEdit: () => void;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
  isPaymentPending: (paymentId: string) => boolean;
  onEditPayment: (payment: DebtPayment) => void;
  onDeletePayment: (payment: DebtPayment) => void;
}

/** One debt: balance left, paid-down progress, payoff estimate, payments. */
export function DebtCard({
  debt,
  pending,
  expanded,
  onTogglePayments,
  onAddPayment,
  onEdit,
  onArchive,
  onDelete,
  isPaymentPending,
  onEditPayment,
  onDeletePayment,
}: DebtCardProps) {
  const view = debtDisplay(debt);
  const archived = debt.status === 'archived';

  return (
    <Card
      aria-busy={pending || undefined}
      className={cn(
        'relative transition-opacity',
        pending && 'opacity-60',
        view.paidOff && 'border-green-300 dark:border-green-800'
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base leading-snug break-words sm:text-lg">
              {debt.name}
            </CardTitle>
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span>{KIND_LABELS[debt.kind] ?? debt.kind}</span>
              {debt.apr !== null && <span>· {debt.apr}% APR</span>}
              {view.due && (
                <span className="flex items-center gap-1">
                  · <CalendarClock className="h-3 w-3" />
                  {view.due}
                </span>
              )}
            </p>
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
                  aria-label="Debt actions"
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
                  className="cursor-pointer text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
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
              view.paidOff
                ? '[&_circle:last-of-type]:stroke-green-500'
                : '[&_circle:last-of-type]:stroke-primary'
            )}
          >
            <span className="text-sm font-semibold tabular-nums">
              {view.percent}
            </span>
          </CircularProgress>
          <div className="min-w-0 space-y-1">
            <p className="text-2xl font-bold tabular-nums">{view.remaining}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {view.paidDown}
            </p>
            {view.paidSoFar && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {view.paidSoFar}
              </p>
            )}
            {debt.min_payment !== null && !view.paidOff && (
              <p className="text-sm text-muted-foreground">
                Minimum {formatMoney(debt.min_payment)}/month
              </p>
            )}
          </div>
        </div>

        {view.payoff && (
          <p
            className={cn(
              'flex items-start gap-2 text-sm font-medium',
              debt.payoff_unreachable && 'text-amber-700 dark:text-amber-400'
            )}
          >
            {debt.payoff_unreachable ? (
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            {view.payoff}
          </p>
        )}

        {view.paidOff && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/40">
            <PartyPopper className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-700 dark:text-green-400">
              Paid off! Archive it to keep the history out of the way.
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
              Un-archive to record payments
            </Button>
          ) : view.paidOff ? (
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onArchive(true)}
              disabled={pending}
            >
              <Archive className="h-4 w-4" />
              Archive
            </Button>
          ) : (
            <Button
              className="flex-1"
              onClick={onAddPayment}
              disabled={pending}
            >
              <Plus className="h-4 w-4" />
              Record payment
            </Button>
          )}
          <Button
            variant="outline"
            onClick={onTogglePayments}
            aria-expanded={expanded}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            {debt.payment_count === 1
              ? '1 payment'
              : `${debt.payment_count} payments`}
          </Button>
        </div>

        {expanded && (
          <PaymentList
            debtId={debt.id}
            isPending={isPaymentPending}
            onEdit={onEditPayment}
            onDelete={onDeletePayment}
          />
        )}
      </CardContent>
    </Card>
  );
}
