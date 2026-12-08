// lsdb's dependency tree is ESM-only (nanoid); only ValidationError is used.
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

const tables: Record<string, any[]> = {};
const makeTable = (name: string) => ({
  findMany: jest.fn(async (opts?: { includeDeleted?: boolean }) =>
    (tables[name] ?? []).filter((r) => opts?.includeDeleted || !r._deleted_at)
  ),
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
  chat: { id: CHAT, type: 'private' as const },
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

  it('does not save a re-delivered update twice', async () => {
    await handleQuickAdd(msg('coffee 3.5', 42));
    await handleQuickAdd(msg('coffee 3.5', 42));
    expect(tables.transactions).toHaveLength(1);
    expect(lastText()).toBe('✅ Saved $3.50 · coffee → 🍔 Food');
  });

  it('does not bring back an undone entry on re-delivery', async () => {
    await handleQuickAdd(msg('coffee 3.5', 42));
    tables.transactions[0]._deleted_at = 'now';
    fetchMock.mockClear();
    await handleQuickAdd(msg('coffee 3.5', 42));
    expect(tables.transactions).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses group chats', async () => {
    await handleQuickAdd({
      ...msg('coffee 3'),
      chat: { id: CHAT, type: 'group' },
    });
    expect(lastText()).toContain('private chat');
    expect(tables.transactions).toBeUndefined();
  });

  it('replies instead of throwing when the account lookup fails', async () => {
    resolveUserByChatId.mockRejectedValueOnce(new Error('admin sheet down'));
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
      from: { id: CHAT },
      message: { message_id: 7, chat: { id: CHAT, type: 'private' as const } },
    });

  beforeEach(async () => {
    await handleQuickAdd(msg('coffee 3.5 #food', 42));
    fetchMock.mockClear();
  });

  it('parses only well-formed callback data', () => {
    expect(parseCallbackData('u:t1')).toEqual({ kind: 'undo', txId: 't1' });
    expect(parseCallbackData('s:t1:c3')).toEqual({
      kind: 'set',
      txId: 't1',
      categoryId: 'c3',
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
      's:t1:c1',
      's:t1:c2',
    ]);

    await press('s:t1:c2');
    expect(tables.transactions[0]).toMatchObject({
      category_id: 'c2',
      category_name: 'Transport',
    });
    expect(lastText()).toBe('✅ Saved $3.50 · coffee → 🚌 Transport');
  });

  it('picks the tapped category by id even if the list changed', async () => {
    // A category added after the keyboard was shown shifts every position.
    tables.categories.unshift({ _id: 'c0', name: 'Aaa' });
    await press('s:t1:c2');
    expect(tables.transactions[0].category_id).toBe('c2');
    await press('s:t1:gone');
    expect(tables.transactions[0].category_id).toBe('c2');
  });

  it('refuses taps in group chats or from another person', async () => {
    await handleQuickAddCallback({
      id: 'q2',
      data: 'u:t1',
      from: { id: 777 },
      message: { message_id: 7, chat: { id: CHAT, type: 'private' as const } },
    });
    await handleQuickAddCallback({
      id: 'q3',
      data: 'u:t1',
      from: { id: CHAT },
      message: { message_id: 7, chat: { id: CHAT, type: 'group' } },
    });
    // No sender at all: refused, not assumed to be the owner.
    await handleQuickAddCallback({
      id: 'q5',
      data: 'u:t1',
      message: { message_id: 7, chat: { id: CHAT, type: 'private' as const } },
    });
    expect(tables.transactions[0]._deleted_at).toBeUndefined();
  });

  it('answers taps on buttons too old to carry their message', async () => {
    expect(await handleQuickAddCallback({ id: 'q4', data: 'u:t1' })).toBe(true);
    expect(botCalls()[0][0]).toBe('answerCallbackQuery');
  });

  it('ignores callback data that is not ours', async () => {
    expect(await press('something-else')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps every callback_data within 64 bytes for long lsdb ids', async () => {
    const id = 'V1StGXR8_Z5jdHi6B-myT'; // lsdb nanoid, 21 chars
    for (const data of [`u:${id}`, `c:${id}`, `b:${id}`, `s:${id}:${id}`]) {
      expect(Buffer.byteLength(data)).toBeLessThanOrEqual(64);
      expect(parseCallbackData(data)).not.toBeNull();
    }
  });
});

describe('quick-add guards', () => {
  it('rate-limits before reading any sheet, linked or not', async () => {
    resolveUserByChatId.mockResolvedValue(null);
    for (let i = 0; i < 25; i++) await handleQuickAdd(msg('coffee 3', 100 + i));
    expect(resolveUserByChatId).toHaveBeenCalledTimes(20);
    expect(lastText()).toMatch(/Too many/);
  });

  it('saves a redelivered update once even while the first is still saving', async () => {
    await Promise.all([
      handleQuickAdd(msg('coffee 3.5', 300)),
      handleQuickAdd(msg('coffee 3.5', 300)),
    ]);
    expect(tables.transactions).toHaveLength(1);
  });

  it('cuts a huge unmatched tag in the reply', async () => {
    await handleQuickAdd(msg(`coffee 3 #${'x'.repeat(500)}`, 301));
    expect(lastText()).toContain(`#${'x'.repeat(32)}.)`);
    expect(lastText()).not.toContain('x'.repeat(33));
  });

  it('refuses chats without a private type', async () => {
    await handleQuickAdd({ ...msg('coffee 3', 302), chat: { id: CHAT } });
    expect(tables.transactions ?? []).toHaveLength(0);
    expect(lastText()).toMatch(/private chat/);
  });
});
