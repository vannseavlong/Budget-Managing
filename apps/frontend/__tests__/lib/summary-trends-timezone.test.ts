/**
 * @jest-environment ./test-utils/jsdom-timezone-environment.js
 * @jest-environment-options {"timezone": "Asia/Tokyo"}
 */
import {
  biggestChanges,
  budgetVsActual,
  categoryTrend,
  monthWindowRange,
} from '@/lib/summary-trends';
import type { Transaction } from '@/types/transactions';

// 20:00 UTC on 30 Nov is 05:00 on 1 Dec in Tokyo (UTC+9).
const edge: Transaction = {
  id: 'edge',
  name: 'Edge',
  amount: 10,
  category_id: 'food',
  category_name: 'Food',
  date: '2026-11-30T20:00:00Z',
  user_id: 'u',
};

describe('summary trends in a UTC+9 timezone', () => {
  const dec = { year: 2026, month: 12 };

  it('puts a transaction in its local month', () => {
    const { rows } = categoryTrend([edge], dec);
    expect(rows[4].total).toBe(0); // November
    expect(rows[5].total).toBe(10); // December
  });

  it('counts it as this month for budget vs actual and changes', () => {
    expect(
      budgetVsActual(
        [{ category_id: 'food', category_name: 'Food', amount: 50 }],
        [edge],
        dec
      ).rows[0]
    ).toEqual({ name: 'Food', budget: 50, actual: 10, variance: 40 });
    expect(biggestChanges([edge], dec)[0]).toMatchObject({
      current: 10,
      previous: 0,
    });
  });

  it('loads from local midnight, which is the previous day in UTC', () => {
    expect(monthWindowRange(dec, 6).date_from).toBe('2026-06-30T15:00:00.000Z');
    expect(monthWindowRange(dec, 6).date_to).toBe('2026-12-31T14:59:59.999Z');
  });
});
