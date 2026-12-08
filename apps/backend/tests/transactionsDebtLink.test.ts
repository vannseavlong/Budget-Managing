jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

const rows: Record<string, any>[] = [];
const table = {
  findOne: jest.fn(async ({ where }: any) =>
    rows.find((r) => r._id === where._id && !r._deleted_at)
  ),
  update: jest.fn(async ({ where, data }: any) => {
    Object.assign(
      rows.find((r) => r._id === where._id)!,
      data
    );
    return 1;
  }),
  delete: jest.fn(async ({ where }: any) => {
    rows.find((r) => r._id === where._id)!._deleted_at = 'now';
    return 1;
  }),
};
jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async () => table),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { deleteTransaction } from '../src/controllers/transactions/deleteTransaction';
import { updateTransaction } from '../src/controllers/transactions/updateTransaction';
import { DEBT_LINKED_MESSAGE } from '../src/controllers/debts/types';

function mockRes() {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}
const user = { email: 'a@x.io', spreadsheetId: 'sheetA' };

beforeEach(() => {
  rows.length = 0;
  rows.push(
    { _id: 't1', name: 'Debt: Visa', amount: 5, source: 'debt' },
    { _id: 't2', name: 'Lunch', amount: 9, source: 'manual' }
  );
  jest.clearAllMocks();
});

describe('expenses linked to debt payments', () => {
  it('refuses PUT with 409 and leaves the row alone', async () => {
    const res = mockRes();
    await updateTransaction(
      { user, params: { id: 't1' }, body: { amount: 1 } } as any,
      res
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message:
        'This expense is linked to a debt payment; change it from Debts.',
    });
    expect(DEBT_LINKED_MESSAGE).toBe(
      'This expense is linked to a debt payment; change it from Debts.'
    );
    expect(table.update).not.toHaveBeenCalled();
    expect(rows[0].amount).toBe(5);
  });

  it('refuses DELETE with 409', async () => {
    const res = mockRes();
    await deleteTransaction({ user, params: { id: 't1' } } as any, res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(table.delete).not.toHaveBeenCalled();
  });

  it('still edits and deletes manual rows', async () => {
    const upd = mockRes();
    await updateTransaction(
      { user, params: { id: 't2' }, body: { amount: 1 } } as any,
      upd
    );
    expect(upd.status).toHaveBeenCalledWith(200);
    const del = mockRes();
    await deleteTransaction({ user, params: { id: 't2' } } as any, del);
    expect(del.status).toHaveBeenCalledWith(200);
  });

  it('logs only a redacted summary when the sheet call fails', async () => {
    const { logger } = jest.requireMock('../src/utils/logger');
    const err = Object.assign(new Error('Request failed'), {
      config: { headers: { Authorization: 'Bearer ya29.SECRET' } },
    });
    table.findOne.mockRejectedValueOnce(err).mockRejectedValueOnce(err);
    await updateTransaction(
      { user, params: { id: 't2' }, body: { amount: 1 } } as any,
      mockRes()
    );
    await deleteTransaction({ user, params: { id: 't2' } } as any, mockRes());
    const logged = JSON.stringify(logger.error.mock.calls);
    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logged).not.toContain('SECRET');
    expect(logged).toContain('Request failed');
  });
});
