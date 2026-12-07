'use client';

import { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const MONTH_LABELS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'short' })
);

export interface MonthYearValue {
  year: number;
  month: number; // 1-12
}

interface MonthYearPickerProps {
  value: MonthYearValue;
  onChange: (value: MonthYearValue) => void;
  className?: string;
}

export function MonthYearPicker({
  value,
  onChange,
  className,
}: MonthYearPickerProps) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.year);

  const label = new Date(value.year, value.month - 1, 1).toLocaleDateString(
    'en-US',
    { month: 'long', year: 'numeric' }
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setViewYear(value.year);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn('flex items-center gap-2', className)}
        >
          <Calendar className="h-4 w-4" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="end">
        <div className="flex items-center justify-between mb-3">
          <Button
            variant="ghost"
            size="icon"
            className="size-9 md:size-7"
            onClick={() => setViewYear((y) => y - 1)}
            aria-label="Previous year"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-medium">{viewYear}</span>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 md:size-7"
            onClick={() => setViewYear((y) => y + 1)}
            aria-label="Next year"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MONTH_LABELS.map((monthLabel, index) => {
            const month = index + 1;
            const isSelected = viewYear === value.year && month === value.month;
            return (
              <Button
                key={monthLabel}
                type="button"
                variant={isSelected ? 'default' : 'ghost'}
                size="sm"
                className="w-full"
                onClick={() => {
                  onChange({ year: viewYear, month });
                  setOpen(false);
                }}
              >
                {monthLabel}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
