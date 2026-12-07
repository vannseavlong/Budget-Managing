import { renderHook, act } from '@testing-library/react';
import { usePendingAction, usePendingIds } from '../../hooks/usePendingAction';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('usePendingAction', () => {
  it('is pending while the action runs and ignores repeat calls', async () => {
    const d = deferred<string>();
    const action = jest.fn(() => d.promise);
    const { result } = renderHook(() => usePendingAction(action));

    let first!: Promise<string | undefined>;
    let second!: Promise<string | undefined>;
    act(() => {
      first = result.current[0]();
      second = result.current[0]();
    });

    expect(result.current[1]).toBe(true);
    expect(action).toHaveBeenCalledTimes(1);
    await expect(second).resolves.toBeUndefined();

    await act(async () => {
      d.resolve('done');
      await first;
    });
    await expect(first).resolves.toBe('done');
    expect(result.current[1]).toBe(false);
  });

  it('clears pending when the action throws, and can run again', async () => {
    const action = jest
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('ok');
    const { result } = renderHook(() => usePendingAction(action));

    await act(async () => {
      await expect(result.current[0]()).rejects.toThrow('boom');
    });
    expect(result.current[1]).toBe(false);

    await act(async () => {
      await expect(result.current[0]()).resolves.toBe('ok');
    });
    expect(action).toHaveBeenCalledTimes(2);
  });
});

describe('usePendingIds', () => {
  it('tracks each id separately and ignores repeats for the same id', async () => {
    const a = deferred();
    const b = deferred();
    const actionA = jest.fn(() => a.promise);
    const { result } = renderHook(() => usePendingIds());

    let runA!: Promise<unknown>;
    let runB!: Promise<unknown>;
    act(() => {
      runA = result.current.run('a', actionA);
      void result.current.run('a', actionA);
      runB = result.current.run('b', () => b.promise);
    });

    expect(actionA).toHaveBeenCalledTimes(1);
    expect(result.current.isPending('a')).toBe(true);
    expect(result.current.isPending('b')).toBe(true);
    expect(result.current.isPending('c')).toBe(false);

    await act(async () => {
      a.resolve();
      await runA;
    });
    expect(result.current.isPending('a')).toBe(false);
    expect(result.current.isPending('b')).toBe(true);

    await act(async () => {
      b.resolve();
      await runB;
    });
    expect(result.current.isPending('b')).toBe(false);
  });
});
