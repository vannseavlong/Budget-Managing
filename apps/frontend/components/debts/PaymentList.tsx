'use client';

import { Edit, Receipt, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { useDebt } from '@/hooks/useDebts';
import { formatDay, formatMoney } from '@/lib/money-format';
import type { DebtPayment } from '@/types/debts';

interface PaymentListProps {
  debtId: string;
  isPending: (paymentId: string) => boolean;
  onEdit: (payment: DebtPayment) => void;
  onDelete: (payment: DebtPayment) => void;
}

/** A debt's payments, newest first. */
export function PaymentList({
  debtId,
  isPending,
  onEdit,
  onDelete,
}: PaymentListProps) {
  const { debt, loading, error, refetch } = useDebt(debtId);

  if (error) return <QueryError message={error} onRetry={refetch} />;
  if (loading || !debt) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-12 rounded-lg" />
        <Skeleton className="h-12 rounded-lg" />
      </div>
    );
  }
  if (debt.payments.length === 0) {
    return (
      <p className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
        No payments recorded yet.
      </p>
    );
  }

  return (
    <ul className="divide-y rounded-lg border" aria-label="Payments">
      {debt.payments.map((payment) => {
        const pending = isPending(payment.id);
        return (
          <li
            key={payment.id}
            aria-busy={pending || undefined}
            className={`flex items-center gap-3 p-3 transition-opacity ${pending ? 'opacity-60' : ''}`}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium tabular-nums">
                {formatMoney(payment.amount)}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDay(payment.date)}
                {payment.note ? ` · ${payment.note}` : ''}
              </p>
              {payment.transaction_id && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Receipt className="h-3 w-3" />
                  Counted as spending
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit payment"
                disabled={pending}
                onClick={() => onEdit(payment)}
              >
                <Edit className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete payment"
                loading={pending}
                onClick={() => onDelete(payment)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
