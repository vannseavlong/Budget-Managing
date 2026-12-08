import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import {
  incomeDisplayStatus,
  localToday,
  sumIncomesByStatus,
  useLocalToday,
  useMonthIncomes,
} from '../../hooks/useIncomes';
import BudgetsService, { type BudgetIncome } from '../../lib/budgets-service';

jest.mock('../../lib/budgets-service');
const mocked = BudgetsService as jest.Mocked<typeof BudgetsService>;

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    SWRConfig,
    { value: { provider: () => new Map(), dedupingInterval: 0 } },
    children
  );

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

describe('useMonthIncomes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('plans against expected income: received + pending, no cancelled', async () => {
    mocked.getIncomes.mockResolvedValue([
      income({ amount: 1000, status: 'received' }),
      income({ amount: 400, status: 'pending' }),
      income({ amount: 999, status: 'cancelled' }),
    ]);
    const { result } = renderHook(() => useMonthIncomes(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.received).toBe(1000);
    expect(result.current.pending).toBe(400);
    expect(result.current.expected).toBe(1400);
    expect(result.current).not.toHaveProperty('total');
  });

  it('keeps an all-pending month (a copied budget) from reading as $0', async () => {
    mocked.getIncomes.mockResolvedValue([
      income({ amount: 3000, status: 'pending', expected_date: '2026-12-25' }),
    ]);
    const { result } = renderHook(() => useMonthIncomes(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.received).toBe(0);
    expect(result.current.expected).toBe(3000);
  });
});

describe('useLocalToday', () => {
  afterEach(() => jest.useRealTimers());

  it('re-reads the date when the window regains focus', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 8, 23, 59));
    const { result } = renderHook(() => useLocalToday());
    expect(result.current).toBe('2026-12-08');
    jest.setSystemTime(new Date(2026, 11, 9, 0, 1));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe('2026-12-09');
  });
});
