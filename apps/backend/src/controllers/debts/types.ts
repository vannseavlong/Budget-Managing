import { z } from 'zod';
import { mapTimestamps } from '../../utils/response';
import {
  day,
  money,
  moneyOrZero,
  roundCents,
  utcToday,
} from '../../utils/money';
import {
  DebtKind,
  DebtStatus,
  PayoffEstimate,
  amountOf,
  payoffEstimate,
  progressPercent,
  resolveStatus,
  totalsFor,
} from './calc';

/** Returned by PUT/DELETE /transactions/:id for a debt payment's expense. */
export const DEBT_LINKED_MESSAGE =
  'This expense is linked to a debt payment; change it from Debts.';

const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters');

const kind = z.enum(['loan', 'credit_card', 'personal', 'other']);
const note = z.string().trim().max(500, 'Note must be at most 500 characters');

/** Annual percentage rate in %, e.g. 19.99; two decimals kept. */
const apr = z
  .number()
  .finite()
  .min(0, 'APR must not be negative')
  .max(1000, 'APR must be at most 1000')
  .transform(roundCents);

const dueDay = z
  .number()
  .int('Due day must be a whole number')
  .min(1, 'Due day must be 1-31')
  .max(31, 'Due day must be 1-31');

export const createDebtSchema = z.object({
  name,
  kind: kind.default('other'),
  original_amount: money,
  // What is owed today; defaults to original_amount.
  balance: moneyOrZero.optional(),
  apr: apr.optional(),
  min_payment: money.optional(),
  due_day: dueDay.optional(),
});

export const updateDebtSchema = z
  .object({
    name: name.optional(),
    kind: kind.optional(),
    original_amount: money.optional(),
    // The balance from a statement: stored as opening_balance = balance + Σ payments.
    balance: moneyOrZero.optional(),
    // null clears.
    apr: apr.nullable().optional(),
    min_payment: money.nullable().optional(),
    due_day: dueDay.nullable().optional(),
    // `paid_off` is derived from the balance, never set directly.
    // `active` on an archived debt un-archives it.
    status: z.enum(['active', 'archived']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const createDebtPaymentSchema = z.object({
  amount: money,
  date: day,
  note: note.optional(),
  // Also record the payment as an expense (category "Debt payments").
  count_as_spending: z.boolean().default(true),
});

export const updateDebtPaymentSchema = z
  .object({
    amount: money.optional(),
    date: day.optional(),
    // null or '' clears the note.
    note: note.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const listDebtsQuerySchema = z.object({
  status: z.enum(['active', 'paid_off', 'archived']).optional(),
});

export type CreateDebtRequest = z.infer<typeof createDebtSchema>;
export type UpdateDebtRequest = z.infer<typeof updateDebtSchema>;
export type CreateDebtPaymentRequest = z.infer<typeof createDebtPaymentSchema>;
export type UpdateDebtPaymentRequest = z.infer<typeof updateDebtPaymentSchema>;

export type LsdbRecord = Record<string, unknown> & {
  _id: string;
  _created_at?: string;
  _updated_at?: string;
};

export interface DebtResponse {
  id: string;
  name: string;
  kind: DebtKind;
  original_amount: number;
  opening_balance: number;
  apr: number | null;
  min_payment: number | null;
  due_day: number | null;
  status: DebtStatus;
  /** opening_balance − paid. */
  balance: number;
  /** Σ payments. */
  paid: number;
  /** (original − balance) / original × 100, one decimal, 0–100. */
  progress: number;
  payment_count: number;
  /** At min_payment; null without one, when not active, or when unreachable. */
  payoff: PayoffEstimate | null;
  /** min_payment never clears the balance (interest eats it, or > 100 years). */
  payoff_unreachable: boolean;
  created_at: string | undefined;
  updated_at: string | undefined;
}

export interface DebtPaymentResponse {
  id: string;
  debt_id: string;
  amount: number;
  date: string;
  note: string | null;
  transaction_id: string | null;
  created_at: string | undefined;
  updated_at: string | undefined;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : String(value);

/** A stored optional number: empty or junk → null. */
const optionalNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const KINDS: readonly DebtKind[] = ['loan', 'credit_card', 'personal', 'other'];

/** The status a debt should have, given its payments (see calc.resolveStatus). */
export function statusFor(debt: LsdbRecord, payments: LsdbRecord[]) {
  return resolveStatus(
    debt.status,
    totalsFor(debt.opening_balance, payments).balance
  );
}

/** `payments` must be this debt's (non-deleted) payments. */
export function toDebtResponse(
  debt: LsdbRecord,
  payments: LsdbRecord[],
  now: Date = new Date()
): DebtResponse {
  const original = roundCents(amountOf(debt.original_amount));
  const opening = roundCents(amountOf(debt.opening_balance));
  const totals = totalsFor(opening, payments);
  const status = resolveStatus(debt.status, totals.balance);
  const aprValue = optionalNumber(debt.apr);
  const minPayment = optionalNumber(debt.min_payment);
  const storedKind = String(debt.kind ?? '') as DebtKind;
  return {
    id: debt._id,
    name: String(debt.name ?? ''),
    kind: KINDS.includes(storedKind) ? storedKind : 'other',
    original_amount: original,
    opening_balance: opening,
    apr: aprValue,
    min_payment: minPayment === null ? null : roundCents(minPayment),
    due_day: optionalNumber(debt.due_day),
    status,
    balance: totals.balance,
    paid: totals.paid,
    progress: progressPercent(original, totals.balance),
    payment_count: totals.payment_count,
    ...payoffEstimate(
      totals.balance,
      aprValue,
      minPayment,
      status,
      utcToday(now)
    ),
    ...mapTimestamps(debt, 'snake'),
  };
}

export function toDebtPaymentResponse(
  payment: LsdbRecord
): DebtPaymentResponse {
  return {
    id: payment._id,
    debt_id: String(payment.debt_id),
    amount: roundCents(amountOf(payment.amount)),
    date: String(payment.date ?? ''),
    note: text(payment.note),
    transaction_id: text(payment.transaction_id),
    ...mapTimestamps(payment, 'snake'),
  };
}

/** Newest first: by date, then by creation time. */
export function sortPayments(payments: LsdbRecord[]): LsdbRecord[] {
  return [...payments].sort(
    (a, b) =>
      String(b.date).localeCompare(String(a.date)) ||
      String(b._created_at ?? '').localeCompare(String(a._created_at ?? ''))
  );
}
