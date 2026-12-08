import {
  dayKey,
  daysInMonth,
  findPlan,
  hasPlanBetween,
  indexPlans,
  monthGrid,
  parseDayKey,
  periodStartKey,
  planPercent,
  planTone,
  plannedBetween,
  resolveDailyPlan,
  spentBetween,
  spentByDay,
  startOfWeek,
  transactionDayKey,
  type PlanLike,
} from '../../lib/plan-math';

const d = (key: string) => parseDayKey(key);
const plan = (
  period: PlanLike['period'],
  start_date: string,
  amount: number,
  extra: Partial<PlanLike> = {}
): PlanLike => ({ period, start_date, amount, ...extra });

describe('calendar helpers', () => {
  it('formats and parses local day keys', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(parseDayKey('2026-12-08')).toEqual(new Date(2026, 11, 8));
  });

  it('knows month lengths, including leap years', () => {
    expect(daysInMonth(2026, 0)).toBe(31);
    expect(daysInMonth(2026, 3)).toBe(30);
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2100, 1)).toBe(28);
    expect(daysInMonth(2000, 1)).toBe(29);
  });

  it('starts weeks on Monday', () => {
    // 2026-12-08 is a Tuesday, 2026-12-13 a Sunday, 2026-12-14 a Monday
    expect(dayKey(startOfWeek(d('2026-12-08')))).toBe('2026-12-07');
    expect(dayKey(startOfWeek(d('2026-12-13')))).toBe('2026-12-07');
    expect(dayKey(startOfWeek(d('2026-12-14')))).toBe('2026-12-14');
    // Across a month and year boundary
    expect(dayKey(startOfWeek(d('2027-01-01')))).toBe('2026-12-28');
  });

  it('normalises period starts like the server does', () => {
    expect(periodStartKey('day', d('2026-12-08'))).toBe('2026-12-08');
    expect(periodStartKey('week', d('2026-12-08'))).toBe('2026-12-07');
    expect(periodStartKey('month', d('2026-12-08'))).toBe('2026-12-01');
  });
});

describe('monthGrid', () => {
  it('lays a month out in Monday-first weeks', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday
    const weeks = monthGrid(2026, 11);
    expect(weeks).toHaveLength(5);
    weeks.forEach((w) => expect(w).toHaveLength(7));
    expect(dayKey(weeks[0][0])).toBe('2026-11-30');
    expect(weeks[0][0].getDay()).toBe(1);
    expect(dayKey(weeks[0][1])).toBe('2026-12-01');
    expect(dayKey(weeks[4][6])).toBe('2027-01-03');
    weeks.forEach((w) => expect(w[6].getDay()).toBe(0));
  });

  it('uses six rows when the month needs them', () => {
    // August 2026 starts on a Saturday and has 31 days
    const weeks = monthGrid(2026, 7);
    expect(weeks).toHaveLength(6);
    expect(dayKey(weeks[0][0])).toBe('2026-07-27');
    expect(dayKey(weeks[5][6])).toBe('2026-09-06');
  });

  it('uses four rows for a February that starts on Monday', () => {
    // February 2027 starts on a Monday and has 28 days
    const weeks = monthGrid(2027, 1);
    expect(weeks).toHaveLength(4);
    expect(dayKey(weeks[0][0])).toBe('2027-02-01');
    expect(dayKey(weeks[3][6])).toBe('2027-02-28');
  });
});

