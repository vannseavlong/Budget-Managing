'use client';

import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { percent } from '@/lib/admin-format';

export interface BreakdownRow {
  label: string;
  value: number;
  hint?: string;
}

interface AdminBreakdownProps {
  rows: BreakdownRow[];
  /** Denominator for the bars; defaults to the sum of the rows. */
  total?: number;
  className?: string;
}

/** Labelled count + share bar for each row. Used by every breakdown card. */
export function AdminBreakdown({
  rows,
  total,
  className,
}: AdminBreakdownProps) {
  const denominator = total ?? rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <ul className={cn('space-y-3', className)}>
      {rows.map((row) => {
        const share = percent(row.value, denominator);
        return (
          <li key={row.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <div className="min-w-0">
                <span className="font-medium text-foreground">{row.label}</span>
                {row.hint && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {row.hint}
                  </span>
                )}
              </div>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {row.value}
                </span>{' '}
                · {share}%
              </span>
            </div>
            <Progress
              value={share}
              className="h-2"
              aria-label={`${row.label}: ${row.value} (${share}%)`}
            />
          </li>
        );
      })}
    </ul>
  );
}
