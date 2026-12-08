import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { usePlanVsActual } from '../../hooks/usePlanVsActual';
import { PlansService } from '../../lib/plans-service';
import { TransactionsService } from '../../lib/transactions-service';
import type { Plan } from '../../types/plans';

jest.mock('../../lib/plans-service');
jest.mock('../../lib/transactions-service');
const plans = PlansService as jest.Mocked<typeof PlansService>;
const transactions = TransactionsService as jest.Mocked<
  typeof TransactionsService
>;

const decPlan: Plan = {
  id: 'p1',
  period: 'month',
  start_date: '2026-12-01',
  amount: 310,
  note: '',
};

function renderMonth(year: number, month: number) {
  const cache = new Map();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      SWRConfig,
      { value: { provider: () => cache, dedupingInterval: 0 } },
      children
    );
  return renderHook(({ y, m }) => usePlanVsActual(y, m), {
    wrapper,
    initialProps: { y: year, m: month },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  plans.getPlans.mockResolvedValue([decPlan]);
  transactions.getTransactions.mockResolvedValue([
    {
      id: 't1',
      name: 'Coffee',
      amount: 12,
      category_id: 'c1',
      date: '2026-11-02',
      user_id: 'u1',
    },
  ]);
});

describe('usePlanVsActual', () => {
  it("loads the month's plans and its exact local days of transactions", async () => {
    const { result } = renderMonth(2026, 11);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(plans.getPlans).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
    expect(transactions.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        date_from: new Date(2026, 10, 1).toISOString(),
        date_to: new Date(2026, 10, 30, 23, 59, 59, 999).toISOString(),
      })
    );
    expect(result.current.series.points).toHaveLength(30);
    expect(result.current.series.points[1].actual).toBe(12);
  });

  it("stays loading on a month change until that month's plans arrive", async () => {
    let resolveDec: (value: Plan[]) => void = () => {};
    plans.getPlans
      .mockResolvedValueOnce([])
      .mockReturnValueOnce(new Promise((r) => (resolveDec = r)));
    const { result, rerender } = renderMonth(2026, 11);
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ y: 2026, m: 12 });
    // usePlans still holds November's (empty) plans here
    await waitFor(() =>
      expect(transactions.getTransactions).toHaveBeenCalledTimes(2)
    );
    // Let December's transactions settle; only its plans are still pending
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.loading).toBe(true);

    resolveDec([decPlan]);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.series.hasPlan).toBe(true);
  });

  it('reports a failed load instead of loading forever', async () => {
    plans.getPlans.mockRejectedValue(new Error('Plans are unavailable'));
    const { result } = renderMonth(2026, 12);
    await waitFor(() =>
      expect(result.current.error).toBe('Plans are unavailable')
    );
    expect(result.current.loading).toBe(false);
  });
});
