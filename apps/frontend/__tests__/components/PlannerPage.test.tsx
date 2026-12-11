import type { ReactNode } from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import PlannerPage from '../../app/(protected)/planner/page';
import { PlansService } from '../../lib/plans-service';
import { TransactionsService } from '../../lib/transactions-service';
import { showToast } from '../../hooks/useToast';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import type { Plan } from '../../types/plans';
import type { Transaction } from '../../types/transactions';

jest.mock('../../lib/plans-service');
jest.mock('../../lib/transactions-service');
jest.mock('../../hooks/useToast', () => ({
  ...jest.requireActual('../../hooks/useToast'),
  showToast: jest.fn(),
}));
jest.mock('../../hooks/useMediaQuery', () => ({ useMediaQuery: jest.fn() }));
// The page reads ?view= from the URL; serve it from jsdom's location.
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const plans = PlansService as jest.Mocked<typeof PlansService>;
const transactions = TransactionsService as jest.Mocked<
  typeof TransactionsService
>;
const mediaQuery = useMediaQuery as jest.MockedFunction<typeof useMediaQuery>;

const monthPlan: Plan = {
  id: 'm1',
  period: 'month',
  start_date: '2026-12-01',
  amount: 310,
  note: '',
};
const dayPlan: Plan = {
  id: 'd1',
  period: 'day',
  start_date: '2026-12-08',
  amount: 25,
  note: 'Dinner out',
};
const spend: Transaction = {
  id: 't1',
  name: 'Coffee',
  amount: 12,
  category_id: 'c1',
  date: '2026-12-08',
  user_id: 'u1',
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Serve plans like the API: those overlapping from..to (inclusive). */
function servePlans(all: Plan[]) {
  plans.getPlans.mockImplementation(async (from, to) =>
    all.filter((p) => {
      const [y, m, d] = p.start_date.split('-').map(Number);
      const end =
        p.period === 'day'
          ? new Date(y, m - 1, d)
          : p.period === 'week'
            ? new Date(y, m - 1, d + 6)
            : new Date(y, m, 0);
      return p.start_date <= to && ymd(end) >= from;
    })
  );
}

/** Serve transactions like the API: new Date(date) within the bounds. */
function serveTransactions(all: Transaction[]) {
  transactions.getTransactions.mockImplementation(async (f) =>
    all.filter((t) => {
      const at = new Date(t.date);
      return (
        (!f?.date_from || at >= new Date(f.date_from)) &&
        (!f?.date_to || at <= new Date(f.date_to))
      );
    })
  );
}

function renderPage() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      {children}
    </SWRConfig>
  );
  return render(<PlannerPage />, { wrapper });
}

const dayCell = (label: string) =>
  screen.findByRole('button', { name: new RegExp(`^${label}:`) });

