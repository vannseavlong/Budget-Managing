import { fireEvent, render, screen } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import SummaryPage from '@/app/(protected)/summary/page';
import { useIncomeSum } from '@/hooks/useIncomes';

const apiTx = (id: string, date: Date, amount: number) => ({
  id,
  name: `Item ${id}`,
  amount,
  category_id: 'c1',
  category_name: 'Food',
  date: date.toISOString(),
});

const TRANSACTIONS = [
  apiTx('oct', new Date(2026, 9, 15, 12), 5),
  apiTx('nov', new Date(2026, 10, 20, 12), 20),
  apiTx('dec', new Date(2026, 11, 2, 12), 10),
];

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: jest.fn() }),
  errorMessage: (_: unknown, fallback: string) => fallback,
}));
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({
    transactions: TRANSACTIONS,
    loading: false,
    error: null,
    refetch: jest.fn(),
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
jest.mock('@/components/summary/SummaryTrends', () => ({
  SummaryTrends: ({ year, month }: { year: number; month: number }) => (
    <div data-testid="trends">{`${year}-${month}`}</div>
  ),
}));

const renderSummary = () =>
  render(
    <PeriodProvider>
      <SummaryPage />
    </PeriodProvider>
  );

const pick = (trigger: string, preset: string) => {
  fireEvent.click(screen.getByRole('button', { name: trigger }));
  fireEvent.click(screen.getByRole('button', { name: preset }));
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
};

describe('Summary uses the shared date range', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());
  beforeEach(() => {
    window.sessionStorage.clear();
    (useIncomeSum as jest.Mock).mockClear();
  });

  it('opens on this month and compares with last month and income', () => {
    renderSummary();
    expect(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    ).toBeInTheDocument();
    expect(screen.getByText('All Transactions (1)')).toBeInTheDocument();
    expect(screen.getByText('vs Last Month')).toBeInTheDocument();
    // Dec $10 vs Nov $20: down 50%.
    expect(
      screen.getByText(/decreased by 50\.0% compared to last month/)
    ).toBeInTheDocument();
    expect(screen.getByText('1.0% of budget')).toBeInTheDocument();
    expect(screen.getByTestId('trends')).toHaveTextContent('2026-12');
  });

  it('a range lists every transaction in it and does not compare income', () => {
    renderSummary();
    pick('01 Dec, 2026 - 31 Dec, 2026', 'Last 90 days');
    expect(screen.getByText('All Transactions (3)')).toBeInTheDocument();
    expect(screen.getByText('vs Previous Period')).toBeInTheDocument();
    expect(screen.getByText('Budgets are monthly')).toBeInTheDocument();
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 12);
  });

  it('all time has nothing to compare with', () => {
    renderSummary();
    pick('01 Dec, 2026 - 31 Dec, 2026', 'All time');
    expect(screen.getByText('All Transactions (3)')).toBeInTheDocument();
    expect(
      screen.getByText('Nothing to compare for all time')
    ).toBeInTheDocument();
  });

  it('keeps the range picked on another page', () => {
    window.sessionStorage.setItem(
      'budget.period',
      JSON.stringify({ preset: 'last-month' })
    );
    renderSummary();
    expect(
      screen.getByRole('button', { name: '01 Nov, 2026 - 30 Nov, 2026' })
    ).toBeInTheDocument();
    expect(screen.getByText('All Transactions (1)')).toBeInTheDocument();
    expect(useIncomeSum).toHaveBeenLastCalledWith(2026, 11);
  });
});
