// lsdb's dependency tree is ESM-only (nanoid); only ValidationError is used.
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

const tables: Record<string, any[]> = {};
const failingTables = new Set<string>();
const makeTable = (name: string) => ({
  findMany: jest.fn(async (opts?: { includeDeleted?: boolean }) => {
    if (failingTables.has(name)) throw new Error('quota for sheet SECRET');
    return (tables[name] ?? []).filter(
      (r) => opts?.includeDeleted || !r._deleted_at
    );
  }),
  findOne: jest.fn(async ({ where }: any) =>
    (tables[name] ?? []).find((r) => r._id === where._id && !r._deleted_at)
  ),
  create: jest.fn(async (data: any) => {
    const row = {
      _id: `${name[0]}${(tables[name] ?? []).length + 1}`,
      _created_at: new Date().toISOString(),
      ...data,
    };
    (tables[name] ??= []).push(row);
    return row;
  }),
  update: jest.fn(async ({ where, data }: any) => {
    Object.assign(
      tables[name].find((r) => r._id === where._id),
      data
    );
    return 1;
  }),
  delete: jest.fn(),
});
const tableCache: Record<string, ReturnType<typeof makeTable>> = {};

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(
    async (_e: string, _s: string, name: string) =>
      (tableCache[name] ??= makeTable(name))
  ),
}));
const getLinkedChat = jest.fn();
const resolveUserByChatId = jest.fn();
jest.mock('../src/controllers/telegram/connectionStore', () => ({
  getLinkedChat: (...a: unknown[]) => getLinkedChat(...a),
  resolveUserByChatId: (...a: unknown[]) => resolveUserByChatId(...a),
}));
const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
jest.mock('../src/utils/logger', () => ({ logger }));

import {
  alertLevel,
  alertText,
  alreadySent,
  checkGoalAlerts,
  scheduleGoalAlerts,
  whenGoalAlertsIdle,
} from '../src/services/goals/checkGoalAlerts';
import {
  startOfNextPeriod,
  startOfPeriod,
  sumSince,
} from '../src/services/goals/period';
import { callBotApi } from '../src/services/telegram/botApi';
import { createTransactionRecord } from '../src/services/transactions/createTransactionRecord';
import { createTransaction } from '../src/controllers/transactions/createTransaction';
import { updateGoal } from '../src/controllers/goals/updateGoal';
import {
  handleQuickAdd,
  resetQuickAddRateLimit,
} from '../src/services/telegram/quickAdd';

const fetchMock = jest.fn();
global.fetch = fetchMock as any;

const USER = { email: 'a@x.io', spreadsheetId: 'sheet1' };
const CHAT = '777';

/** Texts sent through Telegram sendMessage, in order. */
const sentTexts = () =>
  fetchMock.mock.calls
    .filter(([url]: [string]) => url.endsWith('/sendMessage'))
    .map(([, init]: [string, any]) => JSON.parse(init.body));
const alertTexts = () =>
  sentTexts()
    .map((p) => p.text as string)
    .filter((t) => t.startsWith('⚠️') || t.startsWith('🚨'));

// Tuesday 2026-12-08 12:00 UTC.
const NOW = new Date(Date.UTC(2026, 11, 8, 12));
const tx = (amount: number, date: string) => ({
  _id: `x${Math.random()}`,
  name: 'spend',
  amount,
  date,
});
const goal = (over: Record<string, unknown> = {}) => ({
  _id: 'g1',
  name: 'Food & drinks',
  limit_amount: 100,
  period: 'weekly',
  notify_telegram: true,
  last_notified_at: null,
  last_alert_level: null,
  ...over,
});

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  for (const k of Object.keys(tableCache)) delete tableCache[k];
  failingTables.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, text: async () => '' });
  getLinkedChat.mockReset();
  getLinkedChat.mockResolvedValue({ chatId: CHAT, linkedAt: 'x' });
  resolveUserByChatId.mockReset();
  resolveUserByChatId.mockResolvedValue({
    email: USER.email,
    actorSheetId: USER.spreadsheetId,
  });
  logger.warn.mockReset();
  logger.error.mockReset();
  resetQuickAddRateLimit();
  process.env.TELEGRAM_BOT_TOKEN = 'test-token';
  tables.settings = [{ currency: 'USD', telegram_notifications: true }];
  tables.goals = [goal()];
  tables.transactions = [];
  tables.categories = [{ _id: 'c1', name: 'Food', emoji: '🍔' }];
});

