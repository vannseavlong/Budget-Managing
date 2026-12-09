import {
  ImportServiceError,
  importTransactions,
} from '../../lib/import-service';
import httpClient from '../../lib/http-client';
import { API_ENDPOINTS } from '../../lib/api-config';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const rows = [
  { date: '2026-12-01', name: 'Coffee', amount: 4.5, category_id: 'c1' },
];

function httpError(status: number, data: unknown) {
  return Object.assign(new Error(`Request failed with status ${status}`), {
    response: { status, data },
  });
}

async function caught(promise: Promise<unknown>): Promise<ImportServiceError> {
  try {
    await promise;
  } catch (error) {
    return error as ImportServiceError;
  }
  throw new Error('expected a rejection');
}

beforeEach(() => jest.clearAllMocks());

describe('importTransactions', () => {
  it('posts only { rows } to the import endpoint and returns the result', async () => {
    http.post.mockResolvedValue({
      data: {
        success: true,
        data: {
          imported: 1,
          skipped_duplicates: [{ index: 1, reason: 'already_imported' }],
          transactions: [],
        },
      },
    });
    const result = await importTransactions(rows);
    expect(http.post).toHaveBeenCalledWith(
      API_ENDPOINTS.TRANSACTIONS.IMPORT,
      { rows },
      expect.objectContaining({ timeout: expect.any(Number) })
    );
    expect(API_ENDPOINTS.TRANSACTIONS.IMPORT).toMatch(
      /\/api\/v1\/transactions\/import$/
    );
    expect(result.imported).toBe(1);
    expect(result.skipped_duplicates).toHaveLength(1);
  });

  it('carries the per-row errors of a 400', async () => {
    http.post.mockRejectedValue(
      httpError(400, {
        success: false,
        message: 'Validation error',
        errors: [
          { index: 0, field: 'date', message: 'Date must be YYYY-MM-DD' },
          { index: null, field: 'rows', message: 'At most 500 rows' },
          'junk',
        ],
      })
    );
    const err = await caught(importTransactions(rows));
    expect(err).toBeInstanceOf(ImportServiceError);
    expect(err.status).toBe(400);
    expect(err.rowErrors).toEqual([
      { index: 0, field: 'date', message: 'Date must be YYYY-MM-DD' },
      { index: null, field: 'rows', message: 'At most 500 rows' },
    ]);
  });

  it('carries the counts of a partial 500', async () => {
    http.post.mockRejectedValue(
      httpError(500, {
        success: false,
        message: 'Import failed part-way; at least 50 row(s) saved.',
        data: { imported: 50, not_written: 25 },
      })
    );
    const err = await caught(importTransactions(rows));
    expect(err.status).toBe(500);
    expect(err.partial).toEqual({ imported: 50, not_written: 25 });
    expect(err.message).toMatch(/part-way/);
  });

  it('has no partial counts for a plain 500, and keeps 409/429 messages', async () => {
    http.post.mockRejectedValueOnce(
      httpError(500, { message: 'Failed to import transactions' })
    );
    expect((await caught(importTransactions(rows))).partial).toBeUndefined();

    http.post.mockRejectedValueOnce(
      httpError(409, { message: 'An import is already in progress' })
    );
    const busy = await caught(importTransactions(rows));
    expect(busy.status).toBe(409);
    expect(busy.message).toBe('An import is already in progress');

    http.post.mockRejectedValueOnce(httpError(429, 'Too many requests'));
    const limited = await caught(importTransactions(rows));
    expect(limited.status).toBe(429);
    expect(limited.message).toMatch(/Too many imports/);
  });
});
