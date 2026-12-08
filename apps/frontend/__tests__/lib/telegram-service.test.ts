import httpClient from '../../lib/http-client';
import {
  disconnectTelegram,
  getConnectLink,
  getTelegramStatus,
  openInNewTab,
} from '../../lib/telegram-service';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const LINK =
  'https://t.me/budget_bot?start=c_V1StGXR8_Z5jdHi6B-myTn0nce-_80abcdefAAAAAAAAAAAAAAAAAAAAAA';

beforeEach(() => jest.resetAllMocks());

describe('getConnectLink', () => {
  it('returns the server-signed link', async () => {
    http.get.mockResolvedValue({
      data: {
        success: true,
        data: { url: LINK, expires_at: '2026-12-08T10:15:00.000Z' },
      },
    });
    const link = await getConnectLink();
    expect(http.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/telegram\/link$/)
    );
    expect(link.url).toBe(LINK);
    expect(link.expiresAt.toISOString()).toBe('2026-12-08T10:15:00.000Z');
  });

  it.each([
    'https://evil.example/?start=c_abc',
    'javascript:alert(1)',
    'https://t.me/budget_bot?start=connect_a_at_b_dot_c',
    'https://t.me/budget_bot',
    'http://t.me/budget_bot?start=c_abc',
  ])('refuses anything but a signed t.me link: %s', async (url) => {
    http.get.mockResolvedValue({
      data: { success: true, data: { url, expires_at: '' } },
    });
    await expect(getConnectLink()).rejects.toThrow();
  });

  it('passes server errors on', async () => {
    http.get.mockRejectedValue(new Error('503'));
    await expect(getConnectLink()).rejects.toThrow('503');
  });
});

describe('status and disconnect', () => {
  it('maps a linked chat', async () => {
    http.get.mockResolvedValue({
      data: {
        success: true,
        data: {
          is_connected: true,
          telegram_username: 'al',
          connected_at: '2026-12-08T09:00:00.000Z',
          bot_username: 'budget_bot',
        },
      },
    });
    expect(await getTelegramStatus()).toEqual({
      isConnected: true,
      username: 'al',
      connectedAt: new Date('2026-12-08T09:00:00.000Z'),
      botUrl: 'https://t.me/budget_bot',
    });
  });

  it('maps a missing link', async () => {
    http.get.mockResolvedValue({
      data: { success: true, data: { is_connected: false } },
    });
    expect(await getTelegramStatus()).toEqual({ isConnected: false });
  });

  it('ignores a bot username that is not a Telegram name', async () => {
    http.get.mockResolvedValue({
      data: {
        success: true,
        data: { is_connected: false, bot_username: 'evil.example/x' },
      },
    });
    expect((await getTelegramStatus()).botUrl).toBeUndefined();
  });

  it('throws on a failed status response', async () => {
    http.get.mockResolvedValue({ data: { success: false } });
    await expect(getTelegramStatus()).rejects.toThrow();
  });

  it('throws when disconnect fails', async () => {
    http.post.mockResolvedValue({ data: { success: false } });
    await expect(disconnectTelegram()).rejects.toThrow();
  });
});

describe('openInNewTab', () => {
  it('opens the tab before the request and points it at the link', async () => {
    const tab = { opener: {}, location: { href: '' }, close: jest.fn() };
    const open = jest.spyOn(window, 'open').mockReturnValue(tab as any);
    let openedBeforeRequest = false;
    await openInNewTab(async () => {
      openedBeforeRequest = open.mock.calls.length === 1;
      return LINK;
    });
    expect(openedBeforeRequest).toBe(true);
    expect(tab.location.href).toBe(LINK);
    expect(tab.opener).toBeNull();
  });

  it('closes the tab when the request fails', async () => {
    const tab = { opener: {}, location: { href: '' }, close: jest.fn() };
    jest.spyOn(window, 'open').mockReturnValue(tab as any);
    await expect(
      openInNewTab(async () => {
        throw new Error('nope');
      })
    ).rejects.toThrow('nope');
    expect(tab.close).toHaveBeenCalled();
  });
});
