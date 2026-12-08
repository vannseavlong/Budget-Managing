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
