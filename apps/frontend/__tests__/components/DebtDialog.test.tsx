import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DebtDialog } from '../../components/debts/DebtDialog';
import { DebtsServiceError } from '../../lib/debts-service';
import type { Debt } from '../../types/debts';

const debt: Debt = {
  id: 'd1',
  name: 'Car loan',
  kind: 'loan',
  original_amount: 10000,
  opening_balance: 8000,
  apr: 6.5,
  min_payment: 300,
  due_day: 15,
  status: 'active',
  balance: 7400,
  paid: 600,
  progress: 26,
  payment_count: 2,
  payoff: null,
  payoff_unreachable: false,
};

function renderDialog(
  current: Debt | null,
  onSave = jest.fn().mockResolvedValue(undefined)
) {
  const onOpenChange = jest.fn();
  render(
    <DebtDialog
      open
      onOpenChange={onOpenChange}
      debt={current}
      onSave={onSave}
    />
  );
  return { onSave, onOpenChange };
}

describe('DebtDialog', () => {
  it('creates with the balance left empty (defaults to the original)', async () => {
    const { onSave } = renderDialog(null);
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Visa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Credit card' }));
    fireEvent.change(screen.getByLabelText('Original amount'), {
      target: { value: '2500' },
    });
    fireEvent.change(screen.getByLabelText('Due day'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add debt' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({
      name: 'Visa',
      kind: 'credit_card',
      original_amount: 2500,
      balance: null,
      apr: null,
      min_payment: null,
      due_day: 3,
    });
  });

  it('blocks an out-of-range due day', () => {
    renderDialog(null);
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Visa' },
    });
    fireEvent.change(screen.getByLabelText('Original amount'), {
      target: { value: '2500' },
    });
    fireEvent.change(screen.getByLabelText('Due day'), {
      target: { value: '32' },
    });
    expect(screen.getByRole('button', { name: 'Add debt' })).toBeDisabled();
    expect(screen.getByLabelText('Due day')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  it('explains a balance edit is a new statement and sends the new balance', async () => {
    const { onSave } = renderDialog(debt);
    expect(screen.getByText(/new statement/i)).toBeInTheDocument();
    expect(
      screen.getByText(/payments you recorded are kept/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Current balance')).toHaveValue(7400);

    fireEvent.change(screen.getByLabelText('Current balance'), {
      target: { value: '7100.25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const values = onSave.mock.calls[0][0];
    expect(values.balance).toBe(7100.25);
    expect(values).not.toHaveProperty('opening_balance');
  });

  it('leaves the balance out when it was not changed, and clears optional fields', async () => {
    const { onSave } = renderDialog(debt);
    fireEvent.change(screen.getByLabelText('APR %'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({
      balance: null,
      apr: null,
      min_payment: 300,
      due_day: 15,
    });
  });

  it('shows a duplicate-name 409 on the name field and stays open', async () => {
    const onSave = jest
      .fn()
      .mockRejectedValue(
        new DebtsServiceError('A debt with this name already exists', 409)
      );
    const { onOpenChange } = renderDialog(debt, onSave);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A debt with this name already exists'
    );
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
