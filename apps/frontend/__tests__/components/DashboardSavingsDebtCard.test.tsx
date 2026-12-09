import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DashboardSavingsDebtCard } from '@/components/common/DashboardSavingsDebtCard';
import { PeriodProvider } from '@/components/providers/period-provider';
import DashboardPage from '@/app/(protected)/dashboard/page';
import {
  useMonthSavingsDebt,
  type MonthSavingsDebt,
} from '@/hooks/useMonthSavingsDebt';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useProtectedRoute', () => ({
  useProtectedRoute: () => undefined,
}));
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({
    transactions: [],
    loading: false,
    error: null,
    refetch: jest.fn(),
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
jest.mock('@/hooks/usePlanVsActual', () => ({
  usePlanVsActual: () => ({
    series: { points: [], hasPlan: false, todayDay: null },
    loading: false,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock('@/hooks/useMonthSavingsDebt', () => ({
  useMonthSavingsDebt: jest.fn(),
}));
const hook = useMonthSavingsDebt as jest.MockedFunction<
  typeof useMonthSavingsDebt
>;

const ready = (
  over: Partial<Extract<MonthSavingsDebt, { status: 'ready' }>> = {}
): MonthSavingsDebt => ({
  status: 'ready',
  potCount: 2,
  debtCount: 2,
  saved: 150,
  debtPaid: 300.5,
  activeDebts: 1,
  owed: 1200,
  ...over,
});

const link = (name: RegExp) => screen.getByRole('link', { name });

describe('DashboardSavingsDebtCard', () => {
  it('shows saved and debt paid, each linking to its page', () => {
    render(<DashboardSavingsDebtCard state={ready()} />);
    expect(link(/Saved this month/)).toHaveAttribute('href', '/savings');
    expect(link(/Saved this month/)).toHaveTextContent('$150');
    expect(link(/Debt paid this month/)).toHaveAttribute('href', '/debts');
    expect(link(/Debt paid this month/)).toHaveTextContent('$300.50');
    expect(screen.getByText('1 debt, $1,200 still owed')).toBeInTheDocument();
  });

  it('says all paid off when no debt is active', () => {
    render(
      <DashboardSavingsDebtCard state={ready({ activeDebts: 0, owed: 0 })} />
    );
    expect(link(/Debt paid this month/)).toHaveTextContent('All paid off');
  });

  it('shows a negative month as a net withdrawal', () => {
    render(<DashboardSavingsDebtCard state={ready({ saved: -40.25 })} />);
    expect(link(/Saved this month/)).toHaveTextContent('−$40.25');
    expect(screen.getByText('Net withdrawal')).toBeInTheDocument();
  });

  it('shows dashes and links out above 20 pots + debts', () => {
    render(
      <DashboardSavingsDebtCard
        state={ready({ saved: null, debtPaid: null, activeDebts: 3 })}
      />
    );
    expect(link(/Saved this month/)).toHaveTextContent('—');
    expect(link(/Saved this month/)).toHaveTextContent('Open Savings');
    expect(link(/Debt paid this month/)).toHaveTextContent('—');
    expect(link(/Debt paid this month/)).toHaveTextContent(
      'Open Debts · 3 debts, $1,200 still owed'
    );
  });

  it('invites to start a pot when there are none', () => {
    render(<DashboardSavingsDebtCard state={ready({ potCount: 0 })} />);
    expect(link(/Start a savings pot/)).toHaveAttribute('href', '/savings');
    expect(link(/Debt paid this month/)).toHaveTextContent('$300.50');
  });

  it('invites to track a debt when there are none', () => {
    render(<DashboardSavingsDebtCard state={ready({ debtCount: 0 })} />);
    expect(link(/Track a debt/)).toHaveAttribute('href', '/debts');
    expect(link(/Saved this month/)).toHaveTextContent('$150');
  });

  it('shows one compact card when there are no pots and no debts', () => {
    render(
      <DashboardSavingsDebtCard
        state={ready({ potCount: 0, debtCount: 0, activeDebts: 0, owed: 0 })}
      />
    );
    expect(screen.queryByText('Saved this month')).not.toBeInTheDocument();
    expect(screen.queryByText('Debt paid this month')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Start a savings pot' })
    ).toHaveAttribute('href', '/savings');
    expect(screen.getByRole('link', { name: 'Track a debt' })).toHaveAttribute(
      'href',
      '/debts'
    );
  });

  it('shows a skeleton while loading', () => {
    const { container } = render(
      <DashboardSavingsDebtCard state={{ status: 'loading' }} />
    );
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
  });

  it('shows a small retry on error', async () => {
    const retry = jest.fn().mockResolvedValue(undefined);
    render(
      <DashboardSavingsDebtCard
        state={{ status: 'error', error: 'Boom', retry }}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't load savings and debts."
    );
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
  });
});

describe('Dashboard savings and debt row', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());
  beforeEach(() => window.sessionStorage.clear());

  const renderDashboard = () =>
    render(
      <PeriodProvider>
        <DashboardPage />
      </PeriodProvider>
    );

  it('follows the selected month', () => {
    hook.mockReturnValue(ready());
    renderDashboard();
    expect(hook).toHaveBeenLastCalledWith(2026, 12);
    expect(screen.getByText('Saved this month')).toBeInTheDocument();
  });

  it('keeps the rest of the Dashboard when the row fails', () => {
    hook.mockReturnValue({
      status: 'error',
      error: 'Boom',
      retry: jest.fn(),
    });
    renderDashboard();
    expect(screen.getByText('Monthly Budget')).toBeInTheDocument();
    expect(screen.getByText('Plan vs Actual')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't load savings and debts."
    );
  });

  it('does not hold the page skeleton while the row loads', () => {
    hook.mockReturnValue({ status: 'loading' });
    renderDashboard();
    expect(screen.getByText('Monthly Budget')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Loading savings and debts')
    ).toBeInTheDocument();
  });
});
