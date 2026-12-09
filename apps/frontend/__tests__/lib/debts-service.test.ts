import {
  DebtsService,
  DebtsServiceError,
  isDuplicateDebtNameError,
} from '../../lib/debts-service';
import httpClient from '../../lib/http-client';
import type { Debt } from '../../types/debts';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const debt: Debt = {
  id: 'd1',
  name: 'Car loan',
  kind: 'loan',
  original_amount: 10000,
  opening_balance: 8000,
  apr: 6.5,
  min_payment: 300,
  due_day: 15,
  status: 'active',
  balance: 7400,
  paid: 600,
  progress: 26,
  payment_count: 2,
  payoff: { months: 27, payoff_month: '2029-03', total_interest: 580.12 },
  payoff_unreachable: false,
};

/** What axios rejects with for a non-2xx answer. */
const httpError = (status: number, message: string) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { success: false, message } },
  });

beforeEach(() => jest.clearAllMocks());

describe('DebtsService', () => {
  it('lists debts filtered by status', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: [debt] } });
    await expect(DebtsService.getDebts('paid_off')).resolves.toEqual([debt]);
    expect(http.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts\?status=paid_off$/)
    );
  });

  it('creates a debt with POST', async () => {
    http.post.mockResolvedValue({ data: { success: true, data: debt } });
    const payload = {
      name: 'Car loan',
      kind: 'loan' as const,
      original_amount: 10000,
      balance: 8000,
    };
    await expect(DebtsService.createDebt(payload)).resolves.toEqual(debt);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts$/),
      payload
    );
  });

  it('updates the balance with PUT { balance }', async () => {
    http.put.mockResolvedValue({ data: { success: true, data: debt } });
    await DebtsService.updateDebt('d1', { balance: 7000 });
    expect(http.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts\/d1$/),
      { balance: 7000 }
    );
  });

  it('records a payment and returns payment, debt and transaction', async () => {
    const data = { payment: { id: 'p1' }, debt, transaction: { id: 't1' } };
    http.post.mockResolvedValue({ data: { success: true, data } });
    const payload = {
      amount: 300,
      date: '2026-12-08',
      count_as_spending: true,
    };
    await expect(DebtsService.createPayment('d1', payload)).resolves.toEqual(
      data
    );
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts\/d1\/payments$/),
      payload
    );
  });

  it('edits and deletes a payment by debt and payment id', async () => {
    http.put.mockResolvedValue({
      data: { success: true, data: { payment: {}, debt } },
    });
    await DebtsService.updatePayment('d1', 'p1', { note: null });
    expect(http.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts\/d1\/payments\/p1$/),
      { note: null }
    );

    http.delete.mockResolvedValue({
      data: { success: true, data: { debt, deleted_transaction: true } },
    });
    await expect(DebtsService.deletePayment('d1', 'p1')).resolves.toEqual({
      debt,
      deleted_transaction: true,
    });
  });

  it('returns the delete counts for a debt', async () => {
    const data = { deleted_payments: 4, deleted_transactions: 3 };
    http.delete.mockResolvedValue({ data: { success: true, data } });
    await expect(DebtsService.deleteDebt('d1')).resolves.toEqual(data);
    expect(http.delete).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/debts\/d1$/)
    );
  });

  it('maps a 409 to an error carrying the server message and status', async () => {
    http.post.mockRejectedValue(
      httpError(409, 'Payment exceeds the balance (7400)')
    );
    const call = DebtsService.createPayment('d1', {
      amount: 9000,
      date: '2026-12-08',
    });
    await expect(call).rejects.toBeInstanceOf(DebtsServiceError);
    await expect(call).rejects.toMatchObject({
      message: 'Payment exceeds the balance (7400)',
      status: 409,
    });
  });

  it('tells a duplicate-name 409 from other 409s', async () => {
    http.post.mockRejectedValueOnce(
      httpError(409, 'A debt with this name already exists')
    );
    const dup = await DebtsService.createDebt({
      name: 'Car loan',
      original_amount: 1,
    }).catch((e) => e);
    expect(isDuplicateDebtNameError(dup)).toBe(true);

    for (const message of [
      'You can have at most 100 debts',
      'This debt is archived; un-archive it first',
      'This change would pay more than the debt balance',
      'Balance plus payments made can be at most 1000000000',
    ]) {
      http.put.mockRejectedValueOnce(httpError(409, message));
      const other = await DebtsService.updateDebt('d1', {
        balance: 1,
      }).catch((e) => e);
      expect(isDuplicateDebtNameError(other)).toBe(false);
      expect(other.message).toBe(message);
    }
  });

  it('falls back to the transport message without a server message', async () => {
    http.get.mockRejectedValue(new Error('Network Error'));
    await expect(DebtsService.getDebt('d1')).rejects.toMatchObject({
      message: 'Network Error',
      status: undefined,
    });
  });
});
