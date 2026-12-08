'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PlanPeriod } from '@/types/plans';
import { PERIOD_LABEL } from './format';

const VIEWS: PlanPeriod[] = ['day', 'week', 'month'];

interface PlannerHeaderProps {
  title: string;
  subtitle?: string;
  view: PlanPeriod;
  /** Views that can be picked; the rest show as disabled ("coming soon"). */
  enabledViews: PlanPeriod[];
  onViewChange: (view: PlanPeriod) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  /** Tapping the title opens the plan for the whole visible period. */
  onTitleClick: () => void;
}

export function PlannerHeader({
  title,
  subtitle,
  view,
  enabledViews,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onTitleClick,
}: PlannerHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <button
          type="button"
          onClick={onTitleClick}
          aria-label={`Set plan for ${title}`}
          className="rounded-md text-left text-lg font-semibold text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring md:text-xl"
        >
          {title}
        </button>
        {subtitle && (
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={onPrev}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={onToday}>
            Today
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={onNext}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div
          role="group"
          aria-label="Calendar view"
          className="inline-flex rounded-lg border bg-muted p-0.5"
        >
          {VIEWS.map((v) => {
            const enabled = enabledViews.includes(v);
            const active = v === view;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={active}
                disabled={!enabled}
                title={enabled ? undefined : 'Coming soon'}
                onClick={() => onViewChange(v)}
                className={cn(
                  'h-8 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
                  active
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {PERIOD_LABEL[v]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
