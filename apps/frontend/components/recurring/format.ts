import { formatDay, todayDay } from '@/lib/money-format';
import type { RecurringFrequency, RecurringRule } from '@/types/recurring';

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

/** Native `<select>` styled like `Input`. */
export const SELECT_CLASS =
  'border-input dark:bg-input/30 h-10 w-full min-w-0 rounded-md border bg-transparent px-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:h-9 md:text-sm';

export type RuleState = 'active' | 'paused' | 'ended';

export function ruleState(rule: RecurringRule): RuleState {
  if (!rule.active) return 'paused';
  return rule.next_date ? 'active' : 'ended';
}

/** "Next: Dec 15, 2026", "Paused" or "Ended". */
export function nextLabel(rule: RecurringRule): string {
  const state = ruleState(rule);
  if (state === 'paused') return 'Paused';
  if (state === 'ended') return 'Ended';
  return `Next: ${formatDay(rule.next_date as string)}`;
}

/** `YYYY-MM-DD` that is a real calendar day. */
export function isDay(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d
  );
}

export const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Toast text after a new rule and its first `run`. */
export function describeFirstRun(
  rule: RecurringRule,
  run: { created: number; error?: unknown }
): string | undefined {
  if (run.created > 0) {
    return `Added ${plural(run.created, 'transaction', 'transactions')} so far.`;
  }
  if (run.error) return 'Due ones are added the next time you open the app.';
  if (!rule.next_date) return undefined;
  // The server's "today" is UTC: east of UTC a rule starting today locally
  // can still be "tomorrow" there.
  if (rule.next_date <= todayDay()) {
    return `First one on ${formatDay(rule.next_date)}; it is added within a few hours, the next time you open the app.`;
  }
  return `First one on ${formatDay(rule.next_date)}.`;
}

/**
 * Due by local date, but the run created nothing (the server's UTC day
 * isn't there yet): the caller releases the session's run claim so the next
 * page load runs again.
 */
export function isDueButNotCreated(
  rule: RecurringRule,
  run: { created: number; error?: unknown }
): boolean {
  return (
    !run.error &&
    run.created === 0 &&
    rule.next_date !== null &&
    rule.next_date <= todayDay()
  );
}