describe('startOfPeriod (UTC, weeks start Monday)', () => {
  const iso = (d: Date) => d.toISOString();

  it('daily is UTC midnight', () => {
    expect(iso(startOfPeriod('daily', NOW))).toBe('2026-12-08T00:00:00.000Z');
  });

  it('weekly goes back to Monday', () => {
    expect(iso(startOfPeriod('weekly', NOW))).toBe('2026-12-07T00:00:00.000Z');
  });

  it('a Monday is its own week start', () => {
    const monday = new Date(Date.UTC(2026, 11, 7, 0, 0, 0));
    expect(iso(startOfPeriod('weekly', monday))).toBe(
      '2026-12-07T00:00:00.000Z'
    );
  });

  it('Sunday late belongs to the week that started the Monday before', () => {
    const sunday = new Date(Date.UTC(2026, 11, 13, 23, 59, 59));
    expect(iso(startOfPeriod('weekly', sunday))).toBe(
      '2026-12-07T00:00:00.000Z'
    );
  });

  it('weeks can start in the previous month and year', () => {
    const fri = new Date(Date.UTC(2027, 0, 1, 10));
    expect(iso(startOfPeriod('weekly', fri))).toBe('2026-12-28T00:00:00.000Z');
  });

  it('monthly is the 1st, including at the last second of a month', () => {
    expect(iso(startOfPeriod('monthly', NOW))).toBe('2026-12-01T00:00:00.000Z');
    const endOfFeb = new Date(Date.UTC(2027, 1, 28, 23, 59, 59, 999));
    expect(iso(startOfPeriod('monthly', endOfFeb))).toBe(
      '2027-02-01T00:00:00.000Z'
    );
    const firstOfMarch = new Date(Date.UTC(2027, 2, 1));
    expect(iso(startOfPeriod('monthly', firstOfMarch))).toBe(
      '2027-03-01T00:00:00.000Z'
    );
  });

  it('yearly is 1 January', () => {
    expect(iso(startOfPeriod('yearly', NOW))).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('startOfNextPeriod', () => {
  const iso = (d: Date) => d.toISOString();
  it('is the exclusive end of each period', () => {
    expect(iso(startOfNextPeriod('daily', NOW))).toBe(
      '2026-12-09T00:00:00.000Z'
    );
    expect(iso(startOfNextPeriod('weekly', NOW))).toBe(
      '2026-12-14T00:00:00.000Z'
    );
    expect(iso(startOfNextPeriod('monthly', NOW))).toBe(
      '2027-01-01T00:00:00.000Z'
    );
    expect(iso(startOfNextPeriod('yearly', NOW))).toBe(
      '2027-01-01T00:00:00.000Z'
    );
    const jan31 = new Date(Date.UTC(2027, 0, 31, 12));
    expect(iso(startOfNextPeriod('monthly', jan31))).toBe(
      '2027-02-01T00:00:00.000Z'
    );
  });
});

describe('sumSince', () => {
  it('counts on/after the start, skips bad rows, rounds to cents', () => {
    const since = new Date('2026-12-07T00:00:00.000Z');
    expect(
      sumSince(
        [
          { amount: 0.1, date: '2026-12-07T00:00:00.000Z' },
          { amount: 0.2, date: '2026-12-08T00:00:00.000Z' },
          { amount: 50, date: '2026-12-06T23:59:59.999Z' },
          { amount: 'x', date: '2026-12-08T00:00:00.000Z' },
          { amount: 5, date: 'not a date' },
        ],
        since
      )
    ).toBe(0.3);
  });

  it('excludes entries at or after the upper bound', () => {
    expect(
      sumSince(
        [
          { amount: 10, date: '2026-12-31T23:59:59Z' },
          { amount: 1000, date: '2027-01-01T00:00:00Z' },
        ],
        new Date('2026-12-01T00:00:00Z'),
        new Date('2027-01-01T00:00:00Z')
      )
    ).toBe(10);
  });
});

describe('alertLevel / alreadySent / alertText', () => {
  it('maps spend to 0, 80 or 100', () => {
    expect(alertLevel(79.99, 100)).toBe(0);
    expect(alertLevel(80, 100)).toBe(80);
    expect(alertLevel(99.99, 100)).toBe(80);
    expect(alertLevel(100, 100)).toBe(100);
    expect(alertLevel(250, 100)).toBe(100);
    expect(alertLevel(2.4, 3)).toBe(80); // 0.8 * 3 is 2.4000000000000004
    expect(alertLevel(10, 0)).toBe(0);
  });

  it('only counts a sent level inside the current period', () => {
    const start = new Date('2026-12-07T00:00:00.000Z');
    const g = {
      last_alert_level: 80,
      last_notified_at: '2026-12-07T01:00:00Z',
    };
    expect(alreadySent(g, 80, start)).toBe(true);
    expect(alreadySent(g, 100, start)).toBe(false);
    expect(
      alreadySent({ ...g, last_notified_at: '2026-12-06T23:00:00Z' }, 80, start)
    ).toBe(false);
    expect(alreadySent({ last_alert_level: null }, 80, start)).toBe(false);
    expect(
      alreadySent({ last_alert_level: 100, last_notified_at: '' }, 80, start)
    ).toBe(false);
  });

  it('formats both messages', () => {
    const base = {
      name: 'Food & drinks',
      period: 'weekly' as const,
      limit: 100,
      currency: 'USD',
    };
    expect(alertText({ ...base, spent: 82, level: 80 })).toBe(
      '⚠️ "Food & drinks" weekly limit: $82.00 of $100.00 (82%)'
    );
    expect(alertText({ ...base, spent: 104, level: 100 })).toBe(
      '🚨 "Food & drinks" weekly limit reached: $104.00 of $100.00'
    );
    expect(alertText({ ...base, spent: 99.9, level: 80 })).toContain('(99%)');
  });
});

describe('checkGoalAlerts', () => {
  const run = (date = NOW.toISOString(), now = NOW) =>
    checkGoalAlerts(USER, date, now);

  it('sends nothing below 80%', async () => {
    tables.transactions = [tx(79, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(tables.goals[0].last_alert_level).toBeNull();
  });

  it('sends the 80% alert once and records it', async () => {
    tables.transactions = [tx(82, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(1);
    expect(sentTexts()).toEqual([
      {
        chat_id: CHAT,
        text: '⚠️ "Food & drinks" weekly limit: $82.00 of $100.00 (82%)',
      },
    ]);
    expect(tables.goals[0]).toMatchObject({
      last_alert_level: 80,
      last_notified_at: NOW.toISOString(),
    });
  });

  it('does not repeat a level in the same period', async () => {
    tables.transactions = [tx(82, '2026-12-08T10:00:00Z')];
    await run();
    tables.transactions.push(tx(5, '2026-12-08T11:00:00Z'));
    const later = new Date(Date.UTC(2026, 11, 13, 23)); // same week, Sunday
    expect(await run(later.toISOString(), later)).toBe(0);
    expect(alertTexts()).toHaveLength(1);
  });

  it('sends 100% after 80% in the same period, then nothing more', async () => {
    tables.transactions = [tx(85, '2026-12-08T10:00:00Z')];
    await run();
    tables.transactions.push(tx(20, '2026-12-08T11:00:00Z'));
    await run();
    tables.transactions.push(tx(20, '2026-12-08T11:30:00Z'));
    await run();
    expect(alertTexts()).toEqual([
      '⚠️ "Food & drinks" weekly limit: $85.00 of $100.00 (85%)',
      '🚨 "Food & drinks" weekly limit reached: $105.00 of $100.00',
    ]);
    expect(tables.goals[0].last_alert_level).toBe(100);
  });

  it('jumping straight past 100% sends only the 100% alert', async () => {
    tables.transactions = [tx(150, '2026-12-08T10:00:00Z')];
    await run();
    expect(alertTexts()).toEqual([
      '🚨 "Food & drinks" weekly limit reached: $150.00 of $100.00',
    ]);
  });

  it('resets in the next period (Monday)', async () => {
    tables.goals = [
      goal({ last_alert_level: 100, last_notified_at: '2026-12-08T12:00:00Z' }),
    ];
    tables.transactions = [tx(90, '2026-12-14T00:00:00Z')];
    const monday = new Date(Date.UTC(2026, 11, 14, 0, 0, 1));
    expect(await run(monday.toISOString(), monday)).toBe(1);
    expect(alertTexts()[0]).toContain('(90%)');
    expect(tables.goals[0].last_alert_level).toBe(80);
  });

  it('resets for monthly goals on the 1st, not at month end', async () => {
    tables.goals = [
      goal({
        period: 'monthly',
        last_alert_level: 80,
        last_notified_at: '2026-12-31T23:00:00Z',
      }),
    ];
    tables.transactions = [
      tx(50, '2026-12-31T22:00:00Z'),
      tx(40, '2026-12-31T23:30:00Z'),
    ];
    const lastMinute = new Date(Date.UTC(2026, 11, 31, 23, 59));
    expect(await run(lastMinute.toISOString(), lastMinute)).toBe(0);

    tables.transactions.push(tx(85, '2027-01-01T00:10:00Z'));
    const newMonth = new Date(Date.UTC(2027, 0, 1, 0, 10));
    expect(await run(newMonth.toISOString(), newMonth)).toBe(1);
    expect(alertTexts()).toEqual([
      '⚠️ "Food & drinks" monthly limit: $85.00 of $100.00 (85%)',
    ]);
  });

  it('only counts spend in the current week (Monday start)', async () => {
    tables.transactions = [
      tx(70, '2026-12-06T23:59:59Z'), // Sunday, previous week
      tx(30, '2026-12-07T00:00:00Z'), // Monday
    ];
    expect(await run()).toBe(0);
  });

  it('ignores a back-dated transaction outside the current period', async () => {
    tables.transactions = [tx(90, '2026-12-08T10:00:00Z')];
    expect(await run('2026-11-20T10:00:00Z')).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('future-dated spend neither counts nor triggers', async () => {
    tables.goals = [goal({ period: 'monthly' })];
    tables.transactions = [
      tx(20, '2026-12-08T10:00:00Z'),
      tx(1200, '2027-01-01T00:00:00Z'), // next month's rent
    ];
    // The rent itself is outside December: no check for this goal.
    expect(await run('2027-01-01T00:00:00Z')).toBe(0);
    // A December entry does check, but the rent is not summed.
    tables.transactions.push(tx(5, '2026-12-08T11:00:00Z'));
    expect(await run('2026-12-08T11:00:00Z')).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never puts raw currency text into the message', async () => {
    tables.settings = [
      { currency: 'evil <b>text</b>', telegram_notifications: true },
    ];
    tables.transactions = [tx(90, '2026-12-08T10:00:00Z')];
    await run();
    expect(alertTexts()[0]).toBe(
      '⚠️ "Food & drinks" weekly limit: 90.00 of 100.00 (90%)'
    );
  });

  it('respects notify_telegram on the goal', async () => {
    tables.goals = [goal({ notify_telegram: false })];
    tables.transactions = [tx(150, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getLinkedChat).not.toHaveBeenCalled();
  });

  it('respects the master settings.telegram_notifications switch', async () => {
    tables.settings = [{ currency: 'USD', telegram_notifications: false }];
    tables.transactions = [tx(150, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(0);
    tables.settings = [];
    expect(await run()).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends nothing without a chat linked in the admin registry', async () => {
    getLinkedChat.mockResolvedValue(null);
    tables.telegram_connections = [{ chat_id: '999' }]; // user sheet: ignored
    tables.transactions = [tx(150, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(0);
    expect(getLinkedChat).toHaveBeenCalledWith(USER.email);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(tables.goals[0].last_alert_level).toBeNull();
  });

  it('does not record a level when Telegram fails, so it retries', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, text: async () => 'nope' });
    tables.transactions = [tx(90, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(0);
    expect(tables.goals[0].last_alert_level).toBeNull();
    expect(await run()).toBe(1);
    expect(tables.goals[0].last_alert_level).toBe(80);
  });

  it('handles several goals independently and skips bad ones', async () => {
    tables.goals = [
      goal({ _id: 'g1', name: 'Week', period: 'weekly', limit_amount: 100 }),
      goal({ _id: 'g2', name: 'Day', period: 'daily', limit_amount: 50 }),
      goal({ _id: 'g3', name: 'Bad', period: 'hourly' }),
      goal({ _id: 'g4', name: 'Zero', limit_amount: 0 }),
    ];
    tables.transactions = [tx(60, '2026-12-08T10:00:00Z')];
    expect(await run()).toBe(1);
    expect(alertTexts()).toEqual([
      '🚨 "Day" daily limit reached: $60.00 of $50.00',
    ]);
  });

  it('uses the user currency', async () => {
    tables.settings = [{ currency: 'EUR', telegram_notifications: true }];
    tables.transactions = [tx(90, '2026-12-08T10:00:00Z')];
    await run();
    expect(alertTexts()[0]).toContain('€90.00 of €100.00');
  });
});

describe('scheduleGoalAlerts', () => {
  it('never rejects and logs without personal data', async () => {
    failingTables.add('goals');
    await expect(
      scheduleGoalAlerts(USER, NOW.toISOString())
    ).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).not.toContain(USER.email);
    expect(logged).not.toContain('SECRET');
  });

  it('serialises checks per sheet so quick creates alert only once', async () => {
    const today = new Date().toISOString();
    tables.goals = [goal({ period: 'daily' })];
    tables.transactions = [tx(90, today)];
    await Promise.all([
      scheduleGoalAlerts(USER, today),
      scheduleGoalAlerts(USER, today),
      scheduleGoalAlerts(USER, today),
    ]);
    expect(alertTexts()).toHaveLength(1);
  });
});

describe('both write paths trigger alerts', () => {
  const today = () => new Date().toISOString();

  beforeEach(() => {
    tables.goals = [goal({ period: 'daily', limit_amount: 10 })];
  });

  it('createTransactionRecord returns before the check runs', async () => {
    const created = await createTransactionRecord(USER, {
      name: 'lunch',
      amount: 9,
      category_id: 'c1',
      category_name: 'Food',
      date: today(),
    });
    expect(created._id).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled(); // still pending
    await whenGoalAlertsIdle();
    expect(alertTexts()).toEqual([
      '⚠️ "Food & drinks" daily limit: $9.00 of $10.00 (90%)',
    ]);
  });

  it('web POST /transactions: 201 first, alert after', async () => {
    const res: any = {
      status: jest.fn(() => res),
      json: jest.fn(() => {
        expect(fetchMock).not.toHaveBeenCalled();
        return res;
      }),
    };
    const req: any = {
      user: USER,
      body: {
        name: 'dinner',
        amount: 12,
        category_id: 'c1',
        category_name: 'Food',
        date: today(),
      },
    };
    await createTransaction(req, res);
    expect(res.status.mock.calls).toEqual([[201]]);
    await whenGoalAlertsIdle();
    expect(alertTexts()).toEqual([
      '🚨 "Food & drinks" daily limit reached: $12.00 of $10.00',
    ]);
  });

  it('Telegram quick-add: saved reply first, then the alert', async () => {
    await handleQuickAdd({
      message_id: 1,
      date: Math.floor(Date.now() / 1000),
      chat: { id: Number(CHAT), type: 'private' },
      text: 'coffee 8.5',
    });
    await whenGoalAlertsIdle();
    const texts = sentTexts().map((p) => p.text as string);
    expect(texts[0]).toMatch(/^✅ Saved \$8\.50/);
    expect(texts[1]).toBe(
      '⚠️ "Food & drinks" daily limit: $8.50 of $10.00 (85%)'
    );
  });

  it('a Telegram failure never fails the web create', async () => {
    fetchMock.mockRejectedValue(new Error('network'));
    const res: any = { status: jest.fn(() => res), json: jest.fn(() => res) };
    await createTransaction(
      {
        user: USER,
        body: {
          name: 'x',
          amount: 50,
          category_id: 'c1',
          category_name: 'Food',
          date: today(),
        },
      } as any,
      res
    );
    await whenGoalAlertsIdle();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(tables.transactions).toHaveLength(1);
    expect(tables.goals[0].last_alert_level).toBeNull();
  });

  it('a failing alert check never fails the create', async () => {
    failingTables.add('goals');
    const created = await createTransactionRecord(USER, {
      name: 'lunch',
      amount: 9,
      category_id: 'c1',
      category_name: 'Food',
      date: today(),
    });
    await whenGoalAlertsIdle();
    expect(created._id).toBeDefined();
    expect(logger.warn).toHaveBeenCalled();
  });
});

describe('updateGoal clears the sent level when the limit changes', () => {
  const sentGoal = () =>
    goal({ last_alert_level: 100, last_notified_at: NOW.toISOString() });
  const put = async (body: Record<string, unknown>) => {
    const res: any = { status: jest.fn(() => res), json: jest.fn(() => res) };
    await updateGoal({ user: USER, params: { id: 'g1' }, body } as any, res);
    return res;
  };

  it('on a new limit or period', async () => {
    tables.goals = [sentGoal()];
    await put({ limit_amount: 200 });
    expect(tables.goals[0].last_alert_level).toBeNull();

    tables.goals = [sentGoal()];
    await put({ period: 'monthly' });
    expect(tables.goals[0].last_alert_level).toBeNull();
  });

  it('not on a rename or the same limit', async () => {
    tables.goals = [sentGoal()];
    await put({ name: 'Groceries', limit_amount: 100 });
    expect(tables.goals[0].last_alert_level).toBe(100);
  });
});

describe('callBotApi timeout', () => {
  it('passes an abort signal and resolves false when it fires', async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const spy = jest
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => real(5));
    fetchMock.mockImplementation(
      (_url: string, init: any) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () =>
            reject(init.signal.reason)
          );
        })
    );
    try {
      await expect(
        callBotApi('sendMessage', { chat_id: 1, text: 'x' })
      ).resolves.toBe(false);
      expect(spy).toHaveBeenCalledWith(10_000);
      expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    } finally {
      spy.mockRestore();
    }
  });
});
