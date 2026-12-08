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

type CreatedRecord = Record<string, unknown> & { _id: string };

/** The stored shape of a new row; the same for single and batch writes. */
function toRow(input: NewTransaction): Record<string, unknown> {
  return {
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
  };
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
): Promise<CreatedRecord> {
  const transactionsTable = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );

  const created = await transactionsTable.create(toRow(input));

  // Background, after this turn: never delays or fails the create.
  void scheduleGoalAlerts(user, input.date);

  return created as CreatedRecord;
}

/** Thrown by createTransactionRecords when a chunk fails to write. */
export class BatchWriteError extends Error {
  constructor(
    /** Rows already written by earlier chunks, in input order. */
    readonly written: CreatedRecord[],
    readonly reason: unknown
  ) {
    super(
      `Batch write failed after ${written.length} row(s): ${
        reason instanceof Error ? reason.message : String(reason)
      }`
    );
    this.name = 'BatchWriteError';
  }
}

export const BATCH_CHUNK_SIZE = 50;

/**
 * Batch variant of createTransactionRecord: writes with lsdb `createMany`
 * (one Sheets append call per chunk) in chunks of `BATCH_CHUNK_SIZE`.
 *
 * The caller must already have checked that every `category_id` belongs to
 * the user (FK validation is skipped here: lsdb would otherwise read the
 * categories tab once per row). Chunks are written in order; if one fails,
 * a `BatchWriteError` carries the rows earlier chunks wrote. Goal alerts are
 * scheduled once for the whole batch, not per row.
 */
export async function createTransactionRecords(
  user: { email: string; spreadsheetId: string },
  inputs: NewTransaction[]
): Promise<CreatedRecord[]> {
  if (inputs.length === 0) return [];
  const transactionsTable = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );

  const written: CreatedRecord[] = [];
  try {
    for (let i = 0; i < inputs.length; i += BATCH_CHUNK_SIZE) {
      const chunk = inputs.slice(i, i + BATCH_CHUNK_SIZE).map(toRow);
      const created = await transactionsTable.createMany(chunk, {
        skipFKValidation: true,
      });
      written.push(...(created as CreatedRecord[]));
    }
  } catch (error) {
    throw new BatchWriteError(written, error);
  } finally {
    // One goal-alert check for the batch. Alerts only count spending in the
    // current period, so the latest written date up to a day ahead (today's
    // noon-UTC rows) decides: if it is outside a goal's period, every
    // earlier row is too. Rows dated further ahead are rare and ignored.
    const horizon = Date.now() + 24 * 60 * 60 * 1000;
    let latest: string | undefined;
    for (const row of written) {
      const date = String(row.date ?? '');
      const at = Date.parse(date);
      if (Number.isNaN(at) || at > horizon) continue;
      if (latest === undefined || at > Date.parse(latest)) latest = date;
    }
    if (latest !== undefined) void scheduleGoalAlerts(user, latest);
  }

  return written;
}
