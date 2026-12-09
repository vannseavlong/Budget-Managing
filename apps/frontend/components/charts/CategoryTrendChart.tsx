'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { CategoryTrend, TrendRow } from '@/lib/summary-trends';

interface CategoryTrendChartProps {
  trend: CategoryTrend;
}

const money = (n: number) =>
  `$${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** Short axis ticks: $950, $1.2k, $12k, $1.5M. */
export function compactMoney(n: number): string {
  if (n >= 1_000_000) {
    return `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 10000) return `$${Math.round(n / 1000)}k`;
  if (n >= 1000) return `$${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `$${Math.round(n)}`;
}

/** Monthly spend stacked by the window's top categories plus "Other". */
export function CategoryTrendChart({ trend }: CategoryTrendChartProps) {
  const { series, rows } = trend;

  return (
    <div className="w-full">
      <div className="h-72 w-full md:h-80" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              stroke="var(--border)"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <YAxis
              width={44}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
              tickFormatter={compactMoney}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.5 }}
              content={<TrendTooltip trend={trend} />}
            />
            <Legend
              verticalAlign="bottom"
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ paddingTop: 8, fontSize: 12, lineHeight: '20px' }}
              formatter={(value: string) => (
                <span className="text-foreground">{value}</span>
              )}
            />
            {series.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="spend"
                fill={s.color}
                stroke="var(--card)"
                strokeWidth={1}
                maxBarSize={48}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Table view of the same numbers for screen readers. The wrapper
          carries sr-only: a <table> ignores the 1px width, so on a phone it
          stretched the page to its full width and the browser zoomed out. */}
      <div className="sr-only">
        <table>
          <caption>Monthly spending by category</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.name}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.year}-${row.month}`}>
                <th scope="row">{row.fullLabel}</th>
                {series.map((s) => (
                  <td key={s.key}>{money(row[s.key] as number)}</td>
                ))}
                <td>{money(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface TrendTooltipProps {
  trend: CategoryTrend;
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: TrendRow }>;
}

/** Month, each non-zero category (top first) and the month total. */
export function TrendTooltip({ trend, active, payload }: TrendTooltipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const entries = trend.series.filter((s) => (row[s.key] as number) > 0);

  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{row.fullLabel}</p>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">No spending</p>
      ) : (
        <ul className="space-y-0.5">
          {entries.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              <span className="tabular-nums">
                {money(row[s.key] as number)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 flex justify-between gap-2 border-t pt-1 font-medium">
        <span>Total</span>
        <span className="tabular-nums">{money(row.total)}</span>
      </p>
    </div>
  );
}
