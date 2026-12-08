/**
 * Telegram bot linking.
 *
 * The connect link is made and signed by the backend (`GET /telegram/link`):
 * it names the signed-in account, works once and expires after 15 minutes.
 * The browser never builds a link itself. Links built here used to carry
 * the user's email, which anyone could forge to link someone else's
 * account.
 */
import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';

export type TelegramStatus = {
  isConnected: boolean;
  username?: string;
  connectedAt?: Date;
  /** `https://t.me/<bot>`, when the server has a bot configured. */
  botUrl?: string;
};

const BOT_USERNAME = /^[A-Za-z0-9_]{1,64}$/;

export type TelegramConnectLink = { url: string; expiresAt: Date };

type ApiResponse<T> = { success: boolean; data?: T; message?: string };

// Only ever open a Telegram bot link: never a URL the response could
// otherwise point anywhere.
const TELEGRAM_LINK =
  /^https:\/\/t\.me\/[A-Za-z0-9_]{1,64}\?start=c_[A-Za-z0-9_-]{1,62}$/;

export async function getConnectLink(): Promise<TelegramConnectLink> {
  const { data } = await httpClient.get<
    ApiResponse<{ url: string; expires_at: string }>
  >(API_ENDPOINTS.TELEGRAM.LINK);
  const url = data.data?.url;
  if (!data.success || !url || !TELEGRAM_LINK.test(url)) {
    throw new Error(data.message || 'Could not create a Telegram link');
  }
  return { url, expiresAt: new Date(data.data!.expires_at) };
}

export async function getTelegramStatus(): Promise<TelegramStatus> {
  const { data } = await httpClient.get<
    ApiResponse<{
      is_connected: boolean;
      telegram_username?: string;
      connected_at?: string;
      bot_username?: string;
    }>
  >(API_ENDPOINTS.TELEGRAM.STATUS);
  const d = data.data;
  if (!data.success || !d) {
    throw new Error(data.message || 'Could not load Telegram status');
  }
  const botUrl =
    d.bot_username && BOT_USERNAME.test(d.bot_username)
      ? `https://t.me/${d.bot_username}`
      : undefined;
  if (!d.is_connected) return { isConnected: false, botUrl };
  return {
    isConnected: true,
    username: d.telegram_username || undefined,
    connectedAt: d.connected_at ? new Date(d.connected_at) : undefined,
    botUrl,
  };
}

export async function disconnectTelegram(): Promise<void> {
  const { data } = await httpClient.post<ApiResponse<unknown>>(
    API_ENDPOINTS.TELEGRAM.DISCONNECT
  );
  if (!data.success) {
    throw new Error(data.message || 'Could not disconnect Telegram');
  }
}

/**
 * Opens `getUrl()` in a new tab. The tab is opened before the request so
 * browsers that only allow pop-ups straight from a click (Safari, iOS)
 * do not block it; it is closed again if the request fails.
 */
export async function openInNewTab(getUrl: () => Promise<string>) {
  const tab = window.open('', '_blank');
  try {
    const url = await getUrl();
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
