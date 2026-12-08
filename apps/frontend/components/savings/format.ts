import type { SavingsGoal } from '@/types/savings';

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const wholeMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

/** `$12`, `$12.50`, `$1,234.56` (cents only when there are any). */
export function formatMoney(amount: number): string {
  const cents = Math.round(amount * 100);
  return cents % 100 === 0
    ? wholeMoney.format(cents / 100)
    : money.format(cents / 100);
}

export interface SavingsGoalDisplay {
  /** 0–100, safe for a progress ring even when the pot is over target. */
  ring: number;
  /** `45%`, `120%` (the real figure, may pass 100). */
  percent: string;
  /** `$300 to go`, or `$50 over target`, or `Target reached`. */
  remaining: string;
  /** "Save $X/month to reach it" line, or null when the API gives none. */
  monthly: string | null;
  achieved: boolean;
}

/** What a pot card shows, from the API's goal. */
export function savingsGoalDisplay(goal: SavingsGoal): SavingsGoalDisplay {
  const progress = Number.isFinite(goal.progress) ? goal.progress : 0;
  const ring = Math.min(100, Math.max(0, progress));
  const over = goal.balance - goal.target_amount;

  let remaining: string;
  if (goal.remaining > 0) remaining = `${formatMoney(goal.remaining)} to go`;
  else if (over > 0) remaining = `${formatMoney(over)} over target`;
  else remaining = 'Target reached';

  let monthly: string | null = null;
  if (goal.monthly_needed !== null && goal.months_left !== null) {
    monthly =
      goal.months_left <= 0
        ? `Due now: ${formatMoney(goal.monthly_needed)} still to save`
        : `Save ${formatMoney(goal.monthly_needed)}/month to reach it`;
  }

  return {
    ring,
    // Never round up to 100% before the target is really reached.
    percent: `${progress < 100 ? Math.floor(progress) : Math.round(progress)}%`,
    remaining,
    monthly,
    achieved: goal.status === 'achieved',
  };
}

/** `Dec 8, 2026` from `2026-12-08`, without a timezone shift. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Today in local time as `YYYY-MM-DD`. */
export function todayDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Parses a money input; null unless it is > 0 and ≤ 1e9 after cents rounding. */
export function parseAmount(value: string): number | null {
  const n = Math.round(parseFloat(value) * 100) / 100;
  if (!Number.isFinite(n) || n < 0.01 || n > 1e9) return null;
  return n;
}
