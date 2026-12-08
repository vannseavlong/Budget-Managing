jest.mock('longcelot-sheet-db', () => ({}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

type Row = Record<string, any>;

// In-memory stand-in for lsdb tables, keyed by spreadsheetId so a test can
// prove one user's copy never reads or writes another user's sheet.
let sheets: Record<string, Record<string, Row[]>>;
let nextId: number;
const createManyCalls: { table: string; options: any }[] = [];
// Table names whose next createMany throws (simulates a Sheets API failure).
const failNextCreateMany = new Set<string>();

const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([k, v]) => row[k] === v);

function fakeTable(sheetId: string, name: string) {
  const rows = () => ((sheets[sheetId] ??= {})[name] ??= []);
  const insert = (data: Row) => {
    const row = { _id: `${name}-${nextId++}`, ...data };
    rows().push(row);
    return row;
  };
  return {
    findMany: jest.fn(async ({ where }: { where?: Row } = {}) =>
      rows().filter((r) => !r._deleted_at && matches(r, where))
    ),
    create: jest.fn(async (data: Row) => insert(data)),
    createMany: jest.fn(async (list: Row[], options: any = {}) => {
      createManyCalls.push({ table: name, options });
      if (failNextCreateMany.delete(name)) throw new Error('Sheets API 503');
      return list.map(insert);
    }),
  };
}

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async (_email: string, sheetId: string, name: string) =>
    fakeTable(sheetId, name)
  ),
}));

import {
  copyBudget,
  shiftExpectedDate,
} from '../src/controllers/budgets/copyBudget';

const res = () => {
  const r: any = {};
  r.status = jest.fn(() => r);
  r.json = jest.fn(() => r);
  return r;
};

async function call(body: object, sheetId = 's1') {
  const r = res();
  await copyBudget(
    { user: { email: 'a@x.io', spreadsheetId: sheetId }, body } as any,
    r
  );
  return { status: r.status.mock.calls[0][0], body: r.json.mock.calls[0][0] };
}

const NOV = { year: 2026, month: 11 };
const DEC = { year: 2026, month: 12 };
const FEB = { year: 2027, month: 2 };

function seedSource(sheetId = 's1') {
  sheets[sheetId] = {
    budgets: [{ _id: 'b-nov', ...NOV, income: 3000 }],
    budget_items: [
      {
        _id: 'it1',
        budget_id: 'b-nov',
        category_id: 'c1',
        category_name: 'Food',
        amount: 400,
        spent: 380,
      },
      {
        _id: 'it2',
        budget_id: 'b-nov',
        category_id: 'c2',
        category_name: 'Rent',
        amount: 1200,
        spent: 1200,
      },
    ],
    budget_incomes: [
      {
        _id: 'in1',
        ...NOV,
        amount: 3000,
        source: 'Salary',
        status: 'received',
        expected_date: '2026-11-30',
      },
      { _id: 'in2', ...NOV, amount: 200, source: 'Side', status: '' },
      { _id: 'in3', ...NOV, amount: 50, source: 'Gone', status: 'cancelled' },
    ],
  };
}

beforeEach(() => {
  sheets = {};
  nextId = 1;
  createManyCalls.length = 0;
  failNextCreateMany.clear();
});

