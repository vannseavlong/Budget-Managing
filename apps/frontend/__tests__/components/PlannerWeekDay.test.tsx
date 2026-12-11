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
// The page reads ?view= from the URL; serve it from jsdom's location.
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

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

const view = (name: 'Day' | 'Week' | 'Month') =>
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: 'Calendar view' })).getByRole(
      'radio',
      { name }
    )
  );

const title = (text: string) =>
  screen.findByRole('button', { name: `Set plan for ${text}` });

const dayCell = (label: string) =>
  screen.findByRole('button', { name: new RegExp(`^${label}:`) });

/**
 * Every view loads the month grid around the selected day; transactions
 * are asked for a day wider on each side (bare-date rows).
 */
const expectGrid = async (from: Date, to: Date) => {
  await waitFor(() =>
    expect(plans.getPlans).toHaveBeenLastCalledWith(ymd(from), ymd(to))
  );
  await waitFor(() =>
    expect(transactions.getTransactions).toHaveBeenLastCalledWith(
      expect.objectContaining({
        date_from: new Date(
          from.getFullYear(),
          from.getMonth(),
          from.getDate() - 1
        ).toISOString(),
        date_to: new Date(
          to.getFullYear(),
          to.getMonth(),
          to.getDate() + 1,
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
  window.history.replaceState(null, '', '/planner');
  mediaQuery.mockReturnValue(true);
  servePlans([monthPlan, dayPlan]);
  serveTransactions([coffee]);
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
      within(
        screen.getByRole('radiogroup', { name: 'Calendar view' })
      ).getByRole('radio', { name: 'Week' })
    ).toHaveAttribute('aria-checked', 'true');
    await expectGrid(new Date(2026, 10, 30), new Date(2027, 0, 3));

    const list = await screen.findByRole('list', { name: 'Week plan' });
    const days = within(list).getAllByRole('button');
    expect(days.map((d) => d.getAttribute('aria-label'))).toEqual([
      'Monday, December 7: planned $10, spent $0',
      'Tuesday, December 8: planned $25, spent $12, today',
      'Wednesday, December 9: planned $10, spent $0',
      'Thursday, December 10: planned $10, spent $0',
      'Friday, December 11: planned $10, spent $0',
      'Saturday, December 12: planned $10, spent $0',
      'Sunday, December 13: planned $10, spent $0',
    ]);
    expect(days[1]).toHaveAttribute('aria-current', 'date');
    expect(days[1]).toHaveAttribute('aria-pressed', 'true');
    expect(days[0]).not.toHaveAttribute('aria-current');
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

    const calls = plans.getPlans.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(await title('Dec 14 – 20, 2026')).toBeInTheDocument();
    // Still December's grid: no new request
    expect(await dayCell('Monday, December 14')).toBeInTheDocument();
    expect(plans.getPlans).toHaveBeenCalledTimes(calls);

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    // Tuesday Dec 1 is selected: still December's grid
    expect(await title('Nov 30 – Dec 6, 2026')).toBeInTheDocument();
    expect(plans.getPlans).toHaveBeenCalledTimes(calls);

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(await title('Nov 23 – 29, 2026')).toBeInTheDocument();
    // November's grid
    await expectGrid(new Date(2026, 9, 26), new Date(2026, 11, 6));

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
    expect(within(dialog).getByRole('radio', { name: 'Week' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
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
    servePlans([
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
    expect(within(dialog).getByRole('radio', { name: 'Day' })).toHaveAttribute(
      'aria-checked',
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
    // Two weeks back is November: a new month grid
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Spending is down'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('list', { name: 'Week plan' })
    ).toBeInTheDocument();
    expect(await dayCell('Monday, November 23')).toBeInTheDocument();
  });
});

describe('PlannerPage (Day view)', () => {
  it('shows the day plan vs spent, what remains and the day transactions', async () => {
    renderPage();
    await title('December 2026');
    view('Day');

    expect(await title('Tuesday, December 8, 2026')).toBeInTheDocument();
    await expectGrid(new Date(2026, 10, 30), new Date(2027, 0, 3));

    const plan = await screen.findByRole('region', { name: 'Day plan' });
    expect(plan).toHaveTextContent('Planned$25Spent$12Remaining$13');
    expect(within(plan).getByText('Day plan · Dinner out')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Day transactions' });
    expect(within(list).getByText('Coffee')).toBeInTheDocument();
    expect(within(list).getByText('Food')).toBeInTheDocument();
    expect(within(list).getByText('$12')).toBeInTheDocument();
    expect(screen.getByText('Planned $25 · Spent $12')).toBeInTheDocument();
    // The rail sums the whole week, not just the loaded day
    const rail = screen.getByRole('region', { name: "This week's plan" });
    expect(rail).toHaveTextContent('Dec 7 – Dec 13');
    expect(rail).toHaveTextContent('$12of $85');
    expect(rail).toHaveTextContent('$73 left');
  });

  it('shows how much is over the plan', async () => {
    serveTransactions([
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

    const calls = transactions.getTransactions.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(await title('Wednesday, December 9, 2026')).toBeInTheDocument();
    expect(transactions.getTransactions).toHaveBeenCalledTimes(calls);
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
    await expectGrid(new Date(2026, 11, 28), new Date(2027, 0, 31));

    view('Day');
    expect(await title('Friday, January 1, 2027')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(await title('Thursday, December 31, 2026')).toBeInTheDocument();

    view('Month');
    expect(await title('December 2026')).toBeInTheDocument();
    expect(await dayCell('Thursday, December 31')).toBeInTheDocument();
    expect(await dayCell('Thursday, December 31')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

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

describe('PlannerPage (view in the URL)', () => {
  it('writes the view to ?view= so a reload keeps it', async () => {
    window.history.replaceState(null, '', '/planner?tab=x');
    const { unmount } = renderPage();
    await title('December 2026');

    view('Week');
    await title('Dec 7 – 13, 2026');
    expect(window.location.search).toBe('?tab=x&view=week');
    view('Day');
    await title('Tuesday, December 8, 2026');
    expect(window.location.search).toBe('?tab=x&view=day');

    // "Reload": a fresh page opens on the view in the URL
    unmount();
    renderPage();
    expect(await title('Tuesday, December 8, 2026')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Day' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('opens Week view from ?view=week', async () => {
    window.history.replaceState(null, '', '/planner?view=week');
    renderPage();
    expect(await title('Dec 7 – 13, 2026')).toBeInTheDocument();
  });

  it('falls back to Month view for a missing or unknown ?view=', async () => {
    window.history.replaceState(null, '', '/planner?view=year');
    renderPage();
    expect(await title('December 2026')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});

describe('PlannerPage (loading a new month)', () => {
  it('never shows the previous month as the new period while it loads', async () => {
    renderPage();
    await title('December 2026');
    view('Week');
    await screen.findByRole('list', { name: 'Week plan' });

    // January's plans never arrive
    const december = plans.getPlans.getMockImplementation()!;
    plans.getPlans.mockImplementation((from, to) =>
      from === '2026-12-28' ? new Promise(() => {}) : december(from, to)
    );
    // Dec 29 is still December; Jan 5 needs January's grid
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    }
    expect(await title('Jan 4 – 10, 2027')).toBeDisabled();
    await waitFor(() =>
      expect(plans.getPlans).toHaveBeenLastCalledWith(
        '2026-12-28',
        '2027-01-31'
      )
    );

    const assertNothingStale = () => {
      expect(
        screen.queryByRole('list', { name: 'Week plan' })
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/\$0/)).not.toBeInTheDocument();
      expect(
        screen.queryByText('No spending recorded this day.')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /week plan|day plan/ })
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Set plan' })).toBeDisabled();
      expect(
        document.querySelectorAll('[aria-busy="true"]').length
      ).toBeGreaterThan(0);
    };
    assertNothingStale();

    view('Day');
    expect(await title('Tuesday, January 5, 2027')).toBeDisabled();
    assertNothingStale();
  });
});
