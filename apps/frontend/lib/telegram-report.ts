import httpClient from '@/lib/http-client';

export type TelegramReportResult = 'sent' | 'not_connected';

/**
 * Sends an HTML-formatted report to the user's connected Telegram chat.
 * Resolves to 'not_connected' (without sending) when Telegram isn't linked.
 */
export async function sendTelegramReport(
  message: string,
  data: Record<string, unknown>
): Promise<TelegramReportResult> {
  const statusResponse = await httpClient.get('/api/v1/telegram/status');
  if (!statusResponse.data.success || !statusResponse.data.data?.is_connected) {
    return 'not_connected';
  }

  const chatId = statusResponse.data.data.chat_id;
  if (!chatId) throw new Error('No Telegram chat ID found');

  await httpClient.post('/api/v1/telegram/send', {
    chat_id: chatId,
    payload: { type: 'budget_alert', message, data },
  });
  return 'sent';
}
