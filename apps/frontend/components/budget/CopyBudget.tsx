'use client';

import { useId, useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MonthYearPicker } from '@/components/common/MonthYearPicker';
import type { MonthRef } from '@/lib/budgets-service';
import { monthLabel, previousMonth } from '@/hooks/useCopyBudget';

type CopyFn = (
  from: MonthRef,
  to: MonthRef,
  includeIncomes: boolean
) => Promise<boolean | undefined>;

function IncludeIncomesSwitch({
  checked,
  onCheckedChange,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
      <Label htmlFor={id} className="text-sm font-normal">
        Include incomes (as pending)
      </Label>
    </div>
  );
}

/**
 * Shown on a month with no budget items: one tap copies the previous
 * month's items (and, by default, its incomes as pending).
 */
export function CopyBudgetEmptyState({
  target,
  copying,
  onCopy,
}: {
  target: MonthRef;
  copying: boolean;
  onCopy: CopyFn;
}) {
  const [includeIncomes, setIncludeIncomes] = useState(true);
  const source = previousMonth(target);

  return (
    <div
      className="mb-4 flex flex-col gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="copy-budget-empty"
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          No items yet for {monthLabel(target)}. Start from last month&apos;s
          budget instead of re-entering it.
        </p>
        <IncludeIncomesSwitch
          checked={includeIncomes}
          onCheckedChange={setIncludeIncomes}
          disabled={copying}
        />
      </div>
      <Button
        className="w-full sm:w-auto"
        onClick={() => void onCopy(source, target, includeIncomes)}
        loading={copying}
      >
        <Copy className="h-4 w-4" />
        {copying ? 'Copying…' : `Copy from ${monthLabel(source)}`}
      </Button>
    </div>
  );
}

/**
 * "Copy from another month…": pick any source month. Mount it only while
 * open, so each opening starts from the previous month again.
 */
export function CopyBudgetDialog({
  open,
  onOpenChange,
  target,
  copying,
  onCopy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: MonthRef;
  copying: boolean;
  onCopy: CopyFn;
}) {
  const [source, setSource] = useState<MonthRef>(() => previousMonth(target));
  const [includeIncomes, setIncludeIncomes] = useState(true);
  const sameMonth =
    source.year === target.year && source.month === target.month;

  const handleOpenChange = (next: boolean) => {
    // Keep it open while the copy runs, so its outcome is seen
    if (copying) return;
    onOpenChange(next);
  };

  const handleCopy = async () => {
    const ok = await onCopy(source, target, includeIncomes);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Copy budget into {monthLabel(target)}</DialogTitle>
          <DialogDescription>
            Budget items are copied with nothing spent yet.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div
            className="space-y-1"
            role="group"
            aria-labelledby="copy-budget-source"
          >
            <Label id="copy-budget-source" className="text-sm font-medium">
              Copy from
            </Label>
            <MonthYearPicker
              value={source}
              onChange={(next) => next && setSource(next)}
              className="w-full justify-start"
            />
            {sameMonth && (
              <p className="text-sm text-destructive">
                Pick a different month than {monthLabel(target)}.
              </p>
            )}
          </div>
          <IncludeIncomesSwitch
            checked={includeIncomes}
            onCheckedChange={setIncludeIncomes}
            disabled={copying}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={copying}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void handleCopy()}
            loading={copying}
            disabled={sameMonth}
          >
            {copying ? 'Copying…' : 'Copy'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
