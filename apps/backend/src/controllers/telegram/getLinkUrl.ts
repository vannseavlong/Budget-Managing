import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { issueLinkNonce } from './connectionStore';
import {
  createLinkToken,
  LINK_TTL_MS,
} from '../../services/telegram/linkToken';
import { logger } from '../../utils/logger';

/**
 * GET /api/v1/telegram/link — a fresh, signed, single-use, 15-minute
 * connect link for the signed-in user. Asking again invalidates the last one. The Connect button opens it; the bot's `/start`
 * handler verifies it (see services/telegram/linkToken.ts).
 */
export async function getLinkUrl(req: Request, res: Response): Promise<void> {
  try {
    const { email } = (req as AuthenticatedRequest).user!;
    const botUsername = process.env.TELEGRAM_BOT_USERNAME;
    if (!botUsername) {
      res.status(503).json({
        success: false,
        message: 'Telegram bot is not configured',
      });
      return;
    }

    const issued = await issueLinkNonce(email);
    if (!issued) {
      res.status(404).json({ success: false, message: 'Account not found' });
      return;
    }

    const now = Date.now();
    const token = createLinkToken(issued.rowId, issued.nonce, now);
    res.status(200).json({
      success: true,
      data: {
        url: `https://t.me/${encodeURIComponent(botUsername)}?start=${token}`,
        expires_at: new Date(now + LINK_TTL_MS).toISOString(),
      },
    });
  } catch (error) {
    logger.error('Error creating Telegram link:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to create Telegram link' });
  }
}
