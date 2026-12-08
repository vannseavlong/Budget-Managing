import { Response } from 'express';
import { z } from 'zod';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import { LsdbRecord, statusFor } from './types';

export interface SheetUser {
  email: string;
  spreadsheetId: string;
}

type Table = Awaited<ReturnType<typeof getUserTable>>;

export const SAVINGS_CATEGORY = { name: 'Savings', emoji: '💰' } as const;

/** Pot names are unique per user, ignoring case and surrounding spaces. */
export const sameName = (a: unknown, b: string): boolean =>
  String(a ?? '')
    .trim()
    .toLowerCase() === b.trim().toLowerCase();

export async function savingsTables(user: SheetUser) {
  const [goals, entries] = await Promise.all([
    getUserTable(user.email, user.spreadsheetId, 'savings_goals'),
    getUserTable(user.email, user.spreadsheetId, 'savings_entries'),
  ]);
  return { goals, entries };
}

export async function findGoal(
  goals: Table,
  id: string
): Promise<LsdbRecord | null> {
  return (await goals.findOne({ where: { _id: id } })) as LsdbRecord | null;
}

export async function entriesOf(
  entries: Table,
  goalId: string
): Promise<LsdbRecord[]> {
  return (await entries.findMany({
    where: { goal_id: goalId },
  })) as LsdbRecord[];
}

/**
 * Writes the derived status back when it changed (balance crossed the
 * target, or the target moved). Returns the goal as it now stands.
 */
export async function syncStatus(
  goals: Table,
  goal: LsdbRecord,
  entries: LsdbRecord[]
): Promise<LsdbRecord> {
  const status = statusFor(goal, entries);
  if (status === goal.status) return goal;
  await goals.update({ where: { _id: goal._id }, data: { status } });
  return { ...goal, status };
}

/**
 * The category "Count as spending" files deposits under: the user's own
 * category named "Savings" (any case), created on first use.
 */
export async function ensureSavingsCategory(
  user: SheetUser
): Promise<{ _id: string; name: string }> {
  const categories = await getUserTable(
    user.email,
    user.spreadsheetId,
    'categories'
  );
  const all = (await categories.findMany({})) as LsdbRecord[];
  const existing = all.find(
    (c) =>
      String(c.name ?? '')
        .trim()
        .toLowerCase() === SAVINGS_CATEGORY.name.toLowerCase()
  );
  if (existing) return { _id: existing._id, name: String(existing.name) };

  const created = (await categories.create({
    name: SAVINGS_CATEGORY.name,
    emoji: SAVINGS_CATEGORY.emoji,
  })) as LsdbRecord;
  return { _id: created._id, name: SAVINGS_CATEGORY.name };
}

/**
 * The linked expense of an entry, only if it still is one: a transaction
 * this entry created (`source = savings`, `source_id = entry id`). Guards
 * against a hand-edited `transaction_id` cell pointing at an unrelated
 * transaction.
 */
export async function linkedTransaction(
  user: SheetUser,
  entry: LsdbRecord
): Promise<{ table: Table; row: LsdbRecord } | null> {
  const transactionId = entry.transaction_id;
  if (!transactionId) return null;
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const row = (await table.findOne({
    where: { _id: String(transactionId) },
  })) as LsdbRecord | null;
  if (!row || row.source !== 'savings' || row.source_id !== entry._id) {
    return null;
  }
  return { table, row };
}

/** Deletes an entry's linked expense, if any. Returns whether one was deleted. */
export async function deleteLinkedTransaction(
  user: SheetUser,
  entry: LsdbRecord
): Promise<boolean> {
  const linked = await linkedTransaction(user, entry);
  if (!linked) return false;
  await linked.table.delete({ where: { _id: linked.row._id } });
  return true;
}

/** ISO timestamp for a `YYYY-MM-DD` day: noon UTC, so it stays on that day in UTC−11…UTC+11. */
export function dayToTimestamp(day: string): string {
  return `${day}T12:00:00.000Z`;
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
  logger.error(`${message}:`, error);
  res.status(500).json({ success: false, message });
}

export function notFound(res: Response, what: 'Savings goal' | 'Entry'): void {
  res.status(404).json({ success: false, message: `${what} not found` });
}
