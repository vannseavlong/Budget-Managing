/**
 * Debt Types - matches the backend's snake_case response contract
 * (docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/debts`) directly.
 */

import type { ApiResponse } from './goals';
import type { Transaction } from './transactions';

export type DebtStatus = 'active' | 'paid_off' | 'archived';
export type DebtKind = 'loan' | 'credit_card' | 'personal' | 'other';

/** Payoff estimate at the minimum payment. */
export interface DebtPayoff {
  months: number;
  /** `YYYY-MM`. */
  payoff_month: string;
  total_interest: number;
}

export interface Debt {
  id: string;
  name: string;
  kind: DebtKind;
  original_amount: number;
  /** Balance + Σ payments; set through `PUT { balance }`. */
  opening_balance: number;
  /** Annual %, or null. */
  apr: number | null;
  min_payment: number | null;
  /** 1–31, or null. */
  due_day: number | null;
  status: DebtStatus;
  /** What is owed now: opening_balance − paid. */
  balance: number;
  /** Σ payments. */
  paid: number;
  /** Share of original_amount paid down, %, one decimal, 0–100. */
  progress: number;
  payment_count: number;
  /** Null without a min payment, at a 0 balance, unless active, or when unreachable. */
  payoff: DebtPayoff | null;
  /** The minimum payment doesn't cover the interest (or takes > 100 years). */
  payoff_unreachable: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DebtPayment {
  id: string;
  debt_id: string;
  amount: number;
  /** `YYYY-MM-DD`. */
  date: string;
  note: string | null;
  /** The linked "count as spending" expense, if any. */
  transaction_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DebtWithPayments extends Debt {
  /** Newest first. */
  payments: DebtPayment[];
}

export interface CreateDebtRequest {
  name: string;
  kind?: DebtKind;
  original_amount: number;
  /** What is owed today (≥ 0); defaults to original_amount. */
  balance?: number;
  apr?: number;
  min_payment?: number;
  due_day?: number;
}

export interface UpdateDebtRequest {
  name?: string;
  kind?: DebtKind;
  original_amount?: number;
  /**
   * What is owed now, e.g. from a new statement. The server keeps the
   * payments and stores opening_balance = balance + Σ payments.
   */
  balance?: number;
  /** null clears it. */
  apr?: number | null;
  /** null clears it. */
  min_payment?: number | null;
  /** null clears it. */
  due_day?: number | null;
  /** `active` un-archives; `paid_off` is derived and can't be set. */
  status?: 'active' | 'archived';
}

export interface CreateDebtPaymentRequest {
  amount: number;
  date: string;
  note?: string;
  /** On by default server-side; also records an expense in "Debt payments". */
  count_as_spending?: boolean;
}

export interface UpdateDebtPaymentRequest {
  amount?: number;
  date?: string;
  /** null clears it. */
  note?: string | null;
}

export interface DeleteDebtResult {
  deleted_payments: number;
  deleted_transactions: number;
}

export interface CreateDebtPaymentResult {
  payment: DebtPayment;
  debt: Debt;
  transaction: Transaction | null;
}

export interface UpdateDebtPaymentResult {
  payment: DebtPayment;
  debt: Debt;
}

export interface DeleteDebtPaymentResult {
  debt: Debt;
  deleted_transaction: boolean;
}

export type DebtsResponse<T> = ApiResponse<T>;
