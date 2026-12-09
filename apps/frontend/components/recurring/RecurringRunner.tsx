'use client';

import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRecurringActions } from '@/hooks/useRecurring';
import { useToast } from '@/hooks/useToast';
import { plural } from './format';

/** sessionStorage key prefix; the user's id follows. */
export const RUN_KEY_PREFIX = 'recurring-run:';

/** Users this page load already ran for (when sessionStorage is unavailable). */
const ranThisLoad = new Set<string>();

/** Marks the run as done for this session; false when it already was. */
function claimRun(userKey: string): boolean {
  const key = RUN_KEY_PREFIX + userKey;
  if (ranThisLoad.has(key)) return false;
  ranThisLoad.add(key);
  try {
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, new Date().toISOString());
  } catch {
    // Storage blocked: the in-memory set still limits it to once per load.
  }
  return true;
}

/**
 * Lets the next page load in this session run again (this load stays done).
 * Used after a failed run, and when a rule is due today by local time but
 * not yet by the server's UTC day.
 */
export function releaseRecurringRun(userKey?: string) {
  try {
    const storage = window.sessionStorage;
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (
        key &&
        (userKey
          ? key === RUN_KEY_PREFIX + userKey
          : key.startsWith(RUN_KEY_PREFIX))
      ) {
        storage.removeItem(key);
      }
    }
  } catch {
    // Storage blocked: nothing was stored.
  }
}

/** Test helper: forget the in-memory runs. */
export function resetRecurringRunner() {
  ranThisLoad.clear();
}

/**
 * Creates due recurring transactions once per browser session per user,
 * after auth is ready (there is no server-side job). Renders nothing and
 * never blocks the page: failures (429, network…) are only logged.
 */
export function RecurringRunner() {
  const { user, isLoading } = useAuth();
  const { runDue } = useRecurringActions();
  const { toast } = useToast();
  const userKey = user ? user.id || user.email : null;

  useEffect(() => {
    if (isLoading || !userKey || !claimRun(userKey)) return;

    void runDue().then((result) => {
      if (result.error) {
        // Try again on the next page load, unless it was rate limited.
        if (result.error.status !== 429) releaseRecurringRun(userKey);
        console.warn(
          'Recurring transactions run stopped:',
          result.error.status ?? '',
          result.error.message
        );
      }
      if (result.created > 0) {
        toast({
          title: `Added ${plural(result.created, 'recurring transaction', 'recurring transactions')}`,
        });
      }
      const missing = result.rules_skipped.filter(
        (r) => r.reason === 'missing_category'
      ).length;
      if (missing > 0) {
        toast({
          title: `${plural(missing, 'recurring transaction needs', 'recurring transactions need')} a category`,
          description:
            'Their category was deleted. Edit them in Tracker → Recurring to pick a new one.',
        });
      }
    });
  }, [isLoading, userKey, runDue, toast]);

  return null;
}

export default RecurringRunner;
