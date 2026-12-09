import { Response } from 'express';
import { SheetUser } from '../../services/linkedExpense';
import { getUserTable } from '../../services/sheetDb/userContext';
import { RunGuard } from '../../utils/runGuard';
import { LsdbRecord } from './types';

export { sendError } from '../../utils/sendError';
export type { SheetUser };

type Table = Awaited<ReturnType<typeof getUserTable>>;

/**
 * Sheets whose recurring rules are being run or edited in this process.
 * Runs, PUTs and DELETEs of the same sheet exclude one another (409), so a
 * run's final write of `last_generated_date` can never undo a resume (or
 * touch a rule deleted) while it ran. Rule edits are a few Sheets calls, so
 * the window is short; the client retries.
 */
export const rulesBusy = new RunGuard();

export const RULES_BUSY_MESSAGE =
  'Recurring rules are busy (a run or an edit is in progress); try again in a moment.';

/**
 * Runs `work` holding the sheet's rules lock; 409 when it is taken.
 * Released on every path.
 */
export async function withRulesLock(
  res: Response,
  spreadsheetId: string,
  work: () => Promise<void>
): Promise<void> {
  if (!rulesBusy.tryStart(spreadsheetId)) {
    return conflict(res, RULES_BUSY_MESSAGE);
  }
  try {
    await work();
  } finally {
    rulesBusy.finish(spreadsheetId);
  }
}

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
