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

import {
  ceilCents,
  createSavingsEntry,
  createSavingsGoal,
  deleteSavingsEntry,
  deleteSavingsGoal,
  getSavingsEntries,
  getSavingsGoal,
  getSavingsGoals,
  monthlyPlan,
  monthsUntil,
  progressPercent,
  resolveStatus,
  roundCents,
  totalsFor,
  toSavingsGoalResponse,
  updateSavingsEntry,
  updateSavingsGoal,
} from '../src/controllers/savings';
import { logger } from '../src/utils/logger';
import { safeError } from '../src/utils/safeError';

const alice = { email: 'alice@x.io', spreadsheetId: 'sheetA' };
const bob = { email: 'bob@x.io', spreadsheetId: 'sheetB' };
const rows = (user: typeof alice, table: string) =>
  (store[`${user.spreadsheetId}/${table}`] ?? []).filter((r) => !r._deleted_at);

function mockRes() {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

async function call(
  handler: (req: any, res: any) => Promise<void>,
  opts: { user?: typeof alice; body?: unknown; params?: Row; query?: Row } = {}
) {
  const res = mockRes();
  await handler(
    {
      user: opts.user ?? alice,
      body: opts.body ?? {},
      params: opts.params ?? {},
      query: opts.query ?? {},
    },
    res
  );
  return {
    status: res.status.mock.calls[0][0] as number,
    body: res.json.mock.calls[0][0],
  };
}

async function newGoal(body: Row = {}, user = alice) {
  const r = await call(createSavingsGoal, {
    user,
    body: { name: 'Trip', target_amount: 1000, ...body },
  });
  expect(r.status).toBe(201);
  return r.body.data.id as string;
}

async function addEntry(id: string, body: Row, user = alice) {
  return call(createSavingsEntry, {
    user,
    params: { id },
    body: { type: 'deposit', date: '2026-12-08', ...body },
  });
}

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  for (const key of Object.keys(tables)) delete tables[key];
  delete failOn.table;
  delete failOn.op;
  delete failOn.after;
  nextId = 1;
  jest.clearAllMocks();
});

describe('calc', () => {
  it('rounds to cents without float noise', () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(10.004)).toBe(10);
    expect(ceilCents(100 / 3)).toBe(33.34);
    expect(ceilCents(0.3 / 3)).toBe(0.1);
  });

  it('derives totals from entries, ignoring junk rows', () => {
    expect(
      totalsFor([
        { type: 'deposit', amount: 0.1 },
        { type: 'deposit', amount: 0.2 },
        { type: 'withdrawal', amount: 0.05 },
        { type: 'deposit', amount: 'abc' },
        { type: 'other', amount: 5 },
      ])
    ).toEqual({
      total_deposited: 0.3,
      total_withdrawn: 0.05,
      balance: 0.25,
      entry_count: 3,
    });
  });

  it('derives status, keeping archived', () => {
    expect(resolveStatus('active', 100, 100)).toBe('achieved');
    expect(resolveStatus('achieved', 99.99, 100)).toBe('active');
    expect(resolveStatus('archived', 500, 100)).toBe('archived');
    expect(resolveStatus('', 0, 0)).toBe('active');
  });

  it('computes progress, not capped', () => {
    expect(progressPercent(250, 1000)).toBe(25);
    expect(progressPercent(1, 3)).toBe(33.3);
    expect(progressPercent(1500, 1000)).toBe(150);
    expect(progressPercent(-5, 1000)).toBe(0);
  });

  it('counts calendar months, a part month as one', () => {
    const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
    expect(monthsUntil(d('2027-01-08'), d('2026-12-08'))).toBe(1);
    expect(monthsUntil(d('2027-01-20'), d('2026-12-08'))).toBe(2);
    expect(monthsUntil(d('2027-01-07'), d('2026-12-08'))).toBe(1);
    expect(monthsUntil(d('2026-12-09'), d('2026-12-08'))).toBe(1);
    expect(monthsUntil(d('2027-12-08'), d('2026-12-08'))).toBe(12);
    expect(monthsUntil(d('2026-12-08'), d('2026-12-08'))).toBe(0);
    expect(monthsUntil(d('2026-01-01'), d('2026-12-08'))).toBe(0);
  });

  it('plans the monthly amount, rounding up', () => {
    const today = new Date('2026-12-08T00:00:00.000Z');
    const in3 = new Date('2027-03-08T00:00:00.000Z');
    expect(monthlyPlan(in3, 100, 'active', today)).toEqual({
      months_left: 3,
      monthly_needed: 33.34,
    });
    expect(monthlyPlan(null, 100, 'active', today).monthly_needed).toBeNull();
    expect(monthlyPlan(in3, 0, 'active', today).monthly_needed).toBeNull();
    expect(monthlyPlan(in3, 100, 'archived', today).monthly_needed).toBeNull();
    const past = new Date('2026-11-01T00:00:00.000Z');
    expect(monthlyPlan(past, 100, 'active', today)).toEqual({
      months_left: 0,
      monthly_needed: 100,
    });
  });

  it('maps a goal row with derived fields', () => {
    const goal = toSavingsGoalResponse(
      {
        _id: 'g1',
        name: 'Car',
        emoji: null,
        target_amount: 1200,
        target_date: '2027-12-08',
        status: 'active',
        _created_at: 'c',
        _updated_at: 'u',
      },
      [{ _id: 'e1', type: 'deposit', amount: 200 }],
      new Date('2026-12-08T15:00:00.000Z')
    );
    expect(goal).toMatchObject({
      id: 'g1',
      emoji: null,
      balance: 200,
      remaining: 1000,
      progress: 16.7,
      months_left: 12,
      monthly_needed: 83.34,
      status: 'active',
      created_at: 'c',
    });
  });
});

