// lsdb's dependency tree is ESM-only (nanoid); only ValidationError is used.
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

const tables: Record<string, any[]> = {};
const makeTable = (name: string) => ({
  findMany: jest.fn(async () => tables[name] ?? []),
  findOne: jest.fn(async ({ where }: any) =>
    (tables[name] ?? []).find((r) => r._id === where._id && !r._deleted_at)
  ),
  create: jest.fn(async (data: any) => {
    const row = {
      _id: `t${(tables[name] ?? []).length + 1}`,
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
  delete: jest.fn(async ({ where }: any) => {
    tables[name].find((r) => r._id === where._id)._deleted_at = 'now';
    return 1;
  }),
});
const tableCache: Record<string, ReturnType<typeof makeTable>> = {};

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(
    async (_e: string, _s: string, name: string) =>
      (tableCache[name] ??= makeTable(name))
  ),
}));
const resolveUserByChatId = jest.fn();
jest.mock('../src/controllers/telegram/connectionStore', () => ({
  resolveUserByChatId: (...a: unknown[]) => resolveUserByChatId(...a),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  handleQuickAdd,
  handleQuickAddCallback,
  isQuickAddText,
  parseCallbackData,
  resetQuickAddRateLimit,
  allowQuickAdd,
  UNDO_WINDOW_MS,
} from '../src/services/telegram/quickAdd';

const fetchMock = jest.fn();
global.fetch = fetchMock as any;

/** The Bot API calls made, as [method, payload]. */
const botCalls = () =>
  fetchMock.mock.calls.map(([url, init]: [string, any]) => [
    url.split('/').pop(),
    JSON.parse(init.body),
  ]);
const lastText = () => {
  const sends = botCalls().filter(([m]) =>
    ['sendMessage', 'editMessageText'].includes(m)
  );
  return sends[sends.length - 1][1].text as string;
};

const CHAT = 555;
const msg = (text: string, id = 1) => ({
  message_id: id,
  date: Date.UTC(2026, 11, 8, 9) / 1000,
  chat: { id: CHAT },
  text,
});

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  for (const k of Object.keys(tableCache)) delete tableCache[k];
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, text: async () => '' });
  resolveUserByChatId.mockReset();
  resolveUserByChatId.mockResolvedValue({
    email: 'a@x.io',
    actorSheetId: 'sheet1',
  });
  resetQuickAddRateLimit();
  process.env.TELEGRAM_BOT_TOKEN = 'test-token';
  tables.categories = [
    { _id: 'c1', name: 'Food', emoji: '🍔' },
    { _id: 'c2', name: 'Transport', emoji: '🚌' },
  ];
  tables.settings = [{ currency: 'USD' }];
});

describe('isQuickAddText', () => {
  it('routes plain text and /add, not other commands', () => {
    expect(isQuickAddText('coffee 3')).toBe(true);
    expect(isQuickAddText('/add coffee 3')).toBe(true);
    expect(isQuickAddText('/summary')).toBe(false);
    expect(isQuickAddText('/unknown')).toBe(false);
  });
});

describe('handleQuickAdd', () => {
  it('saves a telegram transaction and replies with buttons', async () => {
    await handleQuickAdd(msg('coffee 3.5 #food', 42));

    expect(tables.transactions).toHaveLength(1);
    expect(tables.transactions[0]).toMatchObject({
      name: 'coffee',
      amount: 3.5,
      category_id: 'c1',
      category_name: 'Food',
      date: '2026-12-08T09:00:00.000Z',
      source: 'telegram',
      source_id: '555:42',
    });
    expect(lastText()).toBe('✅ Saved $3.50 · coffee → 🍔 Food');
    const [, payload] = botCalls()[0];
    expect(payload.parse_mode).toBeUndefined();
    expect(
      payload.reply_markup.inline_keyboard[0].map((b: any) => b.callback_data)
    ).toEqual(['u:t1', 'c:t1']);
  });

  it('explains when the tag matched nothing', async () => {
    await handleQuickAdd(msg('taxi 9 #nope'));
    expect(lastText()).toContain('No category matched #nope');
  });

  it('tells unlinked chats to connect, and saves nothing', async () => {
    resolveUserByChatId.mockResolvedValue(null);
    await handleQuickAdd(msg('coffee 3'));
    expect(lastText()).toContain("isn't linked");
    expect(tables.transactions).toBeUndefined();
  });

  it('replies with examples for unparseable text', async () => {
    await handleQuickAdd(msg('hello there'));
    expect(lastText()).toContain("couldn't find an amount");
    expect(tables.transactions).toBeUndefined();
  });

  it('asks for a category first when the user has none', async () => {
    tables.categories = [];
    await handleQuickAdd(msg('coffee 3'));
    expect(lastText()).toContain("don't have any categories");
  });

  it('reports a storage failure without throwing', async () => {
    tables.categories = [{ _id: 'c1', name: 'Food' }];
    const { getUserTable } = jest.requireMock(
      '../src/services/sheetDb/userContext'
    );
    getUserTable.mockRejectedValueOnce(new Error('quota'));
    await expect(handleQuickAdd(msg('coffee 3'))).resolves.toBeUndefined();
    expect(lastText()).toContain("Couldn't save");
  });

  it('rate-limits a flood from one chat', () => {
    const now = Date.now();
    for (let i = 0; i < 20; i++) expect(allowQuickAdd('9', now)).toBe(true);
    expect(allowQuickAdd('9', now)).toBe(false);
    expect(allowQuickAdd('9', now + 61_000)).toBe(true);
    expect(allowQuickAdd('10', now)).toBe(true);
  });
});

