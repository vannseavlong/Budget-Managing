const prefetch = jest.fn();
const table = jest.fn((name: string) => ({ name }));
const withContext = jest.fn(() => ({ prefetch, table }));

jest.mock('../src/services/sheetDb/adapter', () => ({
  getAdapter: jest.fn(async () => ({ withContext })),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  getUserTable,
  warmUserCache,
  resetUserContextCache,
  WARM_USER_TABLES,
} from '../src/services/sheetDb/userContext';

beforeEach(() => {
  jest.clearAllMocks();
  resetUserContextCache();
  prefetch.mockResolvedValue(undefined);
});

describe('userContext', () => {
  it('builds one lsdb context per sheet, not per call', async () => {
    await getUserTable('a@x.io', 'sheet1', 'goals');
    await getUserTable('a@x.io', 'sheet1', 'budgets');
    await getUserTable('b@x.io', 'sheet2', 'goals');
    expect(withContext).toHaveBeenCalledTimes(2);
  });

  it('warms all common tables in one prefetch call', async () => {
    await warmUserCache('a@x.io', 'sheet1');
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(prefetch).toHaveBeenCalledWith([...WARM_USER_TABLES]);
    expect(WARM_USER_TABLES).not.toContain('telegram_messages');
    // Missing tabs make lsdb's prefetch fall back per tab and reject (see
    // the comment on WARM_USER_TABLES); savings tabs are new for most users.
    expect(WARM_USER_TABLES).not.toContain('savings_goals');
    expect(WARM_USER_TABLES).not.toContain('savings_entries');
  });

  it('collapses concurrent warm-ups for the same sheet into one prefetch', async () => {
    await Promise.all([
      warmUserCache('a@x.io', 'sheet1'),
      warmUserCache('a@x.io', 'sheet1'),
      warmUserCache('a@x.io', 'sheet1'),
    ]);
    expect(prefetch).toHaveBeenCalledTimes(1);
  });

  it('does not collapse warm-ups for different sheets', async () => {
    await Promise.all([
      warmUserCache('a@x.io', 'sheet1'),
      warmUserCache('b@x.io', 'sheet2'),
    ]);
    expect(prefetch).toHaveBeenCalledTimes(2);
  });

  it('never rejects when prefetch fails, and allows a retry afterwards', async () => {
    prefetch.mockRejectedValueOnce(new Error('invalid_grant'));
    await expect(warmUserCache('a@x.io', 'sheet1')).resolves.toBeUndefined();
    await warmUserCache('a@x.io', 'sheet1');
    expect(prefetch).toHaveBeenCalledTimes(2);
  });
});
