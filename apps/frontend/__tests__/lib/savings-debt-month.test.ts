import {
  activeDebtSummary,
  createLimiter,
  idsToFetch,
  isDayInMonth,
  paidInMonth,
  savedInMonth,
  tooManyToFetch,
} from '@/lib/savings-debt-month';
import type { SavingsEntry, SavingsGoal } from '@/types/savings';
import type { Debt, DebtPayment } from '@/types/debts';

const entry = (over: Partial<SavingsEntry>) =>
  ({
    id: 'e',
    goal_id: 'g',
    type: 'deposit',
    amount: 10,
    date: '2026-12-08',
    note: null,
    transaction_id: null,
    ...over,
  }) as SavingsEntry;

const payment = (over: Partial<DebtPayment>) =>
  ({
    id: 'p',
    debt_id: 'd',
    amount: 10,
    date: '2026-12-08',
    note: null,
    transaction_id: null,
    ...over,
  }) as DebtPayment;

const debt = (over: Partial<Debt>) =>
  ({ id: 'd', status: 'active', balance: 100, ...over }) as Debt;

describe('isDayInMonth', () => {
  it('compares the YYYY-MM-DD day as a string, with month edges', () => {
    expect(isDayInMonth('2026-12-01', 2026, 12)).toBe(true);
    expect(isDayInMonth('2026-12-31', 2026, 12)).toBe(true);
    expect(isDayInMonth('2026-11-30', 2026, 12)).toBe(false);
    expect(isDayInMonth('2027-01-01', 2026, 12)).toBe(false);
    expect(isDayInMonth('2026-02-01', 2026, 2)).toBe(true);
    expect(isDayInMonth('2026-12-01', 2026, 1)).toBe(false);
  });
});

describe('savedInMonth', () => {
  it('is deposits minus withdrawals dated in the month', () => {
    const entries = [
      entry({ amount: 100 }),
      entry({ amount: 25.5, date: '2026-12-31' }),
      entry({ type: 'withdrawal', amount: 40, date: '2026-12-01' }),
      entry({ amount: 999, date: '2026-11-30' }),
      entry({ amount: 999, date: '2027-01-01' }),
    ];
    expect(savedInMonth(entries, 2026, 12)).toBe(85.5);
  });

  it('is negative for a net withdrawal, and rounds to cents', () => {
    expect(
      savedInMonth(
        [
          entry({ amount: 0.1 }),
          entry({ amount: 0.2 }),
          entry({ type: 'withdrawal', amount: 50 }),
        ],
        2026,
        12
      )
    ).toBe(-49.7);
  });

  it('never returns -0 (which would show as -$0)', () => {
    const total = savedInMonth(
      [
        entry({ amount: 0.3 }),
        entry({ type: 'withdrawal', amount: 0.1 }),
        entry({ type: 'withdrawal', amount: 0.2 }),
      ],
      2026,
      12
    );
    expect(Object.is(total, 0)).toBe(true);
  });

  it('is 0 with no entries in the month', () => {
    expect(savedInMonth([], 2026, 12)).toBe(0);
  });
});

describe('paidInMonth', () => {
  it('sums the payments dated in the month only', () => {
    const payments = [
      payment({ amount: 120 }),
      payment({ amount: 30.25, date: '2026-12-31' }),
      payment({ amount: 500, date: '2026-11-30' }),
      payment({ amount: 500, date: '2027-01-01' }),
    ];
    expect(paidInMonth(payments, 2026, 12)).toBe(150.25);
  });
});

describe('activeDebtSummary', () => {
  it('counts active debts and what is still owed on them', () => {
    expect(
      activeDebtSummary([
        debt({ balance: 100.1 }),
        debt({ balance: 200.2 }),
        debt({ status: 'paid_off', balance: 0 }),
        debt({ status: 'archived', balance: 900 }),
      ])
    ).toEqual({ count: 2, owed: 300.3 });
  });
});

describe('idsToFetch', () => {
  it('returns every id, sorted, whenever the item was created', () => {
    const items = [
      { id: 'b', created_at: '2026-11-02T00:00:00.000Z' },
      { id: 'c', created_at: '2027-01-02T00:00:00.000Z' },
      { id: 'a' },
    ] as SavingsGoal[];
    expect(idsToFetch(items)).toEqual(['a', 'b', 'c']);
  });
});

describe('tooManyToFetch', () => {
  it('is true above 20 pots + debts', () => {
    expect(tooManyToFetch(10, 10)).toBe(false);
    expect(tooManyToFetch(11, 10)).toBe(true);
    expect(tooManyToFetch(21, 0)).toBe(true);
  });
});

describe('createLimiter', () => {
  it('keeps at most `limit` tasks in flight and runs them all', async () => {
    const run = createLimiter(2);
    let active = 0;
    let peak = 0;
    const task = (value: number) => () =>
      new Promise<number>((resolve) => {
        active += 1;
        peak = Math.max(peak, active);
        setTimeout(() => {
          active -= 1;
          resolve(value);
        }, 1);
      });
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => run(task(n))));
    expect(results).toEqual([1, 2, 3, 4, 5]);
    expect(peak).toBe(2);
  });

  it('frees the slot when a task fails', async () => {
    const run = createLimiter(1);
    await expect(run(() => Promise.reject(new Error('x')))).rejects.toThrow(
      'x'
    );
    await expect(run(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('frees the slot when a task throws synchronously', async () => {
    const run = createLimiter(1);
    await expect(
      run(() => {
        throw new Error('sync');
      })
    ).rejects.toThrow('sync');
    await expect(run(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });
});
