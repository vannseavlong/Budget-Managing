import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { logger } from '../../utils/logger';
import { findConnectionDetails, getLinkedChat } from './connectionStore';

/**
 * GET /api/v1/telegram/status — response shape is a frontend contract,
 * read by both `TelegramConnectionCard.tsx` and `SendToTelegramButton.tsx`:
 * `{ success: true, data: { is_connected, chat_id?, telegram_username?,
 * connected_at?, bot_username? } }`. `bot_username` lets the app open the
 * bot's chat without asking for (and so cancelling) a connect link.
 */
export async function getConnectionStatus(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'User not authenticated',
      });
      return;
    }

    // Connected means linked in the admin registry (the only source of
    // truth); the user's own sheet only adds display details.
    const linked = await getLinkedChat(user.email);
    if (linked) {
      const details = await findConnectionDetails(
        user.email,
        user.spreadsheetId,
        linked.chatId
      );
      res.status(200).json({
        success: true,
        data: {
          is_connected: true,
          chat_id: linked.chatId,
          telegram_username: details?.telegram_username as string | undefined,
          connected_at: linked.linkedAt,
          bot_username: process.env.TELEGRAM_BOT_USERNAME || undefined,
        },
        message: 'Connection status retrieved successfully',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        is_connected: false,
        bot_username: process.env.TELEGRAM_BOT_USERNAME || undefined,
      },
      message: 'No Telegram connection found',
    });
  } catch (error) {
    logger.error('Error getting connection status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}
