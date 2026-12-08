import {
  dueOccurrences,
  firstIndexAfter,
  isValidSchedule,
  nextOccurrence,
  occurrence,
  Frequency,
  ScheduleRule,
} from '../src/controllers/recurring/schedule';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const f = (date: Date) => date.toISOString().slice(0, 10);
const series = (start: string, freq: Frequency, count: number) =>
  Array.from({ length: count }, (_, n) => f(occurrence(d(start), freq, n)));
const rule = (over: Partial<ScheduleRule> = {}): ScheduleRule => ({
  frequency: 'monthly',
  start_date: '2026-01-31',
  end_date: null,
  last_generated_date: null,
  ...over,
});

describe('occurrence', () => {
  it('weekly adds 7 days, across months and years', () => {
    expect(series('2026-12-22', 'weekly', 3)).toEqual([
      '2026-12-22',
      '2026-12-29',
      '2027-01-05',
    ]);
  });

  it('monthly on the 31st falls back to the last day and does not drift', () => {
    expect(series('2026-01-31', 'monthly', 5)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
    // Leap year.
    expect(series('2028-01-31', 'monthly', 3)).toEqual([
      '2028-01-31',
      '2028-02-29',
      '2028-03-31',
    ]);
  });

  it('monthly on the 29th and 30th', () => {
    expect(series('2026-01-29', 'monthly', 3)).toEqual([
      '2026-01-29',
      '2026-02-28',
      '2026-03-29',
    ]);
    expect(series('2026-01-30', 'monthly', 3)).toEqual([
      '2026-01-30',
      '2026-02-28',
      '2026-03-30',
    ]);
  });

  it('monthly rolls over December', () => {
    expect(series('2026-11-15', 'monthly', 3)).toEqual([
      '2026-11-15',
      '2026-12-15',
      '2027-01-15',
    ]);
    expect(f(occurrence(d('2026-11-15'), 'monthly', 26))).toBe('2029-01-15');
  });

  it('yearly Feb 29 falls back to Feb 28, back to 29 in leap years', () => {
    expect(series('2028-02-29', 'yearly', 5)).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ]);
  });
});

describe('firstIndexAfter', () => {
  const start = d('2026-01-31');

  it('is 0 without a last date or before the start', () => {
    expect(firstIndexAfter(start, 'monthly', null)).toBe(0);
    expect(firstIndexAfter(start, 'monthly', d('2025-12-31'))).toBe(0);
  });

  it('is the next index on and between occurrences', () => {
    expect(firstIndexAfter(start, 'monthly', d('2026-01-31'))).toBe(1);
    expect(firstIndexAfter(start, 'monthly', d('2026-02-27'))).toBe(1);
    expect(firstIndexAfter(start, 'monthly', d('2026-02-28'))).toBe(2);
    expect(firstIndexAfter(start, 'monthly', d('2026-03-30'))).toBe(2);
    const weekly = d('2026-12-01');
    expect(firstIndexAfter(weekly, 'weekly', d('2026-12-01'))).toBe(1);
    expect(firstIndexAfter(weekly, 'weekly', d('2026-12-07'))).toBe(1);
    expect(firstIndexAfter(weekly, 'weekly', d('2026-12-08'))).toBe(2);
    const yearly = d('2028-02-29');
    expect(firstIndexAfter(yearly, 'yearly', d('2029-02-27'))).toBe(1);
    expect(firstIndexAfter(yearly, 'yearly', d('2029-02-28'))).toBe(2);
  });

  it('agrees with a brute-force walk', () => {
    for (const freq of ['weekly', 'monthly', 'yearly'] as Frequency[]) {
      for (const s of ['2024-02-29', '2026-01-31', '2026-03-15']) {
        const startDay = d(s);
        for (let i = -3; i < 800; i += 7) {
          const after = new Date(startDay.getTime() + i * 86_400_000);
          let n = 0;
          while (occurrence(startDay, freq, n) <= after) n += 1;
          expect(firstIndexAfter(startDay, freq, after)).toBe(n);
        }
      }
    }
  });
});

describe('nextOccurrence', () => {
  it('is the start before anything was generated', () => {
    expect(nextOccurrence(rule())).toBe('2026-01-31');
  });

  it('is the one after last_generated_date', () => {
    expect(nextOccurrence(rule({ last_generated_date: '2026-02-28' }))).toBe(
      '2026-03-31'
    );
  });

  it('is null past end_date, and end_date itself still counts', () => {
    expect(
      nextOccurrence(
        rule({ last_generated_date: '2026-02-28', end_date: '2026-03-30' })
      )
    ).toBeNull();
    expect(
      nextOccurrence(
        rule({ last_generated_date: '2026-02-28', end_date: '2026-03-31' })
      )
    ).toBe('2026-03-31');
  });

  it('is null for dates that do not parse', () => {
    expect(nextOccurrence(rule({ start_date: '2026-02-30' }))).toBeNull();
    expect(isValidSchedule(rule({ end_date: 'soon' }))).toBe(false);
    expect(isValidSchedule(rule({ last_generated_date: 'x' }))).toBe(false);
    expect(
      isValidSchedule(rule({ frequency: 'daily' as unknown as Frequency }))
    ).toBe(false);
    expect(isValidSchedule(rule())).toBe(true);
  });
});

describe('dueOccurrences', () => {
  const today = d('2026-12-08');

  it('lists every due day up to today, inclusive', () => {
    expect(
      dueOccurrences(
        rule({ frequency: 'weekly', start_date: '2026-11-17' }),
        today,
        366
      )
    ).toEqual({
      days: ['2026-11-17', '2026-11-24', '2026-12-01', '2026-12-08'],
      more: false,
    });
  });

  it('starts after last_generated_date and stops at end_date', () => {
    expect(
      dueOccurrences(
        rule({
          start_date: '2026-06-30',
          last_generated_date: '2026-08-30',
          end_date: '2026-10-30',
        }),
        today,
        366
      )
    ).toEqual({ days: ['2026-09-30', '2026-10-30'], more: false });
  });

  it('is empty for a future start', () => {
    expect(
      dueOccurrences(rule({ start_date: '2026-12-09' }), today, 366).days
    ).toEqual([]);
  });

  it('caps at the limit and says there is more', () => {
    const r = rule({ frequency: 'weekly', start_date: '2019-01-01' });
    const due = dueOccurrences(r, today, 366);
    expect(due.days).toHaveLength(366);
    expect(due.more).toBe(true);
    const next = dueOccurrences(
      { ...r, last_generated_date: due.days[365] },
      today,
      366
    );
    expect(next.days[0]).toBe(
      f(new Date(d(due.days[365]).getTime() + 7 * 86_400_000))
    );
    // Exactly at the limit is not "more".
    const exact = dueOccurrences(
      rule({ frequency: 'weekly', start_date: '2026-11-17' }),
      today,
      4
    );
    expect(exact).toEqual({ days: expect.any(Array), more: false });
    expect(exact.days).toHaveLength(4);
    expect(dueOccurrences(r, today, 0)).toEqual({ days: [], more: false });
  });
});
