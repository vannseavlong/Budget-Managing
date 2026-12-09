import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { SWRConfig, useSWRConfig } from 'swr';
import { useMonthSavingsDebt } from '../../hooks/useMonthSavingsDebt';
import { SavingsService } from '../../lib/savings-service';
import { DebtsService } from '../../lib/debts-service';
import type { SavingsEntry, SavingsGoal } from '../../types/savings';
import type { Debt, DebtPayment } from '../../types/debts';

jest.mock('../../lib/savings-service');
jest.mock('../../lib/debts-service');
const savings = SavingsService as jest.Mocked<typeof SavingsService>;
const debts = DebtsService as jest.Mocked<typeof DebtsService>;

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    SWRConfig,
    { value: { provider: () => new Map(), dedupingInterval: 0 } },
    children
  );

const pot = (id: string, over: Partial<SavingsGoal> = {}) =>
  ({
    id,
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    ...over,
  }) as SavingsGoal;
const debt = (id: string, over: Partial<Debt> = {}) =>
  ({
    id,
    status: 'active',
    balance: 500,
    created_at: '2026-01-01T00:00:00.000Z',
    ...over,
  }) as Debt;

beforeEach(() => {
  jest.resetAllMocks();
  savings.getGoals.mockResolvedValue([]);
  debts.getDebts.mockResolvedValue([]);
  savings.getEntries.mockResolvedValue([]);
  debts.getPayments.mockResolvedValue([]);
});

