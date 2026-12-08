'use client';

import { useState } from 'react';
import { HandCoins, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { QueryError } from '@/components/common/QueryError';
import { DebtCard } from '@/components/debts/DebtCard';
import { DebtDialog, type DebtFormValues } from '@/components/debts/DebtDialog';
import {
  PaymentDialog,
  type PaymentFormValues,
} from '@/components/debts/PaymentDialog';
import { useDebts } from '@/hooks/useDebts';
import { errorMessage, useToast } from '@/hooks/useToast';
import { usePendingIds } from '@/hooks/usePendingAction';
import { isDuplicateDebtNameError } from '@/lib/debts-service';
import { formatMoney } from '@/lib/money-format';
import { cn } from '@/lib/utils';
import type { Debt, DebtPayment, DebtStatus } from '@/types/debts';

const FILTERS: { value: DebtStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'paid_off', label: 'Paid off' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_LABEL: Record<DebtStatus, string> = {
  active: 'Active',
  paid_off: 'Paid off',
  archived: 'Archived',
};

const EMPTY_TEXT: Record<DebtStatus, string> = {
  active: 'No debts to pay down.',
  paid_off: 'No debts paid off yet.',
  archived: 'No archived debts.',
};

/** Why a debt left the current tab after a change, if it did. */
function statusNote(before: Debt, after: Debt): string | null {
  if (before.status === after.status) return null;
  if (after.status === 'paid_off') {
    return `"${after.name}" is paid off! Moved to Paid off.`;
  }
  if (after.status === 'active') {
    return `"${after.name}" has a balance again. Moved to Active.`;
  }
  return null;
}

const joinNotes = (...notes: (string | false | null | undefined)[]) =>
  notes.filter(Boolean).join(' ') || undefined;

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export default function DebtsPage() {
  const [status, setStatus] = useState<DebtStatus>('active');
  const {
    debts,
    loading,
    error,
    refetch,
    createDebt,
    updateDebt,
    deleteDebt,
    createPayment,
    updatePayment,
    deletePayment,
  } = useDebts(status);
  const { toast } = useToast();
  const debtActions = usePendingIds();
  const paymentActions = usePendingIds();

  const [debtDialog, setDebtDialog] = useState<{
    open: boolean;
    debt: Debt | null;
  }>({ open: false, debt: null });
  const [paymentDialog, setPaymentDialog] = useState<{
    open: boolean;
    debt: Debt | null;
    payment: DebtPayment | null;
  }>({ open: false, debt: null, payment: null });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const fail = (title: string, err: unknown) => {
    console.error(`${title}:`, err);
    toast({
      title,
      description: errorMessage(err, 'Please try again.'),
      variant: 'destructive',
    });
  };

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const saveDebt = async (values: DebtFormValues) => {
    const editing = debtDialog.debt;
    try {
      if (editing) {
        const updated = await updateDebt(editing.id, {
          name: values.name,
          kind: values.kind,
          original_amount: values.original_amount,
          // Only a changed balance is sent: it is a new statement.
          ...(values.balance !== null ? { balance: values.balance } : {}),
          apr: values.apr,
          min_payment: values.min_payment,
          due_day: values.due_day,
        });
        toast({
          title: 'Debt updated',
          description: statusNote(editing, updated) ?? undefined,
        });
      } else {
        const created = await createDebt({
          name: values.name,
          kind: values.kind,
          original_amount: values.original_amount,
          ...(values.balance !== null ? { balance: values.balance } : {}),
          ...(values.apr !== null ? { apr: values.apr } : {}),
          ...(values.min_payment !== null
            ? { min_payment: values.min_payment }
            : {}),
          ...(values.due_day !== null ? { due_day: values.due_day } : {}),
        });
        toast({
          title: 'Debt added',
          description:
            created.status === 'paid_off'
              ? 'Nothing owed, so it is under Paid off.'
              : created.status !== status
                ? `It's under ${STATUS_LABEL[created.status]}.`
                : undefined,
        });
      }
    } catch (err) {
      // The dialog shows a duplicate name on the field itself.
      if (!isDuplicateDebtNameError(err)) {
        fail(editing ? 'Failed to update debt' : 'Failed to add debt', err);
      }
      throw err;
    }
  };

  const setArchived = (debt: Debt, archived: boolean) =>
    debtActions.run(debt.id, async () => {
      try {
        const updated = await updateDebt(debt.id, {
          status: archived ? 'archived' : 'active',
        });
        toast({
          title: archived ? 'Debt archived' : 'Debt restored',
          description:
            !archived && updated.status === 'paid_off'
              ? 'Nothing owed, so it is under Paid off.'
              : undefined,
        });
      } catch (err) {
        fail(
          archived ? 'Failed to archive debt' : 'Failed to restore debt',
          err
        );
      }
    });

  const removeDebt = (debt: Debt) => {
    const what =
      debt.payment_count > 0
        ? `"${debt.name}" and its ${count(debt.payment_count, 'payment', 'payments')}`
        : `"${debt.name}"`;
    if (
      !confirm(
        `Delete ${what}? Expenses created with "Count as spending" are removed from your budget too. This can't be undone; archive it instead to keep the history.`
      )
    ) {
      return;
    }
    return debtActions.run(debt.id, async () => {
      try {
        const result = await deleteDebt(debt.id);
        const parts = [count(result.deleted_payments, 'payment', 'payments')];
        if (result.deleted_transactions > 0) {
          parts.push(
            count(
              result.deleted_transactions,
              'linked expense',
              'linked expenses'
            )
          );
        }
        toast({
          title: 'Debt deleted',
          description: `Removed ${parts.join(' and ')}.`,
        });
      } catch (err) {
        fail('Failed to delete debt', err);
      }
    });
  };

  const savePayment = async (values: PaymentFormValues) => {
    const { debt, payment } = paymentDialog;
    if (!debt) return;
    try {
      if (payment) {
        const result = await updatePayment(debt.id, payment.id, {
          amount: values.amount,
          date: values.date,
          note: values.note || null,
        });
        toast({
          title: 'Payment updated',
          description: joinNotes(statusNote(debt, result.debt)),
        });
      } else {
        const result = await createPayment(debt.id, {
          amount: values.amount,
          date: values.date,
          ...(values.note ? { note: values.note } : {}),
          // Sent either way: the server's default is on.
          count_as_spending: values.count_as_spending,
        });
        toast({
          title: `Paid ${formatMoney(values.amount)}`,
          description: joinNotes(
            result.transaction &&
              'Also recorded as an expense in your Debt payments category.',
            statusNote(debt, result.debt)
          ),
        });
      }
    } catch (err) {
      fail(
        payment ? 'Failed to update payment' : 'Failed to record payment',
        err
      );
      throw err;
    }
  };

  const removePayment = (debt: Debt, payment: DebtPayment) => {
    const linked = payment.transaction_id
      ? ' Its linked expense is removed from your budget too.'
      : '';
    if (
      !confirm(`Delete this ${formatMoney(payment.amount)} payment?${linked}`)
    ) {
      return;
    }
    return paymentActions.run(payment.id, async () => {
      try {
        const result = await deletePayment(debt.id, payment.id);
        toast({
          title: 'Payment deleted',
          description: joinNotes(
            result.deleted_transaction && 'The linked expense was removed too.',
            statusNote(debt, result.debt)
          ),
        });
      } catch (err) {
        fail('Failed to delete payment', err);
      }
    });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:space-y-6 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-foreground md:text-xl">
            Debts
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Record payments and see when each debt is paid off
          </p>
        </div>
        <Button onClick={() => setDebtDialog({ open: true, debt: null })}>
          <Plus className="h-4 w-4" />
          Add debt
        </Button>
      </div>

      <div
        role="group"
        aria-label="Debt status"
        className="inline-flex rounded-lg bg-muted p-1"
      >
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => setStatus(f.value)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              status === f.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <QueryError message={error} onRetry={refetch} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-busy="true">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : debts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-muted/50 p-8 text-center text-sm text-muted-foreground">
          <HandCoins className="h-8 w-8" />
          <p>{EMPTY_TEXT[status]}</p>
          {status === 'active' && (
            <Button onClick={() => setDebtDialog({ open: true, debt: null })}>
              <Plus className="h-4 w-4" />
              Add your first debt
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {debts.map((debt) => (
            <DebtCard
              key={debt.id}
              debt={debt}
              pending={debtActions.isPending(debt.id)}
              expanded={expanded.has(debt.id)}
              onTogglePayments={() => toggleExpanded(debt.id)}
              onAddPayment={() =>
                setPaymentDialog({ open: true, debt, payment: null })
              }
              onEdit={() => setDebtDialog({ open: true, debt })}
              onArchive={(archived) => setArchived(debt, archived)}
              onDelete={() => removeDebt(debt)}
              isPaymentPending={paymentActions.isPending}
              onEditPayment={(payment) =>
                setPaymentDialog({ open: true, debt, payment })
              }
              onDeletePayment={(payment) => removePayment(debt, payment)}
            />
          ))}
        </div>
      )}

      <DebtDialog
        open={debtDialog.open}
        onOpenChange={(open) => setDebtDialog((d) => ({ ...d, open }))}
        debt={debtDialog.debt}
        onSave={saveDebt}
      />
      <PaymentDialog
        open={paymentDialog.open}
        onOpenChange={(open) => setPaymentDialog((d) => ({ ...d, open }))}
        debtName={paymentDialog.debt?.name ?? ''}
        balance={paymentDialog.debt?.balance ?? 0}
        payment={paymentDialog.payment}
        onSave={savePayment}
      />
    </div>
  );
}
