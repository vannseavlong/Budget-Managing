/**
 * Toast Hook - small in-app notifications.
 *
 * A module-level store so any component can raise a toast and the single
 * <Toaster /> mounted in the root layout renders it.
 */

import { useCallback, useSyncExternalStore } from 'react';

export interface Toast {
  id: string;
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive';
}

const DISMISS_AFTER_MS = 4000;
const MAX_TOASTS = 3;

let toasts: Toast[] = [];
const listeners = new Set<() => void>();
let nextId = 0;

function emit() {
  for (const listener of listeners) listener();
}

export function dismissToast(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function showToast({
  title,
  description,
  variant = 'default',
}: Omit<Toast, 'id'>) {
  const id = String(++nextId);
  toasts = [...toasts, { id, title, description, variant }].slice(-MAX_TOASTS);
  emit();
  // Errors stay a little longer so they can be read
  setTimeout(
    () => dismissToast(id),
    variant === 'destructive' ? DISMISS_AFTER_MS * 1.5 : DISMISS_AFTER_MS
  );
  return id;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => toasts;
const NO_TOASTS: Toast[] = [];
const getServerSnapshot = () => NO_TOASTS;

export function useToastList() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useToast() {
  const toast = useCallback(
    (options: Omit<Toast, 'id'>) => showToast(options),
    []
  );
  return { toast };
}

/** Best readable message from an API/axios error or a thrown Error. */
export function errorMessage(error: unknown, fallback: string): string {
  const apiMessage = (
    error as { response?: { data?: { message?: unknown } } } | null
  )?.response?.data?.message;
  if (typeof apiMessage === 'string' && apiMessage) return apiMessage;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
