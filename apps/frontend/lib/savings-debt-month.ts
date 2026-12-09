/**
 * Month totals for the Dashboard's "Saved / Debt paid this month" row.
 * Pure helpers: entries and payments carry `YYYY-MM-DD` days, compared as
 * strings against the month, so there is no timezone shift.
 */

import type { SavingsEntry, SavingsGoal } from '@/types/savings';
import type { Debt, DebtPayment } from '@/types/debts';

/** More pots + debts than this and the row links out instead of fetching. */
export const MAX_ITEMS_TO_FETCH = 20;

/** At most this many entry/payment requests in flight at once. */
export const MAX_CONCURRENT_REQUESTS = 4;

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM` for a 1-12 month. */
export function monthPrefix(year: number, month: number): string {
  return `${year}-${pad(month)}`;
}

/** True when a `YYYY-MM-DD` day falls in the month. */
export function isDayInMonth(
  day: string,
  year: number,
  month: number
): boolean {
  return (
    typeof day === 'string' &&
    day.slice(0, 8) === `${monthPrefix(year, month)}-`
  );
}

// `|| 0` turns -0 (e.g. 0.3 − 0.1 − 0.2) into 0, so it never shows as -$0.
const roundCents = (n: number) => Math.round(n * 100) / 100 || 0;

/** Σ deposits − Σ withdrawals dated in the month (negative = net withdrawal). */
export function savedInMonth(
  entries: readonly SavingsEntry[],
  year: number,
  month: number
): number {
  let total = 0;
  for (const e of entries) {
    if (!isDayInMonth(e.date, year, month)) continue;
    total += e.type === 'withdrawal' ? -e.amount : e.amount;
  }
  return roundCents(total);
}

/** Σ payments dated in the month. */
export function paidInMonth(
  payments: readonly DebtPayment[],
  year: number,
  month: number
): number {
  let total = 0;
  for (const p of payments) {
    if (isDayInMonth(p.date, year, month)) total += p.amount;
  }
  return roundCents(total);
}

/** Active debts: how many, and what is still owed on them. */
export function activeDebtSummary(debts: readonly Debt[]): {
  count: number;
  owed: number;
} {
  const active = debts.filter((d) => d.status === 'active');
  return {
    count: active.length,
    owed: roundCents(active.reduce((sum, d) => sum + d.balance, 0)),
  };
}

/**
 * Ids of every pot or debt, sorted so the cache key is stable. Every item
 * is fetched whatever the month: entries and payments can be back-dated to
 * before the item was created, and one fetch then serves every month.
 */
export function idsToFetch(items: readonly (SavingsGoal | Debt)[]): string[] {
  return items.map((item) => item.id).sort();
}

/** True when the Dashboard should link out instead of fetching per item. */
export function tooManyToFetch(potCount: number, debtCount: number): boolean {
  return potCount + debtCount > MAX_ITEMS_TO_FETCH;
}

/**
 * Runs async tasks with at most `limit` in flight. One limiter can be
 * shared by several callers, so their requests count against one limit.
 */
export function createLimiter(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  const next = () => {
    if (active >= limit) return;
    const start = queue.shift();
    if (start) start();
  };

  return function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        active += 1;
        // Promise.resolve().then: a task that throws synchronously still
        // rejects and frees its slot.
        Promise.resolve()
          .then(task)
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            next();
          });
      });
      next();
    });
  };
}
