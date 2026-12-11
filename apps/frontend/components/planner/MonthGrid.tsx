'use client';

import { cn } from '@/lib/utils';
import { dayKey, planPercent, type PlanTone } from '@/lib/plan-math';
import type { PlanPeriod } from '@/types/plans';
import { formatDayTitle, formatMoney } from './format';

export interface DayStats {
  planned: number;
  spent: number;
  source: PlanPeriod | null;
  tone: PlanTone;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const TONE_BAR: Record<PlanTone, string> = {
  none: 'bg-muted-foreground/30',
  ok: 'bg-green-500',
  warn: 'bg-amber-500',
  over: 'bg-red-500',
};

interface MonthGridProps {
  weeks: Date[][];
  /** 0-11; days of other months are greyed and not interactive. */
  monthIndex: number;
  todayKey: string;
  selectedKey: string;
  getStats: (date: Date) => DayStats;
  onDayClick: (date: Date) => void;
  /** Desktop shows planned/spent/bar; compact (mobile) a dot + spent. */
  compact: boolean;
}

export function MonthGrid({
  weeks,
  monthIndex,
  todayKey,
  selectedKey,
  getStats,
  onDayClick,
  compact,
}: MonthGridProps) {
  return (
    <div
      role="table"
      aria-label="Month plan"
      className="overflow-hidden rounded-xl border bg-card"
    >
      <div role="row" className="grid grid-cols-7 border-b bg-muted/40">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            role="columnheader"
            className="py-2 text-center text-xs font-medium text-muted-foreground"
          >
            {d}
          </div>
        ))}
      </div>

      {weeks.map((week) => (
        <div
          key={dayKey(week[0])}
          role="row"
          className="grid grid-cols-7 border-b last:border-b-0"
        >
          {week.map((date) => {
            const key = dayKey(date);
            const outside = date.getMonth() !== monthIndex;
            if (outside) {
              return (
                <div
                  key={key}
                  role="cell"
                  aria-disabled="true"
                  data-outside="true"
                  className={cn(
                    'border-r p-1.5 text-xs text-muted-foreground/50 last:border-r-0 bg-muted/30',
                    compact ? 'h-14' : 'h-24 lg:h-28'
                  )}
                >
                  {date.getDate()}
                </div>
              );
            }

            const stats = getStats(date);
            const isToday = key === todayKey;
            const isSelected = key === selectedKey;
            const label = `${formatDayTitle(date)}: ${
              stats.source ? `planned ${formatMoney(stats.planned)}` : 'no plan'
            }, spent ${formatMoney(stats.spent)}${isToday ? ', today' : ''}`;

            return (
              <div key={key} role="cell" className="border-r last:border-r-0">
                <button
                  type="button"
                  aria-label={label}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  data-today={isToday || undefined}
                  onClick={() => onDayClick(date)}
                  className={cn(
                    'relative flex w-full flex-col items-stretch gap-0.5 p-1.5 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring',
                    compact ? 'h-14' : 'h-24 lg:h-28',
                    isSelected && 'bg-accent',
                    isToday && 'ring-1 ring-inset ring-primary/30'
                  )}
                >
                  <span
                    className={cn(
                      'text-xs font-medium',
                      isToday ? 'font-semibold text-primary' : 'text-foreground'
                    )}
                  >
                    {date.getDate()}
                  </span>

                  {compact ? (
                    <span className="mt-auto flex min-w-0 items-center gap-1">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          TONE_BAR[stats.tone]
                        )}
                      />
                      {stats.spent > 0 && (
                        <span className="truncate text-[10px] tabular-nums text-muted-foreground">
                          {formatMoney(stats.spent)}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="mt-auto flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                        {stats.source
                          ? `Plan ${formatMoney(stats.planned)}`
                          : 'No plan'}
                      </span>
                      <span className="truncate text-xs font-medium tabular-nums">
                        {formatMoney(stats.spent)}
                      </span>
                      <span className="h-1 w-full overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            'block h-full rounded-full',
                            TONE_BAR[stats.tone]
                          )}
                          style={{
                            width: `${
                              stats.source
                                ? planPercent(stats.spent, stats.planned)
                                : 0
                            }%`,
                          }}
                        />
                      </span>
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
