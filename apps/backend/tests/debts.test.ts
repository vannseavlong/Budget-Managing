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
  addMonths,
  createDebt,
  createDebtPayment,
  deleteDebt,
  deleteDebtPayment,
  getDebt,
  getDebtPayments,
  getDebts,
  payoffEstimate,
  progressPercent,
  resolveStatus,
  toDebtResponse,
  totalsFor,
  updateDebt,
  updateDebtPayment,
} from '../src/controllers/debts';
import { logger } from '../src/utils/logger';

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

async function newDebt(body: Row = {}, user = alice) {
  const r = await call(createDebt, {
    user,
    body: { name: 'Car loan', kind: 'loan', original_amount: 1000, ...body },
  });
  expect(r.status).toBe(201);
  return r.body.data.id as string;
}

async function pay(id: string, body: Row, user = alice) {
  return call(createDebtPayment, {
    user,
    params: { id },
    body: { date: '2026-12-08', ...body },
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

const today = new Date('2026-12-08T00:00:00.000Z');

/** Month-by-month reference: interest, then the payment (last one partial). */
function simulate(balance: number, apr: number, payment: number) {
  const r = apr / 100 / 12;
  let b = balance;
  let months = 0;
  let interest = 0;
  while (b > 1e-9 && months < 5000) {
    const i = b * r;
    interest += i;
    b = b + i - Math.min(payment, b + i);
    months++;
  }
  return { months, interest };
}

describe('calc', () => {
  it('derives totals from payments, ignoring junk rows', () => {
    expect(
      totalsFor(100, [
        { amount: 0.1 },
        { amount: 0.2 },
        { amount: 'abc' },
        { amount: -5 },
        { amount: '10' },
      ])
    ).toEqual({ paid: 10.3, balance: 89.7, payment_count: 3 });
    expect(totalsFor('junk', []).balance).toBe(0);
    expect(totalsFor(1e308, [{ amount: 1e308 }]).balance).toBe(0);
  });

  it('derives status, keeping archived', () => {
    expect(resolveStatus('active', 0)).toBe('paid_off');
    expect(resolveStatus('paid_off', 0.01)).toBe('active');
    expect(resolveStatus('archived', 0)).toBe('archived');
    expect(resolveStatus('', 5)).toBe('active');
  });

  it('computes paid-off progress against the original amount, 0–100', () => {
    expect(progressPercent(1000, 250)).toBe(75);
    expect(progressPercent(3, 2)).toBe(33.3);
    expect(progressPercent(1000, 1200)).toBe(0);
    expect(progressPercent(1000, 0)).toBe(100);
    expect(progressPercent(1000, -5)).toBe(100);
    expect(progressPercent(0, 0)).toBe(100);
  });

  it('formats payoff months across years', () => {
    expect(addMonths(today, 0)).toBe('2026-12');
    expect(addMonths(today, 1)).toBe('2027-01');
    expect(addMonths(today, 13)).toBe('2028-01');
    expect(addMonths(today, 24)).toBe('2028-12');
  });

  it('estimates payoff without an APR in whole cents', () => {
    expect(payoffEstimate(1000, null, 100, 'active', today)).toEqual({
      payoff: { months: 10, payoff_month: '2027-10', total_interest: 0 },
      payoff_unreachable: false,
    });
    // 3 × 33.34 ≥ 100; float division would say 2.9994…
    expect(payoffEstimate(100, 0, 33.34, 'active', today).payoff?.months).toBe(
      3
    );
    expect(
      payoffEstimate(100, null, 33.33, 'active', today).payoff?.months
    ).toBe(4);
    expect(payoffEstimate(50, null, 100, 'active', today).payoff?.months).toBe(
      1
    );
  });

  it.each([
    [1000, 12, 100],
    [5000, 19.99, 150],
    [250000, 6.5, 1580.17],
    [100, 12, 500],
    [10000, 24, 200.5],
  ])(
    'matches a month-by-month simulation (balance %d, APR %d, payment %d)',
    (balance, apr, payment) => {
      const { payoff, payoff_unreachable } = payoffEstimate(
        balance,
        apr,
        payment,
        'active',
        today
      );
      const ref = simulate(balance, apr, payment);
      expect(payoff_unreachable).toBe(false);
      expect(payoff!.months).toBe(ref.months);
      expect(Math.abs(payoff!.total_interest - ref.interest)).toBeLessThan(
        0.02
      );
    }
  );

  it('flags a payment that never covers the interest, without looping', () => {
    // 2 % a month on 10 000 is exactly 200.
    expect(payoffEstimate(10000, 24, 200, 'active', today)).toEqual({
      payoff: null,
      payoff_unreachable: true,
    });
    expect(payoffEstimate(10000, 24, 50, 'active', today)).toEqual({
      payoff: null,
      payoff_unreachable: true,
    });
    // Covers the interest by a cent: ~8 500 months, past the 100-year cap.
    expect(
      payoffEstimate(10000, 1, 8.34, 'active', today).payoff_unreachable
    ).toBe(true);
  });

  it('has no estimate without a payment, a balance, or when not active', () => {
    const none = { payoff: null, payoff_unreachable: false };
    expect(payoffEstimate(1000, 10, null, 'active', today)).toEqual(none);
    expect(payoffEstimate(1000, 10, 0, 'active', today)).toEqual(none);
    expect(payoffEstimate(0, 10, 100, 'active', today)).toEqual(none);
    expect(payoffEstimate(1000, 10, 100, 'archived', today)).toEqual(none);
    expect(payoffEstimate(1000, 10, 100, 'paid_off', today)).toEqual(none);
  });

  it('maps a debt row with derived fields', () => {
    const debt = toDebtResponse(
      {
        _id: 'd1',
        name: 'Visa',
        kind: 'credit_card',
        original_amount: 1000,
        opening_balance: 1000,
        apr: null,
        min_payment: 100,
        due_day: 15,
        status: 'active',
        _created_at: 'c',
        _updated_at: 'u',
      },
      [{ _id: 'p1', amount: 200 }],
      new Date('2026-12-08T15:00:00.000Z')
    );
    expect(debt).toMatchObject({
      id: 'd1',
      kind: 'credit_card',
      balance: 800,
      paid: 200,
      progress: 20,
      payment_count: 1,
      apr: null,
      due_day: 15,
      payoff: { months: 8, payoff_month: '2027-08', total_interest: 0 },
      payoff_unreachable: false,
      created_at: 'c',
    });
  });
});

describe('debts CRUD', () => {
  it('creates a debt; balance defaults to the original amount', async () => {
    const r = await call(createDebt, {
      body: {
        name: '  Car loan ',
        kind: 'loan',
        original_amount: 1000.005,
        apr: 7.555,
        min_payment: 100,
        due_day: 5,
      },
    });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      name: 'Car loan',
      kind: 'loan',
      original_amount: 1000.01,
      opening_balance: 1000.01,
      balance: 1000.01,
      apr: 7.56,
      min_payment: 100,
      due_day: 5,
      status: 'active',
      paid: 0,
      progress: 0,
      payment_count: 0,
    });
    expect(r.body.data.payoff.months).toBe(11);
    expect(rows(alice, 'debts')[0]).toMatchObject({
      opening_balance: 1000.01,
      apr: 7.56,
    });
  });

  it('takes a current balance, writes null for missing optionals, defaults kind', async () => {
    const r = await call(createDebt, {
      body: { name: 'Mum', original_amount: 500, balance: 300 },
    });
    expect(r.body.data).toMatchObject({
      kind: 'other',
      balance: 300,
      progress: 40,
      payoff: null,
    });
    expect(rows(alice, 'debts')[0]).toMatchObject({
      apr: null,
      min_payment: null,
      due_day: null,
    });
  });

  it('a zero balance starts paid off', async () => {
    const r = await call(createDebt, {
      body: { name: 'Done', original_amount: 500, balance: 0 },
    });
    expect(r.body.data.status).toBe('paid_off');
    expect(rows(alice, 'debts')[0].status).toBe('paid_off');
  });

  it.each([
    [{ original_amount: 0 }],
    [{ original_amount: -5 }],
    [{ original_amount: 0.004 }],
    [{ original_amount: 2e9 }],
    [{ original_amount: '100' }],
    [{ balance: -1 }],
    [{ kind: 'mortgage' }],
    [{ apr: -1 }],
    [{ apr: 1001 }],
    [{ min_payment: 0 }],
    [{ due_day: 0 }],
    [{ due_day: 32 }],
    [{ due_day: 1.5 }],
    [{ name: '   ' }],
    [{ name: 'x'.repeat(101) }],
  ])('rejects invalid input %j', async (patch) => {
    const r = await call(createDebt, {
      body: { name: 'Loan', original_amount: 100, ...patch },
    });
    expect(r.status).toBe(400);
    expect(rows(alice, 'debts')).toHaveLength(0);
  });

  it('rejects a duplicate name, ignoring case', async () => {
    await newDebt({ name: 'Visa' });
    const r = await call(createDebt, {
      body: { name: 'visa ', original_amount: 5 },
    });
    expect(r.status).toBe(409);
  });

  it('lists debts with balances and filters by status', async () => {
    const a = await newDebt({ name: 'A', original_amount: 100 });
    await newDebt({ name: 'B', original_amount: 100 });
    await pay(a, { amount: 100 });

    const all = await call(getDebts);
    expect(all.status).toBe(200);
    expect(
      all.body.data.map((d: Row) => [d.name, d.balance, d.status])
    ).toEqual([
      ['A', 0, 'paid_off'],
      ['B', 100, 'active'],
    ]);
    const paidOff = await call(getDebts, { query: { status: 'paid_off' } });
    expect(paidOff.body.data.map((d: Row) => d.name)).toEqual(['A']);
    const bad = await call(getDebts, { query: { status: 'nope' } });
    expect(bad.status).toBe(400);
  });

  it('returns one debt with its payments, newest first', async () => {
    const id = await newDebt();
    await pay(id, { amount: 10, date: '2026-12-01' });
    await pay(id, { amount: 20, date: '2026-12-05' });
    await pay(id, { amount: 5, date: '2026-12-01' });

    const r = await call(getDebt, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.body.data.balance).toBe(965);
    expect(r.body.data.payments.map((p: Row) => p.amount)).toEqual([20, 5, 10]);
    const list = await call(getDebtPayments, { params: { id } });
    expect(list.body.data).toHaveLength(3);
  });

  it('sets the balance from a statement, keeping the payments', async () => {
    const id = await newDebt({ original_amount: 1000 });
    await pay(id, { amount: 300 });
    const r = await call(updateDebt, {
      params: { id },
      body: { balance: 750.5 },
    });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      balance: 750.5,
      paid: 300,
      opening_balance: 1050.5,
      payment_count: 1,
    });
    expect(rows(alice, 'debts')[0].opening_balance).toBe(1050.5);
    expect(rows(alice, 'debt_payments')).toHaveLength(1);

    const zero = await call(updateDebt, {
      params: { id },
      body: { balance: 0 },
    });
    expect(zero.body.data).toMatchObject({ balance: 0, status: 'paid_off' });
    const back = await call(updateDebt, {
      params: { id },
      body: { balance: 5 },
    });
    expect(back.body.data.status).toBe('active');
  });

  it('updates and clears optional fields', async () => {
    const id = await newDebt({ apr: 10, min_payment: 50, due_day: 3 });
    const r = await call(updateDebt, {
      params: { id },
      body: {
        name: 'Renamed',
        kind: 'personal',
        original_amount: 2000,
        apr: null,
        min_payment: null,
        due_day: null,
      },
    });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      name: 'Renamed',
      kind: 'personal',
      original_amount: 2000,
      balance: 1000,
      progress: 50,
      apr: null,
      min_payment: null,
      due_day: null,
      payoff: null,
    });
  });

  it('archives and un-archives', async () => {
    const id = await newDebt({ original_amount: 10 });
    await pay(id, { amount: 10 });
    const archived = await call(updateDebt, {
      params: { id },
      body: { status: 'archived' },
    });
    expect(archived.body.data.status).toBe('archived');
    const back = await call(updateDebt, {
      params: { id },
      body: { status: 'active' },
    });
    expect(back.body.data.status).toBe('paid_off');
  });

  it('rejects setting paid_off directly, empty updates and name clashes', async () => {
    const id = await newDebt({ name: 'A' });
    await newDebt({ name: 'B' });
    for (const body of [
      { status: 'paid_off' },
      {},
      { original_amount: 0 },
      { balance: -1 },
      { due_day: 40 },
    ]) {
      const r = await call(updateDebt, { params: { id }, body });
      expect(r.status).toBe(400);
    }
    const clash = await call(updateDebt, {
      params: { id },
      body: { name: 'b' },
    });
    expect(clash.status).toBe(409);
    const sameCase = await call(updateDebt, {
      params: { id },
      body: { name: 'a' },
    });
    expect(sameCase.status).toBe(200);
  });

  it('deletes a debt with its payments and linked expenses', async () => {
    const id = await newDebt();
    await pay(id, { amount: 50 });
    await pay(id, { amount: 10, count_as_spending: false });
    const other = await newDebt({ name: 'Other' });
    await pay(other, { amount: 7 });

    const r = await call(deleteDebt, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({
      deleted_payments: 2,
      deleted_transactions: 1,
    });
    expect(rows(alice, 'debts').map((d) => d._id)).toEqual([other]);
    expect(rows(alice, 'debt_payments')).toHaveLength(1);
    expect(rows(alice, 'transactions')).toHaveLength(1);
  });

  it('returns 404 for unknown and deleted debts', async () => {
    const id = await newDebt();
    await call(deleteDebt, { params: { id } });
    for (const handler of [getDebt, getDebtPayments, deleteDebt]) {
      const r = await call(handler, { params: { id } });
      expect(r.status).toBe(404);
    }
    const upd = await call(updateDebt, {
      params: { id: 'nope' },
      body: { name: 'X' },
    });
    expect(upd.status).toBe(404);
    expect((await pay('nope', { amount: 5 })).status).toBe(404);
  });
});

