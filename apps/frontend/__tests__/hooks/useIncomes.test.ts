import {
  incomeDisplayStatus,
  localToday,
  sumIncomesByStatus,
} from '../../hooks/useIncomes';
import type { BudgetIncome } from '../../lib/budgets-service';

const income = (over: Partial<BudgetIncome>) =>
  ({ id: 'x', amount: 100, source: 'Salary', ...over }) as BudgetIncome;

describe('incomeDisplayStatus', () => {
  const today = '2026-12-08';

  it('shows a pending income with a past expected date as overdue', () => {
    expect(
      incomeDisplayStatus(
        income({ status: 'pending', expected_date: '2026-12-07' }),
        today
      )
    ).toBe('overdue');
  });

  it('keeps pending when the date is today, later or not set', () => {
    for (const expected_date of ['2026-12-08', '2026-12-20', null]) {
      expect(
        incomeDisplayStatus(income({ status: 'pending', expected_date }), today)
      ).toBe('pending');
    }
  });

  it('never marks received or cancelled incomes overdue', () => {
    expect(
      incomeDisplayStatus(
        income({ status: 'received', expected_date: '2026-01-01' }),
        today
      )
    ).toBe('received');
    expect(
      incomeDisplayStatus(
        income({ status: 'cancelled', expected_date: '2026-01-01' }),
        today
      )
    ).toBe('cancelled');
  });

  it('reads rows without a status as received', () => {
    expect(
      incomeDisplayStatus(income({ status: undefined as never }), today)
    ).toBe('received');
  });
});

describe('localToday', () => {
  it('formats the local calendar date', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

describe('sumIncomesByStatus', () => {
  it('splits received and pending and leaves out cancelled', () => {
    expect(
      sumIncomesByStatus([
        income({ amount: 1000, status: 'received' }),
        income({ amount: 250, status: undefined as never }),
        income({ amount: 400, status: 'pending' }),
        income({ amount: 999, status: 'cancelled' }),
      ])
    ).toEqual({ received: 1250, pending: 400 });
  });
});
