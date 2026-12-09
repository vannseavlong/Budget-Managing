import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecurringList } from '@/components/recurring/RecurringList';
import type { RecurringRule } from '@/types/recurring';

const toast = jest.fn();
jest.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast }),
  errorMessage: (e: Error, fallback: string) => e?.message || fallback,
}));
const hook = jest.fn();
const runDue = jest.fn();
jest.mock('@/hooks/useRecurring', () => ({
  useRecurring: () => hook(),
  useRecurringActions: () => ({ runDue }),
}));

const base: RecurringRule = {
  id: 'r1',
  name: 'Rent',
  amount: 1200,
  category_id: 'c1',
  category_name: 'Housing',
  frequency: 'monthly',
  start_date: '2026-01-01',
  end_date: null,
  active: true,
  last_generated_date: '2026-12-01',
  notes: null,
  next_date: '2027-01-01',
};
const categories = [{ id: 'c1', name: 'Housing' }];

const updateRule = jest.fn();
const deleteRule = jest.fn();
const refetch = jest.fn();

function renderList(over: Record<string, unknown> = {}) {
  hook.mockReturnValue({
    rules: [
      base,
      {
        ...base,
        id: 'r2',
        name: 'Gym',
        amount: 30.5,
        active: false,
        next_date: null,
      },
      {
        ...base,
        id: 'r3',
        name: 'Old',
        next_date: null,
        end_date: '2026-06-01',
      },
      { ...base, id: 'r4', name: 'Orphan', category_id: 'gone' },
    ],
    loading: false,
    error: null,
    refetch,
    createRule: jest.fn(),
    updateRule,
    deleteRule,
    ...over,
  });
  render(<RecurringList categories={categories} />);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('RecurringList', () => {
  it('shows amount, frequency, category and next date / Paused / Ended', () => {
    renderList();
    expect(screen.getAllByText('$1,200')).toHaveLength(3);
    expect(screen.getByText('$30.50')).toBeInTheDocument();
    expect(screen.getAllByText('Next: Jan 1, 2027')).toHaveLength(2);
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Ended')).toBeInTheDocument();
    expect(
      screen.getByText('Category deleted: edit to pick one')
    ).toBeInTheDocument();
  });

  it('pauses, and resumes after warning that missed ones are skipped', async () => {
    updateRule.mockResolvedValue(base);
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Pause Rent' }));
    await waitFor(() =>
      expect(updateRule).toHaveBeenCalledWith('r1', { active: false })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resume Gym' }));
    expect(window.confirm).toHaveBeenLastCalledWith(
      expect.stringMatching(/missed while it was paused are skipped/)
    );
    await waitFor(() =>
      expect(updateRule).toHaveBeenCalledWith('r2', { active: true })
    );
  });

  it('deletes after saying created transactions stay', async () => {
    deleteRule.mockResolvedValue({ id: 'r1' });
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Rent' }));
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringMatching(/already added stay/)
    );
    await waitFor(() => expect(deleteRule).toHaveBeenCalledWith('r1'));
  });

  it('toasts a busy 409', async () => {
    updateRule.mockRejectedValue(new Error('Recurring rules are busy'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Pause Rent' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'Recurring rules are busy',
          variant: 'destructive',
        })
      )
    );
    (console.error as jest.Mock).mockRestore();
  });

  it('does not flag categories while they load', () => {
    hook.mockReturnValue({
      rules: [base],
      loading: false,
      error: null,
      refetch,
      createRule: jest.fn(),
      updateRule,
      deleteRule,
    });
    render(<RecurringList categories={[]} categoriesLoading />);
    expect(screen.queryByText(/Category deleted/)).toBeNull();
  });

  it('edits by sending only the changed fields (an old start date is not re-sent)', async () => {
    updateRule.mockResolvedValue(base);
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Rent' }));
    fireEvent.change(screen.getByLabelText('Amount'), {
      target: { value: '1250' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateRule).toHaveBeenCalledWith('r1', { amount: 1250 })
    );
  });

  it('sends no PUT when nothing changed', async () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Rent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Recurring transaction updated' })
      )
    );
    expect(updateRule).not.toHaveBeenCalled();
  });

  it('shows an error with retry', () => {
    renderList({ rules: [], error: 'Network Error' });
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalled();
  });
});
