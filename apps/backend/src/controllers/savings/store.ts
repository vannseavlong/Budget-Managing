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
export const MAX_GOALS_PER_USER = 100;
export const MAX_ENTRIES_PER_GOAL = 2000;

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
  try {
    await goals.update({ where: { _id: goal._id }, data: { status } });
  } catch (error) {
    // Best effort: the entry write before this already happened, so a 5xx
    // here would invite a retry that duplicates it. Responses (and every
    // later read) re-derive the status anyway; the next write heals it.
    logger.warn(
      `Could not write back status of savings goal ${goal._id}`,
      safeError(error)
    );
  }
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

/**
 * Every expense a given entry created (`source = savings`, `source_id` =
 * entry id), found by its back-link rather than the entry's
 * `transaction_id`, so it also catches one appended by a create whose
 * response never arrived. Returns how many were deleted.
 */
export async function deleteExpensesOfEntry(
  user: SheetUser,
  entryId: string
): Promise<number> {
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const rows = (await table.findMany({
    where: { source: 'savings', source_id: entryId },
  })) as LsdbRecord[];
  for (const row of rows) await table.delete({ where: { _id: row._id } });
  return rows.length;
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
  logger.error(message, safeError(error));
  res.status(500).json({ success: false, message });
}

export function notFound(res: Response, what: 'Savings goal' | 'Entry'): void {
  res.status(404).json({ success: false, message: `${what} not found` });
}
