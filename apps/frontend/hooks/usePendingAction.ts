import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/**
 * Wraps an async handler so the UI can show it is running and a second
 * click while it runs is ignored (no double submits).
 *
 * Returns `[run, pending]`. `run` resolves to the handler's result, or to
 * `undefined` when the call was ignored because one was already running.
 */
export function usePendingAction<Args extends unknown[], Result>(
  action: (...args: Args) => Promise<Result>
) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const actionRef = useRef(action);
  useLayoutEffect(() => {
    actionRef.current = action;
  });

  const run = useCallback(async (...args: Args) => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(true);
    try {
      return await actionRef.current(...args);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, []);

  return [run, pending] as const;
}

/**
 * Tracks which rows of a list have an action running (delete, toggle…), so
 * each row can show its own spinner and ignore repeat clicks.
 */
export function usePendingIds() {
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const inFlight = useRef(new Set<string>());

  const run = useCallback(
    async <Result>(id: string, action: () => Promise<Result>) => {
      if (inFlight.current.has(id)) return undefined;
      inFlight.current.add(id);
      setPendingIds(new Set(inFlight.current));
      try {
        return await action();
      } finally {
        inFlight.current.delete(id);
        setPendingIds(new Set(inFlight.current));
      }
    },
    []
  );

  const isPending = useCallback(
    (id: string) => pendingIds.has(id),
    [pendingIds]
  );

  return { run, isPending, pendingIds };
}
