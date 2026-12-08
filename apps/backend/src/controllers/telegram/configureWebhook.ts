import { Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../../utils/logger';
import { configureWebhookSchema, getBotToken } from './types';

interface TelegramApiResponse {
  ok: boolean;
  result?: boolean;
  description?: string;
}

/**
 * POST /api/v1/telegram/configure — calls Telegram's real `setWebhook` API
 * so this endpoint actually registers the webhook instead of just logging
 * that it would.
 */
export async function configureWebhook(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const validatedData = configureWebhookSchema.parse(req.body);
    // Admin-only route (see routes/telegram.ts). Only the server's own bot
    // token is used; a token in the request body is ignored.
    const botToken = getBotToken();

    if (!botToken) {
      res.status(503).json({
        success: false,
        message: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
      });
      return;
    }

    // Without a secret the webhook would be registered but every update
    // rejected (401) in production: the bot would go silent while this
    // call reported success.
    if (
      !process.env.TELEGRAM_WEBHOOK_SECRET &&
      process.env.NODE_ENV === 'production'
    ) {
      res.status(503).json({
        success: false,
        message: 'TELEGRAM_WEBHOOK_SECRET is not configured on the server.',
      });
      return;
    }

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/setWebhook`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: validatedData.webhook_url,
          allowed_updates: ['message', 'callback_query'],
          // Telegram echoes this back in X-Telegram-Bot-Api-Secret-Token
          // on every update; handleWebhook rejects calls without it.
          ...(process.env.TELEGRAM_WEBHOOK_SECRET
            ? { secret_token: process.env.TELEGRAM_WEBHOOK_SECRET }
            : {}),
        }),
      }
    );

    const telegramData = (await telegramResponse.json()) as TelegramApiResponse;

    if (!telegramResponse.ok || !telegramData.ok) {
      logger.error('Telegram setWebhook call failed:', telegramData);
      res.status(502).json({
        success: false,
        message:
          telegramData.description ||
          'Telegram rejected the webhook configuration',
      });
      return;
    }

    logger.info(`Configured Telegram webhook: ${validatedData.webhook_url}`);

    // Populates the "/" menu/autocomplete in Telegram's client — separate
    // from the webhook itself, and from `/help`'s plain-text listing.
    // Best-effort: never blocks the webhook registration above on failure.
    try {
      const commandsResponse = await fetch(
        `https://api.telegram.org/bot${botToken}/setMyCommands`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commands: [
              {
                command: 'start',
                description: 'Start the bot / connect your account',
              },
              { command: 'help', description: 'Show available commands' },
              {
                command: 'status',
                description: 'Check your connection status',
              },
              {
                command: 'summary',
                description: "This month's income/expense summary",
              },
            ],
          }),
        }
      );
      const commandsData =
        (await commandsResponse.json()) as TelegramApiResponse;
      if (!commandsResponse.ok || !commandsData.ok) {
        logger.error('Telegram setMyCommands call failed:', commandsData);
      }
    } catch (error) {
      logger.error('Error setting Telegram bot commands:', error);
    }

    res.status(200).json({
      success: true,
      data: {
        webhook_url: validatedData.webhook_url,
        bot_configured: true,
      },
      message:
        telegramData.description || 'Telegram webhook configured successfully',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.issues,
      });
      return;
    }

    logger.error('Error configuring Telegram webhook:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}
