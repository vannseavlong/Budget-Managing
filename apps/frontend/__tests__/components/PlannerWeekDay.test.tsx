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
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatWeekTitle } from '../../components/planner/format';
import type { Plan } from '../../types/plans';
import type { Transaction } from '../../types/transactions';

jest.mock('../../lib/plans-service');
jest.mock('../../lib/transactions-service');
jest.mock('../../hooks/useToast', () => ({
  ...jest.requireActual('../../hooks/useToast'),
  showToast: jest.fn(),
}));
jest.mock('../../hooks/useMediaQuery', () => ({ useMediaQuery: jest.fn() }));

const plans = PlansService as jest.Mocked<typeof PlansService>;
const transactions = TransactionsService as jest.Mocked<
  typeof TransactionsService
>;
const mediaQuery = useMediaQuery as jest.MockedFunction<typeof useMediaQuery>;

// December 2026: $310 / 31 days = $10 a day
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
const coffee: Transaction = {
  id: 't1',
  name: 'Coffee',
  amount: 12,
  category_id: 'c1',
  category_name: 'Food',
  date: '2026-12-08',
  user_id: 'u1',
};

function renderPage() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      {children}
    </SWRConfig>
  );
  return render(<PlannerPage />, { wrapper });
}

const view = (name: 'Day' | 'Week' | 'Month') =>
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Calendar view' })).getByRole(
      'button',
      { name }
    )
  );

const title = (text: string) =>
  screen.findByRole('button', { name: `Set plan for ${text}` });

const dayCell = (label: string) =>
  screen.findByRole('button', { name: new RegExp(`^${label}:`) });

const expectRange = async (from: Date, to: Date) => {
  const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await waitFor(() =>
    expect(plans.getPlans).toHaveBeenLastCalledWith(key(from), key(to))
  );
  await waitFor(() =>
    expect(transactions.getTransactions).toHaveBeenLastCalledWith(
      expect.objectContaining({
        date_from: from.toISOString(),
        date_to: new Date(
          to.getFullYear(),
          to.getMonth(),
          to.getDate(),
          23,
          59,
          59,
          999
        ).toISOString(),
      })
    )
  );
};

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
  mediaQuery.mockReturnValue(true);
  plans.getPlans.mockResolvedValue([monthPlan, dayPlan]);
  transactions.getTransactions.mockResolvedValue([coffee]);
});

describe('formatWeekTitle', () => {
  it('formats weeks inside a month, across months and across years', () => {
    expect(formatWeekTitle(new Date(2026, 11, 7))).toBe('Dec 7 – 13, 2026');
    expect(formatWeekTitle(new Date(2026, 10, 30))).toBe(
      'Nov 30 – Dec 6, 2026'
    );
    expect(formatWeekTitle(new Date(2026, 11, 28))).toBe(
      'Dec 28, 2026 – Jan 3, 2027'
    );
  });
});

