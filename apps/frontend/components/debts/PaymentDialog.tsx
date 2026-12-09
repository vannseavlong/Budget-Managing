'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePendingAction } from '@/hooks/usePendingAction';
import { formatMoney, parseAmount, todayDay } from '@/lib/money-format';
import type { DebtPayment } from '@/types/debts';

export interface PaymentFormValues {
  amount: number;
  date: string;
  note: string;
  /** Always false when editing. */
  count_as_spending: boolean;
}

interface PaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Debt name, for the description. */
  debtName: string;
  /** What is owed now (the server still enforces it). */
  balance: number;
  /** The payment to edit, or null to record one. */
  payment: DebtPayment | null;
  /** Saves the payment. Throw to keep the dialog open (the caller reports). */
  onSave: (values: PaymentFormValues) => Promise<void>;
}

export function PaymentDialog({
  open,
  onOpenChange,
  debtName,
  balance,
  payment,
  onSave,
}: PaymentDialogProps) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  // Debt payments count as spending by default (plan decision).
  const [countAsSpending, setCountAsSpending] = useState(true);

  const syncKey = open ? (payment?.id ?? 'new') : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setAmount(payment ? String(payment.amount) : '');
      setDate(payment?.date ?? todayDay());
      setNote(payment?.note ?? '');
      setCountAsSpending(true);
    }
  }

  const parsed = parseAmount(amount);
  const valid = parsed !== null && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const editing = payment !== null;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid || parsed === null) return;
    try {
      await onSave({
        amount: parsed,
        date,
        note: note.trim(),
        count_as_spending: !editing && countAsSpending,
      });
      onOpenChange(false);
    } catch {
      // The caller reports the error; keep the dialog open to retry.
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Edit payment' : 'Record a payment'}
          </DialogTitle>
          <DialogDescription>
            {debtName} · {formatMoney(balance)} left
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="payment-amount">Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="payment-amount"
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="pl-8"
                step="0.01"
                min="0.01"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="payment-date">Date</Label>
            <Input
              id="payment-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="payment-note">Note (optional)</Label>
            <Input
              id="payment-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </div>

          {!editing && (
            <label
              htmlFor="payment-count-as-spending"
              className="flex cursor-pointer items-start gap-3 rounded-lg bg-muted/50 p-3"
            >
              <Checkbox
                id="payment-count-as-spending"
                checked={countAsSpending}
                onCheckedChange={(next) => setCountAsSpending(next === true)}
                className="mt-0.5"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  Count as spending
                </span>
                <span className="block text-xs text-muted-foreground">
                  Also add it as an expense in your Debt payments category, so
                  your budget shows the money paid.
                </span>
              </span>
            </label>
          )}

          {editing && payment?.transaction_id && (
            <p className="text-xs text-muted-foreground">
              The linked expense in your budget is updated too.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={!valid}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Record payment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
