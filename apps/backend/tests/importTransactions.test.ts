// lsdb's dependency tree is ESM-only (nanoid); only ValidationError is used.
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

let currentUser = { email: 'a@x.io', spreadsheetId: 'sheetA' };
let userCounter = 0;
jest.mock('../src/middleware/auth', () => ({
  authenticateToken: (req: any, _res: any, next: () => void) => {
    req.user = currentUser;
    next();
  },
}));
jest.mock('../src/middleware/warmCache', () => ({
  warmCache: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
const scheduleGoalAlerts = jest.fn(async () => undefined);
jest.mock('../src/services/goals/checkGoalAlerts', () => ({
  scheduleGoalAlerts: (...a: unknown[]) => scheduleGoalAlerts(...(a as [])),
}));

/** Per-sheet tables: sheets[spreadsheetId][tableName] = rows. */
const sheets: Record<string, Record<string, any[]>> = {};
let nextId = 1;
/** createMany call number (1-based) that should throw, if any. */
let failOnCall: number | null = null;
let createManyCalls = 0;
const createManySizes: number[] = [];
/** Slows every read so concurrent requests overlap. */
let readDelayMs = 0;

const makeTable = (sheet: string, name: string) => ({
  findMany: jest.fn(async (opts?: { includeDeleted?: boolean }) => {
    // Snapshot first, like a real read, then return it late.
    // Like lsdb: only softDelete tables (transactions) hide deleted rows.
    const result = ((sheets[sheet] ??= {})[name] ?? []).filter(
      (r) => name !== 'transactions' || opts?.includeDeleted || !r._deleted_at
    );
    if (readDelayMs) await new Promise((r) => setTimeout(r, readDelayMs));
    return result;
  }),
  createMany: jest.fn(async (records: any[], opts?: any) => {
    createManyCalls += 1;
    createManySizes.push(records.length);
    expect(opts).toEqual({ skipFKValidation: true });
    if (failOnCall === createManyCalls) throw new Error('quota exceeded');
    const rows = records.map((data) => ({
      _id: `t${nextId++}`,
      _created_at: '2026-12-08T00:00:00.000Z',
      _updated_at: '2026-12-08T00:00:00.000Z',
      ...data,
    }));
    ((sheets[sheet] ??= {})[name] ??= []).push(...rows);
    return rows;
  }),
});

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async (_e: string, sheet: string, name: string) =>
    makeTable(sheet, name)
  ),
}));

import express from 'express';
import request from 'supertest';
import transactionsRoutes from '../src/routes/transactions';
import {
  importTransactions,
  importSourceId,
  normaliseImportName,
} from '../src/controllers/transactions/importTransactions';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use('/api/v1/transactions', transactionsRoutes);

const post = (body: unknown) =>
  request(app)
    .post('/api/v1/transactions/import')
    .send(body as object);

const row = (over: Record<string, unknown> = {}) => ({
  date: '2026-11-03',
  name: 'Coffee Shop',
  amount: 3.5,
  category_id: 'c1',
  ...over,
});
const txs = () => sheets.sheetA?.transactions ?? [];

beforeEach(() => {
  for (const k of Object.keys(sheets)) delete sheets[k];
  sheets.sheetA = {
    categories: [
      { _id: 'c1', name: 'Food' },
      { _id: 'c2', name: 'Transport' },
    ],
  };
  sheets.sheetB = { categories: [{ _id: 'cB', name: 'Theirs' }] };
  // A fresh email per test keeps the per-user import limiter out of the way.
  userCounter += 1;
  currentUser = { email: `a${userCounter}@x.io`, spreadsheetId: 'sheetA' };
  nextId = 1;
  failOnCall = null;
  createManyCalls = 0;
  createManySizes.length = 0;
  readDelayMs = 0;
  scheduleGoalAlerts.mockClear();
});

