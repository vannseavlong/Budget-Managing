import { act, render, waitFor } from '@testing-library/react';
import useSWR, { SWRConfig } from 'swr';
import {
  RUN_KEY_PREFIX,
  RecurringRunner,
  resetRecurringRunner,
} from '@/components/recurring/RecurringRunner';
import httpClient from '@/lib/http-client';

jest.mock('@/lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

let auth: { user: { id: string; email: string } | null; isLoading: boolean };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
const toast = jest.fn();
jest.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast }) }));
const toasted = (title: string) =>
  waitFor(() =>
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title }))
  );

const BUSY =
  'Recurring rules are busy (a run or an edit is in progress); try again in a moment.';

const ok = (over: Record<string, unknown> = {}) => ({
  data: {
    success: true,
    data: {
      created: 0,
      skipped_existing: 0,
      rules_processed: 1,
      rules_skipped: [],
      has_more: false,
      transactions: [],
      ...over,
    },
  },
});
const httpError = (status: number, message: string) =>
  Object.assign(new Error(`status ${status}`), {
    response: { status, data: { success: false, message } },
  });

const isRun = (url: unknown) => String(url).endsWith('/recurring/run');
const runCalls = () => http.post.mock.calls.filter(([url]) => isRun(url));

/** A transactions list, like Tracker's, that counts its loads. */
const loadTransactions = jest.fn(() => Promise.resolve([]));
function TransactionsConsumer() {
  useSWR(['transactions', 500], loadTransactions);
  return null;
}

function renderApp() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <TransactionsConsumer />
      <RecurringRunner />
    </SWRConfig>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  resetRecurringRunner();
  sessionStorage.clear();
  auth = { user: { id: 'u1', email: 'a@b.c' }, isLoading: false };
  http.get.mockResolvedValue({ data: { success: true, data: [] } });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  (console.warn as jest.Mock).mockRestore();
});

describe('RecurringRunner', () => {
  it('waits for auth, then runs once per session per user', async () => {
    http.post.mockResolvedValue(ok());
    auth = { user: null, isLoading: true };
    const view = renderApp();
    expect(runCalls()).toHaveLength(0);

    auth = { user: { id: 'u1', email: 'a@b.c' }, isLoading: false };
    view.rerender(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <TransactionsConsumer />
        <RecurringRunner />
      </SWRConfig>
    );
    await waitFor(() => expect(runCalls()).toHaveLength(1));
    expect(sessionStorage.getItem(`${RUN_KEY_PREFIX}u1`)).not.toBeNull();
    view.unmount();

    // A remount (new page) in the same session doesn't run again…
    resetRecurringRunner();
    renderApp().unmount();
    expect(runCalls()).toHaveLength(1);

    // …but another user in the same tab does.
    auth = { user: { id: 'u2', email: 'x@y.z' }, isLoading: false };
    renderApp();
    await waitFor(() => expect(runCalls()).toHaveLength(2));
  });

  it('retries once after a busy 409', async () => {
    jest.useFakeTimers();
    http.post
      .mockRejectedValueOnce(httpError(409, BUSY))
      .mockResolvedValueOnce(ok({ created: 1 }));
    renderApp();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(runCalls()).toHaveLength(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(runCalls()).toHaveLength(2);
    await toasted('Added 1 recurring transaction');
  });

  it('calls again while has_more, at most 5 times, and toasts the total', async () => {
    http.post.mockResolvedValue(ok({ created: 500, has_more: true }));
    renderApp();
    await toasted('Added 2500 recurring transactions');
    expect(runCalls()).toHaveLength(5);
  });

  it('refreshes transaction lists only when something was created', async () => {
    http.post.mockResolvedValue(ok({ created: 0 }));
    const view = renderApp();
    await waitFor(() => expect(runCalls()).toHaveLength(1));
    await waitFor(() => expect(loadTransactions).toHaveBeenCalledTimes(1));
    // Let any refresh happen.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(loadTransactions).toHaveBeenCalledTimes(1);
    view.unmount();

    sessionStorage.clear();
    resetRecurringRunner();
    loadTransactions.mockClear();
    http.post.mockResolvedValue(ok({ created: 2 }));
    renderApp();
    await waitFor(() => expect(loadTransactions).toHaveBeenCalledTimes(2));
    await toasted('Added 2 recurring transactions');
  });

  it('stops quietly on 429: no retry, no toast', async () => {
    http.post.mockRejectedValue(httpError(429, 'Too many requests'));
    renderApp();
    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(runCalls()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('lets the next page load retry after a failed run, but not after a 429', async () => {
    http.post.mockRejectedValueOnce(httpError(500, 'Failed'));
    renderApp().unmount();
    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(sessionStorage.getItem(`${RUN_KEY_PREFIX}u1`)).toBeNull();

    resetRecurringRunner();
    (console.warn as jest.Mock).mockClear();
    http.post.mockRejectedValueOnce(httpError(429, 'Too many requests'));
    renderApp();
    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(sessionStorage.getItem(`${RUN_KEY_PREFIX}u1`)).not.toBeNull();
  });

  it('hints once about rules whose category was deleted', async () => {
    http.post.mockResolvedValue(
      ok({
        rules_skipped: [
          { id: 'r1', reason: 'missing_category' },
          { id: 'r2', reason: 'invalid_rule' },
        ],
      })
    );
    renderApp();
    await toasted('1 recurring transaction needs a category');
  });
});
