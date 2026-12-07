'use client';

import { AlertCircle, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePendingAction } from '@/hooks/usePendingAction';

interface QueryErrorProps {
  message?: string | null;
  onRetry: () => Promise<unknown> | void;
  className?: string;
}

/**
 * Shown in place of a page's content when its data could not be loaded, so
 * the page never falls back to showing zeros as if they were real values.
 */
export function QueryError({ message, onRetry, className }: QueryErrorProps) {
  const [retry, retrying] = usePendingAction(async () => {
    await onRetry();
  });

  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/40 ${className ?? ''}`}
    >
      <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
      <div className="space-y-1">
        <p className="font-medium text-red-900 dark:text-red-300">
          Couldn&apos;t load your data
        </p>
        <p className="text-sm text-red-700 dark:text-red-400">
          {friendlyMessage(message)}
        </p>
      </div>
      <Button variant="outline" onClick={retry} loading={retrying}>
        <RotateCw className="h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}

// Raw transport errors ("Request failed with status code 503", "Network
// Error", "timeout of 10000ms exceeded") mean nothing to users.
function friendlyMessage(message?: string | null) {
  if (
    !message ||
    /status code|network error|timeout|ECONN|failed to fetch/i.test(message)
  ) {
    return 'The server didn\'t respond. Check your connection and try again.';
  }
  return message;
}
