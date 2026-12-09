'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Button } from '@/components/ui/button';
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
        <Button
          type="button"
          variant="link"
          onClick={onTitleClick}
          disabled={titleDisabled}
          aria-label={`Set plan for ${title}`}
          className="h-auto whitespace-normal p-0 text-left text-lg font-semibold text-foreground disabled:opacity-100 md:h-auto md:text-xl"
        >
          {title}
        </Button>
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

        <ToggleGroup
          type="single"
          variant="segmented"
          size="sm"
          aria-label="Calendar view"
          value={view}
          onValueChange={(next) => {
            if (next) onViewChange(next as typeof view);
          }}
          className="border data-[variant=segmented]:gap-0 data-[variant=segmented]:p-0.5"
        >
          {VIEWS.map((v) => (
            <ToggleGroupItem key={v} value={v} className="px-3">
              {PERIOD_LABEL[v]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}