describe('useMonthSavingsDebt', () => {
  it('totals the month across every pot and debt, all statuses', async () => {
    savings.getGoals.mockResolvedValue([
      pot('p1'),
      pot('p2', { status: 'archived' }),
    ]);
    debts.getDebts.mockResolvedValue([
      debt('d1', { balance: 300 }),
      debt('d2', { status: 'paid_off', balance: 0 }),
    ]);
    savings.getEntries.mockImplementation(async (id) =>
      id === 'p1'
        ? ([
            { type: 'deposit', amount: 200, date: '2026-12-02' },
            { type: 'deposit', amount: 999, date: '2026-11-30' },
          ] as SavingsEntry[])
        : ([
            { type: 'withdrawal', amount: 50, date: '2026-12-31' },
          ] as SavingsEntry[])
    );
    debts.getPayments.mockImplementation(async (id) =>
      id === 'd1'
        ? ([{ amount: 100, date: '2026-12-01' }] as DebtPayment[])
        : ([
            { amount: 200, date: '2026-12-15' },
            { amount: 7, date: '2027-01-01' },
          ] as DebtPayment[])
    );

    const { result } = renderHook(() => useMonthSavingsDebt(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toEqual({
      status: 'ready',
      potCount: 2,
      debtCount: 2,
      saved: 150,
      debtPaid: 300,
      activeDebts: 1,
      owed: 300,
    });
    // Lists are loaded without a status filter.
    expect(savings.getGoals).toHaveBeenCalledWith();
    expect(debts.getDebts).toHaveBeenCalledWith();
  });

  it('counts back-dated entries of a pot created after the month', async () => {
    savings.getGoals.mockResolvedValue([
      pot('new', { created_at: '2026-12-05T12:00:00.000Z' }),
    ]);
    savings.getEntries.mockResolvedValue([
      { type: 'deposit', amount: 70, date: '2026-11-20' },
    ] as SavingsEntry[]);
    const { result } = renderHook(() => useMonthSavingsDebt(2026, 11), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({ saved: 70 });
  });

  it('refreshes after a write revalidates the savings and debts keys', async () => {
    savings.getGoals.mockResolvedValue([pot('p1')]);
    debts.getDebts.mockResolvedValue([debt('d1')]);
    savings.getEntries.mockResolvedValue([
      { type: 'deposit', amount: 10, date: '2026-12-05' },
    ] as SavingsEntry[]);
    debts.getPayments.mockResolvedValue([
      { amount: 5, date: '2026-12-05' },
    ] as DebtPayment[]);
    const { result } = renderHook(
      () => ({
        month: useMonthSavingsDebt(2026, 12),
        mutate: useSWRConfig().mutate,
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.month.status).toBe('ready'));
    expect(result.current.month).toMatchObject({ saved: 10, debtPaid: 5 });

    savings.getEntries.mockResolvedValue([
      { type: 'deposit', amount: 10, date: '2026-12-05' },
      { type: 'deposit', amount: 15, date: '2026-12-06' },
    ] as SavingsEntry[]);
    debts.getPayments.mockResolvedValue([
      { amount: 5, date: '2026-12-05' },
      { amount: 20, date: '2026-12-07' },
    ] as DebtPayment[]);
    // What useSavings / useDebts do after a write.
    await act(async () => {
      await result.current.mutate(
        (key) =>
          Array.isArray(key) && (key[0] === 'savings' || key[0] === 'debts')
      );
    });
    await waitFor(() =>
      expect(result.current.month).toMatchObject({ saved: 25, debtPaid: 25 })
    );
  });

  it('keeps at most 4 entry/payment requests in flight', async () => {
    savings.getGoals.mockResolvedValue(
      Array.from({ length: 6 }, (_, i) => pot(`p${i}`))
    );
    debts.getDebts.mockResolvedValue(
      Array.from({ length: 6 }, (_, i) => debt(`d${i}`))
    );
    let active = 0;
    let peak = 0;
    const slow = <T>() =>
      new Promise<T[]>((resolve) => {
        active += 1;
        peak = Math.max(peak, active);
        setTimeout(() => {
          active -= 1;
          resolve([]);
        }, 5);
      });
    savings.getEntries.mockImplementation(() => slow<SavingsEntry>());
    debts.getPayments.mockImplementation(() => slow<DebtPayment>());

    const { result } = renderHook(() => useMonthSavingsDebt(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(savings.getEntries).toHaveBeenCalledTimes(6);
    expect(debts.getPayments).toHaveBeenCalledTimes(6);
    expect(peak).toBeLessThanOrEqual(4);
  });

  it('does not fetch per item above 20 pots + debts', async () => {
    savings.getGoals.mockResolvedValue(
      Array.from({ length: 15 }, (_, i) => pot(`p${i}`))
    );
    debts.getDebts.mockResolvedValue(
      Array.from({ length: 6 }, (_, i) => debt(`d${i}`, { balance: 10 }))
    );
    const { result } = renderHook(() => useMonthSavingsDebt(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({
      saved: null,
      debtPaid: null,
      activeDebts: 6,
      owed: 60,
    });
    expect(savings.getEntries).not.toHaveBeenCalled();
    expect(debts.getPayments).not.toHaveBeenCalled();
  });

  it('reuses fetched entries when switching months', async () => {
    savings.getGoals.mockResolvedValue([pot('p1')]);
    savings.getEntries.mockResolvedValue([
      { type: 'deposit', amount: 10, date: '2026-11-05' },
      { type: 'deposit', amount: 20, date: '2026-12-05' },
    ] as SavingsEntry[]);
    const { result, rerender } = renderHook(
      ({ month }) => useMonthSavingsDebt(2026, month),
      { wrapper, initialProps: { month: 12 } }
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({ saved: 20 });
    rerender({ month: 11 });
    expect(result.current).toMatchObject({ status: 'ready', saved: 10 });
    expect(savings.getEntries).toHaveBeenCalledTimes(1);
  });

  it('reports a failed load with a retry that loads again', async () => {
    debts.getDebts.mockRejectedValueOnce(new Error('Boom'));
    const { result } = renderHook(() => useMonthSavingsDebt(2026, 12), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('error'));
    const state = result.current;
    if (state.status !== 'error') throw new Error('expected error');
    expect(state.error).toBe('Boom');
    await act(async () => {
      await state.retry();
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});
