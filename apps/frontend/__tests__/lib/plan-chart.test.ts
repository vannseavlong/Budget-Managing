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
  it('accumulates the resolved daily plan: day wins, else week ÷ 7, else month ÷ days', () => {
    const plans = [
      plan('month', '2026-12-01', 310), // 10 a day in December
      plan('week', '2026-12-07', 70), // Mon 7 to Sun 13: 10 a day
      plan('day', '2026-12-08', 25), // replaces the week's 10 on the 8th
    ];
    const { points, hasPlan } = buildPlanVsActualSeries(
      2026,
      11,
      plans,
      [],
      NOW
    );
    expect(hasPlan).toBe(true);
    expect(points).toHaveLength(31);
    expect(points[0]).toMatchObject({ day: 1, date: '2026-12-01' });
    // 1st-6th: month 10/day = 60
    expect(points[5].planned).toBe(60);
    // 7th: week 10 → 70; 8th: day plan 25 → 95
    expect(points[6].planned).toBe(70);
    expect(points[7].planned).toBe(95);
    // 9th-13th week 10/day → 145; 14th-31st month 10/day (18 days) → 325
    expect(points[12].planned).toBe(145);
    expect(points[30].planned).toBe(325);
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
    expect(points[5].planned).toBe(42);
    expect(points[6].planned).toBe(42);
  });

  it('accumulates spending by local day and stops the line at today', () => {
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
    expect(points[0].actual).toBe(15);
    expect(points[6].actual).toBe(15);
    expect(points[7].actual).toBe(20);
    expect(points.slice(8).every((p) => p.actual === null)).toBe(true);
  });

  it('shows the whole month for a past month', () => {
    const { points, todayDay } = buildPlanVsActualSeries(
      2026,
      10,
      [plan('month', '2026-11-01', 300)],
      [tx('2026-11-03', 40), tx('2026-11-30', 10)],
      NOW
    );
    expect(todayDay).toBeNull();
    expect(points).toHaveLength(30);
    expect(points.every((p) => p.actual !== null)).toBe(true);
    expect(points[29]).toMatchObject({ planned: 300, actual: 50 });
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
    expect(points[7].planned).toBe(2.86);
  });

  it('spreads a month plan over 29 days in a leap-year February', () => {
    const { points } = buildPlanVsActualSeries(
      2028,
      1,
      [plan('month', '2028-02-01', 290)],
      [],
      NOW
    );
    expect(points).toHaveLength(29);
    expect(points[28]).toMatchObject({ date: '2028-02-29', planned: 290 });
    expect(points[0].planned).toBe(10);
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

describe('dayTicks', () => {
  it('uses fewer ticks on narrow screens and always ends on the last day', () => {
    expect(dayTicks(31, false)).toEqual([1, 5, 10, 15, 20, 25, 31]);
    expect(dayTicks(31, true)).toEqual([1, 8, 15, 22, 31]);
    expect(dayTicks(28, true)).toEqual([1, 8, 15, 22, 28]);
    expect(dayTicks(28, false)).toEqual([1, 5, 10, 15, 20, 25, 28]);
  });
});
