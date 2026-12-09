import { formatMoney } from '@/lib/money-format';
import type { Debt, DebtKind } from '@/types/debts';

export const KIND_LABELS: Record<DebtKind, string> = {
  loan: 'Loan',
  credit_card: 'Credit card',
  personal: 'Personal',
  other: 'Other',
};

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** `Mar 2027` from `2027-03`. */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
}

/** `1st`, `2nd`, `23rd`, `11th`. */
export function ordinal(n: number): string {
  const tens = n % 100;
  const ones = n % 10;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th'}`;
}

/**
 * The payoff estimate line: when the debt is paid off at the minimum
 * payment, a warning when that payment never gets there, or null when the
 * API gives no estimate (no minimum payment, not active, nothing owed).
 */
export function payoffLine(
  debt: Pick<Debt, 'payoff' | 'payoff_unreachable'>
): string | null {
  if (debt.payoff) {
    const { months, payoff_month, total_interest } = debt.payoff;
    return `Paid off by ${formatMonth(payoff_month)} (${count(
      months,
      'month',
      'months'
    )}, ${formatMoney(total_interest)} interest)`;
  }
  if (debt.payoff_unreachable) {
    return "Minimum payment doesn't cover the interest";
  }
  return null;
}

export interface DebtDisplay {
  /** 0–100, safe for a progress ring. */
  ring: number;
  /** `45%`; never rounds up to 100% before the debt is paid off. */
  percent: string;
  /** `$X of $Y paid down` (matches `progress`, which is against the original). */
  paidDown: string;
  /** `$1,200 left`, or `Nothing left to pay`. */
  remaining: string;
  /** `$Y paid so far` (Σ payments), or null before the first payment. */
  paidSoFar: string | null;
  /** `Due on the 15th`, or null without a due day. */
  due: string | null;
  payoff: string | null;
  paidOff: boolean;
}

/** What a debt card shows, from the API's debt. */
export function debtDisplay(debt: Debt): DebtDisplay {
  const progress = Number.isFinite(debt.progress) ? debt.progress : 0;
  const clamped = Math.min(100, Math.max(0, progress));
  // The server rounds progress to one decimal, so a few dollars left on a
  // large debt can read 100.0; keep it below 100 while anything is owed.
  const owed = debt.balance > 0;
  const ring = owed ? Math.min(99.9, clamped) : clamped;
  const paidOff = debt.status === 'paid_off';
  const paidDown = Math.max(0, debt.original_amount - debt.balance);

  return {
    ring,
    percent: `${owed ? Math.min(99, Math.floor(clamped)) : Math.round(clamped)}%`,
    paidDown: `${formatMoney(paidDown)} of ${formatMoney(debt.original_amount)} paid down`,
    remaining:
      debt.balance > 0
        ? `${formatMoney(debt.balance)} left`
        : 'Nothing left to pay',
    paidSoFar: debt.paid > 0 ? `${formatMoney(debt.paid)} paid so far` : null,
    due: debt.due_day ? `Due on the ${ordinal(debt.due_day)}` : null,
    payoff: payoffLine(debt),
    paidOff,
  };
}

/** A balance input: null unless 0 ≤ value ≤ 1e9 after cents rounding. */
export function parseBalance(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Math.round(parseFloat(value) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 1e9) return null;
  return n;
}

/** An APR input in %: null unless 0 ≤ value ≤ 1000. */
export function parseApr(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Math.round(parseFloat(value) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
  return n;
}

/** A due-day input: null unless a whole number 1–31. */
export function parseDueDay(value: string): number | null {
  if (!/^\d{1,2}$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= 1 && n <= 31 ? n : null;
}
