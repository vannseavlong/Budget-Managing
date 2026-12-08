import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { linkChatToAccount, resolveUserByChatId } from './connectionStore';
import { getUserTable } from '../../services/sheetDb/userContext';
import { getBotToken } from './types';
import {
  LINK_PREFIX,
  verifyLinkToken,
} from '../../services/telegram/linkToken';
import {
  handleQuickAdd,
  handleQuickAddCallback,
  isQuickAddText,
  quickAddHelp,
} from '../../services/telegram/quickAdd';
import { sendText } from '../../services/telegram/botApi';
import {
  isAuthenticWebhook,
  SECRET_HEADER,
} from '../../services/telegram/webhookSecret';
import { sumIncomes } from '../budgets/mappers';

// Telegram Bot API update shapes — only the fields this handler reads.
interface TelegramUser {
  id: number;
  username?: string;
  first_name?: string;
}

interface TelegramChat {
  id: number;
  type?: 'private' | 'group' | 'supergroup' | 'channel';
}

interface TelegramInboundMessage {
  message_id: number;
  date?: number;
  from: TelegramUser;
  chat: TelegramChat;
  text?: string;
}

interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramInboundMessage;
  data?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramInboundMessage;
  callback_query?: TelegramCallbackQuery;
}

/**
 * POST /api/v1/telegram/webhook — no JWT (Telegram's webhook carries none
 * of ours). It is authenticated by the secret token Telegram echoes back
 * in a header: without that check anyone could post a fake update for any
 * chat id.
 */
