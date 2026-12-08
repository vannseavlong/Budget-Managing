import { getUserTable } from '../sheetDb/userContext';
import { scheduleGoalAlerts } from '../goals/checkGoalAlerts';

export type TransactionSource =
  'manual' | 'telegram' | 'recurring' | 'import' | 'savings' | 'debt';

export interface NewTransaction {
  name: string;
  amount: number;
  category_id: string;
  category_name: string;
  /** ISO-8601 timestamp. */
  date: string;
  time?: string;
  notes?: string;
  receipt_url?: string;
  source?: TransactionSource;
  source_id?: string;
}

/**
 * The one write path for new transactions, shared by the web endpoint and
 * the Telegram bot (and later recurring/import/savings/debt), so every
 * entry point stores the same shape and later hooks (goal alerts) run in
 * one place.
 *
 * `category_id` is `.ref('categories._id')` on the schema, so lsdb rejects
 * an unknown category with a ValidationError on field `category_id`.
 */
export async function createTransactionRecord(
  user: { email: string; spreadsheetId: string },
  input: NewTransaction
): Promise<Record<string, unknown> & { _id: string }> {
  const transactionsTable = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );

  const created = await transactionsTable.create({
    name: input.name,
    amount: input.amount,
    category_id: input.category_id,
    category_name: input.category_name,
    date: input.date,
    time: input.time || '',
    notes: input.notes || '',
    receipt_url: input.receipt_url || '',
    source: input.source ?? 'manual',
    source_id: input.source_id || '',
  });

  // Background, after this turn: never delays or fails the create.
  void scheduleGoalAlerts(user, input.date);

  return created as Record<string, unknown> & { _id: string };
}
