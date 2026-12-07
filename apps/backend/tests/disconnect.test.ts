jest.mock('longcelot-sheet-db', () => ({}));
const userUpdate = jest.fn(async () => 1);
jest.mock('../src/services/sheetDb/adminStats', () => ({
  getAdminUsersTable: jest.fn(async () => ({ update: userUpdate })),
}));
const conn = {
  findMany: jest.fn(async () => [{ chat_id: '555' }]),
  delete: jest.fn(async () => 1),
};
jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async () => conn),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { disconnectAllTelegramConnections } from '../src/controllers/telegram/connectionStore';

describe('disconnect', () => {
  it('removes the connection rows and the chat id the bot resolves by', async () => {
    expect(await disconnectAllTelegramConnections('a@x.io', 's1')).toBe(1);
    expect(conn.delete).toHaveBeenCalledWith({ where: { chat_id: '555' } });
    expect(userUpdate).toHaveBeenCalledWith({
      where: { email: 'a@x.io' },
      data: { chat_id: null },
    });
  });
});
