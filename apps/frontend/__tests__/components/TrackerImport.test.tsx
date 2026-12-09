import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import TrackerPage from '@/app/(protected)/tracker/page';

const createTransaction = jest.fn();
const createRule = jest.fn();
const runDue = jest.fn();
const toast = jest.fn();

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast }),
  errorMessage: (e: Error, fallback: string) => e?.message || fallback,
}));
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    categories: [{ id: 'c1', name: 'Housing' }],
    loading: false,
    loadError: null,
    refreshCategories: jest.fn(),
  }),
}));
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({
    transactions: [],
    loading: false,
    error: null,
    refetch: jest.fn(),
    createTransaction,
    updateTransaction: jest.fn(),
    deleteTransaction: jest.fn(),
  }),
}));
const rules = jest.fn();
jest.mock('@/hooks/useRecurring', () => ({
  useRecurringActions: () => ({ createRule, runDue }),
  useRecurring: () => rules(),
}));

jest.mock('@/lib/transactions-service', () => ({
  TransactionsService: { getAllTransactions: jest.fn() },
}));

beforeEach(() => {
  rules.mockReturnValue({
    rules: [],
    loading: true,
    error: null,
    refetch: jest.fn(),
    createRule: jest.fn(),
    updateRule: jest.fn(),
    deleteRule: jest.fn(),
  });
});

describe('Tracker Import CSV', () => {
  it('opens the import dialog from the header button', async () => {
    render(
      <PeriodProvider>
        <TrackerPage />
      </PeriodProvider>
    );
    expect(screen.queryByLabelText('Statement file')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Import CSV/ }));
    expect(await screen.findByLabelText('Statement file')).toBeVisible();
    expect(createTransaction).not.toHaveBeenCalled();
    expect(createRule).not.toHaveBeenCalled();
    expect(runDue).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveTextContent('Import CSV')
    );
  });
});
