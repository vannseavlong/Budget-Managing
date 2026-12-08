import {
  incomeStatus,
  sumIncomes,
  toBudgetIncomeResponse,
} from '../src/controllers/budgets/mappers';
import {
  createIncomeSchema,
  updateIncomeSchema,
} from '../src/controllers/budgets/types';

describe('income status', () => {
  it('reads rows written before the status column as received', () => {
    expect(incomeStatus({})).toBe('received');
    expect(incomeStatus({ status: '' })).toBe('received');
    expect(incomeStatus({ status: 'bogus' })).toBe('received');
    expect(incomeStatus({ status: 'pending' })).toBe('pending');
  });

  it('sums received and pending separately, excluding cancelled', () => {
    const sum = sumIncomes([
      { amount: 1000 }, // legacy row -> received
      { amount: '250.5', status: 'received' },
      { amount: 400, status: 'pending' },
      { amount: 999, status: 'cancelled' },
      { amount: 'not a number', status: 'pending' },
    ]);
    expect(sum).toEqual({ total: 1250.5, received: 1250.5, pending: 400 });
  });

  it('keeps total equal to the old all-rows sum for legacy data', () => {
    const legacy = [{ amount: 100 }, { amount: 50 }];
    expect(sumIncomes(legacy).total).toBe(150);
  });

  it('maps status and a date-only expected_date into the response', () => {
    const res = toBudgetIncomeResponse(
      {
        _id: 'i1',
        year: 2026,
        month: 12,
        amount: 10,
        status: 'pending',
        expected_date: '2026-12-25T00:00:00.000Z',
      },
      'a@x.io'
    );
    expect(res.status).toBe('pending');
    expect(res.expected_date).toBe('2026-12-25');
    expect(res.source).toBe('');

    const legacy = toBudgetIncomeResponse(
      { _id: 'i2', year: 2026, month: 12, amount: 10 },
      'a@x.io'
    );
    expect(legacy.status).toBe('received');
    expect(legacy.expected_date).toBeNull();
  });
});

describe('income request validation', () => {
  const base = { year: 2026, month: 12, amount: 100 };

  it('defaults status to received on create', () => {
    expect(createIncomeSchema.parse(base).status).toBe('received');
  });

  it('rejects unknown statuses and malformed dates', () => {
    expect(() =>
      createIncomeSchema.parse({ ...base, status: 'partial' })
    ).toThrow();
    expect(() =>
      createIncomeSchema.parse({ ...base, expected_date: '25/12/2026' })
    ).toThrow();
    for (const bad of [
      '2026-13-45',
      '2026-02-30',
      '2026-04-31',
      '0000-01-01',
    ]) {
      expect(() =>
        createIncomeSchema.parse({ ...base, expected_date: bad })
      ).toThrow();
    }
    expect(
      createIncomeSchema.parse({ ...base, expected_date: '2028-02-29' })
        .expected_date
    ).toBe('2028-02-29');
    expect(
      createIncomeSchema.parse({ ...base, expected_date: null }).expected_date
    ).toBeNull();
  });

  it('leaves status untouched on update when omitted, and allows clearing the date', () => {
    expect(updateIncomeSchema.parse(base).status).toBeUndefined();
    expect(
      updateIncomeSchema.parse({ ...base, expected_date: null }).expected_date
    ).toBeNull();
  });
});
