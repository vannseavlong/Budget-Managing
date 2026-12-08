'use client';

import { Calendar } from '@/components/ui/calendar';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { planPercent, type PlanTone } from '@/lib/plan-math';
import { formatMoney } from './format';
import { TONE_BAR } from './MonthGrid';

interface MiniCalendarRailProps {
  month: Date;
  selected: Date;
  onSelect: (date: Date) => void;
  onMonthChange: (month: Date) => void;
  week: {
    label: string;
    planned: number;
    spent: number;
    hasPlan: boolean;
    tone: PlanTone;
  };
  /** Hides the week's numbers while they load or failed to. */
  loading?: boolean;
}

/** Desktop-only left rail: jump-to-date calendar + this week's plan. */
export function MiniCalendarRail({
  month,
  selected,
  onSelect,
  onMonthChange,
  week,
  loading = false,
}: MiniCalendarRailProps) {
  const left = week.planned - week.spent;
  return (
    <div className="space-y-4">
      <Card className="py-2">
        <CardContent className="flex justify-center px-2">
          <Calendar
            mode="single"
            required
            weekStartsOn={1}
            month={month}
            onMonthChange={onMonthChange}
            selected={selected}
            onSelect={(date) => date && onSelect(date)}
            className="p-1"
          />
        </CardContent>
      </Card>

      <Card role="region" aria-label="This week's plan" className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-sm">This week&apos;s plan</CardTitle>
          <p className="text-xs text-muted-foreground">{week.label}</p>
        </CardHeader>
        <CardContent className="space-y-2 px-4">
          {loading ? (
            <div aria-busy="true" className="space-y-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-1.5 w-full" />
            </div>
          ) : week.hasPlan ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-semibold tabular-nums">
                  {formatMoney(week.spent)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  of {formatMoney(week.planned)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn('h-full rounded-full', TONE_BAR[week.tone])}
                  style={{ width: `${planPercent(week.spent, week.planned)}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {left >= 0
                  ? `${formatMoney(left)} left`
                  : `${formatMoney(-left)} over`}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No plan this week. Spent {formatMoney(week.spent)} so far.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
