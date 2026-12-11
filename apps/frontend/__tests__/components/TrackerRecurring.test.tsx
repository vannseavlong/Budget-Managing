import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import TrackerPage from '@/app/(protected)/tracker/page';
import { chooseOption } from '@/test-utils/select';
import { pickDate } from '@/test-utils/date';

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

function renderTracker() {
  render(
    <PeriodProvider>
      <TrackerPage />
    </PeriodProvider>
  );
}

async function fillForm(repeat: string) {
  fireEvent.change(screen.getByLabelText('Item Name'), {
    target: { value: 'Rent' },
  });
  fireEvent.change(screen.getByLabelText('Amount'), {
    target: { value: '1200' },
  });
  // Radix dropdowns open from the keyboard in jsdom.
  const trigger = screen.getByRole('button', { name: /Select Category/ });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Housing' }));
  if (repeat !== 'none') {
    chooseOption(
      screen.getByLabelText('Repeat'),
      repeat[0].toUpperCase() + repeat.slice(1)
    );
  }
}

beforeEach(() => {
  jest.clearAllMocks();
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

describe('Tracker Repeat option', () => {
  it('creates a rule (not a transaction) and then runs it', async () => {
    createRule.mockResolvedValue({
      id: 'r1',
      next_date: '2026-12-05',
    });
    runDue.mockResolvedValue({
      created: 1,
      rules_skipped: [],
      has_more: false,
    });
    renderTracker();
    await fillForm('monthly');
    pickDate(screen.getByLabelText('Starts on'), '2026-12-05');
    fireEvent.click(screen.getByRole('button', { name: /Add Recurring/ }));

    await waitFor(() => expect(runDue).toHaveBeenCalled());
    expect(createRule).toHaveBeenCalledWith({
      name: 'Rent',
      amount: 1200,
      category_id: 'c1',
      frequency: 'monthly',
      start_date: '2026-12-05',
    });
    expect(createTransaction).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Repeats monthly',
        description: 'Added 1 transaction so far.',
      })
    );
    // The form resets to "Doesn't repeat".
    expect(screen.getByLabelText('Repeat')).toHaveTextContent("Doesn't repeat");
  });

  it('adds a plain transaction when Repeat is none', async () => {
    createTransaction.mockResolvedValue({ id: 't1' });
    renderTracker();
    await fillForm('none');
    expect(screen.queryByLabelText('Starts on')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Add Transaction/ }));
    await waitFor(() => expect(createTransaction).toHaveBeenCalled());
    expect(createRule).not.toHaveBeenCalled();
    expect(runDue).not.toHaveBeenCalled();
  });

  it('toasts a 409 from creating the rule and runs nothing', async () => {
    createRule.mockRejectedValue(
      new Error('You can have at most 200 recurring rules')
    );
    renderTracker();
    await fillForm('weekly');
    fireEvent.click(screen.getByRole('button', { name: /Add Recurring/ }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'You can have at most 200 recurring rules',
          variant: 'destructive',
        })
      )
    );
    expect(runDue).not.toHaveBeenCalled();
  });

  it('shows the Recurring tab with a loading skeleton', () => {
    renderTracker();
    fireEvent.click(screen.getByRole('radio', { name: 'Recurring' }));
    expect(screen.getByRole('radio', { name: 'Recurring' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(
      screen.getByLabelText('Loading recurring transactions')
    ).toHaveAttribute('aria-busy', 'true');
  });
});
