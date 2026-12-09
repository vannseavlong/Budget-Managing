import {
  RecurringService,
  RecurringServiceError,
  isRecurringBusyError,
  recurringErrorMessage,
} from '../../lib/recurring-service';
import httpClient from '../../lib/http-client';
import type { RecurringRule, RecurringRunResult } from '../../types/recurring';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const rule: RecurringRule = {
  id: 'r1',
  name: 'Rent',
  amount: 1200,
  category_id: 'c1',
  category_name: 'Housing',
  frequency: 'monthly',
  start_date: '2026-12-01',
  end_date: null,
  active: true,
  last_generated_date: null,
  notes: null,
  next_date: '2026-12-01',
};

const runResult = (over: Partial<RecurringRunResult> = {}) => ({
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

/** What axios rejects with for a non-2xx answer. */
const httpError = (status: number, data: Record<string, unknown>) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { success: false, ...data } },
  });

const BUSY =
  'Recurring rules are busy (a run or an edit is in progress); try again in a moment.';

const noSleep = jest.fn(() => Promise.resolve());

beforeEach(() => jest.clearAllMocks());

describe('RecurringService', () => {
  it('lists, creates, updates and deletes rules', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: [rule] } });
    await expect(RecurringService.getRules()).resolves.toEqual([rule]);
    expect(http.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/recurring$/)
    );

    http.post.mockResolvedValue({ data: { success: true, data: rule } });
    const payload = {
      name: 'Rent',
      amount: 1200,
      category_id: 'c1',
      frequency: 'monthly' as const,
      start_date: '2026-12-01',
    };
    await expect(RecurringService.createRule(payload)).resolves.toEqual(rule);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/recurring$/),
      payload
    );

    http.put.mockResolvedValue({ data: { success: true, data: rule } });
    await RecurringService.updateRule('r1', { active: false });
    expect(http.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/recurring\/r1$/),
      { active: false }
    );

    http.delete.mockResolvedValue({
      data: { success: true, data: { id: 'r1' } },
    });
    await expect(RecurringService.deleteRule('r1')).resolves.toEqual({
      id: 'r1',
    });
  });

  it('runs with POST /recurring/run and a longer timeout', async () => {
    http.post.mockResolvedValue(runResult({ created: 3 }));
    const result = await RecurringService.run();
    expect(result.created).toBe(3);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/recurring\/run$/),
      {},
      expect.objectContaining({ timeout: expect.any(Number) })
    );
  });

  it('maps 400 issues and an invalid category onto fields', async () => {
    http.post.mockRejectedValueOnce(
      httpError(400, {
        message: 'Validation error',
        errors: [
          {
            path: ['end_date'],
            message: 'End date must be on or after the start date',
          },
          {
            path: ['start_date'],
            message: 'Start date must be within 366 days of today',
          },
        ],
      })
    );
    const err = await RecurringService.createRule({
      name: 'x',
      amount: 1,
      category_id: 'c1',
      frequency: 'weekly',
      start_date: '2020-01-01',
    }).catch((e) => e);
    expect(err).toBeInstanceOf(RecurringServiceError);
    expect(err.status).toBe(400);
    expect(err.fieldErrors).toEqual({
      end_date: 'End date must be on or after the start date',
      start_date: 'Start date must be within 366 days of today',
    });

    http.put.mockRejectedValueOnce(
      httpError(400, {
        message: 'Invalid category ID or category does not belong to user',
      })
    );
    const err2 = await RecurringService.updateRule('r1', {
      category_id: 'gone',
    }).catch((e) => e);
    expect(err2.fieldErrors).toEqual({
      category_id: 'Invalid category ID or category does not belong to user',
    });
  });

  it('tells a busy 409 from the rule cap 409', async () => {
    http.put.mockRejectedValueOnce(httpError(409, { message: BUSY }));
    const busy = await RecurringService.updateRule('r1', {
      active: true,
    }).catch((e) => e);
    expect(isRecurringBusyError(busy)).toBe(true);
    expect(busy.message).toBe(BUSY);

    http.post.mockRejectedValueOnce(
      httpError(409, { message: 'You can have at most 200 recurring rules' })
    );
    const cap = await RecurringService.createRule({
      name: 'x',
      amount: 1,
      category_id: 'c1',
      frequency: 'weekly',
      start_date: '2026-12-01',
    }).catch((e) => e);
    expect(cap.status).toBe(409);
    expect(isRecurringBusyError(cap)).toBe(false);
  });

  describe('runAll', () => {
    it('retries once after a busy 409', async () => {
      http.post
        .mockRejectedValueOnce(httpError(409, { message: BUSY }))
        .mockResolvedValueOnce(runResult({ created: 2 }));
      const result = await RecurringService.runAll({
        delayMs: 1500,
        sleep: noSleep,
      });
      expect(noSleep).toHaveBeenCalledWith(1500);
      expect(http.post).toHaveBeenCalledTimes(2);
      expect(result).toEqual({
        created: 2,
        rules_skipped: [],
        has_more: false,
      });
    });

    it('gives up after a second busy 409', async () => {
      http.post.mockRejectedValue(httpError(409, { message: BUSY }));
      const result = await RecurringService.runAll({ sleep: noSleep });
      expect(http.post).toHaveBeenCalledTimes(2);
      expect(result.created).toBe(0);
      expect(isRecurringBusyError(result.error)).toBe(true);
    });

    it('stops quietly on 429 without retrying', async () => {
      http.post.mockRejectedValue(
        httpError(429, { message: 'Too many requests' })
      );
      const result = await RecurringService.runAll({ sleep: noSleep });
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(noSleep).not.toHaveBeenCalled();
      expect(result.error?.status).toBe(429);
    });

    it('calls again while has_more, at most maxCalls times', async () => {
      http.post.mockResolvedValue(
        runResult({
          created: 500,
          has_more: true,
          rules_skipped: [{ id: 'r9', reason: 'missing_category' }],
        })
      );
      const result = await RecurringService.runAll({
        maxCalls: 5,
        sleep: noSleep,
      });
      expect(http.post).toHaveBeenCalledTimes(5);
      expect(result.created).toBe(2500);
      expect(result.has_more).toBe(true);
      // The same skipped rule is listed once.
      expect(result.rules_skipped).toEqual([
        { id: 'r9', reason: 'missing_category' },
      ]);
    });

    it('keeps what earlier calls created when a later one fails', async () => {
      http.post
        .mockResolvedValueOnce(runResult({ created: 500, has_more: true }))
        .mockRejectedValueOnce(
          httpError(500, {
            message: 'Failed to run recurring transactions',
            data: { created: 50, not_written: 10 },
          })
        );
      const result = await RecurringService.runAll({ sleep: noSleep });
      expect(result.created).toBe(550);
      expect(result.error?.status).toBe(500);
    });
  });
});

describe('recurringErrorMessage', () => {
  it('prefers the first field message of a 400', () => {
    expect(
      recurringErrorMessage(
        new RecurringServiceError('Validation error', 400, {
          start_date: 'Start date must be within 366 days of today',
        }),
        'x'
      )
    ).toBe('Start date must be within 366 days of today');
    expect(
      recurringErrorMessage(new RecurringServiceError('Busy', 409), 'x')
    ).toBe('Busy');
  });
});