export async function handleWebhook(
  req: Request,
  res: Response
): Promise<void> {
  if (!isAuthenticWebhook(req.headers[SECRET_HEADER])) {
    logger.warn('Rejected Telegram webhook call without a valid secret');
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  try {
    const update = req.body as TelegramUpdate;

    logger.info('Received Telegram webhook update:', {
      updateId: update.update_id,
      messageType: update.message
        ? 'message'
        : update.callback_query
          ? 'callback'
          : 'other',
    });

    if (update.message) {
      await handleMessage(update.message);
    }

    if (update.callback_query) {
      const handled = await handleQuickAddCallback(update.callback_query);
      if (!handled) {
        logger.info('Ignored unknown callback query', {
          updateId: update.update_id,
        });
      }
    }

    res.status(200).json({ success: true });
  } catch (error) {
    // Authenticated but failed (Sheets quota, admin tokens not cached
    // yet, ...). Answer 200 anyway: a 5xx makes Telegram redeliver the same
    // update, repeating sheet reads and bot replies.
    logger.error('Error handling Telegram webhook:', error);
    res.status(200).json({ success: false });
  }
}

async function handleMessage(message: TelegramInboundMessage): Promise<void> {
  const chatId = message.chat.id;
  const text = message.text;
  const username = message.from.username;

  // Budget Manager works in one person's private chat only: in a group,
  // every member would see or act on the owner's budget. Commands get a
  // one-line answer; other group chatter is ignored.
  if (message.chat.type !== 'private') {
    if (text?.startsWith('/')) {
      await sendTelegramMessage(
        chatId,
        `🔒 For privacy, Budget Manager only works in a private chat with the bot.`
      );
    }
    return;
  }

  if (text && text.startsWith('/start')) {
    const startParam = text.split(' ')[1]; // parameter after /start

    // The start parameter can be a live connect token: never log it.
    logger.info('Processing /start command:', {
      hasParam: Boolean(startParam),
      paramKind: startParam?.slice(0, 2),
    });

    if (startParam && startParam.startsWith('connect_')) {
      // Old unsigned links (`connect_<email>`) could be forged to link any
      // account, so they no longer link anything.
      await sendTelegramMessage(
        chatId,
        `⚠️ This connect link is out of date.\n\n` +
          `Open Budget Manager → Settings and press *Connect to Telegram* ` +
          `again to get a new one.`
      );
    } else if (startParam && startParam.startsWith(LINK_PREFIX)) {
      let verified: ReturnType<typeof verifyLinkToken>;
      try {
        verified = verifyLinkToken(startParam);
      } catch (error) {
        // Only thrown when no signing secret is configured in production.
        logger.error('Telegram link signing key unavailable', error);
        verified = { ok: false, error: 'invalid' };
      }
      if (!verified.ok) {
        logger.warn('Rejected Telegram connect link', {
          reason: verified.error,
        });
        await sendTelegramMessage(
          chatId,
          verified.error === 'expired'
            ? `⌛ This connect link has expired (links last 15 minutes).\n\n` +
                `Press *Connect to Telegram* in your Budget Manager settings again.`
            : `❌ This connect link isn't valid.\n\n` +
                `Press *Connect to Telegram* in your Budget Manager settings to get a new one.`
        );
        return;
      }

      try {
        const linked = await linkChatToAccount(
          verified.rowId,
          verified.nonce,
          chatId.toString(),
          username
        );
        if (!linked) {
          await sendTelegramMessage(
            chatId,
            `❌ This connect link was already used or replaced by a newer one.\n\n` +
              `Press *Connect to Telegram* in your Budget Manager settings to get a new one.`
          );
          return;
        }
        const email = linked.email;
        if (linked.replacedChatId) {
          await sendTelegramMessage(
            linked.replacedChatId,
            `ℹ️ Your Budget Manager account was just linked to a different ` +
              `Telegram chat, so this chat is no longer connected.\n\n` +
              `If that wasn't you, open Budget Manager → Settings and ` +
              `disconnect Telegram.`
          ).catch((error) =>
            logger.warn('Could not notify the previously linked chat', error)
          );
        }

        await sendTelegramMessage(
          chatId,
          `🎉 *Connection Successful!*\n\n` +
            `Your Telegram account has been linked to:\n` +
            `📧 Email: \`${email}\`\n` +
            // Usernames often contain `_`, which Markdown reads as italics.
            `👤 Telegram: @${(username || 'Unknown').replace(/_/g, '\\_')}\n` +
            `🆔 Chat ID: \`${chatId}\`\n\n` +
            `✅ *What's enabled:*\n` +
            `• Budget alerts and notifications\n` +
            `• Spending summaries\n` +
            `• Goal progress updates\n` +
            `• Quick expense logging\n\n` +
            `🔗 Return to your Budget Manager app to see the connection status updated.`
        );

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

        setTimeout(() => {
          sendTelegramMessageWithButton(
            chatId,
            `📱 Ready to return to your Budget Manager app?\n\n` +
              `Your connection is now active! Click the button below to ` +
              `return to your app and see the updated status.`,
            {
              text: '🔗 Return to Budget Manager',
              url: `${frontendUrl}/settings?telegram_connected=true&username=${encodeURIComponent(username || 'Unknown')}`,
            }
          ).catch((error) =>
            logger.error('Error sending follow-up Telegram message:', error)
          );
        }, 2000);
      } catch (error) {
        logger.error('Error linking Telegram account:', error);
        await sendTelegramMessage(
          chatId,
          `❌ *Connection Failed*\n\n` +
            `Sorry, there was an error linking your account.\n\n` +
            `Please try again by:\n` +
            `1. Going to your Budget Manager Settings\n` +
            `2. Clicking "Connect to Telegram" again\n` +
            `3. Making sure you click "Start" when the bot opens\n\n` +
            `If the problem persists, contact support.`
        );
      }
    } else {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
      await sendTelegramMessageWithButton(
        chatId,
        `👋 Welcome to Budget Manager Bot!\n\n` +
          `To connect your account, please use the "Connect" button in ` +
          `your Budget Manager app settings.\n\n` +
          `Don't have the app yet? Tap the button below to get started.`,
        {
          text: '📱 Open Budget Manager',
          url: `${frontendUrl}/dashboard`,
        }
      );
    }
  } else if (text === '/help') {
    await sendTelegramMessage(
      chatId,
      `📱 Budget Manager Bot Commands:\n\n` +
        `/start - Start the bot\n` +
        `/help - Show this help message\n` +
        `/status - Check your connection status\n` +
        `/summary - This month's income/expense summary\n` +
        `/add - Log a spend (or just send it, see below)\n\n` +
        `To link your account, use the Connect button in your app settings.`
    );
    await handleQuickAddHelp(chatId);
  } else if (text === '/status') {
    const user = await resolveUserByChatId(chatId.toString());
    if (!user) {
      await sendTelegramMessage(
        chatId,
        `❌ Your Telegram account is not connected.\n\n` +
          `Please use the Connect button in your Budget Manager app ` +
          `settings to link your account.`
      );
      return;
    }
    await sendTelegramMessage(
      chatId,
      `✅ Your Telegram account is connected to Budget Manager!\n\n` +
        `📧 Linked to: \`${user.email}\`\n` +
        `You'll receive notifications for budget alerts and goal updates.`
    );
  } else if (text === '/summary') {
    await handleSummaryCommand(chatId);
  } else if (text && isQuickAddText(text)) {
    await handleQuickAdd(message);
  }
}

// Sent separately and as plain text: the examples contain characters that
// Markdown would treat as formatting.
async function handleQuickAddHelp(chatId: number): Promise<void> {
  await sendText(chatId, quickAddHelp());
}

async function handleSummaryCommand(chatId: number): Promise<void> {
  const user = await resolveUserByChatId(chatId.toString());
  if (!user) {
    await sendTelegramMessage(
      chatId,
      `ℹ️ Your Telegram isn't linked to a Budget Manager account yet.\n\n` +
        `Use the Connect button in your Budget Manager app settings, then ` +
        `try /summary again.`
    );
    return;
  }

  try {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    // This app has no income-vs-expense concept on a transaction — every
    // transaction row is a spend. Income lives separately in
    // budget_incomes (same split getIncomeSum.ts / the dashboard use).
    const transactionsTable = await getUserTable(
      user.email,
      user.actorSheetId,
      'transactions'
    );
    const transactions = await transactionsTable.findMany({});

    let totalSpent = 0;
    let transactionCount = 0;
    for (const transaction of transactions) {
      const transactionDate = new Date(transaction.date as string);
      if (
        transactionDate.getFullYear() !== currentYear ||
        transactionDate.getMonth() + 1 !== currentMonth
      ) {
        continue;
      }
      transactionCount += 1;
      totalSpent += parseFloat(String(transaction.amount)) || 0;
    }

    const incomesTable = await getUserTable(
      user.email,
      user.actorSheetId,
      'budget_incomes'
    );
    const incomes = await incomesTable.findMany({
      where: { year: currentYear, month: currentMonth },
    });
    // Received income only, same figure as GET /budgets/incomes/sum `total`.
    const totalIncome = sumIncomes(incomes as Record<string, unknown>[]).total;

    const netIncome = totalIncome - totalSpent;
    const monthName = now.toLocaleString('en-US', { month: 'long' });

    await sendTelegramMessage(
      chatId,
      `📊 *${monthName} ${currentYear} Summary*\n\n` +
        `💰 Income: $${totalIncome.toFixed(2)}\n` +
        `💸 Spent: $${totalSpent.toFixed(2)}\n` +
        `📈 Net: $${netIncome.toFixed(2)}\n` +
        `🧾 Transactions: ${transactionCount}`
    );
  } catch (error) {
    logger.error('Error building /summary response:', error);
    await sendTelegramMessage(
      chatId,
      `❌ Sorry, I couldn't fetch your summary right now. Please try again later.`
    );
  }
}

async function sendTelegramMessage(
  chatId: number | string,
  text: string
): Promise<void> {
  const botToken = getBotToken();

  if (!botToken) {
    logger.error('Telegram bot token not configured');
    return;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'Markdown',
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      logger.error('Failed to send Telegram message:', error);
    } else {
      logger.info('Telegram message sent');
    }
  } catch (error) {
    logger.error('Error sending Telegram message:', error);
  }
}

async function sendTelegramMessageWithButton(
  chatId: number | string,
  text: string,
  button: { text: string; url: string }
): Promise<void> {
  const botToken = getBotToken();

  if (!botToken) {
    logger.error('Telegram bot token not configured');
    return;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[button]],
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      logger.error('Failed to send Telegram message with button:', error);
    } else {
      logger.info('Telegram message with button sent');
    }
  } catch (error) {
    logger.error('Error sending Telegram message with button:', error);
  }
}
