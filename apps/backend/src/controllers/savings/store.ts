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
export const MAX_GOALS_PER_USER = 100;
export const MAX_ENTRIES_PER_GOAL = 2000;

export const SAVINGS_CATEGORY = { name: 'Savings', emoji: '💰' } as const;

export { sameName } from '../../services/linkedExpense';
export { sendError } from '../../utils/sendError';
export type { SheetUser };

/**
 * The category "Count as spending" files under: the user's own category
 * named SAVINGS_CATEGORY.name (any case), created on first use.
 */
export const ensureSavingsCategory = (user: SheetUser) =>
  ensureCategory(user, SAVINGS_CATEGORY);

/** The linked expense of a row, only while the back-link holds. */
export const linkedTransaction = (user: SheetUser, row: LsdbRecord) =>
  linkedOf(user, 'savings', row);

/** Deletes every expense `entryId` created (by back-link); returns the count. */
export const deleteExpensesOfEntry = (user: SheetUser, entryId: string) =>
  deleteLinkedExpenses(user, 'savings', entryId);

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

export { dayToTimestamp } from '../../utils/money';

export function notFound(res: Response, what: 'Savings goal' | 'Entry'): void {
  res.status(404).json({ success: false, message: `${what} not found` });
}
