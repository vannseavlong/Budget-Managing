/**
 * Money and day helpers shared by the Savings and Debts pages.
 */

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const wholeMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

/** `$12`, `$12.50`, `$1,234.56` (cents only when there are any). */
export function formatMoney(amount: number): string {
  const cents = Math.round(amount * 100);
  return cents % 100 === 0
    ? wholeMoney.format(cents / 100)
    : money.format(cents / 100);
}

/** `Dec 8, 2026` from `2026-12-08`, without a timezone shift. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Today in local time as `YYYY-MM-DD`. */
export function todayDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * ISO timestamp for a spend on local day `day` (`YYYY-MM-DD`): `now` itself
 * for today, else that day at the current local time of day, so a
 * forgotten spend lands on the right day. Null for an invalid day.
 */
export function timestampForDay(
  day: string,
  now: Date = new Date()
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [year, month, date] = match.slice(1).map(Number);
  const at = new Date(
    year,
    month - 1,
    date,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds()
  );
  // Reject days that roll over (2026-02-30 → Mar 2).
  if (at.getMonth() !== month - 1 || at.getDate() !== date) return null;
  return day === todayDay(now) ? now.toISOString() : at.toISOString();
}

/** `Dec 8` for a `YYYY-MM-DD` day. */
export function shortDayLabel(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/** Parses a money input; null unless it is > 0 and ≤ 1e9 after cents rounding. */
export function parseAmount(value: string): number | null {
  const n = Math.round(parseFloat(value) * 100) / 100;
  if (!Number.isFinite(n) || n < 0.01 || n > 1e9) return null;
  return n;
}
