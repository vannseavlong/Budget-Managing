import {
  formatDay,
  formatMoney,
  parseAmount,
  savingsGoalDisplay,
  todayDay,
} from '../../components/savings/format';
import type { SavingsGoal } from '../../types/savings';

const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
  id: 'g1',
  name: 'Holiday',
  emoji: null,
  target_amount: 1000,
  target_date: null,
  status: 'active',
  balance: 0,
  total_deposited: 0,
  total_withdrawn: 0,
  remaining: 1000,
  progress: 0,
  months_left: null,
  monthly_needed: null,
  entry_count: 0,
  ...over,
});

describe('savingsGoalDisplay', () => {
  it('shows progress, what is left and the monthly saving', () => {
    const view = savingsGoalDisplay(
      goal({
        balance: 450,
        remaining: 550,
        progress: 45,
        target_date: '2027-06-01',
        months_left: 6,
        monthly_needed: 91.67,
      })
    );
    expect(view).toEqual({
      ring: 45,
      percent: '45%',
      remaining: '$550 to go',
      monthly: 'Save $91.67/month to reach it',
      achieved: false,
    });
  });

  it('has no monthly line when monthly_needed is null', () => {
    expect(savingsGoalDisplay(goal({ progress: 10 })).monthly).toBeNull();
  });

  it('says the rest is due now when months_left is 0', () => {
    const view = savingsGoalDisplay(
      goal({ months_left: 0, monthly_needed: 300, remaining: 300 })
    );
    expect(view.monthly).toBe('Due now: $300 still to save');
  });

  it('does not round up to 100% before the target is reached', () => {
    expect(savingsGoalDisplay(goal({ progress: 99.5 })).percent).toBe('99%');
    expect(savingsGoalDisplay(goal({ progress: 120.4 })).percent).toBe('120%');
  });

  it('clamps the ring above 100% but keeps the real percent', () => {
    const view = savingsGoalDisplay(
      goal({
        status: 'achieved',
        balance: 1500,
        remaining: 0,
        progress: 150,
      })
    );
    expect(view.ring).toBe(100);
    expect(view.percent).toBe('150%');
    expect(view.remaining).toBe('$500 over target');
    expect(view.achieved).toBe(true);
  });

  it('says the target is reached at exactly 100%', () => {
    const view = savingsGoalDisplay(
      goal({ balance: 1000, remaining: 0, progress: 100, status: 'achieved' })
    );
    expect(view.remaining).toBe('Target reached');
  });

  it('never gives the ring a negative or NaN value', () => {
    expect(savingsGoalDisplay(goal({ progress: -5 })).ring).toBe(0);
    expect(savingsGoalDisplay(goal({ progress: NaN })).ring).toBe(0);
  });
});

describe('savings form helpers', () => {
  it('formats money with cents only when there are any', () => {
    expect(formatMoney(12)).toBe('$12');
    expect(formatMoney(12.5)).toBe('$12.50');
    expect(formatMoney(1234.567)).toBe('$1,234.57');
  });

  it('parses money inputs within the API limits', () => {
    expect(parseAmount('12.345')).toBe(12.35);
    expect(parseAmount('0.004')).toBeNull();
    expect(parseAmount('-1')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('2000000000')).toBeNull();
  });

  it('formats days without a timezone shift', () => {
    expect(formatDay('2026-12-08')).toBe('Dec 8, 2026');
    expect(todayDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
