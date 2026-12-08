import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { SummaryTrends } from '@/components/summary/SummaryTrends';
import {
  TrendTooltip,
  compactMoney,
} from '@/components/charts/CategoryTrendChart';
import { useTransactionsInRange } from '@/hooks/useTransactionsInRange';
import { useMonthBudgetItems } from '@/hooks/useMonthBudgetItems';
import { categoryTrend } from '@/lib/summary-trends';

jest.mock('recharts', () => {
  const actual = jest.requireActual('recharts');
  return {
    ...actual,
    // jsdom has no layout, so give the chart a fixed size
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      React.cloneElement(
        children as React.ReactElement<object>,
        {
          width: 600,
          height: 300,
        } as object
      ),
  };
});
jest.mock('@/hooks/useTransactionsInRange', () => ({
  useTransactionsInRange: jest.fn(),
}));
jest.mock('@/hooks/useMonthBudgetItems', () => ({
  useMonthBudgetItems: jest.fn(),
}));

const mockTx = useTransactionsInRange as jest.Mock;
const mockBudget = useMonthBudgetItems as jest.Mock;

const tx = (
  category: string,
  amount: number,
  month: number,
  id = category
) => ({
  id: `${category}-${month}-${amount}`,
  name: 'x',
  amount,
  category_id: id,
  category_name: category,
  date: new Date(2026, month - 1, 10, 12).toISOString(),
  user_id: 'u',
});

const TRANSACTIONS = [
  tx('Food', 100, 11),
  tx('Food', 160, 12),
  tx('Rent', 500, 12),
  tx('Taxi', 40, 11),
];

function setup({
  transactions = TRANSACTIONS,
  items = [
    { id: 'i1', category_id: 'Food', category_name: 'Food', amount: 150 },
    { id: 'i2', category_id: 'Rent', category_name: 'Rent', amount: 600 },
  ],
  txState = {},
  budgetState = {},
}: {
  transactions?: unknown[];
  items?: unknown[];
  txState?: object;
  budgetState?: object;
} = {}) {
  const refetchTx = jest.fn();
  const refetchBudget = jest.fn();
  mockTx.mockReturnValue({
    transactions,
    incomplete: false,
    loading: false,
    error: null,
    refetch: refetchTx,
    ...txState,
  });
  mockBudget.mockReturnValue({
    items,
    loading: false,
    error: null,
    refetch: refetchBudget,
    ...budgetState,
  });
  const view = render(<SummaryTrends year={2026} month={12} />);
  return { ...view, refetchTx, refetchBudget };
}

