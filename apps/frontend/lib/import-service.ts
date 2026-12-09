/**
 * Import Service - `POST /api/v1/transactions/import`
 * (contract: docs/BACKEND_REBUILD_PLAN.md §7).
 *
 * Every failure is rethrown as an ImportServiceError carrying the HTTP
 * status, the per-row errors of a 400 (by index into the sent `rows`) and,
 * for a 500 after a partial write, how many rows were saved.
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';
import type { Transaction } from '../types/transactions';

/** One row of the request: nothing else is sent. */
export interface ImportRequestRow {
  date: string;
  name: string;
  amount: number;
  category_id: string;
  notes?: string;
}

export type ImportSkipReason =
  'already_imported' | 'deleted' | 'duplicate_in_request';

export interface ImportResult {
  imported: number;
  skipped_duplicates: { index: number; reason: ImportSkipReason }[];
  transactions: Transaction[];
}

export interface ImportRowError {
  /** Index into the sent `rows`; null for a body-level error. */
  index: number | null;
  field: string;
  message: string;
}

export class ImportServiceError extends Error {
  constructor(
    message: string,
    /** HTTP status, when the server answered. */
    readonly status?: number,
    /** Per-row errors of a 400. */
    readonly rowErrors: ImportRowError[] = [],
    /** 500 after a partial write: rows saved (a lower bound) and not written. */
    readonly partial?: { imported: number; not_written: number }
  ) {
    super(message);
    this.name = 'ImportServiceError';
  }
}

/** Up to 500 rows in 50-row Sheets appends: give it longer than 10 s. */
const IMPORT_TIMEOUT_MS = 120_000;

type AxiosLikeError = {
  message?: string;
  response?: {
    status?: number;
    data?: { message?: unknown; errors?: unknown; data?: unknown };
  };
};

function rowErrorsOf(errors: unknown): ImportRowError[] {
  if (!Array.isArray(errors)) return [];
  const out: ImportRowError[] = [];
  for (const e of errors) {
    const item = e as Record<string, unknown> | null;
    if (!item || typeof item.message !== 'string') continue;
    out.push({
      index:
        typeof item.index === 'number' && Number.isInteger(item.index)
          ? item.index
          : null,
      field: typeof item.field === 'string' ? item.field : '',
      message: item.message,
    });
  }
  return out;
}

function partialOf(
  status: number | undefined,
  data: unknown
): ImportServiceError['partial'] {
  if (status !== 500 || !data || typeof data !== 'object') return undefined;
  const d = data as Record<string, unknown>;
  const imported = Number(d.imported);
  const notWritten = Number(d.not_written);
  if (!Number.isFinite(imported) || !Number.isFinite(notWritten)) {
    return undefined;
  }
  return { imported, not_written: notWritten };
}

export async function importTransactions(
  rows: ImportRequestRow[]
): Promise<ImportResult> {
  let body: { success?: boolean; data?: ImportResult; message?: string };
  try {
    body = (
      await httpClient.post(
        API_ENDPOINTS.TRANSACTIONS.IMPORT,
        { rows },
        { timeout: IMPORT_TIMEOUT_MS }
      )
    ).data;
  } catch (error) {
    const err = error as AxiosLikeError;
    const status = err?.response?.status;
    const data = err?.response?.data;
    const message =
      typeof data?.message === 'string' && data.message
        ? data.message
        : status === 429
          ? 'Too many imports in a short time.'
          : err?.message || 'Failed to import transactions';
    throw new ImportServiceError(
      message,
      status,
      status === 400 ? rowErrorsOf(data?.errors) : [],
      partialOf(status, data?.data)
    );
  }
  if (!body?.success || !body.data) {
    throw new ImportServiceError(
      body?.message || 'Failed to import transactions'
    );
  }
  return {
    imported: Number(body.data.imported) || 0,
    skipped_duplicates: Array.isArray(body.data.skipped_duplicates)
      ? body.data.skipped_duplicates
      : [],
    transactions: Array.isArray(body.data.transactions)
      ? body.data.transactions
      : [],
  };
}
