import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DatePicker, formatDay, parseDay } from '@/components/ui/date-picker';
import { clearDate, pickDate } from '@/test-utils/date';

function Harness(props: {
  initial?: string;
  min?: string;
  clearable?: boolean;
  onChange?: (v: string) => void;
}) {
  const [value, setValue] = useState(props.initial ?? '');
  return (
    <>
      <label htmlFor="d">When</label>
      <DatePicker
        id="d"
        value={value}
        min={props.min}
        clearable={props.clearable}
        onChange={(v) => {
          setValue(v);
          props.onChange?.(v);
        }}
      />
    </>
  );
}

describe('parseDay / formatDay', () => {
  it('round-trips a local day', () => {
    expect(formatDay(parseDay('2026-02-28')!)).toBe('2026-02-28');
  });

  it('rejects empty, malformed and rolled-over days', () => {
    expect(parseDay('')).toBeUndefined();
    expect(parseDay('12/08/2026')).toBeUndefined();
    expect(parseDay('2026-02-30')).toBeUndefined();
  });
});

describe('DatePicker', () => {
  it('shows the picked day on a labelled button, not a native input', () => {
    const { container } = render(<Harness initial="2026-12-11" />);
    const trigger = screen.getByLabelText('When');
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger).toHaveTextContent('11 Dec 2026');
    expect(container.querySelector('input[type="date"]')).toBeNull();
  });

  it('shows the placeholder when empty', () => {
    render(<Harness />);
    expect(screen.getByLabelText('When')).toHaveTextContent('Pick a date');
  });

  it('picks a day through the calendar and closes', () => {
    const onChange = jest.fn();
    render(<Harness initial="2026-12-11" onChange={onChange} />);
    pickDate(screen.getByLabelText('When'), '2027-03-05');
    expect(onChange).toHaveBeenCalledWith('2027-03-05');
    expect(screen.getByLabelText('When')).toHaveTextContent('5 Mar 2027');
    expect(screen.queryByRole('grid')).toBeNull();
  });

  it('uses shadcn selects for month and year, not native ones', () => {
    render(<Harness initial="2026-12-11" />);
    fireEvent.click(screen.getByLabelText('When'));
    expect(screen.getByLabelText('Choose the Month')).toHaveAttribute(
      'role',
      'combobox'
    );
    expect(screen.getByLabelText('Choose the Year')).toHaveTextContent('2026');
    expect(document.querySelector('select:not([aria-hidden])')).toBeNull();
  });

  it('disables days before min', () => {
    render(<Harness initial="2026-12-11" min="2026-12-10" />);
    fireEvent.click(screen.getByLabelText('When'));
    const day = (d: string) =>
      document.querySelector(`td[data-day="${d}"] button`) as HTMLElement;
    expect(day('2026-12-09')).toBeDisabled();
    expect(day('2026-12-10')).not.toBeDisabled();
  });

  it('offers Clear only when clearable', () => {
    const onChange = jest.fn();
    render(<Harness initial="2026-12-11" clearable onChange={onChange} />);
    clearDate(screen.getByLabelText('When'));
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.getByLabelText('When')).toHaveTextContent('Pick a date');
  });

  it('jumps to today', () => {
    const onChange = jest.fn();
    render(<Harness initial="2020-01-01" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('When'));
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(onChange).toHaveBeenCalledWith(formatDay(new Date()));
  });
});
