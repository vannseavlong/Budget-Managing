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
import type { SavingsEntry, SavingsEntryType } from '@/types/savings';
import { formatMoney, parseAmount, todayDay } from './format';

export interface EntryFormValues {
  type: SavingsEntryType;
  amount: number;
  date: string;
  note: string;
  /** Always false for withdrawals and when editing. */
  count_as_spending: boolean;
}

interface EntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pot name, for the title. */
  goalName: string;
  /** Pot balance, shown for withdrawals (the server still enforces it). */
  balance: number;
  /** The entry to edit (type locked), or null to add one. */
  entry: SavingsEntry | null;
  /** Saves the entry. Throw to keep the dialog open (the caller reports). */
  onSave: (values: EntryFormValues) => Promise<void>;
}

const TYPES: { value: SavingsEntryType; label: string }[] = [
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
];

export function EntryDialog({
  open,
  onOpenChange,
  goalName,
  balance,
  entry,
  onSave,
}: EntryDialogProps) {
  const [type, setType] = useState<SavingsEntryType>('deposit');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [countAsSpending, setCountAsSpending] = useState(false);

  const syncKey = open ? (entry?.id ?? 'new') : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setType(entry?.type ?? 'deposit');
      setAmount(entry ? String(entry.amount) : '');
      setDate(entry?.date ?? todayDay());
      setNote(entry?.note ?? '');
      setCountAsSpending(false);
    }
  }

  const chooseType = (next: SavingsEntryType) => {
    setType(next);
    // Only deposits can count as spending.
    if (next === 'withdrawal') setCountAsSpending(false);
  };

  const parsed = parseAmount(amount);
  const valid = parsed !== null && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const editing = entry !== null;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid || parsed === null) return;
    try {
      await onSave({
        type,
        amount: parsed,
        date,
        note: note.trim(),
        count_as_spending: !editing && type === 'deposit' && countAsSpending,
      });
      onOpenChange(false);
    } catch {
      // The caller reports the error; keep the dialog open to retry.
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  const typeLabel = type === 'deposit' ? 'deposit' : 'withdrawal';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {editing ? `Edit ${typeLabel}` : 'Add money in or out'}
          </DialogTitle>
          <DialogDescription>
            {goalName}
            {type === 'withdrawal' && ` · Balance ${formatMoney(balance)}`}
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          {!editing && (
            <div
              role="group"
              aria-label="Entry type"
              className="grid grid-cols-2 gap-2"
            >
              {TYPES.map((t) => (
                <Button
                  key={t.value}
                  type="button"
                  aria-pressed={type === t.value}
                  variant={type === t.value ? 'default' : 'outline'}
                  onClick={() => chooseType(t.value)}
                >
                  {t.label}
                </Button>
              ))}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="entry-amount">Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="entry-amount"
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
            <Label htmlFor="entry-date">Date</Label>
            <Input
              id="entry-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="entry-note">Note (optional)</Label>
            <Input
              id="entry-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </div>

          {!editing && type === 'deposit' && (
            <label
              htmlFor="entry-count-as-spending"
              className="flex cursor-pointer items-start gap-3 rounded-lg bg-muted/50 p-3"
            >
              <Checkbox
                id="entry-count-as-spending"
                checked={countAsSpending}
                onCheckedChange={(next) => setCountAsSpending(next === true)}
                className="mt-0.5"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  Count as spending
                </span>
                <span className="block text-xs text-muted-foreground">
                  Also add it as an expense in your Savings category, so your
                  budget shows the money set aside.
                </span>
              </span>
            </label>
          )}

          {editing && entry?.transaction_id && (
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
