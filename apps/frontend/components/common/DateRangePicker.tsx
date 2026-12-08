'use client';

import { useState, type ComponentProps } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar, CalendarDayButton } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  DateRangeValue,
  PRESETS,
  PresetId,
  formatSummary,
  formatTrigger,
  presetRange,
  startOfDay,
} from '@/lib/date-range';
import { cn } from '@/lib/utils';

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  /** Presets to offer, in order. Defaults to all of them. */
  presets?: PresetId[];
  /** What Reset goes back to. Defaults to This month. */
  resetTo?: PresetId;
  align?: 'start' | 'center' | 'end';
  className?: string;
}

interface Draft {
  preset: PresetId;
  from: Date | null;
  to: Date | null;
}

const toDraft = (v: DateRangeValue): Draft => ({ ...v });

/**
 * Round start/end days with a light band between them, as in the design.
 * Module-level (not inline) so day buttons keep their identity across
 * renders and keyboard focus is not lost.
 */
function RangeDayButton({
  modifiers,
  ...props
}: ComponentProps<typeof CalendarDayButton>) {
  // Days from the neighbouring month stay plain and greyed, even when they
  // fall inside the range (as in the design).
  const shown = modifiers.outside
    ? {
        ...modifiers,
        selected: false,
        range_start: false,
        range_middle: false,
        range_end: false,
      }
    : modifiers;
  return (
    <CalendarDayButton
      {...props}
      modifiers={shown}
      // `!`: the shared calendar rounds the first/last column's selected
      // day with a more specific rule; start/end must stay full circles.
      className="data-[range-middle=true]:text-primary rounded-full! data-[range-middle=true]:bg-transparent"
    />
  );
}

/** Month to show first so the range's end month is visible. */
function firstVisibleMonth(draft: Draft, months: number): Date {
  const anchor = draft.to ?? new Date();
  return new Date(anchor.getFullYear(), anchor.getMonth() - (months - 1), 1);
}

export function DateRangePicker({
  value,
  onChange,
  presets,
  resetTo,
  align = 'end',
  className,
}: DateRangePickerProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const numberOfMonths = isDesktop ? 2 : 1;

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(value));
  // true after the first click of a custom range, until the second click.
  const [pickingEnd, setPickingEnd] = useState(false);
  const [month, setMonth] = useState<Date>(() =>
    firstVisibleMonth(toDraft(value), numberOfMonths)
  );

  const presetList = presets
    ? PRESETS.filter((p) => presets.includes(p.id))
    : PRESETS;
  const resetPreset: PresetId =
    resetTo ??
    (presetList.some((p) => p.id === 'this-month')
      ? 'this-month'
      : (presetList[0]?.id ?? 'this-month'));

  function resetDraft(next: Draft) {
    setDraft(next);
    setPickingEnd(false);
    setMonth(firstVisibleMonth(next, numberOfMonths));
  }

  function choosePreset(id: PresetId) {
    if (id === 'custom') {
      // Keep the current days, start picking a new range from them.
      setDraft((d) => ({
        ...(d.from ? d : presetRange('this-month')),
        preset: 'custom',
      }));
      setPickingEnd(false);
      return;
    }
    resetDraft(toDraft(presetRange(id)));
  }

  function pickDay(day: Date) {
    const picked = startOfDay(day);
    if (!pickingEnd || !draft.from) {
      setDraft({ preset: 'custom', from: picked, to: picked });
      setPickingEnd(true);
      return;
    }
    const [from, to] =
      picked < draft.from ? [picked, draft.from] : [draft.from, picked];
    setDraft({ preset: 'custom', from, to });
    setPickingEnd(false);
  }

  function apply() {
    if (draft.preset === 'all' || !draft.from) {
      onChange({ preset: 'all', from: null, to: null });
    } else {
      onChange({
        preset: draft.preset as Exclude<PresetId, 'all'>,
        from: draft.from,
        to: draft.to ?? draft.from,
      });
    }
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Opening (or Cancel / outside click) starts from the applied value.
        resetDraft(toDraft(value));
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn('justify-start gap-2 font-normal', className)}
        >
          <CalendarDays className="h-4 w-4" />
          <span className="truncate">{formatTrigger(value)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className="flex max-h-(--radix-popover-content-available-height) w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col p-0 md:w-auto md:max-w-none"
      >
        {/* Presets + calendar scroll; the footer below always stays visible. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row">
          <div
            role="group"
            aria-label="Date range presets"
            className="flex shrink-0 gap-1.5 overflow-x-auto border-b p-3 md:w-44 md:flex-col md:gap-1 md:overflow-visible md:border-r md:border-b-0"
          >
            {presetList.map((p) => {
              const active = draft.preset === p.id;
              return (
                <Button
                  key={p.id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={active}
                  onClick={() => choosePreset(p.id)}
                  className={cn(
                    'shrink-0 justify-start rounded-full border px-3 md:rounded-md md:border-0',
                    active &&
                      'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary font-semibold'
                  )}
                >
                  {p.label}
                </Button>
              );
            })}
          </div>

          <Calendar
            mode="range"
            weekStartsOn={1}
            numberOfMonths={numberOfMonths}
            month={month}
            onMonthChange={setMonth}
            selected={
              draft.from
                ? { from: draft.from, to: draft.to ?? undefined }
                : undefined
            }
            onSelect={(_range, triggerDate) => pickDay(triggerDate)}
            className="mx-auto p-3 [--cell-size:--spacing(10)] md:[--cell-size:--spacing(9)]"
            classNames={{
              range_start: 'bg-primary/10 rounded-l-full',
              range_middle: 'bg-primary/10',
              range_end: 'bg-primary/10 rounded-r-full',
              outside: 'text-muted-foreground bg-transparent!',
              today: 'font-semibold',
            }}
            components={{ DayButton: RangeDayButton }}
          />
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t p-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm font-medium" aria-live="polite">
            {formatSummary(draft.from, draft.to)}
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => resetDraft(toDraft(presetRange(resetPreset)))}
            >
              Reset
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
