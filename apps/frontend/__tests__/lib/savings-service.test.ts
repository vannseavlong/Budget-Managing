import {
  SavingsService,
  SavingsServiceError,
  isDuplicateNameError,
} from '../../lib/savings-service';
import httpClient from '../../lib/http-client';
import type { SavingsGoal } from '../../types/savings';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const goal: SavingsGoal = {
  id: 'g1',
  name: 'Holiday',
  emoji: '🏖️',
  target_amount: 1000,
  target_date: null,
  status: 'active',
  balance: 200,
  total_deposited: 250,
  total_withdrawn: 50,
  remaining: 800,
  progress: 20,
  months_left: null,
  monthly_needed: null,
  entry_count: 2,
};

/** What axios rejects with for a non-2xx answer. */
const httpError = (status: number, message: string) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { success: false, message } },
  });

beforeEach(() => jest.clearAllMocks());

describe('SavingsService', () => {
  it('lists pots filtered by status', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: [goal] } });
    await expect(SavingsService.getGoals('archived')).resolves.toEqual([goal]);
    expect(http.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/savings\?status=archived$/)
    );
  });

  it('creates a pot with POST', async () => {
    http.post.mockResolvedValue({ data: { success: true, data: goal } });
    const payload = { name: 'Holiday', target_amount: 1000 };
    await expect(SavingsService.createGoal(payload)).resolves.toEqual(goal);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/savings$/),
      payload
    );
  });

  it('adds an entry and returns entry, goal and transaction', async () => {
    const data = { entry: { id: 'e1' }, goal, transaction: null };
    http.post.mockResolvedValue({ data: { success: true, data } });
    const payload = {
      type: 'deposit' as const,
      amount: 50,
      date: '2026-12-08',
      count_as_spending: true,
    };
    await expect(SavingsService.createEntry('g1', payload)).resolves.toEqual(
      data
    );
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/savings\/g1\/entries$/),
      payload
    );
  });

  it('edits and deletes an entry by goal and entry id', async () => {
    http.put.mockResolvedValue({
      data: { success: true, data: { entry: {}, goal } },
    });
    await SavingsService.updateEntry('g1', 'e1', { note: null });
    expect(http.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/savings\/g1\/entries\/e1$/),
      { note: null }
    );

    http.delete.mockResolvedValue({
      data: { success: true, data: { goal, deleted_transaction: true } },
    });
    await expect(SavingsService.deleteEntry('g1', 'e1')).resolves.toEqual({
      goal,
      deleted_transaction: true,
    });
  });

  it('returns the delete counts for a pot', async () => {
    const data = { deleted_entries: 3, deleted_transactions: 1 };
    http.delete.mockResolvedValue({ data: { success: true, data } });
    await expect(SavingsService.deleteGoal('g1')).resolves.toEqual(data);
    expect(http.delete).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/savings\/g1$/)
    );
  });

  it('maps a 409 to an error carrying the server message and status', async () => {
    http.post.mockRejectedValue(
      httpError(409, 'Withdrawal exceeds the balance (200)')
    );
    const call = SavingsService.createEntry('g1', {
      type: 'withdrawal',
      amount: 500,
      date: '2026-12-08',
    });
    await expect(call).rejects.toBeInstanceOf(SavingsServiceError);
    await expect(call).rejects.toMatchObject({
      message: 'Withdrawal exceeds the balance (200)',
      status: 409,
    });
  });

  it('tells a duplicate-name 409 from other 409s', async () => {
    http.post.mockRejectedValueOnce(
      httpError(409, 'A savings goal with this name already exists')
    );
    const dup = await SavingsService.createGoal({
      name: 'Holiday',
      target_amount: 1,
    }).catch((e) => e);
    expect(isDuplicateNameError(dup)).toBe(true);

    http.post.mockRejectedValueOnce(
      httpError(409, 'You can have at most 100 savings goals')
    );
    const cap = await SavingsService.createGoal({
      name: 'Other',
      target_amount: 1,
    }).catch((e) => e);
    expect(isDuplicateNameError(cap)).toBe(false);
    expect(cap.message).toBe('You can have at most 100 savings goals');
  });

  it('falls back to the transport message without a server message', async () => {
    http.get.mockRejectedValue(new Error('Network Error'));
    await expect(SavingsService.getGoal('g1')).rejects.toMatchObject({
      message: 'Network Error',
      status: undefined,
    });
  });

  it('throws the server message when the API reports failure', async () => {
    http.get.mockResolvedValue({
      data: { success: false, message: 'Something broke' },
    });
    await expect(SavingsService.getGoals()).rejects.toThrow('Something broke');
  });
});
