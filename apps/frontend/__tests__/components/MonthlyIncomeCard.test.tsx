import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { MonthlyIncomeCard } from '../../components/budget/MonthlyIncomeCard';
import BudgetsService, { type BudgetIncome } from '../../lib/budgets-service';
import { chooseOption } from '@/test-utils/select';
import { clearDate, pickDate } from '@/test-utils/date';

// A pending day that stays in the future and inside the picker's years.
const NEXT_YEAR_DAY = `${new Date().getFullYear() + 1}-12-20`;

jest.mock('../../lib/budgets-service');
const toast = jest.fn();
jest.mock('../../hooks/useToast', () => ({
  ...jest.requireActual('../../hooks/useToast'),
  useToast: () => ({ toast }),
}));

const mocked = BudgetsService as jest.Mocked<typeof BudgetsService>;

const income = (over: Partial<BudgetIncome>): BudgetIncome => ({
  id: 'i1',
  year: 2026,
  month: 12,
  amount: 100,
  source: 'Salary',
  status: 'received',
  expected_date: null,
  user_id: 'u',
  created_at: '',
  updated_at: '',
  ...over,
});

const ROWS = [
  income({ id: 'r', source: 'Salary', amount: 3000 }),
  income({
    id: 'p',
    source: 'Freelance',
    amount: 500,
    status: 'pending',
    expected_date: '2999-01-15',
  }),
  income({
    id: 'o',
    source: 'Refund',
    amount: 40,
    status: 'pending',
    expected_date: '2000-01-01',
  }),
  income({ id: 'c', source: 'Bonus', amount: 800, status: 'cancelled' }),
];

const year = 2026;
function renderCard() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <MonthlyIncomeCard year={year} month={12} />
    </SWRConfig>
  );
}

async function openEdit(name: string) {
  await screen.findByText(name);
  const menu = screen
    .getByText(name)
    .closest('li')!
    .querySelector('button[aria-label="Income actions"]')!;
  // Radix opens the menu from the keyboard; jsdom has no PointerEvent
  fireEvent.keyDown(menu, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mocked.getIncomes.mockResolvedValue(ROWS);
  mocked.getIncomeSum.mockResolvedValue(3000);
});

describe('MonthlyIncomeCard', () => {
  it('shows received and pending totals, leaving out cancelled', async () => {
    renderCard();
    expect(await screen.findByTestId('income-totals')).toHaveTextContent(
      'Received $3000.00 · Pending $540.00'
    );
  });

  it('shows a badge per row, with overdue derived from the date', async () => {
    renderCard();
    await screen.findByText('Freelance');
    const badge = (name: string) =>
      screen.getByText(name).closest('li')?.textContent ?? '';
    expect(badge('Salary')).toContain('Received');
    expect(badge('Freelance')).toContain('Pending');
    expect(badge('Freelance')).toContain('Expected');
    expect(badge('Refund')).toContain('Overdue');
    expect(badge('Bonus')).toContain('Cancelled');
    expect(screen.getByText('Bonus')).toHaveClass('line-through');
  });

  it('offers mark received only on pending and overdue rows', async () => {
    renderCard();
    await screen.findByText('Freelance');
    expect(
      screen.getByRole('button', { name: 'Mark Freelance received' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Mark Refund received' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Mark Salary received' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Mark Bonus received' })
    ).not.toBeInTheDocument();
  });

  it('marks a pending income received in one tap', async () => {
    let resolve!: (value: BudgetIncome) => void;
    mocked.updateIncome.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    renderCard();
    const button = await screen.findByRole('button', {
      name: 'Mark Freelance received',
    });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(mocked.updateIncome).toHaveBeenCalledTimes(1);
    expect(mocked.updateIncome).toHaveBeenCalledWith('p', {
      year,
      month: 12,
      amount: 500,
      source: 'Freelance',
      status: 'received',
    });

    resolve({ ...ROWS[1], status: 'received' });
    await waitFor(() =>
      expect(screen.getByTestId('income-totals')).toHaveTextContent(
        'Received $3500.00 · Pending $40.00'
      )
    );
    expect(
      screen.queryByRole('button', { name: 'Mark Freelance received' })
    ).not.toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith({ title: 'Marked as received' });
  });

  it('shows an error toast when marking received fails', async () => {
    mocked.updateIncome.mockRejectedValue(new Error('offline'));
    renderCard();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark Refund received' })
    );
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: 'destructive',
          description: 'offline',
        })
      )
    );
  });

  it('adds a pending income with an expected date', async () => {
    mocked.getIncomes.mockResolvedValue([]);
    mocked.createIncome.mockResolvedValue(
      income({
        id: 'n',
        source: 'Rent',
        amount: 900,
        status: 'pending',
        expected_date: NEXT_YEAR_DAY,
      })
    );
    renderCard();
    await screen.findByText(/No income sources yet/);
    expect(screen.queryByLabelText('Expected date')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Source'), {
      target: { value: 'Rent' },
    });
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '900' },
    });
    chooseOption(screen.getByLabelText('Status'), 'Pending');
    pickDate(screen.getByLabelText('Expected date'), NEXT_YEAR_DAY);
    fireEvent.click(screen.getByRole('button', { name: 'Add income' }));

    await waitFor(() =>
      expect(mocked.createIncome).toHaveBeenCalledWith({
        year,
        month: 12,
        amount: 900,
        source: 'Rent',
        status: 'pending',
        expected_date: NEXT_YEAR_DAY,
      })
    );
    expect(await screen.findByText('Rent')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveTextContent('Received');
  });

  it('adds as received by default, without an expected date', async () => {
    mocked.getIncomes.mockResolvedValue([]);
    mocked.createIncome.mockResolvedValue(income({ id: 'n' }));
    renderCard();
    await screen.findByText(/No income sources yet/);
    expect(screen.getByLabelText('Status')).toHaveTextContent('Received');
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add income' }));
    await waitFor(() =>
      expect(mocked.createIncome).toHaveBeenCalledWith({
        year,
        month: 12,
        amount: 100,
        source: '',
        status: 'received',
      })
    );
  });

  it('edits status and clears the expected date', async () => {
    mocked.updateIncome.mockResolvedValue(
      income({ ...ROWS[1], expected_date: null })
    );
    renderCard();
    await openEdit('Freelance');

    expect(screen.getByLabelText('Edit status')).toHaveTextContent('Pending');
    const date = screen.getByLabelText('Edit expected date');
    expect(date).toHaveAttribute('data-value', '2999-01-15');
    clearDate(date);
    fireEvent.click(screen.getByRole('button', { name: 'Save income' }));

    await waitFor(() =>
      expect(mocked.updateIncome).toHaveBeenCalledWith('p', {
        year,
        month: 12,
        amount: 500,
        source: 'Freelance',
        status: 'pending',
        expected_date: null,
      })
    );
  });

  it('keeps the stored date when an edit leaves pending', async () => {
    mocked.updateIncome.mockResolvedValue(ROWS[1]);
    renderCard();
    await openEdit('Freelance');
    chooseOption(screen.getByLabelText('Edit status'), 'Cancelled');
    expect(
      screen.queryByLabelText('Edit expected date')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save income' }));
    await waitFor(() =>
      expect(mocked.updateIncome).toHaveBeenCalledWith('p', {
        year,
        month: 12,
        amount: 500,
        source: 'Freelance',
        status: 'cancelled',
      })
    );
  });
});
