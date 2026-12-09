import { fireEvent, screen } from '@testing-library/react';

/**
 * Picks an option from a shadcn `Select` (Radix), the way a keyboard user
 * would: open the trigger, then click the option by its text.
 */
export function chooseOption(trigger: HTMLElement, option: string | RegExp) {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name: option }));
}
