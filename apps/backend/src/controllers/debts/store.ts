import { Response } from 'express';
import {
  SheetUser,
  deleteLinkedExpenses,
  ensureCategory,
  linkedTransaction as linkedOf,
} from '../../services/linkedExpense';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import { safeError } from '../../utils/safeError';
import { LsdbRecord, statusFor } from './types';

type Table = Awaited<ReturnType<typeof getUserTable>>;

/** Sanity caps (one sheet tab per table; every read loads the whole tab). */
export const MAX_DEBTS_PER_USER = 100;
export const MAX_PAYMENTS_PER_DEBT = 2000;

export const DEBT_CATEGORY = { name: 'Debt payments', emoji: '💳' } as const;

export { sameName } from '../../services/linkedExpense';
export { sendError } from '../../utils/sendError';
export type { SheetUser };

/**
 * The category "Count as spending" files under: the user's own category
 * named DEBT_CATEGORY.name (any case), created on first use.
 */
export const ensureDebtCategory = (user: SheetUser) =>
  ensureCategory(user, DEBT_CATEGORY);

/** The linked expense of a row, only while the back-link holds. */
export const linkedTransaction = (user: SheetUser, row: LsdbRecord) =>
  linkedOf(user, 'debt', row);

/** Deletes every expense `paymentId` created (by back-link); returns the count. */
export const deleteExpensesOfPayment = (user: SheetUser, paymentId: string) =>
  deleteLinkedExpenses(user, 'debt', paymentId);

export async function debtTables(user: SheetUser) {
  const [debts, payments] = await Promise.all([
    getUserTable(user.email, user.spreadsheetId, 'debts'),
    getUserTable(user.email, user.spreadsheetId, 'debt_payments'),
  ]);
  return { debts, payments };
}

export async function findDebt(
  debts: Table,
  id: string
): Promise<LsdbRecord | null> {
  return (await debts.findOne({ where: { _id: id } })) as LsdbRecord | null;
}

export async function paymentsOf(
  payments: Table,
  debtId: string
): Promise<LsdbRecord[]> {
  return (await payments.findMany({
    where: { debt_id: debtId },
  })) as LsdbRecord[];
}

/**
 * Writes the derived status back when it changed (balance reached 0, or
 * went back up). Returns the debt as it now stands.
 */
export async function syncStatus(
  debts: Table,
  debt: LsdbRecord,
  payments: LsdbRecord[]
): Promise<LsdbRecord> {
  const status = statusFor(debt, payments);
  if (status === debt.status) return debt;
  try {
    await debts.update({ where: { _id: debt._id }, data: { status } });
  } catch (error) {
    // Best effort: the payment write before this already happened, so a
    // 5xx here would invite a retry that duplicates it. Responses (and
    // every later read) re-derive the status anyway; the next write heals it.
    logger.warn(
      `Could not write back status of debt ${debt._id}`,
      safeError(error)
    );
  }
  return { ...debt, status };
}

export function conflict(res: Response, message: string): void {
  res.status(409).json({ success: false, message });
}

export function notFound(res: Response, what: 'Debt' | 'Payment'): void {
  res.status(404).json({ success: false, message: `${what} not found` });
}
