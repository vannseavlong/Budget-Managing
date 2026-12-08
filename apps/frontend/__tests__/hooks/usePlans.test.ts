import { createElement, type ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { usePlans } from '../../hooks/usePlans';
import { PlansService } from '../../lib/plans-service';
import type { Plan } from '../../types/plans';

jest.mock('../../lib/plans-service');
const service = PlansService as jest.Mocked<typeof PlansService>;

const plan: Plan = {
  id: 'p1',
  period: 'day',
  start_date: '2026-12-08',
  amount: 20,
  note: '',
};

// Two ranges (the planner grid and, say, the dashboard chart) sharing one
// SWR cache, as they do in the app.
function renderTwoRanges() {
  const cache = new Map();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { provider: () => cache } }, children);
  return renderHook(
    () => ({
      grid: usePlans('2026-11-30', '2027-01-03'),
      chart: usePlans('2026-12-01', '2026-12-31'),
    }),
    { wrapper }
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  service.getPlans.mockResolvedValue([plan]);
});

describe('usePlans', () => {
  it('updates every cached range after a save', async () => {
    const { result } = renderTwoRanges();
    await waitFor(() => expect(result.current.chart.loading).toBe(false));
    await waitFor(() => expect(result.current.grid.loading).toBe(false));

    service.upsertPlan.mockResolvedValue({ ...plan, amount: 35 });
    await act(() =>
      result.current.grid.savePlan({
        period: 'day',
        start_date: '2026-12-08',
        amount: 35,
      })
    );
    expect(result.current.grid.plans).toEqual([{ ...plan, amount: 35 }]);
    expect(result.current.chart.plans).toEqual([{ ...plan, amount: 35 }]);
  });

  it('removes a deleted plan from every cached range', async () => {
    const { result } = renderTwoRanges();
    await waitFor(() => expect(result.current.chart.plans).toHaveLength(1));
    await waitFor(() => expect(result.current.grid.plans).toHaveLength(1));

    service.deletePlan.mockResolvedValue();
    await act(() => result.current.grid.deletePlan('p1'));
    expect(result.current.grid.plans).toEqual([]);
    expect(result.current.chart.plans).toEqual([]);
  });

  it('reports a failed load of a new range while the old one is kept', async () => {
    const cache = new Map();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(SWRConfig, { value: { provider: () => cache } }, children);
    const { result, rerender } = renderHook(
      ({ from, to }: { from: string; to: string }) => usePlans(from, to),
      { wrapper, initialProps: { from: '2026-11-30', to: '2027-01-03' } }
    );
    await waitFor(() => expect(result.current.plans).toHaveLength(1));
    expect(result.current.error).toBeNull();

    service.getPlans.mockRejectedValueOnce(new Error('Network down'));
    rerender({ from: '2026-12-28', to: '2027-02-07' });
    await waitFor(() => expect(result.current.error).toBe('Network down'));
    expect(result.current.plans).toHaveLength(1);
  });
});
