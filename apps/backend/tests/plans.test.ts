import {
  formatDay,
  normalizeStartDate,
  overlapsRange,
  parseDay,
  periodEnd,
} from '../src/controllers/plans/planDates';

const rows: Record<string, any>[] = [];
const table = {
  findMany: jest.fn(async (opts?: { where?: Record<string, unknown> }) =>
    rows.filter((r) =>
      Object.entries(opts?.where ?? {}).every(([k, v]) => r[k] === v)
    )
  ),
  findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
    rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v))
  ),
  create: jest.fn(async (data: Record<string, unknown>) => {
    const row = { _id: `p${rows.length + 1}`, ...data };
    rows.push(row);
    return row;
  }),
  update: jest.fn(
    async ({ where, data }: { where: { _id: string }; data: object }) => {
      const row = rows.find((r) => r._id === where._id)!;
      Object.assign(row, data);
      return 1;
    }
  ),
  delete: jest.fn(async ({ where }: { where: { _id: string } }) => {
    rows.splice(
      rows.findIndex((r) => r._id === where._id),
      1
    );
    return 1;
  }),
};

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async () => table),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { getPlans, upsertPlan, deletePlan } from '../src/controllers/plans';

function mockRes() {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}
const user = { email: 'a@x.io', spreadsheetId: 'sheet1' };
const req = (extra: object) => ({ user, ...extra }) as any;
const day = (s: string) => parseDay(s)!;

beforeEach(() => {
  rows.length = 0;
  jest.clearAllMocks();
});

describe('planDates', () => {
  it('rejects malformed and impossible dates', () => {
    expect(parseDay('2026-02-30')).toBeNull();
    expect(parseDay('2026-2-3')).toBeNull();
    expect(parseDay('2028-02-29')).not.toBeNull();
  });

  it('normalises to day / Monday / 1st of month', () => {
    // 2026-12-06 is a Sunday: its week starts Monday 2026-11-30.
    expect(formatDay(normalizeStartDate('week', day('2026-12-06')))).toBe(
      '2026-11-30'
    );
    expect(formatDay(normalizeStartDate('week', day('2026-11-30')))).toBe(
      '2026-11-30'
    );
    expect(formatDay(normalizeStartDate('month', day('2026-12-31')))).toBe(
      '2026-12-01'
    );
    expect(formatDay(normalizeStartDate('day', day('2026-12-08')))).toBe(
      '2026-12-08'
    );
  });

  it('normalises a week across the year boundary', () => {
    expect(formatDay(normalizeStartDate('week', day('2027-01-01')))).toBe(
      '2026-12-28'
    );
  });

  it('computes inclusive period ends, including February', () => {
    expect(formatDay(periodEnd('month', day('2028-02-01')))).toBe('2028-02-29');
    expect(formatDay(periodEnd('week', day('2026-11-30')))).toBe('2026-12-06');
  });

  it('includes a week that started before the range', () => {
    expect(
      overlapsRange(
        'week',
        day('2026-11-30'),
        day('2026-12-01'),
        day('2026-12-31')
      )
    ).toBe(true);
    expect(
      overlapsRange(
        'week',
        day('2026-11-23'),
        day('2026-12-01'),
        day('2026-12-31')
      )
    ).toBe(false);
    expect(
      overlapsRange(
        'month',
        day('2026-11-01'),
        day('2026-11-30'),
        day('2026-11-30')
      )
    ).toBe(true);
  });
});

