import { render, screen, fireEvent } from '@testing-library/react';
import { GoalDialog } from '../../components/savings/GoalDialog';
import { SavingsServiceError } from '../../lib/savings-service';

function fill(name: string, amount: string) {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Target amount'), {
    target: { value: amount },
  });
}

describe('GoalDialog', () => {
  it('shows a duplicate-name 409 on the name field and stays open', async () => {
    const onSave = jest
      .fn()
      .mockRejectedValue(
        new SavingsServiceError(
          'A savings goal with this name already exists',
          409
        )
      );
    const onOpenChange = jest.fn();
    render(
      <GoalDialog
        open
        onOpenChange={onOpenChange}
        goal={null}
        onSave={onSave}
      />
    );
    fill('Holiday', '1000');
    fireEvent.click(screen.getByRole('button', { name: 'Create pot' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A savings goal with this name already exists'
    );
    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    // Typing a new name clears the error.
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Holiday 2' },
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not put other 409s on the name field', async () => {
    const onSave = jest
      .fn()
      .mockRejectedValue(
        new SavingsServiceError('You can have at most 100 savings goals', 409)
      );
    render(
      <GoalDialog open onOpenChange={jest.fn()} goal={null} onSave={onSave} />
    );
    fill('Car', '5000');
    fireEvent.click(screen.getByRole('button', { name: 'Create pot' }));
    await screen.findByRole('button', { name: 'Create pot' });
    expect(onSave).toHaveBeenCalledWith({
      name: 'Car',
      emoji: '',
      target_amount: 5000,
      target_date: '',
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
