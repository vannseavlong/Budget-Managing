jest.mock('longcelot-sheet-db', () => ({}));
const findActiveTelegramConnection = jest.fn();
jest.mock('../src/controllers/telegram/connectionStore', () => ({
  findActiveTelegramConnection: (...a: unknown[]) =>
    findActiveTelegramConnection(...a),
}));
const create = jest.fn(async () => ({ _id: 'm1' }));
const update = jest.fn(async () => 1);
jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async () => ({ create, update })),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { sendMessage } from '../src/controllers/telegram/sendMessage';

const fetchMock = jest.fn();
global.fetch = fetchMock as any;

const res = () => {
  const r: any = {};
  r.status = jest.fn(() => r);
  r.json = jest.fn(() => r);
  return r;
};
const send = (chat_id: string) => {
  const r = res();
  return sendMessage(
    {
      user: { email: 'a@x.io', spreadsheetId: 's1' },
      body: { chat_id, payload: { type: 'custom', message: 'hi' } },
    } as any,
    r
  ).then(() => r);
};

beforeEach(() => {
  process.env.TELEGRAM_BOT_TOKEN = 't';
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ ok: true, result: { message_id: 1 } }),
  });
  findActiveTelegramConnection.mockResolvedValue({ chat_id: '555' });
});

describe('POST /telegram/send ownership', () => {
  it("refuses another person's chat", async () => {
    const r = await send('999');
    expect(r.status).toHaveBeenCalledWith(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses when the caller has no linked chat', async () => {
    findActiveTelegramConnection.mockResolvedValue(null);
    const r = await send('555');
    expect(r.status).toHaveBeenCalledWith(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends to the caller’s own chat (numeric cell values too)', async () => {
    findActiveTelegramConnection.mockResolvedValue({ chat_id: 555 });
    const r = await send('555');
    expect(r.status).not.toHaveBeenCalledWith(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