describe('PlannerPage (Week view)', () => {
  it('shows Monday to Sunday with plan vs spent and a week total', async () => {
    renderPage();
    await title('December 2026');
    view('Week');

    expect(await title('Dec 7 – 13, 2026')).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Calendar view' })).getByRole(
        'button',
        { name: 'Week' }
      )
    ).toHaveAttribute('aria-pressed', 'true');
    await expectRange(new Date(2026, 11, 7), new Date(2026, 11, 13));

    const list = await screen.findByRole('list', { name: 'Week plan' });
    const days = within(list).getAllByRole('button');
    expect(days.map((d) => d.getAttribute('aria-label'))).toEqual([
      'Monday, December 7: planned $10, spent $0',
      'Tuesday, December 8: planned $25, spent $12',
      'Wednesday, December 9: planned $10, spent $0',
      'Thursday, December 10: planned $10, spent $0',
      'Friday, December 11: planned $10, spent $0',
      'Saturday, December 12: planned $10, spent $0',
      'Sunday, December 13: planned $10, spent $0',
    ]);
    expect(days[1]).toHaveAttribute('data-today', 'true');
    expect(list).toHaveClass('grid-cols-7');

    // 6 days * $10 + $25
    const total = screen.getByRole('region', { name: 'Week total' });
    expect(
      within(total).getByText('Planned $85 · Spent $12')
    ).toBeInTheDocument();
    expect(within(total).getByText(/\$73 left/)).toBeInTheDocument();
    expect(
      within(total).getByRole('button', { name: 'Set week plan' })
    ).toBeInTheDocument();
    // The header subtitle sums the week too
    expect(screen.getAllByText('Planned $85 · Spent $12')).toHaveLength(2);
  });

  it('steps one week at a time and Today comes back', async () => {
    renderPage();
    await title('December 2026');
    view('Week');
    await title('Dec 7 – 13, 2026');

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(await title('Dec 14 – 20, 2026')).toBeInTheDocument();
    await expectRange(new Date(2026, 11, 14), new Date(2026, 11, 20));

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(await title('Nov 30 – Dec 6, 2026')).toBeInTheDocument();
    await expectRange(new Date(2026, 10, 30), new Date(2026, 11, 6));

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await title('Dec 7 – 13, 2026')).toBeInTheDocument();
  });

  it('sets a week plan that replaces the month plan but not day plans', async () => {
    const saved: Plan = {
      id: 'w1',
      period: 'week',
      start_date: '2026-12-07',
      amount: 140,
      note: '',
    };
    plans.upsertPlan.mockResolvedValue(saved);
    renderPage();
    await title('December 2026');
    view('Week');
    const total = await screen.findByRole('region', { name: 'Week total' });
    fireEvent.click(
      within(total).getByRole('button', { name: 'Set week plan' })
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/Week of Monday, December 7/)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Week' })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(dialog).getByText(/Now \$85 this week from other plans/)
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Planned amount'), {
      target: { value: '140' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));

    await waitFor(() =>
      expect(plans.upsertPlan).toHaveBeenCalledWith({
        period: 'week',
        start_date: '2026-12-07',
        amount: 140,
        note: '',
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    // 6 days * $140/7 + the $25 day plan
    expect(
      await within(total).findByText('Planned $145 · Spent $12')
    ).toBeInTheDocument();
    expect(await dayCell('Monday, December 7')).toHaveAccessibleName(
      'Monday, December 7: planned $20, spent $0'
    );
    expect(
      within(total).getByRole('button', { name: 'Edit week plan' })
    ).toBeInTheDocument();
  });

  it('opens the week plan from the title and the + button', async () => {
    plans.getPlans.mockResolvedValue([
      monthPlan,
      {
        id: 'w1',
        period: 'week',
        start_date: '2026-12-07',
        amount: 70,
        note: 'Lean week',
      },
    ]);
    renderPage();
    await title('December 2026');
    view('Week');
    fireEvent.click(await title('Dec 7 – 13, 2026'));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit plan')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Planned amount')).toHaveValue(70);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Set plan' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Planned amount')).toHaveValue(70);
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue(
      'Lean week'
    );
  });

  it('opens a day plan from a day column on desktop', async () => {
    renderPage();
    await title('December 2026');
    view('Week');
    fireEvent.click(await dayCell('Wednesday, December 9'));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/Wednesday, December 9/)
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Day' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('on mobile, lists the 7 days vertically and a tap opens the day sheet', async () => {
    mediaQuery.mockReturnValue(false);
    renderPage();
    await title('December 2026');
    view('Week');
    const list = await screen.findByRole('list', { name: 'Week plan' });
    expect(list).not.toHaveClass('grid-cols-7');
    expect(within(list).getAllByRole('listitem')).toHaveLength(7);

    fireEvent.click(await dayCell('Tuesday, December 8'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Coffee')).toBeInTheDocument();
  });

  it('shows an error when a new week fails to load, then retries', async () => {
    renderPage();
    await title('December 2026');
    view('Week');
    await screen.findByRole('list', { name: 'Week plan' });

    transactions.getTransactions.mockRejectedValueOnce(
      new Error('Spending is down')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Spending is down'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('list', { name: 'Week plan' })
    ).toBeInTheDocument();
    expect(await dayCell('Monday, December 14')).toBeInTheDocument();
  });
});

