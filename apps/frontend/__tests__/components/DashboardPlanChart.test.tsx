import { render, screen } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import DashboardPage from '@/app/(protected)/dashboard/page';
import { usePlanVsActual } from '@/hooks/usePlanVsActual';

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
jest.mock('@/hooks/usePlanVsActual', () => ({ usePlanVsActual: jest.fn() }));
const planChart = usePlanVsActual as jest.MockedFunction<
  typeof usePlanVsActual
>;

const state = (
  over: Partial<ReturnType<typeof usePlanVsActual>>
): ReturnType<typeof usePlanVsActual> => ({
  series: {
    points: [],
    monthPlan: 0,
    toDate: null,
    hasPlan: false,
    todayDay: null,
  },
  loading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
});

const renderDashboard = () =>
  render(
    <PeriodProvider>
      <DashboardPage />
    </PeriodProvider>
  );

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 8, 10));
});
afterAll(() => jest.useRealTimers());
beforeEach(() => window.sessionStorage.clear());

describe('Dashboard Plan vs Actual card', () => {
  it('waits for the chart in the same skeleton as the rest of the page', () => {
    planChart.mockReturnValue(state({ loading: true }));
    const { container } = renderDashboard();
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText('Monthly Budget')).not.toBeInTheDocument();
    expect(screen.queryByText('Plan vs Actual')).not.toBeInTheDocument();
  });

  it('shows the card for the selected month once everything is loaded', () => {
    planChart.mockReturnValue(state({}));
    const { container } = renderDashboard();
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(planChart).toHaveBeenLastCalledWith(2026, 12);
    expect(screen.getByText('Plan vs Actual')).toBeInTheDocument();
    expect(
      screen.getByText('No spending plan for December 2026.')
    ).toBeInTheDocument();
  });

  it('keeps the rest of the dashboard when only the plan chart fails', () => {
    planChart.mockReturnValue(state({ error: 'Plans are unavailable' }));
    renderDashboard();
    expect(screen.getByText('Monthly Budget')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Plans are unavailable'
    );
  });
});
