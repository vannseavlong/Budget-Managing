import { randomBytes } from 'crypto';
import { getUserTable } from '../../services/sheetDb/userContext';
import { getAdminUsersTable } from '../../services/sheetDb/adminStats';
import { logger } from '../../utils/logger';

/**
 * Which Telegram chat belongs to which account.
 *
 * The admin `users` row is the only source of truth: `chat_id` plus
 * `chat_linked_at`, written only by the bot's `/start c_<token>` handler
 * after it verified a signed, single-use link (services/telegram/
 * linkToken.ts). Users can edit their own spreadsheet, so the per-user
 * `telegram_connections` tab is display data only (username, connected
 * time) and is never trusted for access decisions.
 *
 * Links made before signed links existed have no `chat_linked_at`. They
 * could have been forged, so they are ignored: those users press Connect
 * again.
 */

type Row = Record<string, unknown>;

const isLinked = (row: Row) =>
  row.chat_id != null &&
  String(row.chat_id) !== '' &&
  row.chat_linked_at != null &&
  String(row.chat_linked_at) !== '';

/**
 * The account a chat is linked to, for bot commands that only have a
 * chat id. Compares as strings: Sheets may hand a numeric-looking cell
 * back as a number.
 */
export async function resolveUserByChatId(
  chatId: string
): Promise<{ email: string; actorSheetId: string } | null> {
  const usersTable = await getAdminUsersTable();
  const users = (await usersTable.findMany({})) as Row[];
  const user = users.find(
    (row) => isLinked(row) && String(row.chat_id) === chatId
  );
  if (!user) return null;
  return {
    email: String(user.email),
    actorSheetId: String(user.actor_sheet_id),
  };
}

/** The chat linked to this account, from the admin registry only. */
export async function getLinkedChat(
  email: string
): Promise<{ chatId: string; linkedAt: string } | null> {
  const usersTable = await getAdminUsersTable();
  const row = (await usersTable.findOne({ where: { email } })) as Row | null;
  if (!row || !isLinked(row)) return null;
  return { chatId: String(row.chat_id), linkedAt: String(row.chat_linked_at) };
}

/**
 * Starts a link: stores a fresh one-time nonce on the account (replacing
 * any earlier unused one) and returns it with the row id to sign.
 */
export async function issueLinkNonce(
  email: string
): Promise<{ rowId: string; nonce: string } | null> {
  const usersTable = await getAdminUsersTable();
  const row = (await usersTable.findOne({ where: { email } })) as Row | null;
  if (!row) return null;
  const nonce = randomBytes(6).toString('base64url'); // 8 chars
  await usersTable.update({ where: { email }, data: { link_nonce: nonce } });
  return { rowId: String(row._id), nonce };
}

export interface LinkResult {
  email: string;
  /** The account's previous chat, if it was a different one. */
  replacedChatId: string | null;
}

/**
 * Finishes a link after the token's signature and expiry were checked.
 * Returns null if the account is gone or the nonce was already used.
 * Throws if the registry write fails, so the bot reports failure instead
 * of a link that does not exist.
 */
export async function linkChatToAccount(
  rowId: string,
  nonce: string,
  chatId: string,
  telegramUsername?: string
): Promise<LinkResult | null> {
  const usersTable = await getAdminUsersTable();
  const all = (await usersTable.findMany({})) as Row[];
  const account = all.find((r) => String(r._id) === rowId);
  if (!account || !account.link_nonce || String(account.link_nonce) !== nonce) {
    return null;
  }
  const email = String(account.email);
  const now = new Date().toISOString();

  // One chat belongs to one account: detach it from anyone else first.
  for (const other of all) {
    if (other === account || String(other.chat_id ?? '') !== chatId) continue;
    await usersTable.update({
      where: { email: other.email as string },
      data: { chat_id: null, chat_linked_at: null },
    });
    await clearConnectionRows(
      String(other.email),
      String(other.actor_sheet_id)
    ).catch((error) =>
      logger.warn('Could not tidy the previous owner’s Telegram rows', error)
    );
  }

  const previous = isLinked(account) ? String(account.chat_id) : null;
  await usersTable.update({
    where: { email },
    data: { chat_id: chatId, chat_linked_at: now, link_nonce: null },
  });

  // Display data in the user's own sheet: exactly one row, this chat.
  try {
    await clearConnectionRows(email, String(account.actor_sheet_id));
    const table = await getUserTable(
      email,
      String(account.actor_sheet_id),
      'telegram_connections'
    );
    await table.create({
      chat_id: chatId,
      telegram_username: telegramUsername,
      status: 'connected',
      connected_at: now,
    });
  } catch (error) {
    logger.warn('Linked, but could not update telegram_connections', error);
  }

  return {
    email,
    replacedChatId: previous && previous !== chatId ? previous : null,
  };
}

async function clearConnectionRows(
  email: string,
  actorSheetId: string
): Promise<number> {
  const table = await getUserTable(email, actorSheetId, 'telegram_connections');
  const rows = (await table.findMany({})) as Row[];
  for (const row of rows) {
    await table.delete({ where: { _id: row._id as string } });
  }
  return rows.length;
}

/** Display details for the linked chat, if the sheet still has them. */
export async function findConnectionDetails(
  email: string,
  actorSheetId: string,
  chatId: string
): Promise<Row | null> {
  try {
    const table = await getUserTable(
      email,
      actorSheetId,
      'telegram_connections'
    );
    const rows = (await table.findMany({})) as Row[];
    return rows.find((r) => String(r.chat_id) === chatId) ?? null;
  } catch {
    return null;
  }
}

/**
 * Unlinks the account's chat. The registry write comes first and is not
 * best-effort: if it fails the caller reports the disconnect as failed.
 */
export async function disconnectAllTelegramConnections(
  email: string,
  actorSheetId: string
): Promise<number> {
  const usersTable = await getAdminUsersTable();
  await usersTable.update({
    where: { email },
    data: { chat_id: null, chat_linked_at: null, link_nonce: null },
  });
  return clearConnectionRows(email, actorSheetId);
}