describe('POST /budgets/copy', () => {
  it('creates the target budget, copies items with spent 0 and incomes as pending', async () => {
    seedSource();
    const { status, body } = await call({ from: NOV, to: DEC });

    expect(status).toBe(201);
    const { budget, items, incomes, incomes_skipped } = body.data;
    expect(budget).toMatchObject({ ...DEC, income: 3000 });
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item.budget_id).toBe(budget.id);
      expect(item.spent).toBe(0);
    }
    expect(items.map((i: Row) => [i.category_id, i.amount])).toEqual([
      ['c1', 400],
      ['c2', 1200],
    ]);
    // Cancelled income is not carried forward.
    expect(incomes).toHaveLength(2);
    expect(incomes.every((i: Row) => i.status === 'pending')).toBe(true);
    expect(incomes[0]).toMatchObject({
      ...DEC,
      amount: 3000,
      source: 'Salary',
      expected_date: '2026-12-30',
    });
    expect(incomes[1].expected_date).toBeNull();
    expect(incomes_skipped).toBe(false);

    // Source rows are untouched.
    expect(
      sheets.s1.budget_items.filter((i) => i.budget_id === 'b-nov')
    ).toHaveLength(2);
    expect(sheets.s1.budget_items[0].spent).toBe(380);
  });

  it('batches writes with createMany and skips per-row FK lookups for items', async () => {
    seedSource();
    await call({ from: NOV, to: DEC });
    expect(createManyCalls).toEqual([
      { table: 'budget_incomes', options: {} },
      { table: 'budget_items', options: { skipFKValidation: true } },
    ]);
  });

  it('leaves incomes alone when includeIncomes is false', async () => {
    seedSource();
    const { status, body } = await call({
      from: NOV,
      to: DEC,
      includeIncomes: false,
    });
    expect(status).toBe(201);
    expect(body.data.incomes).toEqual([]);
    expect(sheets.s1.budget_incomes).toHaveLength(3);
  });

  it('clamps the expected day to the end of a shorter month', async () => {
    seedSource();
    sheets.s1.budgets.push({ _id: 'b-jan', year: 2027, month: 1, income: 0 });
    sheets.s1.budget_items.push({
      _id: 'it3',
      budget_id: 'b-jan',
      category_id: 'c1',
      amount: 10,
    });
    sheets.s1.budget_incomes.push({
      _id: 'in4',
      year: 2027,
      month: 1,
      amount: 5,
      status: 'received',
      expected_date: '2027-01-31',
    });
    const { body } = await call({ from: { year: 2027, month: 1 }, to: FEB });
    expect(body.data.incomes[0].expected_date).toBe('2027-02-28');
  });

  it('reuses an empty target budget instead of creating a second one', async () => {
    seedSource();
    sheets.s1.budgets.push({ _id: 'b-dec', ...DEC, income: 999 });
    const { status, body } = await call({ from: NOV, to: DEC });
    expect(status).toBe(201);
    expect(body.data.budget.id).toBe('b-dec');
    expect(body.data.budget.income).toBe(999);
    expect(sheets.s1.budgets).toHaveLength(2);
  });

  it('returns 409 and writes nothing when the target already has items', async () => {
    seedSource();
    sheets.s1.budgets.push({ _id: 'b-dec', ...DEC, income: 0 });
    sheets.s1.budget_items.push({
      _id: 'it9',
      budget_id: 'b-dec',
      category_id: 'c1',
      amount: 1,
    });
    const { status } = await call({ from: NOV, to: DEC });
    expect(status).toBe(409);
    expect(createManyCalls).toHaveLength(0);
    expect(sheets.s1.budget_items).toHaveLength(3);
  });

  it('copies items but skips incomes when the target month already has incomes', async () => {
    seedSource();
    sheets.s1.budget_incomes.push({
      _id: 'in9',
      ...DEC,
      amount: 1,
      status: 'pending',
    });
    const { status, body } = await call({ from: NOV, to: DEC });
    expect(status).toBe(201);
    expect(body.data.items).toHaveLength(2);
    expect(body.data.incomes).toEqual([]);
    expect(body.data.incomes_skipped).toBe(true);
    expect(sheets.s1.budget_incomes).toHaveLength(4);
  });

  it('returns 404 when the source month has no items', async () => {
    sheets.s1 = { budgets: [{ _id: 'b-nov', ...NOV, income: 0 }] };
    expect((await call({ from: NOV, to: DEC })).status).toBe(404);
    expect(
      (await call({ from: { year: 2020, month: 1 }, to: DEC })).status
    ).toBe(404);
    expect(sheets.s1.budgets).toHaveLength(1);
  });

  it('ignores a soft-deleted source budget', async () => {
    seedSource();
    sheets.s1.budgets[0]._deleted_at = '2026-12-01T00:00:00Z';
    expect((await call({ from: NOV, to: DEC })).status).toBe(404);
  });

  it('rejects more than 100 items', async () => {
    seedSource();
    sheets.s1.budget_items = Array.from({ length: 101 }, (_, i) => ({
      _id: `x${i}`,
      budget_id: 'b-nov',
      category_id: `c${i}`,
      amount: 1,
    }));
    const { status } = await call({ from: NOV, to: DEC });
    expect(status).toBe(400);
    expect(sheets.s1.budgets).toHaveLength(1);
  });

  it('rejects more than 100 incomes before writing anything', async () => {
    seedSource();
    sheets.s1.budget_incomes = Array.from({ length: 101 }, (_, i) => ({
      _id: `inc${i}`,
      ...NOV,
      amount: 1,
      status: 'received',
    }));
    const { status, body } = await call({ from: NOV, to: DEC });
    expect(status).toBe(400);
    expect(body.message).toMatch(/100 incomes/);
    expect(sheets.s1.budgets).toHaveLength(1);
    expect(createManyCalls).toHaveLength(0);
  });

  it('still copies incomes when the target only has cancelled ones', async () => {
    seedSource();
    sheets.s1.budget_incomes.push({
      _id: 'in9',
      ...DEC,
      amount: 1,
      status: 'cancelled',
    });
    const { status, body } = await call({ from: NOV, to: DEC });
    expect(status).toBe(201);
    expect(body.data.incomes_skipped).toBe(false);
    expect(body.data.incomes).toHaveLength(2);
  });

  it('clamps negative amounts typed into the sheet to 0', async () => {
    seedSource();
    sheets.s1.budget_items[0].amount = -50;
    sheets.s1.budget_incomes[0].amount = '-10';
    const { status, body } = await call({ from: NOV, to: DEC });
    expect(status).toBe(201);
    expect(body.data.items[0].amount).toBe(0);
    expect(body.data.incomes[0].amount).toBe(0);
  });

  it('can be retried after items fail to write, without duplicating incomes', async () => {
    seedSource();
    failNextCreateMany.add('budget_items');
    const first = await call({ from: NOV, to: DEC });
    expect(first.status).toBe(500);
    const decBudgets = () =>
      sheets.s1.budgets.filter((b) => b.year === 2026 && b.month === 12);
    const decIncomes = () =>
      sheets.s1.budget_incomes.filter((i) => i.year === 2026 && i.month === 12);
    expect(decBudgets()).toHaveLength(1);
    expect(decIncomes()).toHaveLength(2);

    const retry = await call({ from: NOV, to: DEC });
    expect(retry.status).toBe(201);
    expect(retry.body.data.budget.id).toBe(decBudgets()[0]._id);
    expect(retry.body.data.items).toHaveLength(2);
    expect(retry.body.data.incomes).toEqual([]);
    expect(retry.body.data.incomes_skipped).toBe(true);
    expect(decBudgets()).toHaveLength(1);
    expect(decIncomes()).toHaveLength(2);
  });

  it('refuses a second concurrent copy for the same sheet', async () => {
    seedSource();
    const [a, b] = await Promise.all([
      call({ from: NOV, to: DEC }),
      call({ from: NOV, to: DEC }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect([a, b].find((r) => r.status === 409)!.body.message).toMatch(
      /already in progress/
    );
    expect(sheets.s1.budgets).toHaveLength(2);
    expect(sheets.s1.budget_items).toHaveLength(4);
    expect(sheets.s1.budget_incomes).toHaveLength(5);

    // The lock is released afterwards (here: the target now has items).
    expect((await call({ from: NOV, to: DEC })).status).toBe(409);
    expect(
      (await call({ from: NOV, to: { year: 2027, month: 1 } })).status
    ).toBe(201);
  });

  it('does not block concurrent copies for different sheets', async () => {
    seedSource('s1');
    seedSource('s2');
    const [a, b] = await Promise.all([
      call({ from: NOV, to: DEC }, 's1'),
      call({ from: NOV, to: DEC }, 's2'),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
  });

  it.each([
    ['from = to', { from: NOV, to: NOV }],
    ['month 13', { from: NOV, to: { year: 2026, month: 13 } }],
    ['month 0', { from: { year: 2026, month: 0 }, to: DEC }],
    ['year out of range', { from: NOV, to: { year: 1999, month: 1 } }],
    ['string month', { from: NOV, to: { year: 2026, month: '12' } }],
    ['missing to', { from: NOV }],
    [
      'non-boolean includeIncomes',
      { from: NOV, to: DEC, includeIncomes: 'yes' },
    ],
  ])('returns 400 for %s', async (_label, body) => {
    seedSource();
    const r = await call(body);
    expect(r.status).toBe(400);
    expect(r.body.message).toBe('Validation error');
  });

  it("only reads and writes the caller's own sheet", async () => {
    seedSource('s1');
    // s2 belongs to another user and has nothing for November.
    sheets.s2 = { budgets: [], budget_items: [], budget_incomes: [] };
    expect((await call({ from: NOV, to: DEC }, 's2')).status).toBe(404);

    const { status } = await call({ from: NOV, to: DEC }, 's1');
    expect(status).toBe(201);
    expect(sheets.s2.budgets).toHaveLength(0);
    expect(sheets.s2.budget_items).toHaveLength(0);
    expect(sheets.s1.budgets).toHaveLength(2);
  });
});

describe('shiftExpectedDate', () => {
  it('keeps the day, clamps to month end, handles leap years and blanks', () => {
    expect(shiftExpectedDate('2026-11-15', 2026, 12)).toBe('2026-12-15');
    expect(shiftExpectedDate('2026-01-31', 2026, 4)).toBe('2026-04-30');
    expect(shiftExpectedDate('2027-12-31T00:00:00.000Z', 2028, 2)).toBe(
      '2028-02-29'
    );
    expect(shiftExpectedDate(new Date('2026-03-05T00:00:00Z'), 2026, 6)).toBe(
      '2026-06-05'
    );
    expect(shiftExpectedDate('', 2026, 1)).toBeNull();
    expect(shiftExpectedDate(null, 2026, 1)).toBeNull();
    expect(shiftExpectedDate('garbage', 2026, 1)).toBeNull();
  });
});

describe('budgets router', () => {
  it('registers POST /copy before the /:id routes', () => {
    jest.isolateModules(() => {
      jest.doMock('../src/middleware/auth', () => ({
        authenticateToken: jest.fn(),
      }));
      jest.doMock('../src/middleware/warmCache', () => ({
        warmCache: jest.fn(),
      }));
      const router = require('../src/routes/budgets').default;
      const paths: string[] = router.stack
        .filter((l: any) => l.route)
        .map((l: any) => l.route.path);
      const copyAt = paths.indexOf('/copy');
      expect(copyAt).toBeGreaterThanOrEqual(0);
      expect(copyAt).toBeLessThan(paths.indexOf('/:id'));
    });
  });
});