describe('POST /plans (upsert)', () => {
  it('creates once, then updates the same normalised period', async () => {
    const res1 = mockRes();
    await upsertPlan(
      req({ body: { period: 'week', start_date: '2026-12-03', amount: 100 } }),
      res1
    );
    expect(res1.status).toHaveBeenCalledWith(201);
    expect(rows[0].start_date).toBe('2026-11-30');

    const res2 = mockRes();
    await upsertPlan(
      req({ body: { period: 'week', start_date: '2026-12-06', amount: 150 } }),
      res2
    );
    expect(res2.status).toHaveBeenCalledWith(200);
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(150);
  });

  it('keeps different periods on the same day apart', async () => {
    await upsertPlan(
      req({ body: { period: 'day', start_date: '2026-12-01', amount: 10 } }),
      mockRes()
    );
    await upsertPlan(
      req({ body: { period: 'month', start_date: '2026-12-01', amount: 900 } }),
      mockRes()
    );
    expect(rows).toHaveLength(2);
  });

  it('rejects bad input with 400', async () => {
    for (const body of [
      { period: 'year', start_date: '2026-12-01', amount: 1 },
      { period: 'day', start_date: '2026-12-32', amount: 1 },
      { period: 'day', start_date: '2026-12-01', amount: -1 },
    ]) {
      const res = mockRes();
      await upsertPlan(req({ body }), res);
      expect(res.status).toHaveBeenCalledWith(400);
    }
    expect(table.create).not.toHaveBeenCalled();
  });
});

describe('duplicate rows from a save race', () => {
  it('upsert updates one row and removes the extras', async () => {
    rows.push(
      { _id: 'x1', period: 'day', start_date: '2026-12-01', amount: 1 },
      { _id: 'x2', period: 'day', start_date: '2026-12-01', amount: 2 }
    );
    const res = mockRes();
    await upsertPlan(
      req({ body: { period: 'day', start_date: '2026-12-01', amount: 9 } }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(rows).toEqual([expect.objectContaining({ _id: 'x1', amount: 9 })]);
  });

  it('GET shows only the newest of duplicates', async () => {
    rows.push(
      {
        _id: 'old',
        period: 'day',
        start_date: '2026-12-01',
        amount: 1,
        _updated_at: '2026-12-01T10:00:00Z',
      },
      {
        _id: 'new',
        period: 'day',
        start_date: '2026-12-01',
        amount: 2,
        _updated_at: '2026-12-01T11:00:00Z',
      }
    );
    const res = mockRes();
    await getPlans(
      req({ query: { from: '2026-12-01', to: '2026-12-31' } }),
      res
    );
    expect(res.json.mock.calls[0][0].data.map((p: any) => p.id)).toEqual([
      'new',
    ]);
  });

  it('returns 404 if the row vanished between update and re-read', async () => {
    rows.push({ _id: 'v', period: 'day', start_date: '2026-12-02', amount: 1 });
    table.update.mockImplementationOnce(async () => {
      rows.length = 0;
      return 1;
    });
    const res = mockRes();
    await upsertPlan(
      req({ body: { period: 'day', start_date: '2026-12-02', amount: 3 } }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('GET /plans', () => {
  beforeEach(() => {
    rows.push(
      { _id: 'a', period: 'month', start_date: '2026-12-01', amount: 900 },
      { _id: 'b', period: 'week', start_date: '2026-11-30', amount: 200 },
      { _id: 'c', period: 'day', start_date: '2026-11-15', amount: 5 },
      { _id: 'd', period: 'day', start_date: '2027-01-01', amount: 5 }
    );
  });

  it('returns plans overlapping the range, sorted by start', async () => {
    const res = mockRes();
    await getPlans(
      req({ query: { from: '2026-12-01', to: '2026-12-31' } }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(200);
    const ids = res.json.mock.calls[0][0].data.map((p: any) => p.id);
    expect(ids).toEqual(['b', 'a']);
  });

  it('400s on missing, reversed or too-long ranges', async () => {
    for (const query of [
      { from: '2026-12-01' },
      { from: '2026-12-31', to: '2026-12-01' },
      { from: '2025-01-01', to: '2026-12-31' },
    ]) {
      const res = mockRes();
      await getPlans(req({ query }), res);
      expect(res.status).toHaveBeenCalledWith(400);
    }
  });
});

describe('DELETE /plans/:id', () => {
  it('deletes an existing plan and 404s an unknown one', async () => {
    rows.push({ _id: 'a', period: 'day', start_date: '2026-12-01', amount: 1 });
    const ok = mockRes();
    await deletePlan(req({ params: { id: 'a' } }), ok);
    expect(ok.status).toHaveBeenCalledWith(200);
    expect(rows).toHaveLength(0);

    const missing = mockRes();
    await deletePlan(req({ params: { id: 'zzz' } }), missing);
    expect(missing.status).toHaveBeenCalledWith(404);
  });
});
