import {
  countDays,
  formatSummary,
  formatTrigger,
  isInRange,
  monthRange,
  periodLabel,
  previousRange,
  presetRange,
  wholeMonthOf,
} from '@/lib/date-range';
import { startOfPeriod, transactionsInRange } from '@/lib/transaction-stats';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const NOW = new Date(2026, 11, 8, 15, 30); // Tue 8 Dec 2026, 15:30

describe('presetRange', () => {
  it('this month and last month cover whole months', () => {
    expect(presetRange('this-month', NOW)).toEqual({
      preset: 'this-month',
      from: d(2026, 12, 1),
      to: d(2026, 12, 31),
    });
    const last = presetRange('last-month', NOW);
    expect(last.from).toEqual(d(2026, 11, 1));
    expect(last.to).toEqual(d(2026, 11, 30));
  });

  it('last month crosses the year boundary in January', () => {
    const r = presetRange('last-month', new Date(2027, 0, 10));
    expect(r.from).toEqual(d(2026, 12, 1));
    expect(r.to).toEqual(d(2026, 12, 31));
  });

  it('"last N days" includes today and spans exactly N days', () => {
    for (const [id, n] of [
      ['last-7', 7],
      ['last-30', 30],
      ['last-60', 60],
      ['last-90', 90],
    ] as const) {
      const r = presetRange(id, NOW);
      expect(r.to).toEqual(d(2026, 12, 8));
      expect(countDays(r.from!, r.to!)).toBe(n);
    }
  });

  it('today is a single day and all time has no bounds', () => {
    const today = presetRange('today', NOW);
    expect(today.from).toEqual(today.to);
    expect(presetRange('all', NOW)).toEqual({
      preset: 'all',
      from: null,
      to: null,
    });
  });
});

describe('countDays', () => {
  it('is inclusive and handles leap years', () => {
    expect(countDays(d(2026, 12, 1), d(2026, 12, 8))).toBe(8);
    expect(countDays(d(2028, 2, 1), d(2028, 2, 29))).toBe(29);
    expect(countDays(d(2026, 3, 1), d(2026, 3, 31))).toBe(31); // across DST
  });
});

describe('isInRange', () => {
  const dec = monthRange(2026, 12);
  it('includes both end days whatever the time of day', () => {
    expect(isInRange(new Date(2026, 11, 1, 0, 0), dec)).toBe(true);
    expect(isInRange(new Date(2026, 11, 31, 23, 59), dec)).toBe(true);
    expect(isInRange(new Date(2027, 0, 1, 0, 1), dec)).toBe(false);
    expect(isInRange(new Date(2026, 10, 30, 23, 59), dec)).toBe(false);
  });
  it('accepts ISO strings, rejects junk, and all time matches everything', () => {
    expect(isInRange(new Date(2026, 11, 5).toISOString(), dec)).toBe(true);
    expect(isInRange('not a date', dec)).toBe(false);
    expect(isInRange('1999-01-01', presetRange('all'))).toBe(true);
  });
});

describe('wholeMonthOf', () => {
  it('detects exact calendar months only', () => {
    expect(wholeMonthOf(monthRange(2028, 2))).toEqual({ year: 2028, month: 2 });
    expect(wholeMonthOf(presetRange('last-30', NOW))).toBeNull();
    expect(wholeMonthOf(presetRange('all'))).toBeNull();
  });
});

describe('formatting', () => {
  it('formats the trigger like the design', () => {
    expect(
      formatTrigger({
        preset: 'custom',
        from: d(2026, 12, 1),
        to: d(2026, 12, 8),
      })
    ).toBe('01 Dec, 2026 - 08 Dec, 2026');
    expect(formatTrigger(presetRange('today', NOW))).toBe('08 Dec, 2026');
    expect(formatTrigger(presetRange('all'))).toBe('All time');
  });

  it('formats the footer summary', () => {
    expect(formatSummary(d(2026, 12, 1), d(2026, 12, 8))).toBe(
      'Dec 1 – Dec 8, 2026 · 8 days'
    );
    expect(formatSummary(d(2026, 12, 28), d(2027, 1, 3))).toBe(
      'Dec 28, 2026 – Jan 3, 2027 · 7 days'
    );
    expect(formatSummary(d(2026, 12, 8), d(2026, 12, 8))).toBe(
      'Dec 8, 2026 · 1 day'
    );
    expect(formatSummary(null, null)).toBe('All time');
  });
});

describe('startOfPeriod weekly', () => {
  it('starts weeks on Monday', () => {
    // Sunday 6 Dec 2026 belongs to the week of Monday 30 Nov.
    expect(startOfPeriod('weekly', new Date(2026, 11, 6, 12))).toEqual(
      d(2026, 11, 30)
    );
    expect(startOfPeriod('weekly', new Date(2026, 11, 7, 9))).toEqual(
      d(2026, 12, 7)
    );
  });
});

describe('previousRange', () => {
  it('is the month before for a whole month, across the year boundary', () => {
    const prev = previousRange(monthRange(2026, 1));
    expect(prev).toEqual({
      preset: 'custom',
      from: new Date(2025, 11, 1),
      to: new Date(2025, 11, 31),
    });
  });

  it('is the same number of days right before any other range', () => {
    const prev = previousRange({
      preset: 'last-7',
      from: new Date(2026, 2, 1),
      to: new Date(2026, 2, 7),
    });
    expect(prev).toEqual({
      preset: 'custom',
      from: new Date(2026, 1, 22),
      to: new Date(2026, 1, 28),
    });
  });

  it('has nothing before all time', () => {
    expect(previousRange(presetRange('all'))).toBeNull();
  });
});

describe('periodLabel', () => {
  it('names months, all time, and other ranges', () => {
    expect(periodLabel(monthRange(2026, 12))).toBe('December 2026');
    expect(periodLabel(presetRange('all'))).toBe('all time');
    expect(
      periodLabel({
        preset: 'custom',
        from: new Date(2026, 11, 1),
        to: new Date(2026, 11, 8),
      })
    ).toBe('01 Dec, 2026 - 08 Dec, 2026');
  });
});

describe('transactionsInRange', () => {
  const tx = (id: string, date: string) =>
    ({ id, name: id, amount: 1, date }) as never;
  const list = [tx('a', '2026-11-30T23:00:00'), tx('b', '2026-12-01T00:10:00')];

  it('keeps inclusive local days, and everything for all time', () => {
    expect(
      transactionsInRange(list, monthRange(2026, 12)).map(
        (t: { id: string }) => t.id
      )
    ).toEqual(['b']);
    expect(transactionsInRange(list, presetRange('all'))).toHaveLength(2);
  });
});