describe('callbacks', () => {
  const press = (data: string) =>
    handleQuickAddCallback({
      id: 'q1',
      data,
      message: { message_id: 7, chat: { id: CHAT } },
    });

  beforeEach(async () => {
    await handleQuickAdd(msg('coffee 3.5 #food', 42));
    fetchMock.mockClear();
  });

  it('parses only well-formed callback data', () => {
    expect(parseCallbackData('u:t1')).toEqual({ kind: 'undo', txId: 't1' });
    expect(parseCallbackData('s:t1:3')).toEqual({
      kind: 'set',
      txId: 't1',
      index: 3,
    });
    expect(parseCallbackData('s:t1')).toBeNull();
    expect(parseCallbackData('u:t1:2')).toBeNull();
    expect(parseCallbackData('x:t1')).toBeNull();
    expect(parseCallbackData('u:../../etc')).toBeNull();
  });

  it('undo soft-deletes within the window', async () => {
    expect(await press('u:t1')).toBe(true);
    expect(tables.transactions[0]._deleted_at).toBeTruthy();
    expect(lastText()).toBe('↩️ Removed $3.50 · coffee');
  });

  it('refuses undo after 15 minutes', async () => {
    tables.transactions[0]._created_at = new Date(
      Date.now() - UNDO_WINDOW_MS - 1000
    ).toISOString();
    await press('u:t1');
    expect(tables.transactions[0]._deleted_at).toBeUndefined();
    const answer = botCalls().find(([m]) => m === 'answerCallbackQuery')!;
    expect(answer[1].text).toContain('15 minutes');
  });

  it('only touches rows this chat created through the bot', async () => {
    tables.transactions.push({
      _id: 'web1',
      name: 'rent',
      amount: 900,
      source: 'manual',
      _created_at: new Date().toISOString(),
    });
    tables.transactions.push({
      _id: 'other',
      name: 'x',
      amount: 1,
      source: 'telegram',
      source_id: '999:1',
      _created_at: new Date().toISOString(),
    });
    await press('u:web1');
    await press('u:other');
    expect(tables.transactions[1]._deleted_at).toBeUndefined();
    expect(tables.transactions[2]._deleted_at).toBeUndefined();
  });

  it('changes the category from the picker', async () => {
    await press('c:t1');
    const keyboard = botCalls().find(([m]) => m === 'editMessageText')![1]
      .reply_markup.inline_keyboard;
    expect(keyboard[0].map((b: any) => b.callback_data)).toEqual([
      's:t1:0',
      's:t1:1',
    ]);

    await press('s:t1:1');
    expect(tables.transactions[0]).toMatchObject({
      category_id: 'c2',
      category_name: 'Transport',
    });
    expect(lastText()).toBe('✅ Saved $3.50 · coffee → 🚌 Transport');
  });

  it('copes with a stale category index', async () => {
    await press('s:t1:9');
    expect(tables.transactions[0].category_id).toBe('c1');
  });

  it('ignores callback data that is not ours', async () => {
    expect(await press('something-else')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps every callback_data within 64 bytes for long lsdb ids', async () => {
    const id = 'a'.repeat(50);
    for (const data of [`u:${id}`, `c:${id}`, `b:${id}`, `s:${id}:23`]) {
      expect(Buffer.byteLength(data)).toBeLessThanOrEqual(64);
      expect(parseCallbackData(data)).not.toBeNull();
    }
  });
});
