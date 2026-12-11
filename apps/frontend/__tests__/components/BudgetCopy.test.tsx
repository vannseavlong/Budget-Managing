import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import BudgetPage from '@/app/(protected)/budget/page';
import { PeriodProvider } from '@/components/providers/period-provider';
import { useIncomeSum } from '@/hooks/useIncomes';
import { previousMonth } from '@/hooks/useCopyBudget';
import BudgetsService, {
  type Budget,
  type BudgetIncome,
  type BudgetItem,
  type CopyBudgetResult,
} from '@/lib/budgets-service';

jest.mock('@/lib/budgets-service');
const toast = jest.fn();
jest.mock('@/hooks/useToast', () => ({
  ...jest.requireActual('@/hooks/useToast'),
  useToast: () => ({ toast }),
}));
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    categories: [{ id: 'c1', name: 'Food' }],
    loading: false,
    loadError: null,
    refreshCategories: jest.fn(),
  }),
}));
jest.mock('@/components/budget/SendToTelegramButton', () => ({
  SendToTelegramButton: () => null,
}));

const mocked = BudgetsService as jest.Mocked<typeof BudgetsService>;

// The page opens on the current month
const now = new Date();
const TARGET = { year: now.getFullYear(), month: now.getMonth() + 1 };
const PREV =
  TARGET.month === 1
    ? { year: TARGET.year - 1, month: 12 }
    : { year: TARGET.year, month: TARGET.month - 1 };
const label = ({ year, month }: { year: number; month: number }) =>
  new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

const budget: Budget = {
  id: 'b-new',
  year: TARGET.year,
  month: TARGET.month,
  income: 0,
  user_id: 'u',
  created_at: '',
  updated_at: '',
};

const item = (id: string, name: string, amount: number): BudgetItem => ({
  id,
  budget_id: budget.id,
  category_id: 'c1',
  category_name: name,
  amount,
  spent: 0,
  user_id: 'u',
  created_at: '',
  updated_at: '',
});

const pendingIncome: BudgetIncome = {
  id: 'inc1',
  year: TARGET.year,
  month: TARGET.month,
  amount: 2500,
  source: 'Salary',
  status: 'pending',
  expected_date: null,
  user_id: 'u',
  created_at: '',
  updated_at: '',
};

const result = (over: Partial<CopyBudgetResult> = {}): CopyBudgetResult => ({
  budget,
  items: [item('i1', 'Rent', 1000), item('i2', 'Groceries', 300)],
  incomes: [pendingIncome],
  incomes_skipped: false,
  ...over,
});

/** The copy succeeds, and later reads of the month see what it wrote. */
function copySucceeds(res: CopyBudgetResult) {
  mocked.copyBudget.mockImplementation(async () => {
    saved(res);
    return res;
  });
}
function saved(res: CopyBudgetResult) {
  mocked.getBudgets.mockResolvedValue([res.budget]);
  mocked.getBudgetItems.mockResolvedValue(res.items);
  mocked.getIncomes.mockResolvedValue(res.incomes);
}

const apiError = (status: number, message: string) =>
  Object.assign(new Error(message), {
    response: { status, data: { success: false, message } },
  });

/** Stands in for the Dashboard, which reads the month's income sum. */
function IncomeSumProbe() {
  const { total } = useIncomeSum(TARGET.year, TARGET.month);
  return <div data-testid="income-sum">{total ?? 'loading'}</div>;
}

function renderPage() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <PeriodProvider>
        <BudgetPage />
      </PeriodProvider>
      <IncomeSumProbe />
    </SWRConfig>
  );
}

const copyButton = () =>
  screen.findByRole('button', { name: `Copy from ${label(PREV)}` });

beforeEach(() => {
  window.sessionStorage.clear();
  jest.clearAllMocks();
  mocked.getBudgets.mockResolvedValue([]);
  mocked.getBudgetItems.mockResolvedValue([]);
  mocked.getIncomes.mockResolvedValue([]);
  mocked.getIncomeSum.mockResolvedValue(0);
});

