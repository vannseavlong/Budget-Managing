'use client';

import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { dayKey, planPercent, type PlanTone } from '@/lib/plan-math';
import type { Plan } from '@/types/plans';
import { formatDayTitle, formatMoney } from './format';
import { TONE_BAR, type DayStats } from './MonthGrid';

export interface PeriodTotals {
  planned: number;
  spent: number;
  hasPlan: boolean;
  tone: PlanTone;
}

interface WeekViewProps {
  /** Monday to Sunday. */
  days: Date[];
  todayKey: string;
  selectedKey: string;
  getStats: (date: Date) => DayStats;
  onDayClick: (date: Date) => void;
  total: PeriodTotals;
  /** The week's own plan, if one is set. */
  weekPlan: Plan | undefined;
  onSetWeekPlan: () => void;
  /** Mobile: a vertical list of 7 days instead of 7 columns. */
  compact: boolean;
}

function dayLabel(date: Date, stats: DayStats, isToday: boolean) {
  return `${formatDayTitle(date)}: ${
    stats.source ? `planned ${formatMoney(stats.planned)}` : 'no plan'
  }, spent ${formatMoney(stats.spent)}${isToday ? ', today' : ''}`;
}

function Bar({ tone, percent }: { tone: PlanTone; percent: number }) {
  return (
    <span className="block h-1 w-full overflow-hidden rounded-full bg-muted">
      <span
        className={cn('block h-full rounded-full', TONE_BAR[tone])}
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}

export function WeekView({
  days,
  todayKey,
  selectedKey,
  getStats,
  onDayClick,
  total,
  weekPlan,
  onSetWeekPlan,
  compact,
}: WeekViewProps) {
  const left = total.planned - total.spent;

  return (
    <div className="space-y-3">
      <ul
        aria-label="Week plan"
        className={cn(
          'overflow-hidden rounded-xl border bg-card',
          compact ? 'divide-y' : 'grid grid-cols-7 divide-x'
        )}
      >
        {days.map((date) => {
          const key = dayKey(date);
          const stats = getStats(date);
          const isToday = key === todayKey;
          const isSelected = key === selectedKey;
          const percent = stats.source
            ? planPercent(stats.spent, stats.planned)
            : 0;

          return (
            <li key={key}>
              <button
                type="button"
                aria-label={dayLabel(date, stats, isToday)}
                aria-current={isToday ? 'date' : undefined}
                aria-pressed={isSelected}
                data-today={isToday || undefined}
                onClick={() => onDayClick(date)}
                className={cn(
                  'relative flex w-full text-left outline-none transition-colors hover:bg-accent/60 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring',
                  compact
                    ? 'items-center gap-3 px-3 py-2.5'
                    : 'h-40 flex-col items-stretch gap-1 p-2 lg:h-44',
                  isSelected && 'bg-accent',
                  isToday && 'ring-1 ring-inset ring-primary/30'
                )}
              >
                <span
                  className={cn(
                    'flex shrink-0',
                    compact
                      ? 'w-12 flex-col items-center'
                      : 'items-baseline gap-1.5'
                  )}
                >
                  <span className="text-xs text-muted-foreground">
                    {date.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span
                    className={cn(
                      'font-semibold',
                      compact ? 'text-lg' : 'text-sm',
                      isToday ? 'text-primary' : 'text-foreground'
                    )}
                  >
                    {date.getDate()}
                  </span>
                </span>

                <span
                  className={cn(
                    'flex min-w-0 flex-1 flex-col gap-0.5',
                    !compact && 'mt-auto'
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                      {stats.source
                        ? `Plan ${formatMoney(stats.planned)}`
                        : 'No plan'}
                    </span>
                    {compact && (
                      <span className="text-sm font-medium tabular-nums">
                        {formatMoney(stats.spent)}
                      </span>
                    )}
                  </span>
                  {!compact && (
                    <span className="truncate text-sm font-medium tabular-nums">
                      {formatMoney(stats.spent)}
                    </span>
                  )}
                  <Bar tone={stats.tone} percent={percent} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <section
        aria-label="Week total"
        className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-sm font-semibold">Week total</h2>
            <p className="text-sm tabular-nums">
              {total.hasPlan
                ? `Planned ${formatMoney(total.planned)} · Spent ${formatMoney(total.spent)}`
                : `No plan · Spent ${formatMoney(total.spent)}`}
            </p>
          </div>
          {total.hasPlan && (
            <Bar
              tone={total.tone}
              percent={planPercent(total.spent, total.planned)}
            />
          )}
          <p className="text-xs text-muted-foreground">
            {weekPlan
              ? `Week plan ${formatMoney(weekPlan.amount)}${weekPlan.note ? ` · ${weekPlan.note}` : ''}`
              : 'No week plan. Days use their own or the month plan.'}
            {total.hasPlan &&
              ` · ${left >= 0 ? `${formatMoney(left)} left` : `${formatMoney(-left)} over`}`}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={onSetWeekPlan}
          className="w-full sm:w-auto"
        >
          <CalendarPlus className="h-4 w-4" />
          {weekPlan ? 'Edit week plan' : 'Set week plan'}
        </Button>
      </section>
    </div>
  );
}
