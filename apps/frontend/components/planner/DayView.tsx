'use client';

import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { planPercent } from '@/lib/plan-math';
import type { Plan } from '@/types/plans';
import type { Transaction } from '@/types/transactions';
import { formatMoney, sourceHint } from './format';
import { TONE_BAR, type DayStats } from './MonthGrid';

interface DayViewProps {
  stats: DayStats;
  /** The day's own plan, if one is set (otherwise it may inherit one). */
  dayPlan: Plan | undefined;
  transactions: Transaction[];
  onSetPlan: () => void;
}

/** One day: its resolved plan vs. what was spent, and the day's spending. */
export function DayView({
  stats,
  dayPlan,
  transactions,
  onSetPlan,
}: DayViewProps) {
  const left = stats.planned - stats.spent;
  const hasPlan = stats.source !== null;

  return (
    <div className="space-y-3">
      <section
        aria-label="Day plan"
        className="space-y-4 rounded-xl border bg-card p-4"
      >
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">Planned</dt>
            <dd className="text-base font-semibold tabular-nums sm:text-lg">
              {hasPlan ? formatMoney(stats.planned) : '—'}
            </dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">Spent</dt>
            <dd className="text-base font-semibold tabular-nums sm:text-lg">
              {formatMoney(stats.spent)}
            </dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <dt className="text-xs text-muted-foreground">
              {hasPlan && left < 0 ? 'Over' : 'Remaining'}
            </dt>
            <dd
              className={cn(
                'text-base font-semibold tabular-nums sm:text-lg',
                hasPlan && left < 0 && 'text-red-600 dark:text-red-400'
              )}
            >
              {hasPlan ? formatMoney(Math.abs(left)) : '—'}
            </dd>
          </div>
        </dl>

        {hasPlan && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn('h-full rounded-full', TONE_BAR[stats.tone])}
              style={{ width: `${planPercent(stats.spent, stats.planned)}%` }}
            />
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {sourceHint(stats.source)}
            {dayPlan?.note ? ` · ${dayPlan.note}` : ''}
          </p>
          <Button
            variant="outline"
            onClick={onSetPlan}
            className="w-full sm:w-auto"
          >
            <CalendarPlus className="h-4 w-4" />
            {dayPlan ? 'Edit day plan' : 'Set day plan'}
          </Button>
        </div>
      </section>

      <section
        aria-label="Day transactions"
        className="rounded-xl border bg-card"
      >
        <h2 className="border-b px-4 py-3 text-sm font-semibold">
          Transactions
        </h2>
        {transactions.length > 0 ? (
          <ul className="divide-y text-sm">
            {transactions.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate">{t.name}</span>
                  {t.category_name && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {t.category_name}
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatMoney(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No spending recorded this day.
          </p>
        )}
      </section>
    </div>
  );
}
