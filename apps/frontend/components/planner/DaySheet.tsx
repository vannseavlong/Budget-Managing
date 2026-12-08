'use client';

import { CalendarPlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Transaction } from '@/types/transactions';
import { formatDayTitle, formatMoney, sourceHint } from './format';
import type { DayStats } from './MonthGrid';

interface DaySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: Date;
  stats: DayStats;
  transactions: Transaction[];
  onSetPlan: () => void;
}

/** Mobile: what a tapped day planned and spent, with a way to set its plan. */
export function DaySheet({
  open,
  onOpenChange,
  date,
  stats,
  transactions,
  onSetPlan,
}: DaySheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{formatDayTitle(date)}</DialogTitle>
          <DialogDescription>{sourceHint(stats.source)}</DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">Planned</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {stats.source ? formatMoney(stats.planned) : '—'}
            </dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">Spent</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {formatMoney(stats.spent)}
            </dd>
          </div>
        </dl>

        {transactions.length > 0 ? (
          <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border text-sm">
            {transactions.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <span className="min-w-0 truncate">{t.name}</span>
                <span className="shrink-0 tabular-nums">
                  {formatMoney(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            No spending recorded this day.
          </p>
        )}

        <Button onClick={onSetPlan} className="w-full">
          <CalendarPlus className="h-4 w-4" />
          {stats.source === 'day' ? 'Edit day plan' : 'Set day plan'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
