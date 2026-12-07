const update = jest.fn(async () => 1);
const findOne = jest.fn(async () => ({
  _id: 'i1',
  year: 2026,
  month: 12,
  amount: 100,
  status: 'pending',
  expected_date: '2026-12-25',
}));

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async () => ({ findOne, update })),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { updateIncome } from '../src/controllers/budgets/updateIncome';

const res = () => {
  const r: any = {};
  r.status = jest.fn(() => r);
  r.json = jest.fn(() => r);
  return r;
};
const call = (body: object) =>
  updateIncome(
    {
      user: { email: 'a@x.io', spreadsheetId: 's1' },
      params: { id: 'i1' },
      body: { year: 2026, month: 12, amount: 100, ...body },
    } as any,
    res()
  );
const sentData = () => (update.mock.calls[0] as any)[0].data;

beforeEach(() => update.mockClear());

describe('PUT /budgets/incomes/:id', () => {
  it('leaves status and expected_date alone when omitted', async () => {
    await call({});
    expect(sentData()).not.toHaveProperty('status');
    expect(sentData()).not.toHaveProperty('expected_date');
  });

  it('writes a new status, and null clears the expected date', async () => {
    await call({ status: 'received', expected_date: null });
    expect(sentData()).toMatchObject({
      status: 'received',
      expected_date: null,
    });
  });
});
