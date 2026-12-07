import { ValidationError } from 'longcelot-sheet-db';
import { resolveUserByChatId } from '../../controllers/telegram/connectionStore';
import { getUserTable } from '../sheetDb/userContext';
import { createTransactionRecord } from '../transactions/createTransactionRecord';
import { logger } from '../../utils/logger';
import { isAddCommand, parseQuickAdd, QuickAddError } from './parseQuickAdd';
import {
  CategoryRow,
  resolveCategory,
  sortCategories,
} from './resolveCategory';
import { answerCallback, editText, InlineKeyboard, sendText } from './botApi';

export const UNDO_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 20; // quick-adds per chat per minute
const MAX_CATEGORY_BUTTONS = 24;

export interface InboundMessage {
  message_id: number;
  date?: number; // unix seconds
  chat: { id: number };
  text?: string;
}

export interface CallbackQuery {
  id: string;
  data?: string;
  message?: { message_id: number; chat: { id: number } };
}

const HELP_EXAMPLES =
  'Log a spend by sending, for example:\n' +
  '  coffee 3.5\n' +
  '  12 lunch #food\n' +
  '  /add 45,90 groceries #home\n\n' +
  'Amount first or last, #tag picks the category.';

const ERROR_TEXT: Record<QuickAddError, string> = {
  empty: HELP_EXAMPLES,
  'no-amount': `I couldn't find an amount.\n\n${HELP_EXAMPLES}`,
  'bad-amount': `That amount doesn't look right. Use a number above 0.\n\n${HELP_EXAMPLES}`,
  'no-name': `What was it for? Add a name next to the amount.\n\n${HELP_EXAMPLES}`,
};

/** Plain text (not another bot command) or an explicit /add. */
export function isQuickAddText(text: string): boolean {
  const trimmed = text.trim();
  return isAddCommand(trimmed) || (trimmed !== '' && !trimmed.startsWith('/'));
}

export function quickAddHelp(): string {
  return HELP_EXAMPLES;
}

// --- rate limiting (per process; enough to stop a runaway client) --------

const recent = new Map<string, number[]>();

export function allowQuickAdd(chatId: string, now = Date.now()): boolean {
  const windowStart = now - 60_000;
  const hits = (recent.get(chatId) ?? []).filter((t) => t > windowStart);
  if (hits.length >= RATE_LIMIT) {
    recent.set(chatId, hits);
    return false;
  }
  hits.push(now);
  recent.set(chatId, hits);
  return true;
}

export function resetQuickAddRateLimit(): void {
  recent.clear();
}

// --- helpers --------------------------------------------------------------

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function categoryLabel(c: { name?: unknown; emoji?: unknown }): string {
  return [c.emoji, c.name].filter(Boolean).join(' ');
}

export function savedText(t: {
  amount: number;
  name: string;
  categoryLabel: string;
  currency: string;
}): string {
  return `✅ Saved ${formatMoney(t.amount, t.currency)} · ${t.name} → ${t.categoryLabel}`;
}

function savedKeyboard(txId: string): InlineKeyboard {
  return [
    [
      { text: '↩️ Undo', callback_data: `u:${txId}` },
      { text: '🏷 Change category', callback_data: `c:${txId}` },
    ],
  ];
}

function categoryKeyboard(
  txId: string,
  categories: CategoryRow[]
): InlineKeyboard {
  const rows: InlineKeyboard = [];
  sortCategories(categories)
    .slice(0, MAX_CATEGORY_BUTTONS)
    .forEach((c, i) => {
      if (i % 3 === 0) rows.push([]);
      rows[rows.length - 1].push({
        text: categoryLabel(c),
        callback_data: `s:${txId}:${i}`,
      });
    });
  rows.push([{ text: '« Back', callback_data: `b:${txId}` }]);
  return rows;
}

async function userCurrency(email: string, sheetId: string): Promise<string> {
  try {
    const settings = await getUserTable(email, sheetId, 'settings');
    const [row] = await settings.findMany({});
    return (row?.currency as string) || 'USD';
  } catch {
    return 'USD';
  }
}

const NOT_LINKED =
  "ℹ️ Your Telegram isn't linked to a Budget Manager account yet.\n\n" +
  'Use the Connect button in your Budget Manager app settings first.';

// --- message: create ------------------------------------------------------

export async function handleQuickAdd(message: InboundMessage): Promise<void> {
  const chatId = message.chat.id;
  const parsed = parseQuickAdd(message.text ?? '');

  const user = await resolveUserByChatId(String(chatId));
  if (!user) {
    await sendText(chatId, NOT_LINKED);
    return;
  }
  if (!parsed.ok) {
    await sendText(chatId, ERROR_TEXT[parsed.error]);
    return;
  }
  if (!allowQuickAdd(String(chatId))) {
    await sendText(
      chatId,
      '⏳ Too many entries at once. Try again in a minute.'
    );
    return;
  }

  const { amount, name, tag } = parsed.value;
  const ctx = { email: user.email, spreadsheetId: user.actorSheetId };

  try {
    const [categories, transactions, currency] = await Promise.all([
      getUserTable(ctx.email, ctx.spreadsheetId, 'categories').then((t) =>
        t.findMany({})
      ),
      getUserTable(ctx.email, ctx.spreadsheetId, 'transactions').then((t) =>
        t.findMany({})
      ),
      userCurrency(ctx.email, ctx.spreadsheetId),
    ]);

    const resolved = resolveCategory(
      { name, tag },
      categories as unknown as CategoryRow[],
      transactions as Record<string, unknown>[]
    );
    if (!resolved) {
      await sendText(
        chatId,
        "You don't have any categories yet. Create one in the app, then try again."
      );
      return;
    }

    const when = message.date ? new Date(message.date * 1000) : new Date();
    const created = await createTransactionRecord(ctx, {
      name,
      amount,
      category_id: String(resolved.category._id),
      category_name: String(resolved.category.name),
      date: when.toISOString(),
      source: 'telegram',
      source_id: `${chatId}:${message.message_id}`,
    });

    let text = savedText({
      amount,
      name,
      categoryLabel: categoryLabel(resolved.category),
      currency,
    });
    if (resolved.tagNotFound) {
      text += `\n(No category matched #${tag}.)`;
    }
    await sendText(chatId, text, savedKeyboard(created._id));
  } catch (error) {
    logger.error('Telegram quick-add failed:', error);
    await sendText(
      chatId,
      "❌ Couldn't save that right now. Please try again."
    );
  }
}