describe('Budget page: copy from another month', () => {
  it('offers copying the previous month on an empty month, incomes on', async () => {
    renderPage();
    expect(await copyButton()).toBeEnabled();
    expect(
      screen.getByRole('switch', { name: 'Include incomes (as pending)' })
    ).toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Budget actions' })
    ).toBeInTheDocument();
  });

  it('does not offer a copy when the month already has items', async () => {
    mocked.getBudgets.mockResolvedValue([budget]);
    mocked.getBudgetItems.mockResolvedValue([item('i1', 'Rent', 1000)]);
    renderPage();
    await screen.findAllByText('Rent');
    expect(screen.queryByTestId('copy-budget-empty')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Budget actions' })
    ).not.toBeInTheDocument();
  });

  it('copies, refreshes items, incomes and the income sum, and toasts', async () => {
    copySucceeds(result());
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('income-sum')).toHaveTextContent('0')
    );
    mocked.getIncomeSum.mockResolvedValue(1234);

    fireEvent.click(await copyButton());

    expect(await screen.findAllByText('Rent')).not.toHaveLength(0);
    expect(screen.getAllByText('Groceries')).not.toHaveLength(0);
    expect(mocked.copyBudget).toHaveBeenCalledWith({
      from: PREV,
      to: TARGET,
      includeIncomes: true,
    });
    // Incomes card shows the copied pending income without a refetch
    expect(await screen.findByText('Salary')).toBeInTheDocument();
    // Dashboard total for the month was revalidated
    await waitFor(() =>
      expect(screen.getByTestId('income-sum')).toHaveTextContent('1234')
    );
    expect(toast).toHaveBeenCalledWith({
      title: `Copied 2 items from ${label(PREV)}`,
      description: '1 income added as pending.',
    });
    expect(screen.queryByTestId('copy-budget-empty')).not.toBeInTheDocument();
  });

  it('shows the copied rows from the response, not a refetch', async () => {
    // Reads keep returning nothing, as a Sheets read right after a write can
    mocked.copyBudget.mockResolvedValue(result());
    renderPage();
    fireEvent.click(await copyButton());
    expect(await screen.findAllByText('Rent')).not.toHaveLength(0);
    expect(await screen.findByText('Salary')).toBeInTheDocument();
  });

  it('refreshes the month when a copy times out', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mocked.copyBudget.mockImplementation(async () => {
      saved(result());
      throw new Error('timeout of 30000ms exceeded');
    });
    renderPage();
    fireEvent.click(await copyButton());
    expect(await screen.findAllByText('Rent')).not.toHaveLength(0);
    expect(toast).toHaveBeenCalledWith({
      title: 'The copy may not have finished',
      description: 'Refreshing this month to show what was copied.',
      variant: 'destructive',
    });
  });

  it('sends includeIncomes false when the switch is turned off', async () => {
    copySucceeds(result({ incomes: [], items: [item('i1', 'Rent', 1000)] }));
    renderPage();
    await copyButton();
    fireEvent.click(
      screen.getByRole('switch', { name: 'Include incomes (as pending)' })
    );
    fireEvent.click(await copyButton());
    await waitFor(() =>
      expect(mocked.copyBudget).toHaveBeenCalledWith({
        from: PREV,
        to: TARGET,
        includeIncomes: false,
      })
    );
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({
        title: `Copied 1 item from ${label(PREV)}`,
        description: undefined,
      })
    );
  });

  it('says when incomes were skipped', async () => {
    copySucceeds(result({ incomes: [], incomes_skipped: true }));
    renderPage();
    fireEvent.click(await copyButton());
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({
        title: `Copied 2 items from ${label(PREV)}`,
        description: `Incomes were not copied: ${label(TARGET)} already has incomes.`,
      })
    );
  });

  it.each([
    [
      404,
      `No budget items found for ${PREV.year}/${PREV.month}`,
      'Nothing to copy',
      `${label(PREV)} has no budget items.`,
    ],
    [
      409,
      `Budget for ${TARGET.year}/${TARGET.month} already has items`,
      `${label(TARGET)} already has a budget`,
      'Copying only works into a month with no items.',
    ],
    [
      409,
      'A budget copy is already in progress',
      'A copy is already running',
      'Wait for it to finish, then check this month again.',
    ],
    [
      400,
      'Cannot copy more than 100 budget items',
      'Too many rows to copy',
      'Cannot copy more than 100 budget items',
    ],
    [
      500,
      'Failed to copy budget',
      'The copy may not have finished',
      'Refreshing this month to show what was copied.',
    ],
  ])(
    'shows a clear toast for a %i (%s)',
    async (status, message, title, description) => {
      mocked.copyBudget.mockRejectedValue(apiError(status, message));
      jest.spyOn(console, 'error').mockImplementation(() => {});
      renderPage();
      fireEvent.click(await copyButton());
      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith({
          title,
          description,
          variant: 'destructive',
        })
      );
      // Still offered, so the user can try again
      expect(await copyButton()).toBeEnabled();
    }
  );

  it('ignores a second click while the copy runs', async () => {
    let resolve!: (value: CopyBudgetResult) => void;
    mocked.copyBudget.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    renderPage();
    const button = await copyButton();
    fireEvent.click(button);
    fireEvent.click(button);

    const busy = await screen.findByRole('button', { name: /Copying/ });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    expect(mocked.copyBudget).toHaveBeenCalledTimes(1);

    await act(async () => {
      saved(result());
      resolve(result());
    });
    expect(await screen.findAllByText('Rent')).not.toHaveLength(0);
    expect(mocked.copyBudget).toHaveBeenCalledTimes(1);
  });

  it('copies from a month picked in the dialog', async () => {
    copySucceeds(result());
    renderPage();
    const menu = await screen.findByRole('button', { name: 'Budget actions' });
    // Radix opens the menu from the keyboard; jsdom has no PointerEvent
    fireEvent.keyDown(menu, { key: 'Enter' });
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Copy from another month…' })
    );

    const dialog = await screen.findByRole('dialog');
    // Source starts at the previous month; pick January of last year
    fireEvent.click(within(dialog).getByRole('button', { name: label(PREV) }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Previous year' })
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Jan' }));
    const source = { year: PREV.year - 1, month: 1 };
    expect(
      within(dialog).getByRole('button', { name: label(source) })
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole('switch', {
        name: 'Include incomes (as pending)',
      })
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy' }));

    await waitFor(() =>
      expect(mocked.copyBudget).toHaveBeenCalledWith({
        from: source,
        to: TARGET,
        includeIncomes: false,
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(await screen.findAllByText('Rent')).not.toHaveLength(0);
  });
});

describe('previousMonth', () => {
  it('wraps January to December of the year before', () => {
    expect(previousMonth({ year: 2026, month: 1 })).toEqual({
      year: 2025,
      month: 12,
    });
    expect(previousMonth({ year: 2026, month: 7 })).toEqual({
      year: 2026,
      month: 6,
    });
  });
});