describe('PlannerPage (Day view)', () => {
  it('shows the day plan vs spent, what remains and the day transactions', async () => {
    renderPage();
    await title('December 2026');
    view('Day');

    expect(await title('Tuesday, December 8, 2026')).toBeInTheDocument();
    await expectRange(new Date(2026, 11, 8), new Date(2026, 11, 8));

    const plan = await screen.findByRole('region', { name: 'Day plan' });
    expect(plan).toHaveTextContent('Planned$25Spent$12Remaining$13');
    expect(within(plan).getByText('Day plan · Dinner out')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Day transactions' });
    expect(within(list).getByText('Coffee')).toBeInTheDocument();
    expect(within(list).getByText('Food')).toBeInTheDocument();
    expect(within(list).getByText('$12')).toBeInTheDocument();
    expect(screen.getByText('Planned $25 · Spent $12')).toBeInTheDocument();
  });

  it('shows how much is over the plan', async () => {
    transactions.getTransactions.mockResolvedValue([
      coffee,
      { ...coffee, id: 't2', name: 'Groceries', amount: 30 },
    ]);
    renderPage();
    await title('December 2026');
    view('Day');
    const plan = await screen.findByRole('region', { name: 'Day plan' });
    await waitFor(() =>
      expect(plan).toHaveTextContent('Planned$25Spent$42Over$17')
    );
  });

  it('steps one day at a time and edits the day plan', async () => {
    plans.upsertPlan.mockResolvedValue({ ...dayPlan, amount: 30 });
    renderPage();
    await title('December 2026');
    view('Day');
    await title('Tuesday, December 8, 2026');

    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(await title('Wednesday, December 9, 2026')).toBeInTheDocument();
    await expectRange(new Date(2026, 11, 9), new Date(2026, 11, 9));
    const plan = await screen.findByRole('region', { name: 'Day plan' });
    await waitFor(() =>
      expect(plan).toHaveTextContent('Planned$10Spent$0Remaining$10')
    );
    expect(
      within(plan).getByText('Month plan ÷ days in month')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No spending recorded this day.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await title('Tuesday, December 8, 2026');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit day plan' })
    );
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Planned amount');
    expect(amount).toHaveValue(25);
    fireEvent.change(amount, { target: { value: '30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save plan' }));
    await waitFor(() =>
      expect(plans.upsertPlan).toHaveBeenCalledWith({
        period: 'day',
        start_date: '2026-12-08',
        amount: 30,
        note: 'Dinner out',
      })
    );
    await waitFor(() =>
      expect(
        screen.getByRole('region', { name: 'Day plan' })
      ).toHaveTextContent('Planned$30Spent$12Remaining$18')
    );
  });
});

describe('PlannerPage (switching views)', () => {
  it('carries the selected date across views and Today works in each', async () => {
    renderPage();
    await title('December 2026');
    // Next month selects its 1st
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    await title('January 2027');

    view('Week');
    expect(await title('Dec 28, 2026 – Jan 3, 2027')).toBeInTheDocument();
    await expectRange(new Date(2026, 11, 28), new Date(2027, 0, 3));

    view('Day');
    expect(await title('Friday, January 1, 2027')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(await title('Thursday, December 31, 2026')).toBeInTheDocument();

    view('Month');
    expect(await title('December 2026')).toBeInTheDocument();
    expect(await dayCell('Thursday, December 31')).toBeInTheDocument();
    expect(
      (await dayCell('Thursday, December 31')).closest('[role="cell"]')
    ).toHaveAttribute('aria-current', 'date');

    view('Day');
    await title('Thursday, December 31, 2026');
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await title('Tuesday, December 8, 2026')).toBeInTheDocument();

    // A day picked in Month view opens in Week view
    view('Month');
    fireEvent.click(await dayCell('Friday, December 18'));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    view('Week');
    expect(await title('Dec 14 – 20, 2026')).toBeInTheDocument();
  });
});