// --- callback: undo / change category -------------------------------------

type CallbackAction =
  | { kind: 'undo' | 'categories' | 'back'; txId: string }
  | { kind: 'set'; txId: string; index: number };

export function parseCallbackData(data: string): CallbackAction | null {
  const m = /^([ucbs]):([A-Za-z0-9_-]{1,50})(?::(\d{1,2}))?$/.exec(data);
  if (!m) return null;
  const [, code, txId, index] = m;
  if (code === 's') {
    return index === undefined
      ? null
      : { kind: 'set', txId, index: Number(index) };
  }
  if (index !== undefined) return null;
  return {
    kind: code === 'u' ? 'undo' : code === 'c' ? 'categories' : 'back',
    txId,
  };
}

/**
 * Only rows this chat created through the bot can be changed from the
 * bot, whichever user's sheet they are in.
 */
export function ownedByChat(
  tx: Record<string, unknown>,
  chatId: string
): boolean {
  return (
    tx.source === 'telegram' &&
    String(tx.source_id ?? '').startsWith(`${chatId}:`)
  );
}

export function withinUndoWindow(
  tx: Record<string, unknown>,
  now = Date.now()
): boolean {
  const created = Date.parse(String(tx._created_at ?? ''));
  return !Number.isNaN(created) && now - created <= UNDO_WINDOW_MS;
}

export async function handleQuickAddCallback(
  query: CallbackQuery
): Promise<boolean> {
  const action = query.data ? parseCallbackData(query.data) : null;
  if (!action || !query.message) return false; // not ours

  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;

  try {
    const user = await resolveUserByChatId(String(chatId));
    if (!user) {
      await answerCallback(query.id, 'This chat is not linked anymore.');
      return true;
    }
    const ctx = { email: user.email, spreadsheetId: user.actorSheetId };
    const txTable = await getUserTable(
      ctx.email,
      ctx.spreadsheetId,
      'transactions'
    );
    const tx = (await txTable.findOne({
      where: { _id: action.txId },
    })) as Record<string, unknown> | null;

    if (!tx || !ownedByChat(tx, String(chatId))) {
      await answerCallback(query.id, 'That entry no longer exists.');
      await editText(chatId, messageId, 'This entry is no longer available.');
      return true;
    }

    const currency = await userCurrency(ctx.email, ctx.spreadsheetId);
    const current = () =>
      savedText({
        amount: Number(tx.amount),
        name: String(tx.name),
        categoryLabel: String(tx.category_name),
        currency,
      });

    switch (action.kind) {
      case 'undo': {
        if (!withinUndoWindow(tx)) {
          await answerCallback(
            query.id,
            'Undo is only available for 15 minutes. Delete it in the app.'
          );
          return true;
        }
        await txTable.delete({ where: { _id: action.txId } });
        await answerCallback(query.id, 'Removed');
        await editText(
          chatId,
          messageId,
          `↩️ Removed ${formatMoney(Number(tx.amount), currency)} · ${tx.name}`
        );
        return true;
      }
      case 'back':
        await answerCallback(query.id);
        await editText(
          chatId,
          messageId,
          current(),
          savedKeyboard(action.txId)
        );
        return true;
      case 'categories': {
        const categories = (await (
          await getUserTable(ctx.email, ctx.spreadsheetId, 'categories')
        ).findMany({})) as unknown as CategoryRow[];
        await answerCallback(query.id);
        await editText(
          chatId,
          messageId,
          `${current()}\n\nPick a category:`,
          categoryKeyboard(action.txId, categories)
        );
        return true;
      }
      case 'set': {
        const categories = sortCategories(
          (await (
            await getUserTable(ctx.email, ctx.spreadsheetId, 'categories')
          ).findMany({})) as unknown as CategoryRow[]
        ).slice(0, MAX_CATEGORY_BUTTONS);
        const category = categories[action.index];
        if (!category) {
          await answerCallback(query.id, 'Categories changed, try again.');
          return true;
        }
        await txTable.update({
          where: { _id: action.txId },
          data: {
            category_id: String(category._id),
            category_name: String(category.name),
          },
        });
        await answerCallback(query.id, 'Category updated');
        await editText(
          chatId,
          messageId,
          savedText({
            amount: Number(tx.amount),
            name: String(tx.name),
            categoryLabel: categoryLabel(category),
            currency,
          }),
          savedKeyboard(action.txId)
        );
        return true;
      }
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      logger.warn('Quick-add callback validation error:', error);
    } else {
      logger.error('Quick-add callback failed:', error);
    }
    await answerCallback(query.id, "Couldn't do that right now. Try again.");
    return true;
  }
}
