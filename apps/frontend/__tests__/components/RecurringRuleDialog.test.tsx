import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecurringRuleDialog } from '@/components/recurring/RecurringRuleDialog';
import { RecurringServiceError } from '@/lib/recurring-service';
import type { RecurringRule } from '@/types/recurring';
import { chooseOption } from '@/test-utils/select';
import { pickDate } from '@/test-utils/date';

const categories = [
  { id: 'c1', name: 'Housing' },
  { id: 'c2', name: 'Fun' },
];

const rule: RecurringRule = {
  id: 'r1',
  name: 'Netflix',
  amount: 15.49,
  category_id: 'c2',
  category_name: 'Fun',
  frequency: 'monthly',
  start_date: '2026-01-15',
  end_date: null,
  active: true,
  last_generated_date: '2026-11-15',
  notes: null,
  next_date: '2026-12-15',
};

function renderDialog(
  current: RecurringRule | null,
  onSave = jest.fn().mockResolvedValue(undefined)
) {
  const onOpenChange = jest.fn();
  render(
    <RecurringRuleDialog
      open
      onOpenChange={onOpenChange}
      rule={current}
      categories={categories}
      onSave={onSave}
    />
  );
  return { onSave, onOpenChange };
}

function fillNew() {
  fireEvent.change(screen.getByLabelText('Name'), {
    target: { value: 'Rent' },
  });
  fireEvent.change(screen.getByLabelText('Amount'), {
    target: { value: '1200' },
  });
  chooseOption(screen.getByLabelText('Category'), 'Housing');
  pickDate(screen.getByLabelText('Start date'), '2026-12-01');
}

describe('RecurringRuleDialog', () => {
  it('creates a rule with the chosen frequency', async () => {
    const { onSave, onOpenChange } = renderDialog(null);
    fillNew();
    fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));
    fireEvent.change(screen.getByLabelText('Notes (optional)'), {
      target: { value: ' flat ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSave).toHaveBeenCalledWith({
      name: 'Rent',
      amount: 1200,
      category_id: 'c1',
      frequency: 'weekly',
      start_date: '2026-12-01',
      end_date: null,
      notes: 'flat',
    });
  });

  it('shows an end date before the start on the field and blocks saving', () => {
    renderDialog(null);
    fillNew();
    pickDate(screen.getByLabelText('End date (optional)'), '2026-12-15');
    // Moving the start past the end makes the end invalid.
    pickDate(screen.getByLabelText('Start date'), '2026-12-20');
    expect(
      screen.getByText('End date must be on or after the start date')
    ).toBeInTheDocument();
    expect(screen.getByLabelText('End date (optional)')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  });

  it('shows 400 messages on their fields and stays open', async () => {
    const onSave = jest.fn().mockRejectedValue(
      new RecurringServiceError('Validation error', 400, {
        start_date: 'Start date must be within 366 days of today',
      })
    );
    const { onOpenChange } = renderDialog(null, onSave);
    fillNew();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByText('Start date must be within 366 days of today')
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Start date')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    // Editing the field clears its message.
    pickDate(screen.getByLabelText('Start date'), '2026-12-02');
    expect(
      screen.queryByText('Start date must be within 366 days of today')
    ).toBeNull();
  });

  it('shows an invalid category on the category field', async () => {
    const message = 'Invalid category ID or category does not belong to user';
    const onSave = jest
      .fn()
      .mockRejectedValue(
        new RecurringServiceError(message, 400, { category_id: message })
      );
    renderDialog(null, onSave);
    fillNew();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  it('keeps the dialog open on a 409 (the caller toasts it)', async () => {
    const onSave = jest
      .fn()
      .mockRejectedValue(
        new RecurringServiceError('Recurring rules are busy', 409)
      );
    const { onOpenChange } = renderDialog(null, onSave);
    fillNew();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('prefills an existing rule', () => {
    renderDialog(rule);
    expect(screen.getByLabelText('Name')).toHaveValue('Netflix');
    expect(screen.getByLabelText('Amount')).toHaveValue(15.49);
    expect(screen.getByLabelText('Category')).toHaveTextContent('Fun');
    expect(screen.getByLabelText('Start date')).toHaveAttribute(
      'data-value',
      '2026-01-15'
    );
    expect(screen.getByRole('button', { name: 'Monthly' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('asks for a new category when the rule’s was deleted', () => {
    renderDialog({ ...rule, category_id: 'gone' });
    expect(screen.getByLabelText('Category')).toHaveTextContent(
      'Choose a category'
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});
