/** Formatting helpers for the admin dashboard (pure, unit-tested). */

/** Share of `part` in `total` as a whole percent; 0 when total is 0. */
export function percent(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

/** `2026-03` → `Mar` (or `Mar '26` with `withYear`). UTC, so no TZ drift. */
export function monthLabel(month: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  const date = new Date(Date.UTC(y, m - 1, 1));
  const name = date.toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });
  return withYear ? `${name} '${String(y).slice(-2)}` : name;
}

/** 93784 → `1d 2h`, 3720 → `1h 2m`, 59 → `59s`. */
export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${Math.floor(seconds)}s`;
}

/**
 * Compares new signups in the last 30 days with the 30 days before.
 * Returns the label and a colour hint for the stat card.
 */
export function signupTrend(
  current: number,
  previous: number
): { label: string; color: 'green' | 'red' | 'gray' } {
  if (current === previous) {
    return { label: 'Same as previous 30 days', color: 'gray' };
  }
  const diff = current - previous;
  const sign = diff > 0 ? '+' : '−';
  return {
    label: `${sign}${Math.abs(diff)} vs previous 30 days`,
    color: diff > 0 ? 'green' : 'red',
  };
}

/** Latency → status word used by the system card. */
export function latencyStatus(ms: number): 'fast' | 'ok' | 'slow' {
  if (ms < 800) return 'fast';
  if (ms < 2500) return 'ok';
  return 'slow';
}