describe('resolveDailyPlan', () => {
  it('returns nothing when no plan covers the day', () => {
    expect(resolveDailyPlan(indexPlans([]), d('2026-12-08'))).toEqual({
      amount: 0,
      source: null,
    });
  });

  it('splits a month plan over the days of that month', () => {
    const idx = indexPlans([
      plan('month', '2026-12-01', 310),
      plan('month', '2026-11-01', 300),
      plan('month', '2028-02-01', 290),
      plan('month', '2026-02-01', 280),
    ]);
    expect(resolveDailyPlan(idx, d('2026-12-31')).amount).toBe(10);
    expect(resolveDailyPlan(idx, d('2026-11-15')).amount).toBe(10);
    expect(resolveDailyPlan(idx, d('2028-02-29')).amount).toBe(10); // leap
    expect(resolveDailyPlan(idx, d('2026-02-10')).amount).toBe(10);
    expect(resolveDailyPlan(idx, d('2026-12-31')).source).toBe('month');
  });

  it('prefers a week plan over the month plan', () => {
    const idx = indexPlans([
      plan('month', '2026-12-01', 310),
      plan('week', '2026-12-07', 70),
    ]);
    expect(resolveDailyPlan(idx, d('2026-12-07'))).toMatchObject({
      amount: 10,
      source: 'week',
    });
    expect(resolveDailyPlan(idx, d('2026-12-13')).source).toBe('week');
    expect(resolveDailyPlan(idx, d('2026-12-14')).source).toBe('month');
  });

  it('prefers a day plan over week and month plans', () => {
    const idx = indexPlans([
      plan('month', '2026-12-01', 310),
      plan('week', '2026-12-07', 70),
      plan('day', '2026-12-08', 25),
    ]);
    expect(resolveDailyPlan(idx, d('2026-12-08'))).toMatchObject({
      amount: 25,
      source: 'day',
    });
  });

  it('treats an explicit zero day plan as a plan', () => {
    const idx = indexPlans([
      plan('month', '2026-12-01', 310),
      plan('day', '2026-12-25', 0),
    ]);
    expect(resolveDailyPlan(idx, d('2026-12-25'))).toMatchObject({
      amount: 0,
      source: 'day',
    });
  });

  it('applies a week plan that crosses into the next month', () => {
    const idx = indexPlans([plan('week', '2026-12-28', 70)]);
    expect(resolveDailyPlan(idx, d('2027-01-03')).amount).toBe(10);
    expect(resolveDailyPlan(idx, d('2027-01-04')).source).toBeNull();
  });

  it('keeps the most recently updated duplicate', () => {
    const idx = indexPlans([
      plan('day', '2026-12-08', 5, { updated_at: '2026-12-01T00:00:00Z' }),
      plan('day', '2026-12-08', 9, { updated_at: '2026-12-02T00:00:00Z' }),
      plan('day', '2026-12-08', 7, { updated_at: '2026-11-30T00:00:00Z' }),
    ]);
    expect(findPlan(idx, 'day', d('2026-12-08'))?.amount).toBe(9);
  });
});

describe('plannedBetween', () => {
  it('sums resolved days without double counting', () => {
    const idx = indexPlans([
      plan('month', '2026-12-01', 310), // 10/day
      plan('week', '2026-12-07', 140), // 20/day, Dec 7-13
      plan('day', '2026-12-08', 100),
    ]);
    // Dec 1-6: 6 * 10, Dec 7-13: 6 * 20 + 100, Dec 14-31: 18 * 10
    expect(plannedBetween(idx, d('2026-12-01'), d('2026-12-31'))).toBeCloseTo(
      60 + 220 + 180
    );
    // A full month plan alone adds back up to itself
    const monthOnly = indexPlans([plan('month', '2028-02-01', 290)]);
    expect(
      plannedBetween(monthOnly, d('2028-02-01'), d('2028-02-29'))
    ).toBeCloseTo(290);
  });

  it('reports whether any plan covers a range', () => {
    const idx = indexPlans([plan('day', '2026-12-08', 5)]);
    expect(hasPlanBetween(idx, d('2026-12-07'), d('2026-12-13'))).toBe(true);
    expect(hasPlanBetween(idx, d('2026-12-14'), d('2026-12-20'))).toBe(false);
  });
});

describe('spending', () => {
  it('groups transactions by local day', () => {
    const local = new Date(2026, 11, 8, 23, 30);
    const spent = spentByDay([
      { date: '2026-12-08', amount: 10 },
      { date: local.toISOString(), amount: 5 },
      { date: '2026-12-09', amount: 2 },
      { date: 'not a date', amount: 99 },
    ]);
    expect(spent.get('2026-12-08')).toBe(15);
    expect(spentBetween(spent, d('2026-12-01'), d('2026-12-31'))).toBe(17);
  });

  it('keeps a bare date on its own day', () => {
    expect(transactionDayKey('2026-12-01')).toBe('2026-12-01');
    expect(transactionDayKey('nope')).toBeNull();
  });
});

describe('planTone', () => {
  it('colours by how much of the plan is used', () => {
    expect(planTone(5, 0, false)).toBe('none');
    expect(planTone(0, 10, true)).toBe('ok');
    expect(planTone(7.9, 10, true)).toBe('ok');
    expect(planTone(8, 10, true)).toBe('warn');
    expect(planTone(10, 10, true)).toBe('warn');
    expect(planTone(10.01, 10, true)).toBe('over');
    expect(planTone(1, 0, true)).toBe('over');
    expect(planTone(0, 0, true)).toBe('ok');
  });

  it('caps the bar at 100%', () => {
    expect(planPercent(5, 10)).toBe(50);
    expect(planPercent(50, 10)).toBe(100);
    expect(planPercent(0, 0)).toBe(0);
  });
});