describe('SummaryTrends', () => {
  it('loads the 6 local months up to the selected month', () => {
    setup();
    const [filters] = mockTx.mock.calls[0];
    expect(new Date(filters.date_from)).toEqual(new Date(2026, 6, 1));
    expect(new Date(filters.date_to)).toEqual(
      new Date(2026, 11, 31, 23, 59, 59, 999)
    );
    expect(mockBudget).toHaveBeenCalledWith(2026, 12);
  });

  it('shows a skeleton while transactions load', () => {
    setup({ txState: { loading: true } });
    expect(
      screen.getByRole('status', { name: 'Loading trends' })
    ).toBeInTheDocument();
    expect(screen.queryByText('Spending Trends')).not.toBeInTheDocument();
  });

  it('shows the rest while only the budget is loading', () => {
    setup({ budgetState: { loading: true } });
    expect(screen.getByText('Spending Trends')).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Loading budget' })
    ).toBeInTheDocument();
  });

  it('shows a transactions error with a retry', async () => {
    const { refetchTx } = setup({
      txState: { error: 'Sheet is unavailable' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Sheet is unavailable');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    });
    expect(refetchTx).toHaveBeenCalled();
  });

  it('keeps the chart and changes when only the budget fails', async () => {
    const { refetchBudget, refetchTx } = setup({
      items: [],
      budgetState: { error: 'Budget sheet down' },
    });
    expect(screen.getByText('Spending Trends')).toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: 'Biggest changes vs November 2026' })
    ).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Budget sheet down');
    expect(alert.closest('[data-slot="card"]')).toHaveTextContent(
      'Budget vs Actual'
    );
    await act(async () => {
      fireEvent.click(
        within(alert).getByRole('button', { name: /try again/i })
      );
    });
    expect(refetchBudget).toHaveBeenCalled();
    expect(refetchTx).not.toHaveBeenCalled();
  });

  it('notes when older months may be incomplete', () => {
    setup({ txState: { incomplete: true } });
    expect(
      screen.getByText(/older months may be incomplete/)
    ).toBeInTheDocument();
  });

  it('renders the stacked chart with a legend and a table view', () => {
    const { container } = setup();
    expect(screen.getByText('Spending Trends')).toBeInTheDocument();
    const legend = container.querySelector('.recharts-legend-wrapper');
    expect(legend).toHaveTextContent('Rent');
    expect(legend).toHaveTextContent('Food');
    expect(legend).toHaveTextContent('Taxi');

    const table = screen.getByRole('table', {
      name: 'Monthly spending by category',
    });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(7); // header + 6 months
    expect(rows[6]).toHaveTextContent('December 2026');
    expect(rows[6]).toHaveTextContent('$660.00');
    expect(rows[1]).toHaveTextContent('July 2026$0.00$0.00$0.00$0.00');
  });

  it('shows budget vs actual with variance and totals', () => {
    setup({ transactions: [...TRANSACTIONS, tx('Gifts', 25, 12)] });
    const table = screen.getByRole('table', {
      name: 'Budget vs actual by category for December 2026',
    });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Rent$600.00$500.00$100.00left');
    expect(rows[2]).toHaveTextContent('Food$150.00$160.00$10.00over');
    expect(rows[3]).toHaveTextContent('Gifts—$25.00Not budgeted');
    // Budgeted rows only, so the footer variance is the sum of row variances
    expect(rows[4]).toHaveTextContent('Budgeted total$750.00$660.00$90.00left');
    expect(rows[5]).toHaveTextContent('Not budgeted—$25.00');
  });

  it('shows the biggest changes vs last month', () => {
    setup();
    expect(screen.getByText('vs November 2026')).toBeInTheDocument();
    const list = screen.getByRole('list', {
      name: 'Biggest changes vs November 2026',
    });
    const text = within(list)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(text).toEqual([
      'Rent$0.00 → $500.00+$500.00new',
      'Food$100.00 → $160.00+$60.00+60%',
      'Taxi$40.00 → $0.00−$40.00−100%',
    ]);
  });

  it('shows empty states when there is no data', () => {
    setup({ transactions: [], items: [] });
    expect(
      screen.getByText('No spending in the 6 months up to December 2026.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No budget or spending for December 2026/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Set up a budget' })
    ).toHaveAttribute('href', '/budget');
    expect(
      screen.getByText('No category changed compared with November 2026.')
    ).toBeInTheDocument();
  });
});

describe('CategoryTrendChart pieces', () => {
  it('tooltip lists non-zero categories and the month total', () => {
    const trend = categoryTrend(TRANSACTIONS as never, {
      year: 2026,
      month: 12,
    });
    const row = trend.rows[5];
    render(<TrendTooltip trend={trend} active payload={[{ payload: row }]} />);
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getByText('Rent')).toBeInTheDocument();
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.queryByText('Taxi')).not.toBeInTheDocument();
    expect(screen.getByText('$660.00')).toBeInTheDocument();
  });

  it('formats axis ticks compactly', () => {
    expect(compactMoney(950)).toBe('$950');
    expect(compactMoney(1000)).toBe('$1k');
    expect(compactMoney(1250)).toBe('$1.3k');
    expect(compactMoney(12500)).toBe('$13k');
    expect(compactMoney(1_000_000)).toBe('$1M');
    expect(compactMoney(1_540_000)).toBe('$1.5M');
  });
});
