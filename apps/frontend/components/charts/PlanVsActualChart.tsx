'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { QueryError } from '@/components/common/QueryError';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { formatMoney } from '@/components/planner/format';
import { dayTicks, type PlanVsActualSeries } from '@/lib/plan-chart';
import { parseDayKey } from '@/lib/plan-math';
import { cn } from '@/lib/utils';

const PLANNED_COLOR = 'var(--chart-2)';
const ACTUAL_COLOR = 'var(--chart-1)';

interface PlanVsActualCardProps {
  series: PlanVsActualSeries;
  /** e.g. `December 2026`. */
  monthLabel: string;
  error?: string | null;
  onRetry: () => Promise<unknown> | void;
  className?: string;
}

/** Dashboard card: each day's planned vs spent for one month. */
export function PlanVsActualCard({
  series,
  monthLabel,
  error,
  onRetry,
  className,
}: PlanVsActualCardProps) {
  return (
    <Card className={cn('border border-border', className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base md:text-lg font-semibold text-foreground">
            Plan vs Actual
          </CardTitle>
          <Link
            href="/planner"
            className="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary hover:underline"
          >
            Open planner
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {error ? (
          <QueryError message={error} onRetry={onRetry} />
        ) : !series.hasPlan ? (
          <div className="h-64 md:h-80 flex flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <p>No spending plan for {monthLabel}.</p>
            <Link
              href="/planner"
              className="font-medium text-primary hover:underline"
            >
              Set a plan in Planner
            </Link>
          </div>
        ) : (
          <PlanVsActualChart series={series} />
        )}
      </CardContent>
    </Card>
  );
}

const compactMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const shortDate = (key: string) =>
  parseDayKey(key).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

function differenceText(planned: number, actual: number): string {
  const diff = Math.round((actual - planned) * 100) / 100;
  if (diff > 0) return `${formatMoney(diff)} over plan`;
  if (diff < 0) return `${formatMoney(-diff)} under plan`;
  return 'On plan';
}

/**
 * Text alternative for the chart, e.g. `Through Dec 8: planned $80,
 * spent $92.5, $12.5 over plan. Dec 8: planned $10, spent $25. Month plan
 * $310.` Month-to-date totals up to the last day with spending data (the
 * month's last day for a past month); the current month also states that
 * day alone. A future month only states its plan.
 */
export function describePlanVsActual(series: PlanVsActualSeries): string {
  if (series.points.length === 0) return '';
  const monthPlan = `Month plan ${formatMoney(series.monthPlan)}.`;
  const { toDate } = series;
  if (!toDate) return `${monthPlan} No spending yet.`;
  const { through } = toDate;
  const day =
    series.todayDay !== null
      ? `${shortDate(through.date)}: planned ${formatMoney(through.planned)}, ` +
        `spent ${formatMoney(through.actual)}. `
      : '';
  return (
    `Through ${shortDate(through.date)}: planned ${formatMoney(toDate.planned)}, ` +
    `spent ${formatMoney(toDate.actual)}, ` +
    `${differenceText(toDate.planned, toDate.actual)}. ${day}${monthPlan}`
  );
}

/** Daily planned and spent lines with a today marker. */
export function PlanVsActualChart({ series }: { series: PlanVsActualSeries }) {
  const wide = useMediaQuery('(min-width: 640px)');
  const days = series.points.length;
  // Centred over the line the label would be cut off on the last days
  const todayNearEnd = series.todayDay !== null && series.todayDay > days - 2;
  const latestIndex = series.toDate ? series.toDate.through.day - 1 : -1;

  return (
    <div
      className="w-full h-64 md:h-80"
      role="img"
      aria-label={`Plan vs actual spending. ${describePlanVsActual(series)}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={series.points}
          margin={{ top: 16, right: 12, left: wide ? 0 : -12, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            dataKey="day"
            type="number"
            domain={[1, days]}
            ticks={dayTicks(days, !wide)}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickCount={wide ? 5 : 4}
            width={wide ? 56 : 48}
            tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            tickFormatter={(value: number) => compactMoney.format(value)}
          />
          <Tooltip
            content={<PlanVsActualTooltip />}
            cursor={{ stroke: 'var(--border)' }}
          />
          <Legend
            verticalAlign="bottom"
            wrapperStyle={{ paddingTop: 8 }}
            formatter={(value: string) => (
              <span className="text-xs sm:text-sm text-muted-foreground">
                {value}
              </span>
            )}
          />
          {series.todayDay !== null && (
            <ReferenceLine
              x={series.todayDay}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 4"
              label={{
                value: 'Today',
                position: todayNearEnd ? 'insideTopRight' : 'top',
                fontSize: 12,
                fill: 'var(--muted-foreground)',
              }}
            />
          )}
          <Line
            type="linear"
            dataKey="planned"
            name="Planned"
            stroke={PLANNED_COLOR}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="actual"
            name="Spent"
            stroke={ACTUAL_COLOR}
            strokeWidth={2}
            dot={(props: DotProps) => (
              // Only the latest day gets a dot, so a single day (the 1st)
              // is still visible.
              <LatestDot key={props.index} {...props} latest={latestIndex} />
            )}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

interface DotProps {
  index?: number;
  cx?: number;
  cy?: number;
}

function LatestDot({ index, cx, cy, latest }: DotProps & { latest: number }) {
  if (index !== latest || cx == null || cy == null) return <g />;
  return <circle cx={cx} cy={cy} r={3.5} fill={ACTUAL_COLOR} />;
}

interface TooltipProps {
  active?: boolean;
  payload?: {
    payload?: { date: string; planned: number; actual: number | null };
  }[];
}

/** Planned and spent on the hovered day, and how far apart they are. */
export function PlanVsActualTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const date = shortDate(point.date);
  const diff =
    point.actual === null
      ? null
      : Math.round((point.actual - point.planned) * 100) / 100;

  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{date}</p>
      <p className="flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ background: PLANNED_COLOR }}
        />
        Planned: {formatMoney(point.planned)}
      </p>
      {point.actual !== null && (
        <p className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: ACTUAL_COLOR }}
          />
          Spent: {formatMoney(point.actual)}
        </p>
      )}
      {diff !== null && (
        <p
          className={cn(
            'mt-1 font-medium',
            diff > 0
              ? 'text-red-600 dark:text-red-400'
              : 'text-emerald-600 dark:text-emerald-400'
          )}
        >
          {differenceText(point.planned, point.actual as number)}
        </p>
      )}
    </div>
  );
}
