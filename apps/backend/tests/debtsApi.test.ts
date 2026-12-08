// G4 "run it": real router + real controllers over HTTP (supertest), with
// auth stubbed and the user's sheet replaced by in-memory tables.
// lsdb's dependency tree is ESM-only (nanoid); nothing here needs it.
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

/** In-memory tables keyed by `<spreadsheetId>/<table>`, soft-deleting like lsdb. */
type Row = Record<string, any>;
const store: Record<string, Row[]> = {};
let nextId = 1;
const matches = (row: Row, where: Row = {}) =>
  !row._deleted_at && Object.entries(where).every(([k, v]) => row[k] === v);
const failOn: { table?: string; op?: string; after?: boolean } = {};

function makeTable(key: string) {
  const rows = () => (store[key] ??= []);
  const maybeFail = (op: string) => {
    if (failOn.table && key.endsWith(`/${failOn.table}`) && failOn.op === op)
      throw new Error(`boom: ${op} ${key}`);
  };
  return {
    findMany: jest.fn(async (opts?: { where?: Row }) =>
      rows()
        .filter((r) => matches(r, opts?.where))
        .map((r) => ({ ...r }))
    ),
    findOne: jest.fn(async ({ where }: { where: Row }) => {
      const row = rows().find((r) => matches(r, where));
      return row ? { ...row } : null;
    }),
    create: jest.fn(async (data: Row) => {
      if (!failOn.after) maybeFail('create');
      const row = {
        _id: `id${nextId++}`,
        _created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, nextId)).toISOString(),
        ...data,
      };
      rows().push(row);
      // Appended, then the response is lost (timeout after the write).
      if (failOn.after) maybeFail('create');
      return { ...row };
    }),
    update: jest.fn(async ({ where, data }: { where: Row; data: Row }) => {
      maybeFail('update');
      // Like lsdb: every matching row, soft-deleted ones included.
      const hit = rows().filter((r) =>
        Object.entries(where).every(([k, v]) => r[k] === v)
      );
      for (const row of hit) Object.assign(row, data);
      return hit.length;
    }),
    delete: jest.fn(async ({ where }: { where: Row }) => {
      maybeFail('delete');
      const hit = rows().filter((r) =>
        Object.entries(where).every(([k, v]) => r[k] === v)
      );
      for (const row of hit) row._deleted_at = 'now';
      return hit.length;
    }),
  };
}
const tables: Record<string, ReturnType<typeof makeTable>> = {};

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(
    async (_email: string, sheet: string, name: string) =>
      (tables[`${sheet}/${name}`] ??= makeTable(`${sheet}/${name}`))
  ),
}));
jest.mock('../src/services/goals/checkGoalAlerts', () => ({
  scheduleGoalAlerts: jest.fn(),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../src/middleware/auth', () => ({
  authenticateToken: (req: any, _res: any, next: () => void) => {
    req.user = { email: 'a@x.io', spreadsheetId: 'sheetA' };
    next();
  },
}));
jest.mock('../src/middleware/warmCache', () => ({
  warmCache: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import express from 'express';
import request from 'supertest';
import debtsRoutes from '../src/routes/debts';
import transactionsRoutes from '../src/routes/transactions';

const app = express();
app.use(express.json());
app.use('/api/v1/debts', debtsRoutes);
app.use('/api/v1/transactions', transactionsRoutes);

it('walks a debt from creation to paid off and deletion', async () => {
  const created = await request(app).post('/api/v1/debts').send({
    name: 'Visa',
    kind: 'credit_card',
    original_amount: 300,
    apr: 12,
    min_payment: 100,
  });
  expect(created.status).toBe(201);
  const id = created.body.data.id;
  expect(created.body.data.payoff).toMatchObject({ months: 4 });

  const p1 = await request(app)
    .post(`/api/v1/debts/${id}/payments`)
    .send({ amount: 100, date: '2026-12-01' });
  expect(p1.status).toBe(201);
  const txId = p1.body.data.transaction.id;

  const blocked = await request(app)
    .put(`/api/v1/transactions/${txId}`)
    .send({ amount: 1 });
  expect(blocked.status).toBe(409);
  expect(
    (await request(app).delete(`/api/v1/transactions/${txId}`)).status
  ).toBe(409);

  const over = await request(app)
    .post(`/api/v1/debts/${id}/payments`)
    .send({ amount: 200.01, date: '2026-12-02' });
  expect(over.status).toBe(409);

  const rest = await request(app)
    .post(`/api/v1/debts/${id}/payments`)
    .send({ amount: 200, date: '2026-12-02', count_as_spending: false });
  expect(rest.body.data.debt).toMatchObject({ balance: 0, status: 'paid_off' });

  const list = await request(app).get('/api/v1/debts?status=paid_off');
  expect(list.body.data.map((d: Row) => d.id)).toEqual([id]);

  const one = await request(app).get(`/api/v1/debts/${id}`);
  expect(one.body.data.payments).toHaveLength(2);

  const statement = await request(app)
    .put(`/api/v1/debts/${id}`)
    .send({ balance: 50 });
  expect(statement.body.data).toMatchObject({
    balance: 50,
    status: 'active',
    opening_balance: 350,
  });

  const del = await request(app).delete(`/api/v1/debts/${id}`);
  expect(del.body.data).toEqual({
    deleted_payments: 2,
    deleted_transactions: 1,
  });
  expect((await request(app).get(`/api/v1/debts/${id}`)).status).toBe(404);
  expect(
    (await request(app).post('/api/v1/debts').send({ name: 'x' })).status
  ).toBe(400);
});