beforeAll(() => {
  // Only fake the clock's date: "today" is Tuesday 8 December 2026.
  jest.useFakeTimers({
    now: new Date(2026, 11, 8, 12),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
      'hrtime',
    ],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState(null, '', '/planner');
  mediaQuery.mockReturnValue(true);
  servePlans([monthPlan, dayPlan]);
  serveTransactions([spend]);
});

describe('PlannerPage (Month view)', () => {
  it('loads the visible Monday-first grid range and shows plan vs spent', async () => {
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Set plan for December 2026' })
    ).toBeInTheDocument();
    expect(plans.getPlans).toHaveBeenCalledWith('2026-11-30', '2027-01-03');
    // Spending for the grid's local days (padded a day each side for
    // bare-date rows), not the newest 500
    expect(transactions.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        date_from: new Date(2026, 10, 29).toISOString(),
        date_to: new Date(2027, 0, 4, 23, 59, 59, 999).toISOString(),
      })
    );

    const today = await dayCell('Tuesday, December 8');
    expect(today).toHaveAccessibleName(
      'Tuesday, December 8: planned $25, spent $12, today'
    );
    expect(today).toHaveAttribute('data-today', 'true');
    // Today is the current date; the selection is a pressed button
    expect(today).toHaveAttribute('aria-current', 'date');
    expect(today).toHaveAttribute('aria-pressed', 'true');
    expect(await dayCell('Wednesday, December 9')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    // Other days inherit the month plan ÷ 31
    expect(await dayCell('Wednesday, December 9')).toHaveAccessibleName(
      'Wednesday, December 9: planned $10, spent $0'
    );
    // Month summary: 30 days * 10 + 25
    expect(screen.getByText('Planned $325 · Spent $12')).toBeInTheDocument();
    // Days of other months are greyed, not buttons
    expect(
      within(screen.getByRole('table', { name: 'Month plan' }))
        .getAllByRole('cell')
        .filter((c) => c.getAttribute('data-outside') === 'true')
        .map((c) => c.textContent)
    ).toEqual(['30', '1', '2', '3']);
  });

  it('offers Day, Week and Month views, starting on Month', async () => {
    renderPage();
    const group = await screen.findByRole('radiogroup', {
      name: 'Calendar view',
    });
    expect(within(group).getByRole('radio', { name: 'Day' })).toBeEnabled();
    expect(within(group).getByRole('radio', { name: 'Week' })).toBeEnabled();
    expect(within(group).getByRole('radio', { name: 'Month' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('moves between months and back to today', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Set plan for December 2026' });
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(
      await screen.findByRole('button', { name: 'Set plan for January 2027' })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(plans.getPlans).toHaveBeenLastCalledWith(
        '2026-12-28',
        '2027-01-31'
      )
    );
    await waitFor(() =>
      expect(transactions.getTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          date_from: new Date(2026, 11, 27).toISOString(),
          date_to: new Date(2027, 1, 1, 23, 59, 59, 999).toISOString(),
        })
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(
      await screen.findByRole('button', { name: 'Set plan for December 2026' })
    ).toBeInTheDocument();
  });

  it('sets a day plan from a tapped day', async () => {
    const saved: Plan = {
      ...monthPlan,
      id: 'd2',
      period: 'day',
      start_date: '2026-12-09',
      amount: 40,
      note: 'Gift',
    };
    plans.upsertPlan.mockResolvedValue(saved);
    renderPage();
    fireEvent.click(await dayCell('Wednesday, December 9'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Set plan')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Now \$10 from the month plan/)
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Planned amount'), {
      target: { value: '40' },
    });
    fireEvent.change(within(dialog).getByLabelText('Note (optional)'), {
      target: { value: 'Gift' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));

    await waitFor(() =>
      expect(plans.upsertPlan).toHaveBeenCalledWith({
        period: 'day',
        start_date: '2026-12-09',
        amount: 40,
        note: 'Gift',
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(showToast).toHaveBeenCalledWith({ title: 'Plan saved' });
    expect(await dayCell('Wednesday, December 9')).toHaveAccessibleName(
      'Wednesday, December 9: planned $40, spent $0'
    );
  });

  it('edits an existing day plan', async () => {
    plans.upsertPlan.mockResolvedValue({ ...dayPlan, amount: 30 });
    renderPage();
    fireEvent.click(await dayCell('Tuesday, December 8'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit plan')).toBeInTheDocument();
    const amount = within(dialog).getByLabelText('Planned amount');
    expect(amount).toHaveValue(25);
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue(
      'Dinner out'
    );
    fireEvent.change(amount, { target: { value: '30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));

    expect(await dayCell('Tuesday, December 8')).toHaveAccessibleName(
      'Tuesday, December 8: planned $30, spent $12, today'
    );
  });

  it('removes a plan', async () => {
    plans.deletePlan.mockResolvedValue();
    renderPage();
    fireEvent.click(await dayCell('Tuesday, December 8'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(plans.deletePlan).toHaveBeenCalledWith('d1'));
    expect(showToast).toHaveBeenCalledWith({ title: 'Plan removed' });
    // The day falls back to the month plan
    expect(await dayCell('Tuesday, December 8')).toHaveAccessibleName(
      'Tuesday, December 8: planned $10, spent $12, today'
    );
  });

  it('opens the month plan from the title', async () => {
    plans.upsertPlan.mockResolvedValue({ ...monthPlan, amount: 620 });
    renderPage();
    await screen.findByText('Planned $325 · Spent $12');
    fireEvent.click(
      screen.getByRole('button', { name: 'Set plan for December 2026' })
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/December 2026/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Planned amount')).toHaveValue(310);
    fireEvent.change(within(dialog).getByLabelText('Planned amount'), {
      target: { value: '620' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));
    await waitFor(() =>
      expect(plans.upsertPlan).toHaveBeenCalledWith(
        expect.objectContaining({
          period: 'month',
          start_date: '2026-12-01',
          amount: 620,
        })
      )
    );
  });

  it('opens a day plan for the selected day from the + button', async () => {
    renderPage();
    await dayCell('Tuesday, December 8');
    fireEvent.click(screen.getByRole('button', { name: 'Set plan' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Tuesday, December 8/)).toBeInTheDocument();
    // Switch the same dialog to the month plan
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Month' }));
    expect(within(dialog).getByLabelText('Planned amount')).toHaveValue(310);
  });

  it('keeps the dialog open and shows a toast when saving fails', async () => {
    plans.upsertPlan.mockRejectedValue(new Error('Sheet is busy'));
    renderPage();
    fireEvent.click(await dayCell('Wednesday, December 9'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Planned amount'), {
      target: { value: '5' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({
        title: 'Failed to save plan',
        description: 'Sheet is busy',
        variant: 'destructive',
      })
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows a toast when removing fails', async () => {
    plans.deletePlan.mockRejectedValue(new Error('nope'));
    renderPage();
    fireEvent.click(await dayCell('Tuesday, December 8'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Failed to remove plan',
          variant: 'destructive',
        })
      )
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not save an empty or negative amount', async () => {
    renderPage();
    fireEvent.click(await dayCell('Wednesday, December 9'));
    const dialog = await screen.findByRole('dialog');
    const save = within(dialog).getByRole('button', { name: 'Save plan' });
    expect(save).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Planned amount'), {
      target: { value: '-3' },
    });
    expect(save).toBeDisabled();
  });

  it('shows an error with retry when plans fail to load', async () => {
    plans.getPlans.mockRejectedValueOnce(new Error('Plans are down'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Plans are down'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await dayCell('Tuesday, December 8')).toBeInTheDocument();
  });

  it('on mobile, a tapped day opens the day sheet first', async () => {
    mediaQuery.mockReturnValue(false);
    renderPage();
    fireEvent.click(await dayCell('Tuesday, December 8'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Coffee')).toBeInTheDocument();
    expect(within(sheet).getByText('Day plan')).toBeInTheDocument();
    fireEvent.click(
      within(sheet).getByRole('button', { name: 'Edit day plan' })
    );
    expect(await screen.findByLabelText('Planned amount')).toHaveValue(25);
  });
});
