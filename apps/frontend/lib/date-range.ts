/**
 * Date-range presets and formatting for DateRangePicker and the shared
 * period. Everything works in local calendar days: `from` is the start of
 * its day and `to` is the start of its (inclusive) last day.
 */

export type PresetId =
  | 'this-month'
  | 'last-month'
  | 'today'
  | 'last-7'
  | 'last-30'
  | 'last-60'
  | 'last-90'
  | 'custom'
  | 'all';

export type DateRangeValue =
  | { preset: Exclude<PresetId, 'all'>; from: Date; to: Date }
  | { preset: 'all'; from: null; to: null };

export const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'this-month', label: 'This month' },
  { id: 'last-month', label: 'Last month' },
  { id: 'today', label: 'Today' },
  { id: 'last-7', label: 'Last 7 days' },
  { id: 'last-30', label: 'Last 30 days' },
  { id: 'last-60', label: 'Last 60 days' },
  { id: 'last-90', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom range' },
  { id: 'all', label: 'All time' },
];

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Inclusive number of calendar days from `from` to `to` (DST-safe). */
export function countDays(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / 86_400_000) + 1;
}

export function monthRange(year: number, month: number): DateRangeValue {
  // month is 1-12
  return {
    preset: 'custom',
    from: new Date(year, month - 1, 1),
    to: new Date(year, month, 0),
  };
}

/**
 * The range a preset stands for, relative to `now`. `custom` has no range
 * of its own, so it falls back to this month.
 */
export function presetRange(
  id: PresetId,
  now: Date = new Date()
): DateRangeValue {
  const today = startOfDay(now);
  const lastDays = (n: number) => addDays(today, -(n - 1));
  switch (id) {
    case 'all':
      return { preset: 'all', from: null, to: null };
    case 'today':
      return { preset: id, from: today, to: today };
    case 'last-7':
      return { preset: id, from: lastDays(7), to: today };
    case 'last-30':
      return { preset: id, from: lastDays(30), to: today };
    case 'last-60':
      return { preset: id, from: lastDays(60), to: today };
    case 'last-90':
      return { preset: id, from: lastDays(90), to: today };
    case 'last-month':
      return {
        preset: id,
        from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
        to: new Date(today.getFullYear(), today.getMonth(), 0),
      };
    case 'this-month':
    case 'custom':
      return {
        preset: id === 'custom' ? 'custom' : 'this-month',
        from: new Date(today.getFullYear(), today.getMonth(), 1),
        to: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      };
  }
}

/** True when `date` falls on a day inside the range (always true for All time). */
export function isInRange(date: Date | string, range: DateRangeValue): boolean {
  if (range.preset === 'all') return true;
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return false;
  const day = startOfDay(d);
  return day >= startOfDay(range.from) && day <= startOfDay(range.to);
}

/** Is the range exactly one whole calendar month? Returns it if so. */
export function wholeMonthOf(
  range: DateRangeValue
): { year: number; month: number } | null {
  if (range.preset === 'all') return null;
  const { from, to } = range;
  const lastDay = new Date(from.getFullYear(), from.getMonth() + 1, 0);
  return from.getDate() === 1 && startOfDay(to).getTime() === lastDay.getTime()
    ? { year: from.getFullYear(), month: from.getMonth() + 1 }
    : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const shortMonth = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'short' });

/** Trigger label, e.g. `01 Dec, 2026 - 08 Dec, 2026`. */
export function formatTrigger(range: DateRangeValue): string {
  if (range.preset === 'all') return 'All time';
  const fmt = (d: Date) =>
    `${pad(d.getDate())} ${shortMonth(d)}, ${d.getFullYear()}`;
  return countDays(range.from, range.to) === 1
    ? fmt(range.from)
    : `${fmt(range.from)} - ${fmt(range.to)}`;
}

/** Footer summary, e.g. `Dec 1 – Dec 8, 2026 · 8 days`. */
export function formatSummary(from: Date | null, to: Date | null): string {
  if (!from) return 'All time';
  const end = to ?? from;
  const days = countDays(from, end);
  const md = (d: Date) => `${shortMonth(d)} ${d.getDate()}`;
  const unit = `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days === 1) return `${md(from)}, ${from.getFullYear()} · ${unit}`;
  const left =
    from.getFullYear() === end.getFullYear()
      ? md(from)
      : `${md(from)}, ${from.getFullYear()}`;
  return `${left} – ${md(end)}, ${end.getFullYear()} · ${unit}`;
}

/**
 * The period just before `range`, for "vs previous period" comparisons:
 * the month before for a whole month, otherwise the same number of days
 * ending the day before `from`. All time has no previous period.
 */
export function previousRange(range: DateRangeValue): DateRangeValue | null {
  if (range.preset === 'all') return null;
  const whole = wholeMonthOf(range);
  if (whole) {
    return {
      preset: 'custom',
      from: new Date(whole.year, whole.month - 2, 1),
      to: new Date(whole.year, whole.month - 1, 0),
    };
  }
  const days = countDays(range.from, range.to);
  return {
    preset: 'custom',
    from: addDays(range.from, -days),
    to: addDays(range.from, -1),
  };
}

/** Short name for a period in sentences: `December 2026`, `all time`, or the range. */
export function periodLabel(range: DateRangeValue): string {
  if (range.preset === 'all') return 'all time';
  const whole = wholeMonthOf(range);
  if (whole) {
    return new Date(whole.year, whole.month - 1, 1).toLocaleDateString(
      'en-US',
      { month: 'long', year: 'numeric' }
    );
  }
  return formatTrigger(range);
}
