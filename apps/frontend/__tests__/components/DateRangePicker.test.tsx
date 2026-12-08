import { render, screen, fireEvent, within } from '@testing-library/react';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { DateRangeValue, presetRange } from '@/lib/date-range';

function setup(value: DateRangeValue = presetRange('this-month')) {
  const onChange = jest.fn();
  render(<DateRangePicker value={value} onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: /\d{4}|All time/ }));
  return { onChange };
}

describe('DateRangePicker', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
  });
  afterAll(() => jest.useRealTimers());

  it('shows the applied range on the trigger', () => {
    render(
      <DateRangePicker value={presetRange('this-month')} onChange={jest.fn()} />
    );
    expect(
      screen.getByRole('button', { name: '01 Dec, 2026 - 31 Dec, 2026' })
    ).toBeInTheDocument();
  });

  it('applies a preset only when Apply is pressed', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }));
    expect(
      screen.getByText('Dec 2 – Dec 8, 2026 · 7 days')
    ).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith(presetRange('last-7'));
  });

  it('Cancel discards the draft, and reopening shows the applied range', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Last 90 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /2026/ }));
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(
      screen.getByText('Dec 1 – Dec 31, 2026 · 31 days')
    ).toBeInTheDocument();
  });

  it('Escape closes without applying', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }));
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  });

  it('starts weeks on Monday', () => {
    setup();
    // December 2026's first row starts on Monday 30 November.
    const firstWeek = within(screen.getAllByRole('grid')[0]).getAllByRole(
      'row'
    )[0];
    expect(firstWeek).toHaveAccessibleName('30 1 2 3 4 5 6');
  });

  it('leaves days of the neighbouring month unselected', () => {
    // Nov 28 – Dec 3 shown on December: Nov 30 is in range but greyed.
    setup({
      preset: 'custom',
      from: new Date(2026, 10, 28),
      to: new Date(2026, 11, 3),
    });
    const grid = screen.getAllByRole('grid')[0];
    const nov30 = within(grid).getByRole('button', { name: /November 30th/ });
    expect(nov30).toHaveAttribute('data-range-middle', 'false');
    const dec2 = within(grid).getByRole('button', { name: /December 2nd/ });
    expect(dec2).toHaveAttribute('data-range-middle', 'true');
  });

  it('Reset goes back to this month', () => {
    const { onChange } = setup(presetRange('last-30'));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith(presetRange('this-month'));
  });

  it('two day clicks make a custom range, in either order', () => {
    const { onChange } = setup();
    // Re-query the grid each time: the calendar re-renders after a click.
    const day = (name: RegExp) =>
      within(screen.getAllByRole('grid')[0]).getByRole('button', { name });
    fireEvent.click(day(/December 8th/));
    fireEvent.click(day(/December 3rd/));
    expect(
      screen.getByText('Dec 3 – Dec 8, 2026 · 6 days')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Custom range' })
    ).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({
      preset: 'custom',
      from: new Date(2026, 11, 3),
      to: new Date(2026, 11, 8),
    });
  });

  it('can choose All time', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'All time' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({
      preset: 'all',
      from: null,
      to: null,
    });
  });
});

describe('Calendar grid identity', () => {
  it('keeps the same day button element across a selection', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 8, 10));
    render(
      <DateRangePicker value={presetRange('this-month')} onChange={jest.fn()} />
    );
    fireEvent.click(screen.getByRole('button', { name: /2026/ }));
    const before = within(screen.getAllByRole('grid')[0]).getByRole('button', {
      name: /December 10th/,
    });
    fireEvent.click(before);
    const after = within(screen.getAllByRole('grid')[0]).getByRole('button', {
      name: /December 10th/,
    });
    expect(after).toBe(before);
    jest.useRealTimers();
  });
});
