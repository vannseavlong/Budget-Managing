import { getBotToken } from '../../controllers/telegram/types';
import { logger } from '../../utils/logger';

export const TELEGRAM_TIMEOUT_MS = 10_000;

export interface InlineButton {
  text: string;
  callback_data: string;
}

export type InlineKeyboard = InlineButton[][];

/**
 * Calls a Telegram Bot API method. Never throws: failures are logged and
 * reported as `false`, because a failed reply must not undo a saved
 * transaction. Messages are sent as plain text (no parse_mode) so names
 * the user typed can never break or inject formatting.
 */
export async function callBotApi(
  method: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const token = getBotToken();
  if (!token) {
    logger.error('Telegram bot token not configured');
    return false;
  }
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/${method}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        // A stalled call must not hold up later sends (goal alerts run
        // one at a time per sheet). The abort lands in the catch below.
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      }
    );
    if (!response.ok) {
      logger.error(`Telegram ${method} failed:`, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    logger.error(`Telegram ${method} error:`, error);
    return false;
  }
}

export function sendText(
  chatId: number | string,
  text: string,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  return callBotApi('sendMessage', {
    chat_id: chatId,
    text,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

export function editText(
  chatId: number | string,
  messageId: number,
  text: string,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  return callBotApi('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    reply_markup: { inline_keyboard: keyboard ?? [] },
  });
}

export function answerCallback(
  callbackQueryId: string,
  text?: string
): Promise<boolean> {
  return callBotApi('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  });
}