describe('savings goals CRUD', () => {
  it('creates a goal with rounded target and derived fields', async () => {
    const r = await call(createSavingsGoal, {
      body: {
        name: '  Trip ',
        emoji: '✈️',
        target_amount: 1000.005,
        target_date: '2027-06-01',
      },
    });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      name: 'Trip',
      emoji: '✈️',
      target_amount: 1000.01,
      target_date: '2027-06-01',
      status: 'active',
      balance: 0,
      progress: 0,
      entry_count: 0,
    });
    expect(rows(alice, 'savings_goals')[0].target_amount).toBe(1000.01);
  });

  it('writes null, not an empty string, for a missing target date', async () => {
    await newGoal();
    expect(rows(alice, 'savings_goals')[0].target_date).toBeNull();
  });

  it.each([
    [{ target_amount: 0 }],
    [{ target_amount: -5 }],
    [{ target_amount: 0.004 }],
    [{ target_amount: Infinity }],
    [{ target_amount: 2e9 }],
    [{ target_amount: '100' }],
    [{ name: '   ' }],
    [{ name: 'x'.repeat(101) }],
    [{ target_date: '2027-02-30' }],
    [{ target_date: '01/02/2027' }],
  ])('rejects invalid input %j', async (patch) => {
    const r = await call(createSavingsGoal, {
      body: { name: 'Trip', target_amount: 100, ...patch },
    });
    expect(r.status).toBe(400);
    expect(rows(alice, 'savings_goals')).toHaveLength(0);
  });

  it('rejects a duplicate name, ignoring case', async () => {
    await newGoal({ name: 'Trip' });
    const r = await call(createSavingsGoal, {
      body: { name: 'trip ', target_amount: 5 },
    });
    expect(r.status).toBe(409);
  });

  it('lists goals with balances and filters by status', async () => {
    const a = await newGoal({ name: 'A', target_amount: 100 });
    const b = await newGoal({ name: 'B', target_amount: 100 });
    await addEntry(a, { amount: 100 });
    await addEntry(b, { amount: 30 });

    const all = await call(getSavingsGoals);
    expect(all.status).toBe(200);
    expect(
      all.body.data.map((g: Row) => [g.name, g.balance, g.status])
    ).toEqual([
      ['A', 100, 'achieved'],
      ['B', 30, 'active'],
    ]);

    const achieved = await call(getSavingsGoals, {
      query: { status: 'achieved' },
    });
    expect(achieved.body.data.map((g: Row) => g.name)).toEqual(['A']);

    const bad = await call(getSavingsGoals, { query: { status: 'nope' } });
    expect(bad.status).toBe(400);
  });

  it('returns one goal with its entries, newest first', async () => {
    const id = await newGoal();
    await addEntry(id, { amount: 10, date: '2026-12-01' });
    await addEntry(id, { amount: 20, date: '2026-12-05' });
    await addEntry(id, { amount: 5, date: '2026-12-01', type: 'withdrawal' });

    const r = await call(getSavingsGoal, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.body.data.balance).toBe(25);
    expect(r.body.data.entries.map((e: Row) => e.amount)).toEqual([20, 5, 10]);

    const list = await call(getSavingsEntries, { params: { id } });
    expect(list.body.data).toHaveLength(3);
  });

  it('updates fields, clears the target date and re-derives status', async () => {
    const id = await newGoal({ target_amount: 100, target_date: '2027-01-01' });
    await addEntry(id, { amount: 60 });

    const r = await call(updateSavingsGoal, {
      params: { id },
      body: { target_amount: 50, target_date: null, emoji: null },
    });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      target_amount: 50,
      target_date: null,
      status: 'achieved',
      monthly_needed: null,
    });
    expect(rows(alice, 'savings_goals')[0].status).toBe('achieved');
  });

  it('archives and un-archives', async () => {
    const id = await newGoal({ target_amount: 10 });
    await addEntry(id, { amount: 10 });

    const archived = await call(updateSavingsGoal, {
      params: { id },
      body: { status: 'archived' },
    });
    expect(archived.body.data.status).toBe('archived');

    const back = await call(updateSavingsGoal, {
      params: { id },
      body: { status: 'active' },
    });
    expect(back.body.data.status).toBe('achieved');
  });

  it('rejects setting achieved directly, empty updates and name clashes', async () => {
    const id = await newGoal({ name: 'A' });
    await newGoal({ name: 'B' });
    for (const body of [{ status: 'achieved' }, {}, { target_amount: 0 }]) {
      const r = await call(updateSavingsGoal, { params: { id }, body });
      expect(r.status).toBe(400);
    }
    const clash = await call(updateSavingsGoal, {
      params: { id },
      body: { name: 'b' },
    });
    expect(clash.status).toBe(409);
    const sameCase = await call(updateSavingsGoal, {
      params: { id },
      body: { name: 'a' },
    });
    expect(sameCase.status).toBe(200);
  });

  it('deletes a goal with its entries and linked transactions', async () => {
    const id = await newGoal();
    await addEntry(id, { amount: 50, count_as_spending: true });
    await addEntry(id, { amount: 10 });
    const other = await newGoal({ name: 'Other' });
    await addEntry(other, { amount: 7 });

    const r = await call(deleteSavingsGoal, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({
      deleted_entries: 2,
      deleted_transactions: 1,
    });
    expect(rows(alice, 'savings_goals').map((g) => g._id)).toEqual([other]);
    expect(rows(alice, 'savings_entries')).toHaveLength(1);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('returns 404 for unknown and deleted goals', async () => {
    const id = await newGoal();
    await call(deleteSavingsGoal, { params: { id } });
    for (const handler of [
      getSavingsGoal,
      getSavingsEntries,
      deleteSavingsGoal,
    ]) {
      const r = await call(handler, { params: { id } });
      expect(r.status).toBe(404);
    }
    const upd = await call(updateSavingsGoal, {
      params: { id: 'nope' },
      body: { name: 'X' },
    });
    expect(upd.status).toBe(404);
    const entry = await addEntry('nope', { amount: 5 });
    expect(entry.status).toBe(404);
  });
});

describe('savings entries', () => {
  it('adds a deposit, rounding the amount, and flips to achieved', async () => {
    const id = await newGoal({ target_amount: 100 });
    const r = await addEntry(id, { amount: 99.999, note: ' first ' });
    expect(r.status).toBe(201);
    expect(r.body.data.entry).toMatchObject({
      goal_id: id,
      type: 'deposit',
      amount: 100,
      date: '2026-12-08',
      note: 'first',
      transaction_id: null,
    });
    expect(r.body.data.goal).toMatchObject({
      balance: 100,
      status: 'achieved',
    });
    expect(r.body.data.transaction).toBeNull();
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it.each([
    [{ amount: 0 }],
    [{ amount: -1 }],
    [{ amount: 0.001 }],
    [{ amount: NaN }],
    [{ amount: 1e10 }],
    [{ type: 'transfer', amount: 5 }],
    [{ amount: 5, date: '2026-13-01' }],
    [{ amount: 5, date: '' }],
    [{ amount: 5, note: 'x'.repeat(501) }],
    [{ amount: 5, type: 'withdrawal', count_as_spending: true }],
  ])('rejects invalid entry %j', async (patch) => {
    const id = await newGoal();
    await addEntry(id, { amount: 100 });
    const r = await addEntry(id, patch);
    expect(r.status).toBe(400);
    expect(rows(alice, 'savings_entries')).toHaveLength(1);
  });

  it('blocks withdrawals beyond the balance, allows exactly the balance', async () => {
    const id = await newGoal();
    await addEntry(id, { amount: 0.1 });
    await addEntry(id, { amount: 0.2 });
    const over = await addEntry(id, { type: 'withdrawal', amount: 0.31 });
    expect(over.status).toBe(409);
    const exact = await addEntry(id, { type: 'withdrawal', amount: 0.3 });
    expect(exact.status).toBe(201);
    expect(exact.body.data.goal.balance).toBe(0);
  });

  it('a withdrawal below the target makes an achieved pot active again', async () => {
    const id = await newGoal({ target_amount: 50 });
    await addEntry(id, { amount: 50 });
    const r = await addEntry(id, { type: 'withdrawal', amount: 1 });
    expect(r.body.data.goal.status).toBe('active');
    expect(rows(alice, 'savings_goals')[0].status).toBe('active');
  });

  it('archived pots take no new entries', async () => {
    const id = await newGoal();
    await call(updateSavingsGoal, {
      params: { id },
      body: { status: 'archived' },
    });
    const r = await addEntry(id, { amount: 5 });
    expect(r.status).toBe(409);
  });

  it('count_as_spending creates a linked expense and the Savings category once', async () => {
    const id = await newGoal({ name: 'Car' });
    const r = await addEntry(id, {
      amount: 25.5,
      note: 'payday',
      count_as_spending: true,
    });
    expect(r.status).toBe(201);
    const [tx] = rows(alice, 'transactions');
    expect(tx).toMatchObject({
      name: 'Savings: Car',
      amount: 25.5,
      category_name: 'Savings',
      date: '2026-12-08T12:00:00.000Z',
      notes: 'payday',
      source: 'savings',
      source_id: r.body.data.entry.id,
    });
    expect(r.body.data.entry.transaction_id).toBe(tx._id);
    expect(rows(alice, 'savings_entries')[0].transaction_id).toBe(tx._id);
    expect(r.body.data.transaction).toMatchObject({ id: tx._id });

    await addEntry(id, { amount: 1, count_as_spending: true });
    expect(rows(alice, 'categories')).toHaveLength(1);
    expect(rows(alice, 'transactions')).toHaveLength(2);
  });

  it('reuses an existing savings category, ignoring case', async () => {
    store['sheetA/categories'] = [{ _id: 'cat1', name: ' savings ' }];
    const id = await newGoal();
    await addEntry(id, { amount: 5, count_as_spending: true });
    expect(rows(alice, 'categories')).toHaveLength(1);
    expect(rows(alice, 'transactions')[0].category_id).toBe('cat1');
  });

  it('rolls the entry back when the linked expense fails', async () => {
    const id = await newGoal();
    failOn.table = 'transactions';
    failOn.op = 'create';
    const r = await addEntry(id, { amount: 5, count_as_spending: true });
    expect(r.status).toBe(500);
    expect(rows(alice, 'savings_entries')).toHaveLength(0);
  });

  it('rolls both back when linking the expense fails', async () => {
    const id = await newGoal();
    failOn.table = 'savings_entries';
    failOn.op = 'update';
    const r = await addEntry(id, { amount: 5, count_as_spending: true });
    expect(r.status).toBe(500);
    expect(rows(alice, 'savings_entries')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('edits an entry and its linked expense', async () => {
    const id = await newGoal({ target_amount: 100 });
    const created = await addEntry(id, { amount: 40, count_as_spending: true });
    const entryId = created.body.data.entry.id;

    const r = await call(updateSavingsEntry, {
      params: { id, entryId },
      body: { amount: 100.004, date: '2026-12-01', note: null },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.entry).toMatchObject({
      amount: 100,
      date: '2026-12-01',
      note: null,
    });
    expect(r.body.data.goal.status).toBe('achieved');
    expect(rows(alice, 'transactions')[0]).toMatchObject({
      amount: 100,
      date: '2026-12-01T12:00:00.000Z',
      notes: '',
    });
  });

  it('refuses edits that make the balance negative', async () => {
    const id = await newGoal();
    const dep = await addEntry(id, { amount: 50 });
    await addEntry(id, { type: 'withdrawal', amount: 30 });
    const r = await call(updateSavingsEntry, {
      params: { id, entryId: dep.body.data.entry.id },
      body: { amount: 20 },
    });
    expect(r.status).toBe(409);
    expect(rows(alice, 'savings_entries')[0].amount).toBe(50);
  });

  it('rejects an empty or type-changing update', async () => {
    const id = await newGoal();
    const dep = await addEntry(id, { amount: 50 });
    const params = { id, entryId: dep.body.data.entry.id };
    expect((await call(updateSavingsEntry, { params, body: {} })).status).toBe(
      400
    );
    expect(
      (
        await call(updateSavingsEntry, {
          params,
          body: { type: 'withdrawal' },
        })
      ).status
    ).toBe(400);
  });

  it('deletes an entry and its linked expense', async () => {
    const id = await newGoal({ target_amount: 10 });
    const dep = await addEntry(id, { amount: 10, count_as_spending: true });
    const r = await call(deleteSavingsEntry, {
      params: { id, entryId: dep.body.data.entry.id },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.deleted_transaction).toBe(true);
    expect(r.body.data.goal).toMatchObject({ balance: 0, status: 'active' });
    expect(rows(alice, 'savings_entries')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('leaves an unrelated transaction alone if transaction_id was hand-edited', async () => {
    store['sheetA/transactions'] = [
      { _id: 'tx-manual', source: 'manual', source_id: null, amount: 9 },
    ];
    const id = await newGoal();
    const dep = await addEntry(id, { amount: 10 });
    rows(alice, 'savings_entries')[0].transaction_id = 'tx-manual';
    const r = await call(deleteSavingsEntry, {
      params: { id, entryId: dep.body.data.entry.id },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.deleted_transaction).toBe(false);
    expect(rows(alice, 'transactions')).toHaveLength(1);
  });

  it('refuses deleting a deposit a later withdrawal depends on', async () => {
    const id = await newGoal();
    const dep = await addEntry(id, { amount: 50 });
    await addEntry(id, { type: 'withdrawal', amount: 30 });
    const r = await call(deleteSavingsEntry, {
      params: { id, entryId: dep.body.data.entry.id },
    });
    expect(r.status).toBe(409);
  });

  it("404s on an entry that belongs to another of the user's pots", async () => {
    const a = await newGoal({ name: 'A' });
    const b = await newGoal({ name: 'B' });
    const entry = await addEntry(a, { amount: 5 });
    const entryId = entry.body.data.entry.id;
    const upd = await call(updateSavingsEntry, {
      params: { id: b, entryId },
      body: { amount: 1 },
    });
    expect(upd.status).toBe(404);
    const del = await call(deleteSavingsEntry, { params: { id: b, entryId } });
    expect(del.status).toBe(404);
    expect(rows(alice, 'savings_entries')[0].amount).toBe(5);
  });
});

describe("another user's ids", () => {
  it('never reads or writes across sheets', async () => {
    const id = await newGoal({ name: 'Alice pot' });
    const entry = await addEntry(id, { amount: 5 });
    const entryId = entry.body.data.entry.id;

    const results = await Promise.all([
      call(getSavingsGoal, { user: bob, params: { id } }),
      call(getSavingsEntries, { user: bob, params: { id } }),
      call(updateSavingsGoal, {
        user: bob,
        params: { id },
        body: { name: 'pwned' },
      }),
      call(deleteSavingsGoal, { user: bob, params: { id } }),
      addEntry(id, { amount: 1 }, bob),
      call(updateSavingsEntry, {
        user: bob,
        params: { id, entryId },
        body: { amount: 1 },
      }),
      call(deleteSavingsEntry, { user: bob, params: { id, entryId } }),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      404, 404, 404, 404, 404, 404, 404,
    ]);

    expect(rows(alice, 'savings_goals')[0].name).toBe('Alice pot');
    expect(rows(alice, 'savings_entries')).toHaveLength(1);
    expect((await call(getSavingsGoals, { user: bob })).body.data).toEqual([]);
  });
});

describe('review fixes', () => {
  const failStatusWrite = () => {
    failOn.table = 'savings_goals';
    failOn.op = 'update';
  };

  it('a failed status write-back still answers 201 and saves the entry once', async () => {
    const id = await newGoal({ target_amount: 10 });
    failStatusWrite();
    const r = await addEntry(id, { amount: 10 });
    expect(r.status).toBe(201);
    expect(r.body.data.goal.status).toBe('achieved');
    expect(rows(alice, 'savings_entries')).toHaveLength(1);
    expect(rows(alice, 'savings_goals')[0].status).toBe('active');
    expect(logger.warn).toHaveBeenCalled();

    // The next successful write heals the stored status.
    delete failOn.table;
    await addEntry(id, { amount: 1 });
    expect(rows(alice, 'savings_goals')[0].status).toBe('achieved');
  });

  it('a failed status write-back still answers 200 on entry edit and delete', async () => {
    const id = await newGoal({ target_amount: 10 });
    const dep = await addEntry(id, { amount: 5 });
    const entryId = dep.body.data.entry.id;
    failStatusWrite();
    const upd = await call(updateSavingsEntry, {
      params: { id, entryId },
      body: { amount: 10 },
    });
    expect(upd.status).toBe(200);
    expect(upd.body.data.goal.status).toBe('achieved');
    expect(rows(alice, 'savings_entries')[0].amount).toBe(10);

    const del = await call(deleteSavingsEntry, { params: { id, entryId } });
    expect(del.status).toBe(200);
    expect(rows(alice, 'savings_entries')).toHaveLength(0);
  });

  it('rollback removes an expense appended by a create that then threw', async () => {
    const id = await newGoal();
    failOn.table = 'transactions';
    failOn.op = 'create';
    failOn.after = true;
    const r = await addEntry(id, { amount: 5, count_as_spending: true });
    expect(r.status).toBe(500);
    expect(rows(alice, 'savings_entries')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('caps goals per user and entries per goal', async () => {
    store['sheetA/savings_goals'] = Array.from({ length: 100 }, (_, i) => ({
      _id: `g${i}`,
      name: `Pot ${i}`,
      target_amount: 1,
      status: 'active',
    }));
    const tooMany = await call(createSavingsGoal, {
      body: { name: 'One more', target_amount: 5 },
    });
    expect(tooMany.status).toBe(409);

    store['sheetA/savings_entries'] = Array.from({ length: 2000 }, (_, i) => ({
      _id: `e${i}`,
      goal_id: 'g0',
      type: 'deposit',
      amount: 1,
      date: '2026-12-01',
    }));
    const full = await addEntry('g0', { amount: 1 });
    expect(full.status).toBe(409);
    expect(rows(alice, 'savings_entries')).toHaveLength(2000);
  });

  it('cascade delete reads expenses once and deletes entries in one call', async () => {
    const id = await newGoal();
    for (let i = 0; i < 3; i++) {
      await addEntry(id, { amount: 5, count_as_spending: true });
    }
    // An unrelated savings expense of another pot must survive.
    const other = await newGoal({ name: 'Other' });
    await addEntry(other, { amount: 5, count_as_spending: true });
    jest.clearAllMocks();

    const r = await call(deleteSavingsGoal, { params: { id } });
    expect(r.body.data).toEqual({
      deleted_entries: 3,
      deleted_transactions: 3,
    });
    const tx = tables['sheetA/transactions'];
    expect(tx.findMany).toHaveBeenCalledTimes(1);
    expect(tx.findOne).not.toHaveBeenCalled();
    const entriesTable = tables['sheetA/savings_entries'];
    expect(entriesTable.delete).toHaveBeenCalledTimes(1);
    expect(entriesTable.delete).toHaveBeenCalledWith({
      where: { goal_id: id },
    });
    expect(rows(alice, 'transactions')).toHaveLength(1);
    expect(rows(alice, 'savings_entries')).toHaveLength(1);
  });

  it('truncates long goal names in the expense name', async () => {
    store['sheetA/savings_goals'] = [
      { _id: 'g1', name: 'x'.repeat(300), target_amount: 10, status: 'active' },
    ];
    await addEntry('g1', { amount: 1, count_as_spending: true });
    expect(rows(alice, 'transactions')[0].name).toBe(
      `Savings: ${'x'.repeat(100)}`
    );
  });

  it('handles rows shaped like real lsdb reads', async () => {
    // lsdb reads empty cells as null; a hand-typed cell may be a string.
    store['sheetA/savings_goals'] = [
      {
        _id: 'g1',
        name: 'Car',
        emoji: null,
        target_amount: '100',
        target_date: null,
        status: 'active',
        _deleted_at: null,
      },
    ];
    store['sheetA/savings_entries'] = [
      {
        _id: 'e1',
        goal_id: 'g1',
        type: 'deposit',
        amount: '25.5',
        date: '2026-12-01',
        note: null,
        transaction_id: null,
        _deleted_at: null,
      },
      {
        _id: 'e2',
        goal_id: 'g1',
        type: 'deposit',
        amount: 1e308,
        date: '2026-12-02',
        note: null,
        transaction_id: null,
        _deleted_at: null,
      },
    ];
    const r = await call(getSavingsGoal, { params: { id: 'g1' } });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      target_amount: 100,
      emoji: null,
      target_date: null,
      balance: 1_000_000_025.5,
      status: 'achieved',
      entry_count: 2,
    });
    expect(Number.isFinite(r.body.data.balance)).toBe(true);
    expect(r.body.data.entries[1]).toMatchObject({
      amount: 25.5,
      note: null,
      transaction_id: null,
    });

    const del = await call(deleteSavingsEntry, {
      params: { id: 'g1', entryId: 'e1' },
    });
    expect(del.status).toBe(200);
    expect(del.body.data.deleted_transaction).toBe(false);
  });

  it('never logs the raw error object', async () => {
    const id = await newGoal();
    const gaxiosLike = Object.assign(new Error('Request failed'), {
      code: 403,
      config: { headers: { Authorization: 'Bearer ya29.SECRET' } },
      response: { status: 403, data: { row: 'private' } },
    });
    tables['sheetA/savings_entries'].findMany.mockRejectedValueOnce(gaxiosLike);
    const r = await call(getSavingsEntries, { params: { id } });
    expect(r.status).toBe(500);
    const logged = JSON.stringify((logger.error as jest.Mock).mock.calls);
    expect(logged).not.toContain('SECRET');
    expect(logged).not.toContain('private');
    expect(logged).toContain('Request failed');
  });
});

describe('safeError', () => {
  it('keeps name, message, code and status only', () => {
    const err = Object.assign(new Error('nope'), {
      code: 'ECONNRESET',
      response: { status: 503, config: { headers: { Authorization: 'x' } } },
    });
    expect(safeError(err)).toEqual({
      name: 'Error',
      message: 'nope',
      code: 'ECONNRESET',
      status: 503,
    });
    expect(safeError('plain')).toEqual({ message: 'plain' });
    expect(safeError({ token: 'x' })).toEqual({
      message: 'Non-error value thrown',
    });
  });
});
