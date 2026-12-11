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

  const DEC = '01 Dec, 2026 - 31 Dec, 2026';
  const NOV = '01 Nov, 2026 - 30 Nov, 2026';
  const pick = (trigger: string, preset: string) => {
    fireEvent.click(screen.getByRole('button', { name: trigger }));
    fireEvent.click(screen.getByRole('button', { name: preset }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  };

  it('a range picked on the Dashboard shows on the Tracker', () => {
    const { goTo } = renderApp('dashboard');
    pick(DEC, 'Last month');
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 11);

    goTo('tracker');
    expect(screen.getByRole('button', { name: NOV })).toBeInTheDocument();
    expect(shownItems()).toEqual(['Item nov']);
  });

  it('a range picked on the Tracker shows on the Dashboard, spending over the whole range', () => {
    const { goTo } = renderApp('tracker');
    pick(DEC, 'Last 90 days');
    expect(shownItems()).toEqual(['Item oct', 'Item nov', 'Item dec']);

    goTo('dashboard');
    expect(
      screen.getByRole('button', { name: '10 Sep, 2026 - 08 Dec, 2026' })
    ).toBeInTheDocument();
    expect(screen.getByText('$30.00')).toBeInTheDocument();
    // Income is monthly: not compared against a range that is not a month.
    expect(
      screen.getByText(/Budgets are monthly. Pick a month/)
    ).toBeInTheDocument();
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 12);
  });

  it('a whole month on the Dashboard compares spending with income', () => {
    renderApp('dashboard');
    expect(screen.getByText('Monthly Budget')).toBeInTheDocument();
    expect(screen.getByText('$10.00')).toBeInTheDocument();
    expect(screen.getByText('/ $1000')).toBeInTheDocument();
    expect(screen.getByText('$990.00 remaining')).toBeInTheDocument();
  });

  it('All time on the Tracker shows all spending on the Dashboard', () => {
    const { goTo } = renderApp('tracker');
    pick(DEC, 'All time');
    expect(shownItems()).toHaveLength(3);

    goTo('dashboard');
    expect(
      screen.getByRole('button', { name: 'All time' })
    ).toBeInTheDocument();
    expect(screen.getByText('$30.00')).toBeInTheDocument();
  });
});
