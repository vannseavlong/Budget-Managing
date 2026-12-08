import { Response } from 'express';
import { z } from 'zod';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import { safeError } from '../../utils/safeError';
import { LsdbRecord, statusFor } from './types';

export interface SheetUser {
  email: string;
  spreadsheetId: string;
}

type Table = Awaited<ReturnType<typeof getUserTable>>;

/** Sanity caps (one sheet tab per table; every read loads the whole tab). */
export const MAX_DEBTS_PER_USER = 100;
export const MAX_PAYMENTS_PER_DEBT = 2000;

export const DEBT_CATEGORY = { name: 'Debt payments', emoji: '💳' } as const;

/** Debt names are unique per user, ignoring case and surrounding spaces. */
export const sameName = (a: unknown, b: string): boolean =>
  String(a ?? '')
    .trim()
    .toLowerCase() === b.trim().toLowerCase();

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

/**
 * The category "Count as spending" files payments under: the user's own
 * category named "Debt payments" (any case), created on first use.
 */
export async function ensureDebtCategory(
  user: SheetUser
): Promise<{ _id: string; name: string }> {
  const categories = await getUserTable(
    user.email,
    user.spreadsheetId,
    'categories'
  );
  const all = (await categories.findMany({})) as LsdbRecord[];
  const existing = all.find((c) => sameName(c.name, DEBT_CATEGORY.name));
  if (existing) return { _id: existing._id, name: String(existing.name) };

  const created = (await categories.create({
    name: DEBT_CATEGORY.name,
    emoji: DEBT_CATEGORY.emoji,
  })) as LsdbRecord;
  return { _id: created._id, name: DEBT_CATEGORY.name };
}

/**
 * The linked expense of a payment, only if it still is one: a transaction
 * this payment created (`source = debt`, `source_id = payment id`). Guards
 * against a hand-edited `transaction_id` cell pointing at an unrelated
 * transaction.
 */
export async function linkedTransaction(
  user: SheetUser,
  payment: LsdbRecord
): Promise<{ table: Table; row: LsdbRecord } | null> {
  const transactionId = payment.transaction_id;
  if (!transactionId) return null;
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const row = (await table.findOne({
    where: { _id: String(transactionId) },
  })) as LsdbRecord | null;
  if (!row || row.source !== 'debt' || row.source_id !== payment._id) {
    return null;
  }
  return { table, row };
}

/**
 * Every expense a given payment created (`source = debt`, `source_id` =
 * payment id), found by its back-link rather than the payment's
 * `transaction_id`, so it also catches one appended by a create whose
 * response never arrived. Returns how many were deleted.
 */
export async function deleteExpensesOfPayment(
  user: SheetUser,
  paymentId: string
): Promise<number> {
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const rows = (await table.findMany({
    where: { source: 'debt', source_id: paymentId },
  })) as LsdbRecord[];
  for (const row of rows) await table.delete({ where: { _id: row._id } });
  return rows.length;
}

export function conflict(res: Response, message: string): void {
  res.status(409).json({ success: false, message });
}

export function sendError(
  res: Response,
  error: unknown,
  message: string
): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation error',
      errors: error.issues,
    });
    return;
  }
  logger.error(message, safeError(error));
  res.status(500).json({ success: false, message });
}

export function notFound(res: Response, what: 'Debt' | 'Payment'): void {
  res.status(404).json({ success: false, message: `${what} not found` });
}
