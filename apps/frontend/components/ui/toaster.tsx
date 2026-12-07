'use client';

import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { dismissToast, useToastList } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

/**
 * Renders toasts raised with useToast(). On phones they sit just above the
 * bottom navigation; from `md` up, in the bottom-right corner.
 */
export function Toaster() {
  const toasts = useToastList();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[100] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:right-4 md:bottom-4 md:items-end"
    >
      {toasts.map((toast) => {
        const destructive = toast.variant === 'destructive';
        const Icon = destructive ? AlertCircle : CheckCircle2;
        return (
          <div
            key={toast.id}
            role={destructive ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border bg-background p-3 shadow-lg animate-in fade-in slide-in-from-bottom-2',
              destructive && 'border-red-200 dark:border-red-900'
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                destructive
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-green-600 dark:text-green-400'
              )}
            />
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-sm font-medium">{toast.title}</p>
              )}
              {toast.description && (
                <p className="text-sm text-muted-foreground break-words">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissToast(toast.id)}
              className="-m-1 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
