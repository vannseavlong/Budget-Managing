import { MAX_AMOUNT, roundCents } from '../../utils/money';

/**
 * Pure balance/payoff math for debts. No I/O, so it's unit-tested directly
 * (tests/debts.test.ts).
 */
export type DebtStatus = 'active' | 'paid_off' | 'archived';
export type DebtKind = 'loan' | 'credit_card' | 'personal' | 'other';

/**
 * Longest payoff estimate reported, in months (100 years). Beyond it the
 * debt is treated as never paid off at the minimum payment.
 */
export const MAX_PAYOFF_MONTHS = 1200;

/** A `debt_payments` row: only `amount` is read. */
export type PaymentLike = Record<string, unknown>;

export interface DebtTotals {
  /** Σ payments. */
  paid: number;
  /** opening_balance − paid. */
  balance: number;
  payment_count: number;
}

/** A stored amount read defensively: junk or negative → 0, huge → MAX_AMOUNT. */
export function amountOf(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, MAX_AMOUNT);
}

/** Sums valid payment rows only; `payment_count` counts the rows summed. */
export function totalsFor(
  openingBalance: unknown,
  payments: PaymentLike[]
): DebtTotals {
  let paid = 0;
  let count = 0;
  for (const payment of payments) {
    const amount = amountOf(payment.amount);
    if (amount <= 0) continue;
    paid += amount;
    count++;
  }
  paid = roundCents(paid);
  return {
    paid,
    balance: roundCents(amountOf(openingBalance) - paid),
    payment_count: count,
  };
}

/**
 * `archived` is the user's choice and sticks; otherwise the debt is
 * `paid_off` once nothing is left and `active` while something is.
 */
export function resolveStatus(stored: unknown, balance: number): DebtStatus {
  if (stored === 'archived') return 'archived';
  return balance <= 0 ? 'paid_off' : 'active';
}

/**
 * Share of the original amount paid down, in % (one decimal, 0–100):
 * (original − balance) / original. A balance above the original (interest
 * or fees added from a statement) reads as 0.
 */
export function progressPercent(original: number, balance: number): number {
  if (original <= 0) return balance <= 0 ? 100 : 0;
  const ratio = (original - Math.max(balance, 0)) / original;
  return Math.round(Math.min(Math.max(ratio, 0), 1) * 1000) / 10;
}

export interface PayoffEstimate {
  /** Monthly payments needed, the last one possibly smaller. */
  months: number;
  /** `YYYY-MM` of the last payment, counting this month as month 0. */
  payoff_month: string;
  /** Interest paid over the whole payoff, 0 without an APR. */
  total_interest: number;
}

export interface PayoffResult {
  payoff: PayoffEstimate | null;
  /**
   * True when a minimum payment is set but never clears the balance: it
   * doesn't cover the monthly interest, or it would take more than
   * MAX_PAYOFF_MONTHS.
   */
  payoff_unreachable: boolean;
}

const NONE: PayoffResult = { payoff: null, payoff_unreachable: false };
const NEVER: PayoffResult = { payoff: null, payoff_unreachable: true };

// Absorbs float noise in the closed form (11.9999999 → 12 payments, not 13).
const EPSILON = 1e-9;

/**
 * Payoff at a fixed monthly payment, simple monthly amortisation: each
 * month the balance grows by apr/12 % and then the payment comes off.
 * Closed form, so it never loops. Null when there's nothing to estimate
 * (no payment, nothing owed, or the debt isn't active).
 */
export function payoffEstimate(
  balance: number,
  aprPercent: number | null,
  payment: number | null,
  status: DebtStatus,
  today: Date
): PayoffResult {
  // Compare in whole cents: a stored 0.004 is no payment at all.
  const paymentCents = Math.round((payment ?? 0) * 100);
  if (status !== 'active' || balance <= 0 || paymentCents <= 0) return NONE;
  payment = paymentCents / 100;
  const rate = aprPercent && aprPercent > 0 ? aprPercent / 100 / 12 : 0;

  let months: number;
  let totalPaid: number;
  if (rate === 0) {
    // Whole cents, so 100 / 33.34 is 3 payments, not 2.9994…
    const balanceCents = Math.round(balance * 100);
    months = Math.ceil(balanceCents / paymentCents);
    totalPaid = balance;
  } else {
    // Interest alone eats the payment: the balance never goes down.
    if (payment <= balance * rate) return NEVER;
    const exact =
      -Math.log(1 - (rate * balance) / payment) / Math.log(1 + rate);
    months = Math.max(1, Math.ceil(exact - EPSILON));
    if (!Number.isFinite(months) || months > MAX_PAYOFF_MONTHS) return NEVER;
    // Balance left before the last payment, then that payment with interest.
    const growth = Math.pow(1 + rate, months - 1);
    const before = balance * growth - (payment * (growth - 1)) / rate;
    const last = Math.max(before, 0) * (1 + rate);
    totalPaid = payment * (months - 1) + last;
  }
  if (months > MAX_PAYOFF_MONTHS) return NEVER;

  return {
    payoff: {
      months,
      payoff_month: addMonths(today, months),
      total_interest: roundCents(Math.max(totalPaid - balance, 0)),
    },
    payoff_unreachable: false,
  };
}

/** `YYYY-MM` of the month `months` after `today`'s (UTC). */
export function addMonths(today: Date, months: number): string {
  const total = today.getUTCFullYear() * 12 + today.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}
