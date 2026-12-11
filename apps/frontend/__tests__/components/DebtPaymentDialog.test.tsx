import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PaymentDialog } from '../../components/debts/PaymentDialog';
import type { DebtPayment } from '../../types/debts';

function renderDialog(payment: DebtPayment | null = null) {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const onOpenChange = jest.fn();
  render(
    <PaymentDialog
      open
      onOpenChange={onOpenChange}
      debtName="Car loan"
      balance={7400}
      payment={payment}
      onSave={onSave}
    />
  );
  return { onSave, onOpenChange };
}

const checkbox = () =>
  screen.queryByRole('checkbox', { name: /count as spending/i });

describe('PaymentDialog', () => {
  it('starts dated today with "Count as spending" on', async () => {
    const { onSave, onOpenChange } = renderDialog();
    expect(checkbox()).toBeChecked();
    expect(screen.getByText(/\$7,400 left/)).toBeInTheDocument();
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    expect(screen.getByLabelText('Date')).toHaveAttribute(
      'data-value',
      `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    );

    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '300' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      amount: 300,
      count_as_spending: true,
    });
  });

  it('sends count_as_spending false when unticked', async () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '50' },
    });
    fireEvent.click(checkbox()!);
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ count_as_spending: false });
  });

  it('edits amount, date and note only, and stays open on error', async () => {
    const payment: DebtPayment = {
      id: 'p1',
      debt_id: 'd1',
      amount: 300,
      date: '2026-11-15',
      note: 'November',
      transaction_id: 't1',
    };
    const onSave = jest.fn().mockRejectedValue(new Error('409'));
    const onOpenChange = jest.fn();
    render(
      <PaymentDialog
        open
        onOpenChange={onOpenChange}
        debtName="Car loan"
        balance={7400}
        payment={payment}
        onSave={onSave}
      />
    );
    expect(checkbox()).toBeNull();
    expect(screen.getByLabelText('Amount')).toHaveValue(300);
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('November');
    expect(screen.getByText(/linked expense/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ count_as_spending: false });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
