import { Response } from 'express';
import { SheetUser } from '../../services/linkedExpense';
import { getUserTable } from '../../services/sheetDb/userContext';
import { RunGuard } from '../../utils/runGuard';
import { LsdbRecord } from './types';

export { sendError } from '../../utils/sendError';
export type { SheetUser };

type Table = Awaited<ReturnType<typeof getUserTable>>;

/**
 * Sheets with a run going in this process. Besides refusing a second run,
 * PUT/DELETE of a rule wait it out (409): the run's final write of
 * `last_generated_date` would otherwise undo a resume made meanwhile.
 */
export const runsInProgress = new RunGuard();

export const RUN_IN_PROGRESS_MESSAGE =
  'Recurring transactions are being generated; try again in a moment.';

export const INVALID_CATEGORY_MESSAGE =
  'Invalid category ID or category does not belong to user';

export const rulesTable = (user: SheetUser) =>
  getUserTable(user.email, user.spreadsheetId, 'recurring_transactions');

export async function findRule(
  rules: Table,
  id: string
): Promise<LsdbRecord | null> {
  return (await rules.findOne({ where: { _id: id } })) as LsdbRecord | null;
}

/** The user's own category (categories are hard-deleted, so every row is live). */
export async function findCategory(
  user: SheetUser,
  id: string
): Promise<{ _id: string; name: string } | null> {
  const categories = await getUserTable(
    user.email,
    user.spreadsheetId,
    'categories'
  );
  const row = (await categories.findOne({
    where: { _id: id },
  })) as LsdbRecord | null;
  return row ? { _id: row._id, name: String(row.name ?? '') } : null;
}

export function conflict(res: Response, message: string): void {
  res.status(409).json({ success: false, message });
}

export function notFound(res: Response): void {
  res.status(404).json({ success: false, message: 'Recurring rule not found' });
}

export function invalidCategory(res: Response): void {
  res.status(400).json({ success: false, message: INVALID_CATEGORY_MESSAGE });
}
