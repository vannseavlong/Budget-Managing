import { getUserTable } from '../../services/sheetDb/userContext';
import { getAdminUsersTable } from '../../services/sheetDb/adminStats';
import { logger } from '../../utils/logger';

/**
 * Replaces backend-v1's `TelegramConnectionStore` (a module-level `Map`,
 * explicitly documented there as temporary and not surviving process
 * restarts or multi-instance deployment) with real persistence in each
 * user's own `telegram_connections` sheet.
 *
 * The only write path is the bot's `/start c_<token>` handler, where the
 * token is a signed, expiring link issued to the signed-in user by
 * GET /telegram/link (services/telegram/linkToken.ts). The old
 * `/start connect_<email>` link and `POST /telegram/connect` trusted
 * whatever email or chat id they were given and were removed.
 */

export type TelegramConnectionStatus = 'connected' | 'pending' | 'disconnected';

export interface UpsertConnectionInput {
  chatId: string;
  telegramUsername?: string;
  status?: TelegramConnectionStatus;
}

export interface UpsertConnectionResult {
  actorSheetId: string;
  connection: Record<string, unknown>;
}

/**
 * Resolves a user's email to their actor sheet id via the admin `users`
 * registry. Skipped for callers that pass `actorSheetIdHint`.
 */
export async function resolveActorSheetId(
  email: string
): Promise<string | null> {
  const usersTable = await getAdminUsersTable();
  const user = await usersTable.findOne({ where: { email } });
  return user ? (user.actor_sheet_id as string) : null;
}

/**
 * Reverse lookup for bot commands that only ever have a chat_id (no JWT,
 * no email) — e.g. `/summary`. Relies on `chat_id` being stamped onto the
 * admin `users` row by `upsertTelegramConnectionByEmail` below, so this
 * only resolves once a user has completed the `/start c_<token>`
 * flow at least once.
 */
export async function resolveUserByChatId(
  chatId: string
): Promise<{ email: string; actorSheetId: string } | null> {
  const usersTable = await getAdminUsersTable();
  // lsdb's `where` does a strict `!==` match — Google Sheets can hand a
  // numeric-looking cell back as a number rather than a string depending
  // on that cell's format, independent of how it was written. Comparing
  // as strings here sidesteps that instead of depending on the cell's
  // exact stored type.
  const users = await usersTable.findMany({});
  const user = users.find(
    (row: any) => row.chat_id != null && String(row.chat_id) === chatId
  );
  if (!user) return null;
  return {
    email: user.email as string,
    actorSheetId: user.actor_sheet_id as string,
  };
}

/**
 * Single shared persistence path for linking a Telegram chat to a user's
 * account. Upserts by `chat_id` — reconnecting the same Telegram chat
 * updates the existing row instead of creating a duplicate. Returns `null`
 * if `email` isn't a registered account (the webhook path can hit this if
 * a stale/garbled deep link is used).
 */
export async function upsertTelegramConnectionByEmail(
  email: string,
  input: UpsertConnectionInput,
  actorSheetIdHint?: string
): Promise<UpsertConnectionResult | null> {
  const actorSheetId = actorSheetIdHint ?? (await resolveActorSheetId(email));
  if (!actorSheetId) {
    logger.warn(
      `No registered user found for email while linking Telegram connection: ${email}`
    );
    return null;
  }

  const table = await getUserTable(email, actorSheetId, 'telegram_connections');
  const now = new Date().toISOString();

  const connection = await table.upsert({
    where: { chat_id: input.chatId },
    data: {
      chat_id: input.chatId,
      telegram_username: input.telegramUsername,
      status: input.status ?? 'connected',
      connected_at: now,
    },
  });

  // Also stamp chat_id onto the admin registry so resolveUserByChatId()
  // can look this account up from a bare chat_id later (bot commands like
  // /summary have no JWT/email to go on, only the chat_id Telegram gives
  // us). One chat belongs to one account: clear it from any other account
  // first, otherwise resolveUserByChatId() could keep answering with the
  // old one. Best-effort: never blocks the connection itself.
  try {
    const usersTable = await getAdminUsersTable();
    const all = await usersTable.findMany({});
    for (const other of all as Record<string, unknown>[]) {
      if (
        other.email !== email &&
        other.chat_id != null &&
        String(other.chat_id) === input.chatId
      ) {
        await usersTable.update({
          where: { email: other.email as string },
          data: { chat_id: null },
        });
        logger.info('Moved Telegram chat to another account');
      }
    }
    await usersTable.update({
      where: { email },
      data: { chat_id: input.chatId },
    });
  } catch (error) {
    logger.error('Failed to stamp chat_id onto admin.users:', error);
  }

  return { actorSheetId, connection };
}

/** Finds the current connected row (if any) for the authenticated user. */
export async function findActiveTelegramConnection(
  email: string,
  actorSheetId: string
): Promise<Record<string, unknown> | null> {
  const table = await getUserTable(email, actorSheetId, 'telegram_connections');
  return table.findOne({ where: { status: 'connected' } });
}

/**
 * Removes every currently-connected row for this user — mirrors
 * `TelegramConnectionStore.removeConnection`'s full removal. Neither
 * telegram table has `softDelete`, so this is a real delete.
 */
export async function disconnectAllTelegramConnections(
  email: string,
  actorSheetId: string
): Promise<number> {
  const table = await getUserTable(email, actorSheetId, 'telegram_connections');
  const rows = await table.findMany({ where: { status: 'connected' } });

  let removed = 0;
  for (const row of rows) {
    await table.delete({ where: { chat_id: row.chat_id as string } });
    removed += 1;
  }

  // The bot finds accounts through admin.users.chat_id (see
  // resolveUserByChatId), so it must be cleared too, or a disconnected chat
  // could keep reading and writing this account. Not best-effort: if this
  // fails the caller must report the disconnect as failed.
  const usersTable = await getAdminUsersTable();
  await usersTable.update({ where: { email }, data: { chat_id: null } });

  return removed;
}
