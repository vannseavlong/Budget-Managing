/**
 * The budget page must show one continuous loading state: from the first
 * render, through the month's budget loading, until its items have loaded.
 * There must be no render in between where loading is false and the items
 * list is empty (that rendered as "$0 / no items" before the real data).
 */
import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { useBudget } from '../../hooks/useBudget';
import BudgetsService from '../../lib/budgets-service';

jest.mock('../../lib/budgets-service');
const mocked = BudgetsService as jest.Mocked<typeof BudgetsService>;

function render(year = 2026, month = 12) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      SWRConfig,
      { value: { provider: () => new Map(), dedupingInterval: 0 } },
      children
    );
  const snapshots: { loading: boolean; items: number }[] = [];
  const hook = renderHook(
    () => {
      const value = useBudget({ year, month });
      snapshots.push({ loading: value.loading, items: value.items.length });
      return value;
    },
    { wrapper }
  );
  return { ...hook, snapshots };
}

const budget = {
  id: 'b1',
  year: 2026,
  month: 12,
  income: 0,
} as unknown as Awaited<ReturnType<typeof BudgetsService.getBudgets>>[number];

const item = {
  id: 'i1',
  budget_id: 'b1',
  category_id: 'c1',
  category_name: 'Food',
  amount: 100,
  spent: 0,
} as unknown as Awaited<
  ReturnType<typeof BudgetsService.getBudgetItems>
>[number];

describe('useBudget', () => {
  beforeEach(() => jest.clearAllMocks());

  it('stays loading until both the budget and its items are loaded', async () => {
    mocked.getBudgets.mockResolvedValue([budget]);
    mocked.getBudgetItems.mockResolvedValue([item]);

    const { result, snapshots } = render();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.budget?.id).toBe('b1');

    // Every render before the data arrived was a loading render
    const firstLoaded = snapshots.findIndex((s) => !s.loading);
    expect(snapshots.slice(0, firstLoaded).every((s) => s.loading)).toBe(true);
    expect(snapshots[firstLoaded].items).toBe(1);
    expect(mocked.getBudgets).toHaveBeenCalledWith({ year: 2026, month: 12 });
  });

  it('finishes loading with no items for a month without a budget', async () => {
    mocked.getBudgets.mockResolvedValue([]);

    const { result } = render();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.budget).toBeNull();
    expect(result.current.items).toEqual([]);
    expect(result.current.error).toBeNull();
    expect(mocked.getBudgetItems).not.toHaveBeenCalled();
  });

  it('reports an error instead of empty data when loading fails', async () => {
    mocked.getBudgets.mockRejectedValue(new Error('Network down'));

    const { result } = render();

    await waitFor(() => expect(result.current.error).toBe('Network down'));
    expect(result.current.loading).toBe(false);
  });
});
