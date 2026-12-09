import { createHash } from 'crypto';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import {
  BatchWriteError,
  createTransactionRecords,
  NewTransaction,
} from '../../services/transactions/createTransactionRecord';
import { logger } from '../../utils/logger';
import { RunGuard } from '../../utils/runGuard';
import {
  IMPORT_MAX_ROWS,
  ImportTransactionRow,
  importTransactionsSchema,
} from './types';
import { toTransactionResponse, TransactionRecord } from './mapper';

export interface ImportRowError {
  /** Index into the request's `rows`, or null for a body-level error. */
  index: number | null;
  field: string;
  message: string;
}

export type SkipReason =
  'already_imported' | 'deleted' | 'duplicate_in_request';

/** Lowercased, trimmed, inner whitespace collapsed (NFC first). */
export function normaliseImportName(name: string): string {
  return name.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Dedupe key of an imported row: sha256 of `date|amount-in-cents|name`.
 * Computed server-side only, so a client can't pick or collide keys.
 */
export function importSourceId(row: {
  date: string;
  amount: number;
  name: string;
}): string {
  const cents = Math.round(row.amount * 100);
  return createHash('sha256')
    .update(`${row.date}|${cents}|${normaliseImportName(row.name)}`)
    .digest('hex');
}

/**
 * Sheets with an import running in this process. A second import for the
 * same sheet while one runs gets 409 (same convention as copyBudget), so a
 * double submit can't read the sheet before the first one wrote and insert
 * every row twice, and requests can't pile up behind one another. This is
 * per process: it assumes the backend runs as a single instance.
 */
const importsInProgress = new RunGuard();

function zodRowErrors(error: z.ZodError): ImportRowError[] {
  return error.issues.map((issue) => {
    const [first, index, ...rest] = issue.path;
    if (first === 'rows' && typeof index === 'number') {
      return {
        index,
        field: rest.map(String).join('.'),
        message: issue.message,
      };
    }
    return {
      index: null,
      field: issue.path.map(String).join('.'),
      message: issue.message,
    };
  });
}

function validationFailed(res: Response, errors: ImportRowError[]): void {
  res.status(400).json({
    success: false,
    message: 'Validation error',
    errors,
  });
}

/**
 * POST /api/v1/transactions/import
 *
 * Bulk-inserts parsed bank-statement expenses (`source = import`). Any
 * invalid row, or a `category_id` the user doesn't own, rejects the whole
 * request with per-row errors and writes nothing. Rows already imported
 * (same server-computed `source_id`, including ones the user deleted since)
 * or repeated inside the request are skipped and reported by index.
 */
export async function importTransactions(
  req: Request,
  res: Response
): Promise<void> {
  const { spreadsheetId, email } = (req as AuthenticatedRequest).user!;

  // Refuse oversized arrays before Zod walks every element.
  const rawRows = (req.body as { rows?: unknown } | undefined)?.rows;
  if (Array.isArray(rawRows) && rawRows.length > IMPORT_MAX_ROWS) {
    validationFailed(res, [
      {
        index: null,
        field: 'rows',
        message: `At most ${IMPORT_MAX_ROWS} rows per import`,
      },
    ]);
    return;
  }

  const parsed = importTransactionsSchema.safeParse(req.body);
  if (!parsed.success) {
    validationFailed(res, zodRowErrors(parsed.error));
    return;
  }
  const rows: ImportTransactionRow[] = parsed.data.rows;

  if (!importsInProgress.tryStart(spreadsheetId)) {
    res.status(409).json({
      success: false,
      message: 'An import is already in progress',
    });
    return;
  }

  try {
    const [categoriesTable, transactionsTable] = await Promise.all([
      getUserTable(email, spreadsheetId, 'categories'),
      getUserTable(email, spreadsheetId, 'transactions'),
    ]);
    const [categories, existing] = await Promise.all([
      categoriesTable.findMany({}),
      transactionsTable.findMany({ includeDeleted: true }),
    ]);

    // The user's own categories (hard-deleted, so every row is live); the
    // stored name comes from here, not the client.
    const categoryNames = new Map<string, string>();
    for (const category of categories) {
      categoryNames.set(String(category._id), String(category.name ?? ''));
    }
    const categoryErrors: ImportRowError[] = [];
    rows.forEach((row, index) => {
      if (!categoryNames.has(row.category_id)) {
        categoryErrors.push({
          index,
          field: 'category_id',
          message: 'Invalid category ID or category does not belong to user',
        });
      }
    });
    if (categoryErrors.length > 0) {
      validationFailed(res, categoryErrors);
      return;
    }

    // source_id -> whether every row with it is deleted.
    const imported = new Map<string, boolean>();
    for (const tx of existing) {
      if (tx.source !== 'import' || !tx.source_id) continue;
      const key = String(tx.source_id);
      const deleted = Boolean(tx._deleted_at);
      imported.set(key, (imported.get(key) ?? true) && deleted);
    }

    const skipped: { index: number; reason: SkipReason }[] = [];
    const seen = new Set<string>();
    const toWrite: NewTransaction[] = [];
    rows.forEach((row, index) => {
      const sourceId = importSourceId(row);
      if (imported.has(sourceId)) {
        skipped.push({
          index,
          reason: imported.get(sourceId) ? 'deleted' : 'already_imported',
        });
        return;
      }
      if (seen.has(sourceId)) {
        skipped.push({ index, reason: 'duplicate_in_request' });
        return;
      }
      seen.add(sourceId);
      toWrite.push({
        name: row.name,
        amount: row.amount,
        category_id: row.category_id,
        category_name: categoryNames.get(row.category_id)!,
        // Noon UTC keeps the calendar day in every timezone.
        date: `${row.date}T12:00:00.000Z`,
        notes: row.notes,
        source: 'import',
        source_id: sourceId,
      });
    });

    try {
      const created = await createTransactionRecords(
        { email, spreadsheetId },
        toWrite
      );
      res.status(200).json({
        success: true,
        data: {
          imported: created.length,
          skipped_duplicates: skipped,
          transactions: created.map((record) =>
            toTransactionResponse(record as TransactionRecord, email)
          ),
        },
        message: `Imported ${created.length}, skipped ${skipped.length} duplicate(s)`,
      });
    } catch (error) {
      if (!(error instanceof BatchWriteError)) throw error;
      logger.error('Transaction import failed part-way:', error.reason);
      res.status(500).json({
        success: false,
        // `imported` is a lower bound: a chunk whose append landed but
        // then errored (e.g. a timeout) isn't counted. Retry is safe.
        message: `Import failed part-way; at least ${error.written.length} row(s) saved. Retry: rows already saved are skipped.`,
        data: {
          imported: error.written.length,
          not_written: toWrite.length - error.written.length,
        },
      });
    }
  } catch (error) {
    logger.error('Error importing transactions:', error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: 'Failed to import transactions',
      });
    }
  } finally {
    importsInProgress.finish(spreadsheetId);
  }
}
