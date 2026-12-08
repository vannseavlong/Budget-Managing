jest.mock('longcelot-sheet-db', () => ({}));

type Row = Record<string, unknown>;
let users: Row[] = [];
const userUpdate = jest.fn(
  async ({ where, data }: { where: Row; data: Row }) => {
    for (const u of users) if (u.email === where.email) Object.assign(u, data);
    return 1;
  }
);
jest.mock('../src/services/sheetDb/adminStats', () => ({
  getAdminUsersTable: jest.fn(async () => ({
    update: userUpdate,
    findMany: async () => users,
    findOne: async ({ where }: { where: Row }) =>
      users.find((u) => u.email === where.email) ?? null,
  })),
}));

const sheets: Record<string, Row[]> = {};
jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async (_email: string, sheet: string) => {
    sheets[sheet] ??= [];
    const rows = sheets[sheet];
    return {
      findMany: async () => [...rows],
      delete: async ({ where }: { where: Row }) => {
        const i = rows.findIndex((r) => r._id === where._id);
        if (i >= 0) rows.splice(i, 1);
        return 1;
      },
      create: async (data: Row) => {
        const row = { _id: `r${rows.length + 1}`, ...data };
        rows.push(row);
        return row;
      },
    };
  }),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import {
  disconnectAllTelegramConnections,
  getLinkedChat,
  issueLinkNonce,
  linkChatToAccount,
  resolveUserByChatId,
} from '../src/controllers/telegram/connectionStore';

beforeEach(() => {
  userUpdate.mockClear();
  for (const k of Object.keys(sheets)) delete sheets[k];
  users = [
    { _id: 'rowA', email: 'a@x.io', actor_sheet_id: 'sA' },
    { _id: 'rowB', email: 'b@x.io', actor_sheet_id: 'sB' },
  ];
});

describe('Telegram link registry', () => {
  it('links once per nonce: a reused or wrong nonce links nothing', async () => {
    const issued = await issueLinkNonce('a@x.io');
    expect(issued).toEqual({ rowId: 'rowA', nonce: expect.any(String) });
    expect(issued!.nonce).toMatch(/^[A-Za-z0-9_-]{8}$/);

    expect(await linkChatToAccount('rowA', 'wrongNon', '555')).toBeNull();
    expect(await linkChatToAccount('rowA', issued!.nonce, '555', 'al')).toEqual(
      { email: 'a@x.io', replacedChatId: null }
    );
    expect(await linkChatToAccount('rowA', issued!.nonce, '666')).toBeNull();
    expect(await resolveUserByChatId('555')).toEqual({
      email: 'a@x.io',
      actorSheetId: 'sA',
    });
    expect(sheets.sA).toEqual([
      expect.objectContaining({ chat_id: '555', telegram_username: 'al' }),
    ]);
  });

  it('a newer link replaces the unused older one', async () => {
    const first = await issueLinkNonce('a@x.io');
    const second = await issueLinkNonce('a@x.io');
    expect(await linkChatToAccount('rowA', first!.nonce, '555')).toBeNull();
    expect(
      await linkChatToAccount('rowA', second!.nonce, '555')
    ).not.toBeNull();
  });

  it('moves a chat between accounts and reports the replaced chat', async () => {
    const a = await issueLinkNonce('a@x.io');
    await linkChatToAccount('rowA', a!.nonce, '555');

    // b links the same chat: a loses it.
    const b = await issueLinkNonce('b@x.io');
    await linkChatToAccount('rowB', b!.nonce, '555');
    expect(await resolveUserByChatId('555')).toEqual({
      email: 'b@x.io',
      actorSheetId: 'sB',
    });
    expect(await getLinkedChat('a@x.io')).toBeNull();
    expect(sheets.sA).toEqual([]);

    // b links a new chat: the old one is reported so it can be told.
    const again = await issueLinkNonce('b@x.io');
    expect(await linkChatToAccount('rowB', again!.nonce, '777')).toEqual({
      email: 'b@x.io',
      replacedChatId: '555',
    });
    expect(await resolveUserByChatId('555')).toBeNull();
    expect(sheets.sB).toEqual([expect.objectContaining({ chat_id: '777' })]);
  });

  it('ignores links made before signed links (no chat_linked_at)', async () => {
    users[0].chat_id = '555';
    expect(await resolveUserByChatId('555')).toBeNull();
    expect(await getLinkedChat('a@x.io')).toBeNull();
  });

  it('fails the link if the registry write fails', async () => {
    const a = await issueLinkNonce('a@x.io');
    userUpdate.mockRejectedValueOnce(new Error('quota'));
    await expect(linkChatToAccount('rowA', a!.nonce, '555')).rejects.toThrow(
      'quota'
    );
  });

  it('disconnect clears the registry and the display rows', async () => {
    const a = await issueLinkNonce('a@x.io');
    await linkChatToAccount('rowA', a!.nonce, '555');
    expect(await disconnectAllTelegramConnections('a@x.io', 'sA')).toBe(1);
    expect(userUpdate).toHaveBeenLastCalledWith({
      where: { email: 'a@x.io' },
      data: { chat_id: null, chat_linked_at: null, link_nonce: null },
    });
    expect(await resolveUserByChatId('555')).toBeNull();
    expect(sheets.sA).toEqual([]);
  });
});
