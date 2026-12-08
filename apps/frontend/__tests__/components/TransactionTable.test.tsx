import { fireEvent, render, screen, within } from '@testing-library/react';
import { TransactionTable } from '@/components/common/TransactionTable';
import { presetRange } from '@/lib/date-range';

const tx = (id: string, date: string) => ({
  id,
  itemName: `Item ${id}`,
  amount: 10,
  category: 'Food',
  date,
  time: '',
});

// The table renders a mobile list and a desktop table (CSS picks one), so
// every row shows up twice in jsdom: count the mobile list only.
const shownItems = () =>
  within(screen.getAllByRole('list')[0])
    .queryAllByText(/^Item /)
    .map((el) => el.textContent);

describe('TransactionTable period filter', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());

  const transactions = [
    tx('nov30', '2026-11-30'),
    tx('dec1', '2026-12-01'),
    tx('dec31', '2026-12-31'),
    tx('jan1', '2027-01-01'),
  ];

  it('starts at this month, with both month edges included', () => {
    render(<TransactionTable transactions={transactions} />);
    expect(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    ).toBeInTheDocument();
    expect(shownItems()).toEqual(['Item dec1', 'Item dec31']);
  });

  it('filters inclusively by local day for a custom range', () => {
    render(
      <TransactionTable
        transactions={transactions}
        period={{
          preset: 'custom',
          from: new Date(2026, 10, 30),
          to: new Date(2026, 11, 1),
        }}
      />
    );
    expect(shownItems()).toEqual(['Item nov30', 'Item dec1']);
  });

  it('shows everything for All time', () => {
    render(
      <TransactionTable
        transactions={transactions}
        period={presetRange('all')}
      />
    );
    expect(shownItems()).toHaveLength(4);
  });

  it('offers Show all time when the period is empty', () => {
    const onPeriodChange = jest.fn();
    render(
      <TransactionTable
        transactions={transactions}
        period={presetRange('today')}
        onPeriodChange={onPeriodChange}
      />
    );
    expect(
      screen.getAllByText('No transactions in this period.').length
    ).toBeGreaterThan(0);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Show all time' })[0]
    );
    expect(onPeriodChange).toHaveBeenCalledWith(presetRange('all'));
  });

  it('search that empties the period offers Clear filters, not All time', () => {
    const onPeriodChange = jest.fn();
    render(
      <TransactionTable
        transactions={transactions}
        period={presetRange('this-month')}
        onPeriodChange={onPeriodChange}
      />
    );
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'zzz' },
    });
    expect(
      screen.getAllByText('No matching transactions.').length
    ).toBeGreaterThan(0);
    expect(screen.queryByText('No transactions in this period.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show all time' })).toBeNull();

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Clear filters' })[0]
    );
    expect(shownItems()).toEqual(['Item dec1', 'Item dec31']);
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(onPeriodChange).not.toHaveBeenCalled();
  });

  it('with no transactions at all, just says none were found', () => {
    render(<TransactionTable transactions={[]} />);
    expect(
      screen.getAllByText('No transactions found.').length
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Show all time' })).toBeNull();
  });

  it('Show all time works without a controlling parent too', () => {
    render(<TransactionTable transactions={[tx('old', '2025-03-04')]} />);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Show all time' })[0]
    );
    expect(shownItems()).toEqual(['Item old']);
    expect(
      screen.getByRole('button', { name: 'All time' })
    ).toBeInTheDocument();
  });

  it('opens a Monday-first range picker', () => {
    render(<TransactionTable transactions={transactions} />);
    fireEvent.click(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    );
    const firstWeek = within(screen.getAllByRole('grid')[0]).getAllByRole(
      'row'
    )[0];
    expect(firstWeek).toHaveAccessibleName('30 1 2 3 4 5 6');
  });
});
