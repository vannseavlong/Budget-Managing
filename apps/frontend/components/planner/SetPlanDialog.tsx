'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePendingAction } from '@/hooks/usePendingAction';
import { cn } from '@/lib/utils';
import { periodStartKey, startOfWeek } from '@/lib/plan-math';
import type { Plan, PlanPeriod } from '@/types/plans';
import { PERIOD_LABEL, formatDayTitle, formatMonthTitle } from './format';

interface SetPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Any day inside the period being planned. */
  date: Date;
  period: PlanPeriod;
  /** Periods the user can switch between in the dialog. */
  periods: PlanPeriod[];
  onPeriodChange: (period: PlanPeriod) => void;
  /** The plan already set for this period, if any. */
  plan: Plan | undefined;
  /** Shown when there is no plan yet, e.g. what the day inherits now. */
  hint?: string;
  /** Saves (upserts); should throw on failure so the dialog stays open. */
  onSave: (amount: number, note: string) => Promise<void>;
  onRemove: (plan: Plan) => Promise<void>;
}

function periodTitle(period: PlanPeriod, date: Date): string {
  switch (period) {
    case 'day':
      return formatDayTitle(date);
    case 'week':
      return `Week of ${formatDayTitle(startOfWeek(date))}`;
    case 'month':
      return formatMonthTitle(date);
  }
}

export function SetPlanDialog({
  open,
  onOpenChange,
  date,
  period,
  periods,
  onPeriodChange,
  plan,
  hint,
  onSave,
  onRemove,
}: SetPlanDialogProps) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  // Load the plan into the form each time the dialog opens for a (new)
  // period, without overwriting what the user is typing.
  const syncKey = open
    ? `${period}|${periodStartKey(period, date)}|${plan?.id ?? ''}`
    : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setAmount(plan ? String(plan.amount) : '');
      setNote(plan?.note ?? '');
    }
  }

  const parsed = Number(amount);
  const valid = amount.trim() !== '' && Number.isFinite(parsed) && parsed >= 0;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid) return;
    try {
      await onSave(parsed, note.trim());
      onOpenChange(false);
    } catch {
      // The page reports the error; keep the dialog open to retry
    }
  });

  const [handleRemove, removing] = usePendingAction(async () => {
    if (!plan) return;
    try {
      await onRemove(plan);
      onOpenChange(false);
    } catch {
      // The page reports the error
    }
  });

  const busy = saving || removing;
  const handleOpenChange = (next: boolean) => {
    if (!busy) onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{plan ? 'Edit plan' : 'Set plan'}</DialogTitle>
          <DialogDescription>
            How much you plan to spend · {periodTitle(period, date)}
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          {periods.length > 1 && (
            <div
              role="group"
              aria-label="Plan period"
              className="inline-flex w-fit rounded-lg border bg-muted p-0.5"
            >
              {periods.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={p === period}
                  disabled={busy}
                  onClick={() => onPeriodChange(p)}
                  className={cn(
                    'h-8 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    p === period
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {PERIOD_LABEL[p]}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="planAmount">Planned amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="planAmount"
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="pl-8"
                step="0.01"
                min="0"
                autoFocus
              />
            </div>
            {!plan && hint && (
              <p className="text-xs text-muted-foreground">{hint}</p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="planNote">Note (optional)</Label>
            <Input
              id="planNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Groceries and fuel"
              maxLength={500}
            />
          </div>

          <DialogFooter className="sm:justify-between">
            {plan ? (
              <Button
                type="button"
                variant="ghost"
                onClick={handleRemove}
                loading={removing}
                disabled={saving}
                className="text-red-600 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={saving}
                disabled={!valid || removing}
              >
                {saving ? 'Saving…' : 'Save plan'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
