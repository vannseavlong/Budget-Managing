import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import {
  upsertTelegramConnectionByEmail,
  resolveUserByChatId,
} from './connectionStore';
import { getUserTable } from '../../services/sheetDb/userContext';
import { getBotToken } from './types';
import { getAdminUsersTable } from '../../services/sheetDb/adminStats';
import {
  LINK_PREFIX,
  verifyLinkToken,
} from '../../services/telegram/linkToken';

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
 * POST /api/v1/telegram/webhook — public, no JWT (Telegram's webhook
 * carries no auth token of ours).
 */
export async function handleWebhook(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const update = req.body as TelegramUpdate;

    logger.info('Received Telegram webhook update:', {
      updateId: update.update_id,
      messageType: update.message
        ? 'message'
        : update.callback_query
          ? 'callback'
          : 'other',
      chatId:
        update.message?.chat?.id || update.callback_query?.message?.chat?.id,
    });

    if (update.message) {
      await handleMessage(update.message);
    }

    if (update.callback_query) {
      logger.info('Received callback query:', update.callback_query);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Error handling Telegram webhook:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}

async function handleMessage(message: TelegramInboundMessage): Promise<void> {
  const chatId = message.chat.id;
  const text = message.text;
  const username = message.from.username;

  // Accounts link to one person's private chat only: in a group, every
  // member would act on the owner's budget.
  if (
    text &&
    text.startsWith('/start') &&
    message.chat.type &&
    message.chat.type !== 'private'
  ) {
    await sendTelegramMessage(
      chatId,
      `🔒 For privacy, Budget Manager only works in a private chat with the bot.`
    );
    return;
  }

  if (text && text.startsWith('/start')) {
    const startParam = text.split(' ')[1]; // parameter after /start

    // The start parameter can be a live connect token: never log it.
    logger.info('Processing /start command:', {
      hasParam: Boolean(startParam),
      paramKind: startParam?.slice(0, 2),
      chatId,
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
      const verified = verifyLinkToken(startParam);
      if (!verified.ok) {
        logger.warn('Rejected Telegram connect link', {
          reason: verified.error,
          chatId,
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
        const usersTable = await getAdminUsersTable();
        const account = await usersTable.findOne({
          where: { _id: verified.rowId },
        });
        if (!account) {
          await sendTelegramMessage(
            chatId,
            `❌ *Connection Failed*\n\nThat Budget Manager account no longer exists.`
          );
          return;
        }
        const email = String(account.email);
        await upsertTelegramConnectionByEmail(
          email,
          {
            chatId: chatId.toString(),
            telegramUsername: username,
            status: 'connected',
          },
          String(account.actor_sheet_id)
        );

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
              url: `${frontendUrl}/settings?telegram_connected=true&chat_id=${chatId}&username=${encodeURIComponent(username || 'Unknown')}`,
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
        `/summary - This month's income/expense summary\n\n` +
        `To link your account, use the Connect button in your app settings.`
    );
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
  }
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
    const totalIncome = incomes.reduce(
      (sum: number, r: any) => sum + (parseFloat(String(r.amount ?? 0)) || 0),
      0
    );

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
      logger.info(`Telegram message sent to ${chatId}`);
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
      logger.info(`Telegram message with button sent to ${chatId}`);
    }
  } catch (error) {
    logger.error('Error sending Telegram message with button:', error);
  }
}
