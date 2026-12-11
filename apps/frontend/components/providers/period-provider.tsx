'use client';

import { createContext, useEffect, useMemo, useState } from 'react';
import {
  DateRangeValue,
  PRESETS,
  PresetId,
  presetRange,
  wholeMonthOf,
} from '@/lib/date-range';

/**
 * The period shared by Tracker, Dashboard, Summary and Budget. Defaults to
 * this month and is kept in sessionStorage, so a reload keeps it and a new
 * session starts again at this month.
 */
export interface PeriodContextValue {
  period: DateRangeValue;
  setPeriod: (period: DateRangeValue) => void;
}

export const PeriodContext = createContext<PeriodContextValue | undefined>(
  undefined
);

export const PERIOD_STORAGE_KEY = 'budget.period';

const pad = (n: number) => String(n).padStart(2, '0');
const toDay = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseDay(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  // Reject days that roll over (2026-02-31 would become 3 March).
  return d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
    ? d
    : null;
}

export function serializePeriod(period: DateRangeValue): string {
  return JSON.stringify(
    period.preset === 'all'
      ? { preset: 'all' }
      : {
          preset: period.preset,
          from: toDay(period.from),
          to: toDay(period.to),
        }
  );
}

/**
 * Read a stored period. Named presets (This month, Last 7 days…) are
 * recomputed from `now`, so "This month" stays this month after midnight
 * or a month change; only a custom range keeps its stored days.
 */
export function parsePeriod(
  raw: string | null,
  now: Date = new Date()
): DateRangeValue | null {
  if (!raw) return null;
  let data: { preset?: unknown; from?: unknown; to?: unknown };
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const preset = PRESETS.find((p) => p.id === data?.preset)?.id;
  if (!preset) return null;
  if (preset !== 'custom') return presetRange(preset, now);
  const from = parseDay(data.from);
  const to = parseDay(data.to);
  if (!from || !to || from > to) return null;
  return { preset: 'custom', from, to };
}

/**
 * The month a period stands for on monthly screens (Dashboard): the month
 * itself when the period is a whole month, otherwise the month of its end,
 * and this month for All time.
 */
export function monthOfPeriod(
  period: DateRangeValue,
  now: Date = new Date()
): { year: number; month: number } {
  const whole = wholeMonthOf(period);
  if (whole) return whole;
  const anchor = period.preset === 'all' ? now : period.to;
  return { year: anchor.getFullYear(), month: anchor.getMonth() + 1 };
}

/**
 * The period for a whole month (month is 1-12). This and last month keep
 * their preset, so the range picker highlights them.
 */
export function periodForMonth(
  year: number,
  month: number,
  now: Date = new Date()
): DateRangeValue {
  const named: PresetId[] = ['this-month', 'last-month'];
  for (const id of named) {
    const range = presetRange(id, now);
    const m = wholeMonthOf(range);
    if (m && m.year === year && m.month === month) return range;
  }
  return {
    preset: 'custom',
    from: new Date(year, month - 1, 1),
    to: new Date(year, month, 0),
  };
}

function readStored(): DateRangeValue | null {
  try {
    return parsePeriod(window.sessionStorage.getItem(PERIOD_STORAGE_KEY));
  } catch {
    return null; // storage blocked (privacy mode…)
  }
}

export function PeriodProvider({ children }: { children: React.ReactNode }) {
  // Protected pages are not rendered on the server (ProtectedRoute waits
  // for the client-side auth check), but guard anyway so a server render
  // falls back to this month instead of throwing.
  const [period, setPeriod] = useState<DateRangeValue>(
    () =>
      (typeof window !== 'undefined' ? readStored() : null) ??
      presetRange('this-month')
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        PERIOD_STORAGE_KEY,
        serializePeriod(period)
      );
    } catch {
      // ignore: the period then only lasts until reload
    }
  }, [period]);

  const value = useMemo(() => ({ period, setPeriod }), [period]);

  return (
    <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>
  );
}
