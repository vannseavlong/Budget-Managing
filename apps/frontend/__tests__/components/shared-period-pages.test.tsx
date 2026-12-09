import { fireEvent, render, screen, within } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import TrackerPage from '@/app/(protected)/tracker/page';
import DashboardPage from '@/app/(protected)/dashboard/page';
import { useIncomeSum } from '@/hooks/useIncomes';

const apiTx = (id: string, date: Date) => ({
  id,
  name: `Item ${id}`,
  amount: 10,
  category_id: 'c1',
  category_name: 'Food',
  date: date.toISOString(),
});

const TRANSACTIONS = [
  apiTx('oct', new Date(2026, 9, 15, 12)),
  apiTx('nov', new Date(2026, 10, 20, 12)),
  apiTx('dec', new Date(2026, 11, 2, 12)),
];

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
    transactions: TRANSACTIONS,
    loading: false,
    error: null,
    refetch: jest.fn(),
    createTransaction: jest.fn(),
    updateTransaction: jest.fn(),
    deleteTransaction: jest.fn(),
  }),
}));
jest.mock('@/hooks/useIncomes', () => ({
  useIncomeSum: jest.fn(() => ({
    total: 1000,
    loading: false,
    error: null,
    refetch: jest.fn(),
  })),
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

const shownItems = () =>
  within(screen.getAllByRole('list')[0])
    .queryAllByText(/^Item /)
    .map((el) => el.textContent);

/** Both pages under one provider, switched like client-side navigation. */
function renderApp(page: 'tracker' | 'dashboard') {
  const ui = (p: typeof page) => (
    <PeriodProvider>
      {p === 'tracker' ? <TrackerPage /> : <DashboardPage />}
    </PeriodProvider>
  );
  const view = render(ui(page));
  return { goTo: (p: typeof page) => view.rerender(ui(p)) };
}

describe('Tracker and Dashboard share one period', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());
  beforeEach(() => {
    window.sessionStorage.clear();
    (useIncomeSum as jest.Mock).mockClear();
  });

  it('Tracker opens on the current month, not All time', () => {
    renderApp('tracker');
    expect(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    ).toBeInTheDocument();
    expect(shownItems()).toEqual(['Item dec']);
  });

  it('a month picked on the Dashboard shows on the Tracker', () => {
    const { goTo } = renderApp('dashboard');
    fireEvent.click(screen.getByRole('button', { name: 'December 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nov' }));
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 11);

    goTo('tracker');
    expect(
      screen.getByRole('button', { name: '01 Nov, 2026 - 30 Nov, 2026' })
    ).toBeInTheDocument();
    expect(shownItems()).toEqual(['Item nov']);
  });

  it('a range picked on the Tracker shows its end month on the Dashboard', () => {
    const { goTo } = renderApp('tracker');
    fireEvent.click(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Last 90 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(shownItems()).toEqual(['Item oct', 'Item nov', 'Item dec']);

    goTo('dashboard');
    expect(
      screen.getByRole('button', { name: 'December 2026' })
    ).toBeInTheDocument();
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 12);
  });

  it('Last month on the Tracker is November on the Dashboard', () => {
    const { goTo } = renderApp('tracker');
    fireEvent.click(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    goTo('dashboard');
    expect(
      screen.getByRole('button', { name: 'November 2026' })
    ).toBeInTheDocument();
  });

  it('All time on the Tracker leaves the Dashboard on this month', () => {
    const { goTo } = renderApp('tracker');
    fireEvent.click(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'All time' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(shownItems()).toHaveLength(3);

    goTo('dashboard');
    expect(
      screen.getByRole('button', { name: 'December 2026' })
    ).toBeInTheDocument();
  });
});
