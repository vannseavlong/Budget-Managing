'use client';

import * as React from 'react';
import { CalendarDays } from 'lucide-react';
import type { DropdownProps } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** Parses a `YYYY-MM-DD` day as a local date; anything else is undefined. */
export function parseDay(value: string | undefined | null): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return undefined;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(y, m - 1, d);
  // Reject rolled-over days such as 2026-02-30.
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return undefined;
  return date;
}

/** Formats a local date as `YYYY-MM-DD`. */
export function formatDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const displayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * Month and year dropdowns in the calendar caption, drawn with the shared
 * shadcn `Select` instead of the browser's native list. Module-level so the
 * calendar keeps its identity across renders (keyboard focus stays put).
 */
function CalendarSelectDropdown({
  options = [],
  value,
  onChange,
  disabled,
  'aria-label': ariaLabel,
}: DropdownProps) {
  return (
    <Select
      value={value === undefined ? undefined : String(value)}
      disabled={disabled}
      onValueChange={(next) =>
        onChange?.({
          target: { value: next },
        } as React.ChangeEvent<HTMLSelectElement>)
      }
    >
      <SelectTrigger
        size="sm"
        aria-label={ariaLabel}
        className="w-auto gap-1 px-2 font-medium"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-64">
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={String(o.value)}
            disabled={o.disabled}
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const calendarComponents = { Dropdown: CalendarSelectDropdown };

export interface DatePickerProps {
  /** The picked day as `YYYY-MM-DD`, or '' for none. */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  /** Earliest pickable day, `YYYY-MM-DD`. */
  min?: string;
  /** Latest pickable day, `YYYY-MM-DD`. */
  max?: string;
  disabled?: boolean;
  placeholder?: string;
  /** Offer a Clear button (for optional dates). */
  clearable?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
  'aria-describedby'?: string;
}

/**
 * A single-day picker: an outline button that opens the shadcn `Calendar`
 * in a `Popover`. Works with `YYYY-MM-DD` strings, the same values the
 * native date input used, so callers keep their state and validation.
 */
export function DatePicker({
  value,
  onChange,
  id,
  min,
  max,
  disabled,
  placeholder = 'Pick a date',
  clearable = false,
  className,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDay(value);
  const minDate = parseDay(min);
  const maxDate = parseDay(max);
  const today = new Date();
  const todayKey = formatDay(today);

  // Years offered in the caption: ten either side of today, widened to
  // reach the picked day, and narrowed to min/max when given.
  const startMonth =
    minDate ??
    new Date(
      Math.min(today.getFullYear() - 10, selected?.getFullYear() ?? Infinity),
      0
    );
  const endMonth =
    maxDate ??
    new Date(
      Math.max(today.getFullYear() + 10, selected?.getFullYear() ?? -Infinity),
      11
    );

  const disabledDays = [
    ...(minDate ? [{ before: minDate }] : []),
    ...(maxDate ? [{ after: maxDate }] : []),
  ];
  const todayAllowed = (!min || todayKey >= min) && (!max || todayKey <= max);

  function pick(day: string) {
    onChange(day);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          data-value={value}
          data-empty={!selected || undefined}
          className={cn(
            'h-10 w-full min-w-0 justify-start gap-2 px-3 text-left font-normal md:h-9',
            'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 dark:bg-input/30',
            !selected && 'text-muted-foreground',
            className
          )}
          {...aria}
        >
          <CalendarDays className="size-4 shrink-0 opacity-60" />
          <span className="truncate">
            {selected ? displayFormat.format(selected) : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          autoFocus
          captionLayout="dropdown"
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected ?? minDate ?? today}
          startMonth={startMonth}
          endMonth={endMonth}
          disabled={disabledDays}
          onSelect={(_day, triggerDate) => pick(formatDay(triggerDate))}
          components={calendarComponents}
          className="[--cell-size:--spacing(10)] md:[--cell-size:--spacing(9)]"
        />
        <div className="flex items-center justify-between gap-2 border-t p-2">
          {clearable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!value}
              onClick={() => pick('')}
            >
              Clear
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!todayAllowed}
            onClick={() => pick(todayKey)}
          >
            Today
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
