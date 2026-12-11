import { fireEvent, screen, within } from '@testing-library/react';
import { chooseOption } from './select';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Picks a `YYYY-MM-DD` day from a shared `DatePicker`, the way a user would:
 * open the trigger, choose the year and month in the caption, click the day.
 */
export function pickDate(trigger: HTMLElement, day: string) {
  const [year, month] = day.split('-').map(Number);
  fireEvent.click(trigger);
  chooseOption(screen.getByLabelText('Choose the Year'), String(year));
  chooseOption(screen.getByLabelText('Choose the Month'), MONTHS[month - 1]);
  const cell = document.querySelector<HTMLElement>(
    `td[data-day="${day}"]:not([data-outside])`
  );
  if (!cell) throw new Error(`Day ${day} is not in the open calendar`);
  fireEvent.click(within(cell).getByRole('button'));
}

/** Clears an optional `DatePicker` with its Clear button. */
export function clearDate(trigger: HTMLElement) {
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
}
