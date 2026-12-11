import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EntryDialog } from '../../components/savings/EntryDialog';
import type { SavingsEntry } from '../../types/savings';

function renderDialog(entry: SavingsEntry | null = null) {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const onOpenChange = jest.fn();
  render(
    <EntryDialog
      open
      onOpenChange={onOpenChange}
      goalName="Holiday"
      balance={120}
      entry={entry}
      onSave={onSave}
    />
  );
  return { onSave, onOpenChange };
}

const checkbox = () =>
  screen.queryByRole('checkbox', { name: /count as spending/i });

describe('EntryDialog', () => {
  it('starts as a deposit dated today with "Count as spending" off', () => {
    renderDialog();
    expect(screen.getByRole('button', { name: 'Deposit' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(checkbox()).not.toBeChecked();
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    expect(screen.getByLabelText('Date')).toHaveAttribute(
      'data-value',
      `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    );
  });

  it('turns "Count as spending" off and hides it for withdrawals', async () => {
    const { onSave } = renderDialog();
    fireEvent.click(checkbox()!);
    expect(checkbox()).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Withdrawal' }));
    expect(checkbox()).toBeNull();
    expect(screen.getByText(/Balance \$120/)).toBeInTheDocument();

    // Back to deposit: it stays off rather than coming back on.
    fireEvent.click(screen.getByRole('button', { name: 'Deposit' }));
    expect(checkbox()).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Withdrawal' }));
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({
      type: 'withdrawal',
      amount: 25,
      count_as_spending: false,
    });
  });

  it('sends count_as_spending for a deposit when ticked', async () => {
    const { onSave, onOpenChange } = renderDialog();
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '40.5' },
    });
    fireEvent.click(checkbox()!);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      type: 'deposit',
      amount: 40.5,
      count_as_spending: true,
    });
  });

  it('locks the type when editing and keeps the dialog open on error', async () => {
    const entry: SavingsEntry = {
      id: 'e1',
      goal_id: 'g1',
      type: 'withdrawal',
      amount: 30,
      date: '2026-12-01',
      note: 'Flights',
      transaction_id: null,
    };
    const onSave = jest.fn().mockRejectedValue(new Error('409'));
    const onOpenChange = jest.fn();
    render(
      <EntryDialog
        open
        onOpenChange={onOpenChange}
        goalName="Holiday"
        balance={120}
        entry={entry}
        onSave={onSave}
      />
    );
    expect(screen.queryByRole('button', { name: 'Deposit' })).toBeNull();
    expect(checkbox()).toBeNull();
    expect(screen.getByLabelText('Amount')).toHaveValue(30);
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('Flights');

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
