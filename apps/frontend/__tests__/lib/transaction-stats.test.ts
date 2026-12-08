import {
  goalProgress,
  startOfNextPeriod,
  sumSince,
} from '@/lib/transaction-stats';
import type { Goal } from '@/types/goals';
import type { Transaction } from '@/types/transactions';

const NOW = new Date(2026, 11, 8, 15, 30); // Tue 8 Dec 2026, 15:30

// Local-time date strings (no Z), so the test is time-zone independent.
const tx = (date: string, amount: number): Transaction => ({
  id: date,
  name: 'x',
  amount,
  category_id: 'c',
  date,
  user_id: 'u',
});

const goal = (period: Goal['period']): Goal => ({
  id: 'g',
  name: 'Goal',
  limit_amount: 100,
  period,
  notify_telegram: false,
  last_notified_at: null,
  user_id: 'u',
});

describe('startOfNextPeriod', () => {
  it('returns the exclusive end of each period', () => {
    expect(startOfNextPeriod('daily', NOW)).toEqual(new Date(2026, 11, 9));
    expect(startOfNextPeriod('weekly', NOW)).toEqual(new Date(2026, 11, 14));
    expect(startOfNextPeriod('monthly', NOW)).toEqual(new Date(2027, 0, 1));
    expect(startOfNextPeriod('yearly', NOW)).toEqual(new Date(2027, 0, 1));
  });
});

describe('sumSince', () => {
  const since = new Date(2026, 11, 1);
  const until = new Date(2027, 0, 1);
  const txs = [
    tx('2026-11-30T23:59:59', 1), // before the period
    tx('2026-12-01T00:00:00', 10), // at the start: included
    tx('2026-12-31T23:59:59', 20), // last moment: included
    tx('2027-01-01T00:00:00', 300), // exactly at nextPeriodStart: excluded
    tx('2027-01-05T00:00:00', 4000), // later period: excluded
  ];

  it('bounds the sum to [since, until)', () => {
    expect(sumSince(txs, since, until)).toBe(30);
  });

  it('has no upper bound without until', () => {
    expect(sumSince(txs, since)).toBe(4330);
  });
});

describe('goalProgress', () => {
  it('excludes a transaction dated in a later period', () => {
    const txs = [
      tx('2026-12-03T10:00:00', 40), // this month: included
      tx('2027-01-01T00:00:00', 900), // next month's rent logged early
    ];
    const p = goalProgress(goal('monthly'), txs, NOW);
    expect(p.currentAmount).toBe(40);
    expect(p.exceeded).toBe(false);
    expect(p.percentage).toBe(40);
  });
});
