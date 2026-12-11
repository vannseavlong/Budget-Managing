/**
 * @jest-environment ./test-utils/jsdom-timezone-environment.js
 * @jest-environment-options {"timezone": "Asia/Tokyo"}
 */
import { render, screen, within } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import TrackerPage from '@/app/(protected)/tracker/page';
import DashboardPage from '@/app/(protected)/dashboard/page';

// 20:00 UTC on 30 Nov is 05:00 on 1 Dec in Tokyo (UTC+9): a December
// transaction for this user, though its UTC date is still November.
const LATE_NOVEMBER_UTC = '2026-11-30T20:00:00Z';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useProtectedRoute', () => ({
  useProtectedRoute: () => undefined,
}));
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    categories: [{ id: 'c1', name: 'Food' }],
    loading: false,
    loadError: null,
    refreshCategories: jest.fn(),
  }),
}));
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({
    transactions: [
      {
        id: 'edge',
        name: 'Item edge',
        amount: 10,
        category_id: 'c1',
        category_name: 'Food',
        date: '2026-11-30T20:00:00Z',
      },
    ],
    loading: false,
    error: null,
    refetch: jest.fn(),
    createTransaction: jest.fn(),
    updateTransaction: jest.fn(),
    deleteTransaction: jest.fn(),
  }),
}));
jest.mock('@/hooks/useIncomes', () => ({
  useIncomeSum: () => ({
    total: 1000,
    loading: false,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock('@/components/charts/SpendingPieChart', () => ({
  SpendingPieChart: () => null,
}));
jest.mock('@/components/charts/MonthlyTrendChart', () => ({
  MonthlyTrendChart: () => null,
}));
jest.mock('@/hooks/useMonthSavingsDebt', () => ({
  useMonthSavingsDebt: () => ({
    status: 'ready',
    potCount: 0,
    debtCount: 0,
    saved: 0,
    debtPaid: 0,
    activeDebts: 0,
    owed: 0,
  }),
}));
jest.mock('@/hooks/usePlanVsActual', () => ({
  usePlanVsActual: () => ({
    series: { points: [], hasPlan: false, todayDay: null },
    loading: false,
    error: null,
    refetch: jest.fn(),
  }),
}));

describe('local day east of UTC (Asia/Tokyo)', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());
  beforeEach(() => window.sessionStorage.clear());

  it('runs in the pinned time zone', () => {
    expect(new Date(LATE_NOVEMBER_UTC).getTimezoneOffset()).toBe(-540);
  });

  it('Tracker lists the transaction under December, dated 1 Dec', () => {
    render(
      <PeriodProvider>
        <TrackerPage />
      </PeriodProvider>
    );
    const list = screen.getAllByRole('list')[0];
    expect(within(list).getByText('Item edge')).toBeInTheDocument();
    expect(within(list).getByText(/2026-12-01/)).toBeInTheDocument();
  });

  it('Dashboard counts it in December', () => {
    render(
      <PeriodProvider>
        <DashboardPage />
      </PeriodProvider>
    );
    expect(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    ).toBeInTheDocument();
    expect(screen.getByText('$10.00')).toBeInTheDocument();
    expect(screen.queryByText(/No spending recorded/)).toBeNull();
  });
});
