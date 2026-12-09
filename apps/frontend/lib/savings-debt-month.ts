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

const roundCents = (n: number) => Math.round(n * 100) / 100;

/**
 * False only for an item created after the month ended (its entries can
 * only be from later months, unless back-dated). An item with no or an
 * unreadable `created_at` is kept.
 */
export function existedInMonth(
  createdAt: string | undefined,
  year: number,
  month: number
): boolean {
  if (!createdAt) return true;
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return true;
  // Start of the next month, local time.
  return created < new Date(year, month, 1).getTime();
}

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

/** Ids of the items to fetch for the month, sorted so cache keys are stable. */
export function idsToFetch(
  items: readonly (SavingsGoal | Debt)[],
  year: number,
  month: number
): string[] {
  return items
    .filter((item) => existedInMonth(item.created_at, year, month))
    .map((item) => item.id)
    .sort();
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
        task()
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
