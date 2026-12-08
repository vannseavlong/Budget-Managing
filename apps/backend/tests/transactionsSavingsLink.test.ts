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
import { SAVINGS_LINKED_MESSAGE } from '../src/controllers/transactions/types';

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
    { _id: 't1', name: 'Savings: Car', amount: 5, source: 'savings' },
    { _id: 't2', name: 'Lunch', amount: 9, source: 'manual' },
    { _id: 't3', name: 'Old row', amount: 3, source: null }
  );
  jest.clearAllMocks();
});

describe('expenses linked to savings entries', () => {
  it('refuses PUT with 409 and leaves the row alone', async () => {
    const res = mockRes();
    await updateTransaction(
      { user, params: { id: 't1' }, body: { amount: 1 } } as any,
      res
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: SAVINGS_LINKED_MESSAGE,
    });
    expect(table.update).not.toHaveBeenCalled();
    expect(rows[0].amount).toBe(5);
  });

  it('refuses DELETE with 409', async () => {
    const res = mockRes();
    await deleteTransaction({ user, params: { id: 't1' } } as any, res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(table.delete).not.toHaveBeenCalled();
  });

  it.each(['t2', 't3'])(
    'still edits and deletes other rows (%s)',
    async (id) => {
      const upd = mockRes();
      await updateTransaction(
        { user, params: { id }, body: { amount: 1 } } as any,
        upd
      );
      expect(upd.status).toHaveBeenCalledWith(200);
      const del = mockRes();
      await deleteTransaction({ user, params: { id } } as any, del);
      expect(del.status).toHaveBeenCalledWith(200);
    }
  );
});
