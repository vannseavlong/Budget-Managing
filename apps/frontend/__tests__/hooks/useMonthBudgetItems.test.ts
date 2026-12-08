import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { useMonthBudgetItems } from '../../hooks/useMonthBudgetItems';
import { useBudget } from '../../hooks/useBudget';
import BudgetsService from '../../lib/budgets-service';

jest.mock('../../lib/budgets-service');
const mocked = BudgetsService as jest.Mocked<typeof BudgetsService>;

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    SWRConfig,
    {
      value: {
        provider: () => new Map(),
        dedupingInterval: 0,
        shouldRetryOnError: false,
      },
    },
    children
  );

const budget = { id: 'b1', year: 2026, month: 12 } as never;
const item = {
  id: 'i1',
  category_id: 'c1',
  category_name: 'Food',
  amount: 100,
} as never;

beforeEach(() => jest.resetAllMocks());

describe('useMonthBudgetItems', () => {
  it('loads the month budget, then its raw items with category ids', async () => {
    mocked.getBudgets.mockResolvedValue([budget]);
    mocked.getBudgetItems.mockResolvedValue([item]);
    const { result } = renderHook(() => useMonthBudgetItems(2026, 12), {
      wrapper,
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mocked.getBudgets).toHaveBeenCalledWith({ year: 2026, month: 12 });
    expect(mocked.getBudgetItems).toHaveBeenCalledWith('b1');
    expect(result.current.items).toEqual([item]);
    expect(result.current.error).toBeNull();
  });

  it('has no items and no error for a month without a budget', async () => {
    mocked.getBudgets.mockResolvedValue([]);
    const { result } = renderHook(() => useMonthBudgetItems(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([]);
    expect(mocked.getBudgetItems).not.toHaveBeenCalled();
  });

  it('reports a failed items load', async () => {
    mocked.getBudgets.mockResolvedValue([budget]);
    mocked.getBudgetItems.mockRejectedValue(new Error('Sheet down'));
    const { result } = renderHook(() => useMonthBudgetItems(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.error).toBe('Sheet down'));
    expect(result.current.loading).toBe(false);
  });
});

describe('editing on the budget page', () => {
  // useBudget writes through SWR's global mutate, so this test uses the
  // global cache (a month no other test uses).
  const globalWrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      SWRConfig,
      { value: { dedupingInterval: 0, shouldRetryOnError: false } },
      children
    );

  it('reloads the summary copy of the items after a save', async () => {
    const june = { id: 'b-june', year: 2026, month: 6 } as never;
    const before = { ...(item as object), id: 'j1', amount: 100 } as never;
    const after = { ...(item as object), id: 'j1', amount: 250 } as never;
    mocked.getBudgets.mockResolvedValue([june]);
    mocked.getBudgetItems.mockResolvedValue([before]);
    mocked.updateBudgetItem.mockResolvedValue(after);

    const { result } = renderHook(
      () => ({
        summary: useMonthBudgetItems(2026, 6),
        budget: useBudget({ year: 2026, month: 6 }),
      }),
      { wrapper: globalWrapper }
    );
    await waitFor(() => expect(result.current.summary.items).toEqual([before]));
    await waitFor(() => expect(result.current.budget.loading).toBe(false));

    mocked.getBudgetItems.mockResolvedValue([after]);
    await act(async () => {
      await result.current.budget.updateBudgetItem('j1', { amount: 250 });
    });
    await waitFor(() => expect(result.current.summary.items).toEqual([after]));
  });
});
