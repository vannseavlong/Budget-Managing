import { buildPlanVsActualSeries, dayTicks } from '../../lib/plan-chart';
import type { PlanLike } from '../../lib/plan-math';

const plan = (
  period: PlanLike['period'],
  start_date: string,
  amount: number
): PlanLike => ({ period, start_date, amount });

const tx = (date: string, amount: number) => ({ date, amount });

// "Now" is Tuesday 8 December 2026, mid-day
const NOW = new Date(2026, 11, 8, 15, 30);

describe('buildPlanVsActualSeries', () => {
  it('plans each day on its own: day wins, else week ÷ 7, else month ÷ days', () => {
    const plans = [
      plan('month', '2026-12-01', 310), // 10 a day in December
      plan('week', '2026-12-07', 70), // Mon 7 to Sun 13: 10 a day
      plan('day', '2026-12-08', 25), // replaces the week's 10 on the 8th
    ];
    const { points, hasPlan, monthPlan } = buildPlanVsActualSeries(
      2026,
      11,
      plans,
      [],
      NOW
    );
    expect(hasPlan).toBe(true);
    expect(points).toHaveLength(31);
    expect(points[0]).toMatchObject({ day: 1, date: '2026-12-01' });
    // Each day's own plan, not a running total
    expect(points[5].planned).toBe(10); // 6th: month 310 ÷ 31
    expect(points[6].planned).toBe(10); // 7th: week 70 ÷ 7
    expect(points[7].planned).toBe(25); // 8th: its own day plan
    expect(points[8].planned).toBe(10); // 9th: back to the week
    expect(points[30].planned).toBe(10); // 31st: month again
    expect(monthPlan).toBe(325);
  });

  it('a week starting in the previous month still covers its December days', () => {
    // Mon 30 Nov 2026 to Sun 6 Dec: 7 a day for Dec 1-6
    const { points } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('week', '2026-11-30', 49)],
      [],
      NOW
    );
    expect(points[5].planned).toBe(7); // Sun 6 Dec: last day of that week
    expect(points[6].planned).toBe(0); // Mon 7 Dec: no plan
  });

  it('gives each day its own spending by local day and stops the line at today', () => {
    const transactions = [
      tx('2026-12-01', 12),
      tx(new Date(2026, 11, 1, 20).toISOString(), 3),
      tx('2026-12-08', 5),
      tx('2026-12-20', 100), // after today: never drawn
      tx('2026-11-30', 999), // another month: ignored
    ];
    const { points, todayDay } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('month', '2026-12-01', 310)],
      transactions,
      NOW
    );
    expect(todayDay).toBe(8);
    expect(points[0].actual).toBe(15); // both 1 Dec rows
    expect(points[6].actual).toBe(0); // nothing on the 7th: back down
    expect(points[7].actual).toBe(5);
    expect(points.slice(8).every((p) => p.actual === null)).toBe(true);
  });

  it('shows the whole month for a past month', () => {
    const { points, todayDay, toDate } = buildPlanVsActualSeries(
      2026,
      10,
      [plan('month', '2026-11-01', 300)],
      [tx('2026-11-03', 40), tx('2026-11-30', 10)],
      NOW
    );
    expect(todayDay).toBeNull();
    expect(points).toHaveLength(30);
    expect(points.every((p) => p.actual !== null)).toBe(true);
    expect(points[29]).toMatchObject({ planned: 10, actual: 10 });
    expect(toDate).toMatchObject({
      planned: 300,
      actual: 50,
      through: { date: '2026-11-30' },
    });
  });

  it('draws no spent line for a future month', () => {
    const { points, todayDay } = buildPlanVsActualSeries(
      2027,
      0,
      [plan('month', '2027-01-01', 310)],
      [],
      NOW
    );
    expect(todayDay).toBeNull();
    expect(points.every((p) => p.actual === null)).toBe(true);
  });

  it('rounds to cents so thirds do not leave float noise', () => {
    const { points } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('week', '2026-12-07', 10)],
      [tx('2026-12-01', 0.1), tx('2026-12-01', 0.2)],
      NOW
    );
    expect(points[0].actual).toBe(0.3);
    expect(points[7].planned).toBe(1.43); // 10 ÷ 7, rounded to cents
  });

  it('spreads a month plan over 29 days in a leap-year February', () => {
    const { points, monthPlan } = buildPlanVsActualSeries(
      2028,
      1,
      [plan('month', '2028-02-01', 290)],
      [],
      NOW
    );
    expect(points).toHaveLength(29);
    expect(points[28]).toMatchObject({ date: '2028-02-29', planned: 10 });
    expect(points[0].planned).toBe(10);
    expect(monthPlan).toBe(290);
  });

  it('reports no plan when nothing covers the month', () => {
    const { hasPlan, points } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('day', '2026-11-30', 20), plan('month', '2027-01-01', 100)],
      [],
      NOW
    );
    expect(hasPlan).toBe(false);
    expect(points[30].planned).toBe(0);
  });
});

describe('month totals', () => {
  it('sums the days up to the last one with spending data', () => {
    const { points, toDate } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('month', '2026-12-01', 310)],
      [tx('2026-12-01', 12), tx('2026-12-08', 5), tx('2026-12-20', 100)],
      NOW
    );
    expect(toDate).toEqual({
      through: points[7],
      planned: 80, // 8 days × 10
      actual: 17, // the 20th is after today
    });
  });

  it('is null for a month with no spending data yet', () => {
    const { toDate } = buildPlanVsActualSeries(
      2027,
      0,
      [plan('month', '2027-01-01', 310)],
      [],
      NOW
    );
    expect(toDate).toBeNull();
  });

  it('adds exact daily plans, not the rounded points (no cent drift)', () => {
    // $100 over 31 days is 3.2258… a day; rounded points (3.23) would sum
    // to $100.13 for the month and $25.84 for 8 days.
    const { points, monthPlan, toDate } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('month', '2026-12-01', 100)],
      [],
      NOW
    );
    expect(points[0].planned).toBe(3.23);
    expect(monthPlan).toBe(100);
    expect(toDate?.planned).toBe(25.81);
  });

  it('keeps a week plan of 10 at 10, not 10.01', () => {
    const { monthPlan } = buildPlanVsActualSeries(
      2026,
      11,
      [plan('week', '2026-12-07', 10)],
      [],
      NOW
    );
    expect(monthPlan).toBe(10);
  });
});

describe('dayTicks', () => {
  it('uses fewer ticks on narrow screens and always ends on the last day', () => {
    expect(dayTicks(31, false)).toEqual([1, 5, 10, 15, 20, 25, 31]);
    expect(dayTicks(31, true)).toEqual([1, 8, 15, 22, 31]);
    expect(dayTicks(28, true)).toEqual([1, 8, 15, 22, 28]);
    expect(dayTicks(28, false)).toEqual([1, 5, 10, 15, 20, 25, 28]);
  });
});
