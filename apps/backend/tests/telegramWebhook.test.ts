jest.mock('longcelot-sheet-db', () => ({}));
const linkChatToAccount = jest.fn();
const resolveUserByChatId = jest.fn(async (..._a: unknown[]) => null);
jest.mock('../src/controllers/telegram/connectionStore', () => ({
  linkChatToAccount: (...a: unknown[]) => linkChatToAccount(...a),
  resolveUserByChatId: (...a: unknown[]) => resolveUserByChatId(...a),
}));
jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { handleWebhook } from '../src/controllers/telegram/handleWebhook';
import { createLinkToken } from '../src/services/telegram/linkToken';

const fetchMock = jest.fn();
global.fetch = fetchMock as any;

const res = () => {
  const r: any = {};
  r.status = jest.fn(() => r);
  r.json = jest.fn(() => r);
  return r;
};
const post = async (message: object, headers: object = {}) => {
  const r = res();
  await handleWebhook({ headers, body: { update_id: 1, message } } as any, r);
  return r;
};
const msg = (text: string, type = 'private', chatId = 555) => ({
  message_id: 9,
  chat: { id: chatId, type },
  from: { id: chatId, username: 'al' },
  text,
});
const sentTexts = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

const ROW = 'V1StGXR8_Z5jdHi6B-myT';
const NONCE = 'abcdEFGH';

beforeEach(() => {
  jest.useFakeTimers();
  process.env.TELEGRAM_BOT_TOKEN = 't';
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  linkChatToAccount.mockReset();
});
afterEach(() => jest.useRealTimers());

describe('Telegram webhook', () => {
  it('rejects updates without the secret header when one is set', async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = 's3cret';
    const r = await post(msg('/help'));
    expect(r.status).toHaveBeenCalledWith(401);
    const wrong = await post(msg('/help'), {
      'x-telegram-bot-api-secret-token': 'nope',
    });
    expect(wrong.status).toHaveBeenCalledWith(401);
    expect(fetchMock).not.toHaveBeenCalled();

    const ok = await post(msg('/help'), {
      'x-telegram-bot-api-secret-token': 's3cret',
    });
    expect(ok.status).toHaveBeenCalledWith(200);
  });

  it('refuses every command in group chats and ignores chatter', async () => {
    await post(msg(`/start ${createLinkToken(ROW, NONCE)}`, 'group'));
    await post(msg('/summary', 'supergroup'));
    await post(msg('lunch 5', 'group'));
    expect(linkChatToAccount).not.toHaveBeenCalled();
    expect(resolveUserByChatId).not.toHaveBeenCalled();
    expect(sentTexts()).toHaveLength(2);
    expect(sentTexts()[0].text).toMatch(/private chat/);
  });

  it('links with a valid token, passing its nonce', async () => {
    linkChatToAccount.mockResolvedValue({
      email: 'a@x.io',
      replacedChatId: null,
    });
    await post(msg(`/start ${createLinkToken(ROW, NONCE)}`));
    expect(linkChatToAccount).toHaveBeenCalledWith(ROW, NONCE, '555', 'al');
    expect(sentTexts()[0].text).toMatch(/Connection Successful/);
  });

  it('tells the previously linked chat it was replaced', async () => {
    linkChatToAccount.mockResolvedValue({
      email: 'a@x.io',
      replacedChatId: '444',
    });
    await post(msg(`/start ${createLinkToken(ROW, NONCE)}`));
    const sent = sentTexts();
    expect(sent.find((m) => String(m.chat_id) === '444').text).toMatch(
      /different Telegram chat/
    );
  });

  it('refuses a used link', async () => {
    linkChatToAccount.mockResolvedValue(null);
    await post(msg(`/start ${createLinkToken(ROW, NONCE)}`));
    expect(sentTexts()[0].text).toMatch(/already used/);
  });

  it('refuses expired, forged and legacy links without linking', async () => {
    const old = createLinkToken(ROW, NONCE, Date.now() - 60 * 60 * 1000);
    await post(msg(`/start ${old}`));
    const good = createLinkToken(ROW, NONCE);
    const forged = good.slice(0, -1) + (good.endsWith('A') ? 'B' : 'A');
    await post(msg(`/start ${forged}`));
    await post(msg('/start connect_a@x.io'));
    expect(linkChatToAccount).not.toHaveBeenCalled();
    const texts = sentTexts().map((m) => m.text);
    expect(texts[0]).toMatch(/expired/);
    expect(texts[2]).toMatch(/out of date/);
  });

  it('answers a failed link write with an error, not a success', async () => {
    linkChatToAccount.mockRejectedValue(new Error('quota'));
    const r = await post(msg(`/start ${createLinkToken(ROW, NONCE)}`));
    expect(r.status).toHaveBeenCalledWith(200);
    expect(sentTexts()[0].text).toMatch(/Connection Failed/);
  });
});

describe('webhook secret rule', () => {
  const { isAuthenticWebhook } = jest.requireActual(
    '../src/services/telegram/webhookSecret'
  );
  it('rejects everything in production when no secret is set', () => {
    expect(isAuthenticWebhook(undefined, undefined, true)).toBe(false);
    expect(isAuthenticWebhook('x', '', true)).toBe(false);
    expect(isAuthenticWebhook(undefined, undefined, false)).toBe(true);
    expect(isAuthenticWebhook(['s'], 's', true)).toBe(false);
    expect(isAuthenticWebhook('s', 's', true)).toBe(true);
  });

  it('answers 200 when an authenticated update fails, so Telegram does not redeliver', async () => {
    resolveUserByChatId.mockRejectedValueOnce(new Error('quota'));
    const r = await post(msg('/summary'));
    expect(r.status).toHaveBeenCalledWith(200);
  });
});