describe('dedupe key', () => {
  it('normalises case, edges and inner whitespace', () => {
    expect(normaliseImportName('  COFFEE \t  Shop\n')).toBe('coffee shop');
    expect(
      importSourceId({ date: '2026-11-03', amount: 3.5, name: 'Coffee  shop' })
    ).toBe(
      importSourceId({ date: '2026-11-03', amount: 3.5, name: ' coffee shop ' })
    );
  });

  it('is sha256 of date|cents|name', () => {
    const { createHash } = jest.requireActual('crypto');
    expect(
      importSourceId({ date: '2026-11-03', amount: 3.5, name: 'Coffee Shop' })
    ).toBe(
      createHash('sha256').update('2026-11-03|350|coffee shop').digest('hex')
    );
  });

  it('differs by date, amount and name', () => {
    const base = { date: '2026-11-03', amount: 3.5, name: 'x' };
    const ids = new Set([
      importSourceId(base),
      importSourceId({ ...base, date: '2026-11-04' }),
      importSourceId({ ...base, amount: 3.51 }),
      importSourceId({ ...base, name: 'y' }),
    ]);
    expect(ids.size).toBe(4);
  });
});

describe('POST /api/v1/transactions/import', () => {
  it('imports rows with source=import, server category name and noon-UTC date', async () => {
    const res = await post({
      rows: [
        row({ category_name: 'Spoofed', notes: 'card 1234' }),
        row({ name: 'Bus', amount: 2, category_id: 'c2', date: '2026-11-04' }),
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.imported).toBe(2);
    expect(res.body.data.skipped_duplicates).toEqual([]);
    expect(txs()).toHaveLength(2);
    expect(txs()[0]).toMatchObject({
      name: 'Coffee Shop',
      amount: 3.5,
      category_id: 'c1',
      category_name: 'Food',
      date: '2026-11-03T12:00:00.000Z',
      notes: 'card 1234',
      source: 'import',
      source_id: importSourceId(row()),
    });
    expect(txs()[1].category_name).toBe('Transport');
    expect(res.body.data.transactions.map((t: any) => t.id)).toEqual([
      't1',
      't2',
    ]);
    expect(res.body.data.transactions[0]).toMatchObject({
      category_name: 'Food',
      user_id: currentUser.email,
    });
    expect(scheduleGoalAlerts).toHaveBeenCalledTimes(1);
  });

  it('skips rows already imported, and ones the user deleted since', async () => {
    sheets.sheetA.transactions = [
      { _id: 'old1', source: 'import', source_id: importSourceId(row()) },
      {
        _id: 'old2',
        source: 'import',
        source_id: importSourceId(row({ name: 'Gone' })),
        _deleted_at: '2026-12-01',
      },
      // Same key but a different source is not an import duplicate.
      {
        _id: 'old3',
        source: 'manual',
        source_id: importSourceId(row({ name: 'Manual' })),
      },
    ];
    const res = await post({
      rows: [
        row(),
        row({ name: 'Gone' }),
        row({ name: 'Manual' }),
        row({ name: 'New' }),
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.imported).toBe(2);
    expect(res.body.data.skipped_duplicates).toEqual([
      { index: 0, reason: 'already_imported' },
      { index: 1, reason: 'deleted' },
    ]);
    expect(txs().map((t) => t.name)).toEqual([
      undefined,
      undefined,
      undefined,
      'Manual',
      'New',
    ]);
  });

  it('skips repeats inside one request (by normalised name and cents)', async () => {
    const res = await post({
      rows: [
        row(),
        row({ name: '  coffee   SHOP ' }),
        row({ amount: 3.501 }),
        row({ amount: 3.51 }),
      ],
    });
    expect(res.body.data.imported).toBe(2);
    expect(res.body.data.skipped_duplicates).toEqual([
      { index: 1, reason: 'duplicate_in_request' },
      { index: 2, reason: 'duplicate_in_request' },
    ]);
  });

  it('is idempotent: a second identical import writes nothing', async () => {
    const body = { rows: [row(), row({ name: 'Bus' })] };
    await post(body);
    const again = await post(body);
    expect(again.status).toBe(200);
    expect(again.body.data.imported).toBe(0);
    expect(again.body.data.skipped_duplicates).toHaveLength(2);
    expect(txs()).toHaveLength(2);
    expect(createManyCalls).toBe(1);
  });

  it('refuses a concurrent import of the same sheet with 409', async () => {
    // Called directly: supertest's two requests don't reliably overlap.
    readDelayMs = 30;
    const body = { rows: [row(), row({ name: 'Bus' })] };
    const call = async () => {
      const res: any = { headersSent: false };
      res.status = jest.fn(() => res);
      res.json = jest.fn(() => res);
      await importTransactions({ user: currentUser, body } as any, res);
      return res.json.mock.calls[0][0];
    };
    const [a, b] = await Promise.all([call(), call()]);
    expect(a.data.imported).toBe(2);
    expect(b).toEqual({
      success: false,
      message: 'An import is already in progress',
    });
    expect(txs()).toHaveLength(2);
    // Released afterwards: the next import runs (and dedupes).
    readDelayMs = 0;
    expect((await call()).data.skipped_duplicates).toHaveLength(2);
  });

  it('writes in chunks of 50 via createMany', async () => {
    const rows = Array.from({ length: 120 }, (_, i) =>
      row({ name: `Row ${i}` })
    );
    const res = await post({ rows });
    expect(res.status).toBe(200);
    expect(res.body.data.imported).toBe(120);
    expect(createManySizes).toEqual([50, 50, 20]);
  });

  it('accepts exactly 500 rows and refuses 501 without writing', async () => {
    const make = (n: number) =>
      Array.from({ length: n }, (_, i) => row({ name: `Row ${i}` }));
    const ok = await post({ rows: make(500) });
    expect(ok.status).toBe(200);
    expect(ok.body.data.imported).toBe(500);
    expect(createManySizes).toHaveLength(10);

    delete sheets.sheetA.transactions;
    const tooMany = await post({ rows: make(501) });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.errors).toEqual([
      { index: null, field: 'rows', message: 'At most 500 rows per import' },
    ]);
    expect(txs()).toHaveLength(0);
  });

  it('refuses an empty or missing rows array', async () => {
    expect((await post({ rows: [] })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post({ rows: 'x' })).status).toBe(400);
  });

  it('rejects the whole request with per-row errors when any row is invalid', async () => {
    const res = await post({
      rows: [
        row(),
        row({ amount: -5 }),
        row({ date: '2026-02-30' }),
        row({ name: '   ' }),
        row({ date: '03/11/2026' }),
        row({ amount: 0.001 }),
        row({ amount: '12' }),
        row({ name: 'x'.repeat(201) }),
        row({ amount: 2e9 }),
      ],
    });
    expect(res.status).toBe(400);
    const indexes = [...new Set(res.body.errors.map((e: any) => e.index))].sort(
      (a: any, b: any) => a - b
    );
    expect(indexes).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(res.body.errors).toContainEqual(
      expect.objectContaining({ index: 1, field: 'amount' })
    );
    expect(txs()).toHaveLength(0);
    expect(createManyCalls).toBe(0);
  });

  it("rejects another user's or unknown category ids and writes nothing", async () => {
    const res = await post({
      rows: [row(), row({ category_id: 'cB' }), row({ category_id: 'nope' })],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e: any) => e.index)).toEqual([1, 2]);
    expect(res.body.errors[0]).toMatchObject({ field: 'category_id' });
    expect(txs()).toHaveLength(0);
    expect(sheets.sheetB.transactions).toBeUndefined();
  });

  it('writes only to the authenticated user’s sheet', async () => {
    currentUser = { email: 'b-sheet@x.io', spreadsheetId: 'sheetB' };
    const res = await post({ rows: [row({ category_id: 'cB' })] });
    expect(res.status).toBe(200);
    expect(sheets.sheetB.transactions).toHaveLength(1);
    expect(txs()).toHaveLength(0);
  });

  // lsdb appends with valueInputOption RAW, so this stays text in the sheet.
  it('passes formula-like text through unchanged', async () => {
    const res = await post({ rows: [row({ name: '=HYPERLINK("x")' })] });
    expect(res.status).toBe(200);
    expect(txs()[0].name).toBe('=HYPERLINK("x")');
  });

  it('reports how many rows were written when a chunk fails, and a retry finishes the rest', async () => {
    const rows = Array.from({ length: 120 }, (_, i) =>
      row({ name: `Row ${i}` })
    );
    failOnCall = 2;
    const res = await post({ rows });
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      success: false,
      data: { imported: 50, not_written: 70 },
    });
    expect(txs()).toHaveLength(50);
    expect(res.body.message).toContain('at least 50');
    expect(scheduleGoalAlerts).toHaveBeenCalledTimes(1);

    failOnCall = null;
    const retry = await post({ rows });
    expect(retry.status).toBe(200);
    expect(retry.body.data.imported).toBe(70);
    expect(retry.body.data.skipped_duplicates).toHaveLength(50);
    expect(txs()).toHaveLength(120);
    expect(new Set(txs().map((t) => t.source_id)).size).toBe(120);
  });

  it('returns 500 without writing when the sheet read fails', async () => {
    const { getUserTable } = jest.requireMock(
      '../src/services/sheetDb/userContext'
    );
    getUserTable.mockRejectedValueOnce(new Error('sheet down'));
    const res = await post({ rows: [row()] });
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Failed to import transactions');
    expect(txs()).toHaveLength(0);
    // The lock is released: the next import works.
    expect((await post({ rows: [row()] })).status).toBe(200);
  });

  it('does not schedule goal alerts when nothing was written', async () => {
    sheets.sheetA.transactions = [
      { _id: 'old1', source: 'import', source_id: importSourceId(row()) },
    ];
    await post({ rows: [row()] });
    expect(scheduleGoalAlerts).not.toHaveBeenCalled();
    expect(createManyCalls).toBe(0);
  });
  it('rounds amounts to cents before storing and returning them', async () => {
    const res = await post({ rows: [row({ amount: 3.456 })] });
    expect(txs()[0].amount).toBe(3.46);
    expect(res.body.data.transactions[0].amount).toBe(3.46);
    expect(txs()[0].source_id).toBe(importSourceId(row({ amount: 3.46 })));
  });

  it('refuses dates before 1970 or more than a year ahead', async () => {
    const res = await post({
      rows: [row({ date: '1969-12-31' }), row({ date: '2999-01-01' })],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e: any) => e.index)).toEqual([0, 1]);
  });

  it('checks goal alerts once, with the latest imported date', async () => {
    await post({
      rows: [
        row({ date: '2026-01-05' }),
        row({ date: '2026-03-09' }),
        row({ date: '2026-01-02' }),
      ],
    });
    expect(scheduleGoalAlerts).toHaveBeenCalledTimes(1);
    expect(scheduleGoalAlerts).toHaveBeenCalledWith(
      { email: currentUser.email, spreadsheetId: 'sheetA' },
      '2026-03-09T12:00:00.000Z'
    );
  });

  it('checks goal alerts with now when a row is dated after now', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const before = Date.now();
    await post({
      rows: [row({ date: '2026-01-05' }), row({ date: tomorrow })],
    });
    const [, date] = (scheduleGoalAlerts.mock.calls[0] as unknown[]) ?? [];
    const at = Date.parse(String(date));
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(Date.now());
  });

  it('reports one error per bad date', async () => {
    const res = await post({ rows: [row({ date: 'abc' })] });
    expect(res.body.errors).toHaveLength(1);
  });

  it('limits each user to 10 imports a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await post({ rows: [row({ name: `n${i}` })] })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('does not count failed requests against the import limit', async () => {
    for (let i = 0; i < 12; i += 1) {
      expect((await post({ rows: [] })).status).toBe(400);
    }
    expect((await post({ rows: [row()] })).status).toBe(200);
  });
});
