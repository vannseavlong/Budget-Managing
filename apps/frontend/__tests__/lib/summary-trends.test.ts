import {
  biggestChanges,
  budgetVsActual,
  categoryTrend,
  monthWindowRange,
  OTHER_COLOR,
  trailingMonths,
} from '@/lib/summary-trends';
import type { Transaction } from '@/types/transactions';

let seq = 0;
const tx = (
  category: string,
  amount: number,
  date: Date,
  category_id = `id-${category}`
): Transaction => ({
  id: String(++seq),
  name: `Item ${seq}`,
  amount,
  category_id,
  category_name: category,
  date: date.toISOString(),
  user_id: 'u',
});

// Local noon on a day, so the local month is unambiguous in any timezone
const day = (y: number, m: number, d = 15) => new Date(y, m - 1, d, 12);

describe('trailingMonths', () => {
  it('returns months oldest first across a year boundary', () => {
    expect(trailingMonths({ year: 2027, month: 2 }, 4)).toEqual([
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
  });
});

describe('monthWindowRange', () => {
  it('spans local midnight of the first month to the end of the last', () => {
    const { date_from, date_to } = monthWindowRange(
      { year: 2026, month: 12 },
      6
    );
    expect(new Date(date_from)).toEqual(new Date(2026, 6, 1));
    expect(new Date(date_to)).toEqual(new Date(2026, 11, 31, 23, 59, 59, 999));
  });
});

describe('categoryTrend', () => {
  it('buckets by month and keeps empty months as zero rows', () => {
    const { rows, series } = categoryTrend(
      [
        tx('Food', 10, day(2026, 12, 1)),
        tx('Food', 5, day(2026, 12, 31)),
        tx('Rent', 100, day(2026, 9)),
        // outside the window
        tx('Food', 999, day(2026, 6, 30)),
        tx('Food', 999, day(2027, 1, 1)),
      ],
      { year: 2026, month: 12 }
    );

    expect(rows.map((r) => `${r.year}-${r.month}`)).toEqual([
      '2026-7',
      '2026-8',
      '2026-9',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(rows.map((r) => r.label)).toEqual([
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
    expect(rows[5].fullLabel).toBe('December 2026');
    expect(series.map((s) => s.name)).toEqual(['Rent', 'Food']);
    expect(rows.map((r) => r.total)).toEqual([0, 0, 100, 0, 0, 15]);
    expect(rows[5].c1).toBe(15);
    expect(rows[2].c0).toBe(100);
    expect(rows[0].c0).toBe(0);
  });

  it('keeps the top 5 categories over the window and folds the rest into Other', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const txs = names.map((n, i) =>
      tx(n, 70 - i * 10, day(2026, 11 + (i % 2)))
    );
    const { series, rows } = categoryTrend(txs, { year: 2026, month: 12 });

    expect(series.map((s) => s.name)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      'Other',
    ]);
    expect(series.map((s) => s.color)).toEqual([
      'var(--chart-1)',
      'var(--chart-2)',
      'var(--chart-3)',
      'var(--chart-4)',
      'var(--chart-5)',
      OTHER_COLOR,
    ]);
    // F (20) is in December, G (10) in November
    expect(rows[5].other).toBe(20);
    expect(rows[4].other).toBe(10);
  });

  it('has no series when nothing was spent, and no Other with few categories', () => {
    expect(categoryTrend([], { year: 2026, month: 12 }).series).toEqual([]);
    const { series } = categoryTrend([tx('Food', 1, day(2026, 12))], {
      year: 2026,
      month: 12,
    });
    expect(series.map((s) => s.key)).toEqual(['c0']);
  });

  it('uses safe keys for names with dots and groups missing names', () => {
    const missing = { ...tx('x', 4, day(2026, 12)), category_name: undefined };
    const { series, rows } = categoryTrend(
      [tx('a.b', 5, day(2026, 12)), missing],
      { year: 2026, month: 12 }
    );
    expect(series).toEqual([
      expect.objectContaining({ key: 'c0', name: 'a.b' }),
      expect.objectContaining({ key: 'c1', name: 'Uncategorized' }),
    ]);
    expect(rows[5].c0).toBe(5);
  });

  it('skips transactions with an unparseable date', () => {
    const bad = { ...tx('Food', 5, day(2026, 12)), date: 'not a date' };
    expect(categoryTrend([bad], { year: 2026, month: 12 }).series).toEqual([]);
  });
});

describe('budgetVsActual', () => {
  const ref = { year: 2026, month: 12 };

  it('matches by category id, then name, and lists unbudgeted spending', () => {
    const result = budgetVsActual(
      [
        { category_id: 'food', category_name: 'Food', amount: 100 },
        { category_id: 'rent', category_name: 'Rent', amount: 500 },
        { category_id: '', category_name: 'Fun', amount: 50 },
      ],
      [
        tx('Groceries (renamed)', 120, day(2026, 12), 'food'),
        tx('fun', 20, day(2026, 12), 'other-id'),
        tx('Taxi', 30, day(2026, 12)),
        tx('Food', 999, day(2026, 11), 'food'),
      ],
      ref
    );

    expect(result.rows).toEqual([
      { name: 'Rent', budget: 500, actual: 0, variance: 500 },
      { name: 'Food', budget: 100, actual: 120, variance: -20 },
      { name: 'Fun', budget: 50, actual: 20, variance: 30 },
      { name: 'Taxi', budget: null, actual: 30, variance: null },
    ]);
    expect(result.totalBudget).toBe(650);
    // Totals pair budgets with budgeted spending; Taxi is reported apart
    expect(result.budgetedActual).toBe(140);
    expect(result.unbudgetedActual).toBe(30);
  });

  it('keeps the id of an item merged into another by name', () => {
    const result = budgetVsActual(
      [
        { category_id: 'A', category_name: 'Food', amount: 100 },
        { category_id: 'B', category_name: 'food', amount: 50 },
      ],
      [tx('Groceries', 40, day(2026, 12), 'B')],
      ref
    );
    expect(result.rows).toEqual([
      { name: 'Food', budget: 150, actual: 40, variance: 110 },
    ]);
    expect(result.unbudgetedActual).toBe(0);
  });

  it('adds up duplicate items for the same category', () => {
    const result = budgetVsActual(
      [
        { category_id: 'food', category_name: 'Food', amount: 100 },
        { category_id: 'food', category_name: 'Food', amount: '50' as never },
      ],
      [],
      ref
    );
    expect(result.rows).toEqual([
      { name: 'Food', budget: 150, actual: 0, variance: 150 },
    ]);
  });

  it('is empty without items or spending', () => {
    expect(budgetVsActual([], [], ref)).toEqual({
      rows: [],
      totalBudget: 0,
      budgetedActual: 0,
      unbudgetedActual: 0,
    });
  });
});

describe('biggestChanges', () => {
  it('returns the top 3 changes by size, up or down, against last month', () => {
    const changes = biggestChanges(
      [
        tx('Food', 100, day(2026, 11)),
        tx('Food', 40, day(2026, 12)),
        tx('Rent', 500, day(2026, 11)),
        tx('Rent', 500, day(2026, 12)),
        tx('Taxi', 80, day(2026, 12)),
        tx('Fun', 10, day(2026, 11)),
        tx('Fun', 15, day(2026, 12)),
        tx('Gifts', 30, day(2026, 11)),
      ],
      { year: 2026, month: 12 }
    );

    expect(changes).toEqual([
      { name: 'Taxi', current: 80, previous: 0, change: 80, percent: null },
      { name: 'Food', current: 40, previous: 100, change: -60, percent: -60 },
      { name: 'Gifts', current: 0, previous: 30, change: -30, percent: -100 },
    ]);
  });

  it('compares January with the December before it', () => {
    const changes = biggestChanges(
      [tx('Food', 10, day(2026, 12)), tx('Food', 30, day(2027, 1))],
      { year: 2027, month: 1 }
    );
    expect(changes).toEqual([
      expect.objectContaining({ name: 'Food', change: 20, percent: 200 }),
    ]);
  });

  it('is empty when nothing changed', () => {
    expect(
      biggestChanges(
        [tx('Food', 10, day(2026, 11)), tx('Food', 10, day(2026, 12))],
        { year: 2026, month: 12 }
      )
    ).toEqual([]);
  });
});