describe('debt payments', () => {
  it('counts as spending by default: linked expense in "Debt payments", created once', async () => {
    const id = await newDebt({ name: 'Visa' });
    const r = await pay(id, { amount: 25.555, note: ' card ' });
    expect(r.status).toBe(201);
    const [tx] = rows(alice, 'transactions');
    expect(tx).toMatchObject({
      name: 'Debt: Visa',
      amount: 25.56,
      category_name: 'Debt payments',
      date: '2026-12-08T12:00:00.000Z',
      notes: 'card',
      source: 'debt',
      source_id: r.body.data.payment.id,
    });
    expect(r.body.data.payment).toMatchObject({
      debt_id: id,
      amount: 25.56,
      note: 'card',
      transaction_id: tx._id,
    });
    expect(rows(alice, 'debt_payments')[0].transaction_id).toBe(tx._id);
    expect(r.body.data.transaction).toMatchObject({ id: tx._id });
    expect(r.body.data.debt).toMatchObject({ balance: 974.44, paid: 25.56 });

    await pay(id, { amount: 1 });
    expect(rows(alice, 'categories')).toHaveLength(1);
    expect(rows(alice, 'transactions')).toHaveLength(2);
  });

  it('count_as_spending: false records only the payment', async () => {
    const id = await newDebt();
    const r = await pay(id, { amount: 5, count_as_spending: false });
    expect(r.status).toBe(201);
    expect(r.body.data.transaction).toBeNull();
    expect(r.body.data.payment.transaction_id).toBeNull();
    expect(rows(alice, 'transactions')).toHaveLength(0);
    expect(rows(alice, 'categories')).toHaveLength(0);
  });

  it('reuses an existing debt category, ignoring case', async () => {
    store['sheetA/categories'] = [{ _id: 'cat1', name: ' debt PAYMENTS ' }];
    const id = await newDebt();
    await pay(id, { amount: 5 });
    expect(rows(alice, 'categories')).toHaveLength(1);
    expect(rows(alice, 'transactions')[0].category_id).toBe('cat1');
  });

  it.each([
    [{ amount: 0 }],
    [{ amount: -1 }],
    [{ amount: 0.001 }],
    [{ amount: NaN }],
    [{ amount: 1e10 }],
    [{ amount: 5, date: '2026-13-01' }],
    [{ amount: 5, date: '' }],
    [{ amount: 5, note: 'x'.repeat(501) }],
    [{ amount: 5, count_as_spending: 'yes' }],
  ])('rejects invalid payment %j', async (patch) => {
    const id = await newDebt();
    const r = await pay(id, patch);
    expect(r.status).toBe(400);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
  });

  it('409s a payment above the balance, allows exactly the balance, then marks paid off', async () => {
    const id = await newDebt({ original_amount: 0.3 });
    await pay(id, { amount: 0.1 });
    const over = await pay(id, { amount: 0.21 });
    expect(over.status).toBe(409);
    const exact = await pay(id, { amount: 0.2 });
    expect(exact.status).toBe(201);
    expect(exact.body.data.debt).toMatchObject({
      balance: 0,
      status: 'paid_off',
      progress: 100,
      payoff: null,
    });
    expect(rows(alice, 'debts')[0].status).toBe('paid_off');
    const more = await pay(id, { amount: 0.01 });
    expect(more.status).toBe(409);
  });

  it('archived debts take no payments', async () => {
    const id = await newDebt();
    await call(updateDebt, { params: { id }, body: { status: 'archived' } });
    const r = await pay(id, { amount: 5 });
    expect(r.status).toBe(409);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
  });

  it('rolls the payment back when the linked expense fails', async () => {
    const id = await newDebt();
    failOn.table = 'transactions';
    failOn.op = 'create';
    const r = await pay(id, { amount: 5 });
    expect(r.status).toBe(500);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
  });

  it('rolls both back when linking the expense fails', async () => {
    const id = await newDebt();
    failOn.table = 'debt_payments';
    failOn.op = 'update';
    const r = await pay(id, { amount: 5 });
    expect(r.status).toBe(500);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('rollback removes an expense appended by a create that then threw', async () => {
    const id = await newDebt();
    failOn.table = 'transactions';
    failOn.op = 'create';
    failOn.after = true;
    const r = await pay(id, { amount: 5 });
    expect(r.status).toBe(500);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('edits a payment and its linked expense, re-deriving the status', async () => {
    const id = await newDebt({ original_amount: 100 });
    const created = await pay(id, { amount: 40 });
    const paymentId = created.body.data.payment.id;

    const r = await call(updateDebtPayment, {
      params: { id, paymentId },
      body: { amount: 100.004, date: '2026-12-01', note: null },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.payment).toMatchObject({
      amount: 100,
      date: '2026-12-01',
      note: null,
    });
    expect(r.body.data.debt.status).toBe('paid_off');
    expect(rows(alice, 'transactions')[0]).toMatchObject({
      amount: 100,
      date: '2026-12-01T12:00:00.000Z',
      notes: '',
    });
  });

  it('409s an edit that would pay more than is owed', async () => {
    const id = await newDebt({ original_amount: 100 });
    const p = await pay(id, { amount: 50 });
    await pay(id, { amount: 30 });
    const r = await call(updateDebtPayment, {
      params: { id, paymentId: p.body.data.payment.id },
      body: { amount: 70.01 },
    });
    expect(r.status).toBe(409);
    expect(rows(alice, 'debt_payments')[0].amount).toBe(50);
    expect(rows(alice, 'transactions')[0].amount).toBe(50);
    const ok = await call(updateDebtPayment, {
      params: { id, paymentId: p.body.data.payment.id },
      body: { amount: 70 },
    });
    expect(ok.status).toBe(200);
  });

  it('rejects an empty update', async () => {
    const id = await newDebt();
    const p = await pay(id, { amount: 5 });
    const r = await call(updateDebtPayment, {
      params: { id, paymentId: p.body.data.payment.id },
      body: {},
    });
    expect(r.status).toBe(400);
  });

  it('deletes a payment and its linked expense; a paid-off debt is active again', async () => {
    const id = await newDebt({ original_amount: 10 });
    const p = await pay(id, { amount: 10 });
    const r = await call(deleteDebtPayment, {
      params: { id, paymentId: p.body.data.payment.id },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.deleted_transaction).toBe(true);
    expect(r.body.data.debt).toMatchObject({ balance: 10, status: 'active' });
    expect(rows(alice, 'debts')[0].status).toBe('active');
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
    expect(rows(alice, 'transactions')).toHaveLength(0);
  });

  it('leaves an unrelated transaction alone if transaction_id was hand-edited', async () => {
    store['sheetA/transactions'] = [
      { _id: 'tx-manual', source: 'manual', source_id: null, amount: 9 },
    ];
    const id = await newDebt();
    const p = await pay(id, { amount: 10, count_as_spending: false });
    rows(alice, 'debt_payments')[0].transaction_id = 'tx-manual';
    const paymentId = p.body.data.payment.id;
    const upd = await call(updateDebtPayment, {
      params: { id, paymentId },
      body: { amount: 3 },
    });
    expect(upd.status).toBe(200);
    const r = await call(deleteDebtPayment, { params: { id, paymentId } });
    expect(r.status).toBe(200);
    expect(r.body.data.deleted_transaction).toBe(false);
    expect(rows(alice, 'transactions')).toEqual([
      expect.objectContaining({ _id: 'tx-manual', amount: 9 }),
    ]);
  });

  it("404s on a payment that belongs to another of the user's debts", async () => {
    const a = await newDebt({ name: 'A' });
    const b = await newDebt({ name: 'B' });
    const p = await pay(a, { amount: 5 });
    const paymentId = p.body.data.payment.id;
    const upd = await call(updateDebtPayment, {
      params: { id: b, paymentId },
      body: { amount: 1 },
    });
    expect(upd.status).toBe(404);
    const del = await call(deleteDebtPayment, { params: { id: b, paymentId } });
    expect(del.status).toBe(404);
    expect(rows(alice, 'debt_payments')[0].amount).toBe(5);
  });
});

describe("another user's ids", () => {
  it('never reads or writes across sheets', async () => {
    const id = await newDebt({ name: 'Alice loan' });
    const p = await pay(id, { amount: 5 });
    const paymentId = p.body.data.payment.id;

    const results = await Promise.all([
      call(getDebt, { user: bob, params: { id } }),
      call(getDebtPayments, { user: bob, params: { id } }),
      call(updateDebt, { user: bob, params: { id }, body: { name: 'pwned' } }),
      call(deleteDebt, { user: bob, params: { id } }),
      pay(id, { amount: 1 }, bob),
      call(updateDebtPayment, {
        user: bob,
        params: { id, paymentId },
        body: { amount: 1 },
      }),
      call(deleteDebtPayment, { user: bob, params: { id, paymentId } }),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      404, 404, 404, 404, 404, 404, 404,
    ]);
    expect(rows(alice, 'debts')[0].name).toBe('Alice loan');
    expect(rows(alice, 'debt_payments')).toHaveLength(1);
    expect(rows(alice, 'transactions')).toHaveLength(1);
    expect((await call(getDebts, { user: bob })).body.data).toEqual([]);
  });
});

describe('robustness', () => {
  const failStatusWrite = () => {
    failOn.table = 'debts';
    failOn.op = 'update';
  };

  it('a failed status write-back still answers 201 and saves the payment once', async () => {
    const id = await newDebt({ original_amount: 10 });
    failStatusWrite();
    const r = await pay(id, { amount: 10, count_as_spending: false });
    expect(r.status).toBe(201);
    expect(r.body.data.debt.status).toBe('paid_off');
    expect(rows(alice, 'debt_payments')).toHaveLength(1);
    expect(rows(alice, 'debts')[0].status).toBe('active');
    expect(logger.warn).toHaveBeenCalled();
  });

  it('a failed status write-back still answers 200 on payment edit and delete', async () => {
    const id = await newDebt({ original_amount: 10 });
    const p = await pay(id, { amount: 5 });
    const paymentId = p.body.data.payment.id;
    failStatusWrite();
    const upd = await call(updateDebtPayment, {
      params: { id, paymentId },
      body: { amount: 10 },
    });
    expect(upd.status).toBe(200);
    expect(upd.body.data.debt.status).toBe('paid_off');
    const del = await call(deleteDebtPayment, { params: { id, paymentId } });
    expect(del.status).toBe(200);
    expect(rows(alice, 'debt_payments')).toHaveLength(0);
  });

  it('caps debts per user and payments per debt', async () => {
    store['sheetA/debts'] = Array.from({ length: 100 }, (_, i) => ({
      _id: `d${i}`,
      name: `Debt ${i}`,
      original_amount: 1e6,
      opening_balance: 1e6,
      status: 'active',
    }));
    const tooMany = await call(createDebt, {
      body: { name: 'One more', original_amount: 5 },
    });
    expect(tooMany.status).toBe(409);

    store['sheetA/debt_payments'] = Array.from({ length: 2000 }, (_, i) => ({
      _id: `p${i}`,
      debt_id: 'd0',
      amount: 1,
      date: '2026-12-01',
    }));
    const full = await pay('d0', { amount: 1 });
    expect(full.status).toBe(409);
    expect(rows(alice, 'debt_payments')).toHaveLength(2000);
  });

  it('cascade delete reads expenses once and deletes payments in one call', async () => {
    const id = await newDebt();
    for (let i = 0; i < 3; i++) await pay(id, { amount: 5 });
    const other = await newDebt({ name: 'Other' });
    await pay(other, { amount: 5 });
    jest.clearAllMocks();

    const r = await call(deleteDebt, { params: { id } });
    expect(r.body.data).toEqual({
      deleted_payments: 3,
      deleted_transactions: 3,
    });
    const tx = tables['sheetA/transactions'];
    expect(tx.findMany).toHaveBeenCalledTimes(1);
    const paymentsTable = tables['sheetA/debt_payments'];
    expect(paymentsTable.delete).toHaveBeenCalledTimes(1);
    expect(paymentsTable.delete).toHaveBeenCalledWith({
      where: { debt_id: id },
    });
    expect(rows(alice, 'transactions')).toHaveLength(1);
    expect(rows(alice, 'debt_payments')).toHaveLength(1);
  });

  it('truncates long debt names in the expense name', async () => {
    store['sheetA/debts'] = [
      {
        _id: 'd1',
        name: 'x'.repeat(300),
        original_amount: 10,
        opening_balance: 10,
        status: 'active',
      },
    ];
    await pay('d1', { amount: 1 });
    expect(rows(alice, 'transactions')[0].name).toBe(
      `Debt: ${'x'.repeat(100)}`
    );
  });

  it('handles rows shaped like real lsdb reads', async () => {
    store['sheetA/debts'] = [
      {
        _id: 'd1',
        name: 'Card',
        kind: 'weird',
        original_amount: '100',
        opening_balance: '100',
        apr: null,
        min_payment: '',
        due_day: null,
        status: 'active',
        _deleted_at: null,
      },
    ];
    store['sheetA/debt_payments'] = [
      {
        _id: 'p1',
        debt_id: 'd1',
        amount: '25.5',
        date: '2026-12-01',
        note: null,
        transaction_id: null,
        _deleted_at: null,
      },
    ];
    const r = await call(getDebt, { params: { id: 'd1' } });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      kind: 'other',
      original_amount: 100,
      balance: 74.5,
      apr: null,
      min_payment: null,
      due_day: null,
      payoff: null,
      payoff_unreachable: false,
    });
    expect(r.body.data.payments[0]).toMatchObject({
      amount: 25.5,
      note: null,
      transaction_id: null,
    });
    const del = await call(deleteDebtPayment, {
      params: { id: 'd1', paymentId: 'p1' },
    });
    expect(del.status).toBe(200);
    expect(del.body.data.deleted_transaction).toBe(false);
  });

  it('refuses a balance that would push the stored opening balance past the cap', async () => {
    const id = await newDebt({ original_amount: 1e9 });
    await pay(id, { amount: 5e8, count_as_spending: false });
    const r = await call(updateDebt, {
      params: { id },
      body: { balance: 1e9 },
    });
    expect(r.status).toBe(409);
    expect(rows(alice, 'debts')[0].opening_balance).toBe(1e9);
    const ok = await call(updateDebt, {
      params: { id },
      body: { balance: 5e8 },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.balance).toBe(5e8);
  });

  it('a debt stored as paid_off with money left takes a payment and heals', async () => {
    store['sheetA/debts'] = [
      {
        _id: 'd1',
        name: 'Stale',
        original_amount: 100,
        opening_balance: 100,
        status: 'paid_off',
      },
    ];
    const r = await pay('d1', { amount: 10, count_as_spending: false });
    expect(r.status).toBe(201);
    expect(r.body.data.debt).toMatchObject({ balance: 90, status: 'active' });
    expect(rows(alice, 'debts')[0].status).toBe('active');
  });

  it('a failed expense update leaves the payment unchanged', async () => {
    const id = await newDebt();
    const p = await pay(id, { amount: 40 });
    failOn.table = 'transactions';
    failOn.op = 'update';
    const r = await call(updateDebtPayment, {
      params: { id, paymentId: p.body.data.payment.id },
      body: { amount: 60 },
    });
    expect(r.status).toBe(500);
    expect(rows(alice, 'debt_payments')[0].amount).toBe(40);
    expect(rows(alice, 'transactions')[0].amount).toBe(40);
  });

  it('treats a stored minimum payment that rounds to 0 as none', () => {
    expect(payoffEstimate(100, null, 0.004, 'active', today)).toEqual({
      payoff: null,
      payoff_unreachable: false,
    });
  });

  it('never logs the raw error object', async () => {
    const id = await newDebt();
    const gaxiosLike = Object.assign(new Error('Request failed'), {
      code: 403,
      config: { headers: { Authorization: 'Bearer ya29.SECRET' } },
      response: { status: 403, data: { row: 'private' } },
    });
    tables['sheetA/debt_payments'].findMany.mockRejectedValueOnce(gaxiosLike);
    const r = await call(getDebtPayments, { params: { id } });
    expect(r.status).toBe(500);
    const logged = JSON.stringify((logger.error as jest.Mock).mock.calls);
    expect(logged).not.toContain('SECRET');
    expect(logged).not.toContain('private');
    expect(logged).toContain('Request failed');
  });
});
