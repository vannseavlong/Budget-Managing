import type { PlanPeriod } from '@/types/plans';

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** `$12`, `$12.5`, `$1,234.56`. */
export function formatMoney(amount: number): string {
  return money.format(Math.round(amount * 100) / 100);
}

export function formatMonthTitle(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatDayTitle(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** `Dec 8`. */
export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** `Tuesday, December 8, 2026`. */
export function formatLongDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * A Monday-to-Sunday week: `Dec 7 – 13, 2026`, `Nov 30 – Dec 6, 2026` or
 * `Dec 28, 2026 – Jan 3, 2027`.
 */
export function formatWeekTitle(monday: Date): string {
  const sunday = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + 6
  );
  if (monday.getFullYear() !== sunday.getFullYear()) {
    return `${formatShortDate(monday)}, ${monday.getFullYear()} – ${formatShortDate(sunday)}, ${sunday.getFullYear()}`;
  }
  const end =
    monday.getMonth() === sunday.getMonth()
      ? String(sunday.getDate())
      : formatShortDate(sunday);
  return `${formatShortDate(monday)} – ${end}, ${sunday.getFullYear()}`;
}

export const PERIOD_LABEL: Record<PlanPeriod, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
};

/** Where a day's planned amount comes from, for hints. */
export function sourceHint(source: PlanPeriod | null): string {
  switch (source) {
    case 'day':
      return 'Day plan';
    case 'week':
      return 'Week plan ÷ 7';
    case 'month':
      return 'Month plan ÷ days in month';
    default:
      return 'No plan';
  }
}
