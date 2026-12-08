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
  onViewChange: (view: PlanPeriod) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  /** Tapping the title opens the plan for the whole visible period. */
  onTitleClick: () => void;
  /** While data loads (or failed), the plan for the period can't be set. */
  titleDisabled?: boolean;
}

export function PlannerHeader({
  title,
  subtitle,
  view,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onTitleClick,
  titleDisabled = false,
}: PlannerHeaderProps) {
  const unit = PERIOD_LABEL[view].toLowerCase();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <button
          type="button"
          onClick={onTitleClick}
          disabled={titleDisabled}
          aria-label={`Set plan for ${title}`}
          className="rounded-md text-left text-lg font-semibold text-foreground outline-none enabled:hover:underline focus-visible:ring-2 focus-visible:ring-ring md:text-xl"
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
            aria-label={`Previous ${unit}`}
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
            aria-label={`Next ${unit}`}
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
            const active = v === view;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={active}
                onClick={() => onViewChange(v)}
                className={cn(
                  'h-8 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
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
