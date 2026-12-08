import { getUserTable } from '../sheetDb/userContext';
import { getLinkedChat } from '../../controllers/telegram/connectionStore';
import { sendText } from '../telegram/botApi';
import { logger } from '../../utils/logger';
import type { GoalPeriod } from '../../controllers/goals/types';
import { startOfNextPeriod, startOfPeriod, sumSince } from './period';

/**
 * Telegram alerts when spending reaches 80% / 100% of a goal's limit.
 *
 * Runs after every transaction create (web and bot, through
 * services/transactions/createTransactionRecord.ts), in the background:
 * it never delays or fails the create. Conditions, all required:
 * - the goal has `notify_telegram`,
 * - the user's `settings.telegram_notifications` is on,
 * - the account has a chat linked in the admin registry (`getLinkedChat`;
 *   chat ids in the user's own sheet are never trusted),
 * - the new transaction falls in the goal's current period (not before
 *   it, and not future-dated past its end).
 *
 * Dedupe: a goal records the highest level sent (`last_alert_level`) and
 * when (`last_notified_at`). A level is sent again only once
 * `last_notified_at` is before the current period's start, so each period
 * gets at most one 80% and one 100% alert. Spend that jumps straight past
 * 100% sends only the 100% alert.
 *
 * Logs never include emails, chat ids, amounts or goal names.
 */

export type AlertLevel = 80 | 100;

type Row = Record<string, unknown>;

const PERIODS: readonly GoalPeriod[] = ['daily', 'weekly', 'monthly', 'yearly'];
const MAX_NAME_CHARS = 64;

const isTrue = (v: unknown) =>
  v === true || (typeof v === 'string' && v.toUpperCase() === 'TRUE');

/** Highest level reached, or 0 below 80%. */
export function alertLevel(spent: number, limit: number): AlertLevel | 0 {
  if (!(limit > 0) || !Number.isFinite(spent)) return 0;
  if (spent >= limit) return 100;
  // spent / limit >= 0.8 without float error (0.8 * 3 !== 2.4).
  if (spent * 5 >= limit * 4) return 80;
  return 0;
}

/** True when `level` (or higher) was already sent in the current period. */
export function alreadySent(
  goal: { last_alert_level?: unknown; last_notified_at?: unknown },
  level: AlertLevel,
  periodStart: Date
): boolean {
  const last = Number(goal.last_alert_level);
  if (!Number.isFinite(last) || last <= 0) return false;
  const at = Date.parse(String(goal.last_notified_at ?? ''));
  if (Number.isNaN(at) || at < periodStart.getTime()) return false;
  return last >= level;
}

/**
 * `currency` comes from the user's own sheet: only an ISO-4217-shaped
 * code is used, so arbitrary cell text never reaches the message.
 */
function formatMoney(amount: number, currency: string): string {
  if (!/^[A-Za-z]{3}$/.test(currency)) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

/** Plain text (sent without parse_mode), so a goal name cannot format. */
export function alertText(a: {
  name: string;
  period: GoalPeriod;
  spent: number;
  limit: number;
  level: AlertLevel;
  currency: string;
}): string {
  const chars = [...a.name];
  const name =
    chars.length > MAX_NAME_CHARS
      ? `${chars.slice(0, MAX_NAME_CHARS).join('')}…`
      : a.name;
  const spent = formatMoney(a.spent, a.currency);
  const limit = formatMoney(a.limit, a.currency);
  if (a.level === 100) {
    return `🚨 "${name}" ${a.period} limit reached: ${spent} of ${limit}`;
  }
  const pct = Math.floor((a.spent / a.limit) * 100);
  return `⚠️ "${name}" ${a.period} limit: ${spent} of ${limit} (${pct}%)`;
}

export interface AlertUser {
  email: string;
  spreadsheetId: string;
}

/**
 * Checks every goal and sends the alerts that are due. Returns how many
 * were sent. May throw (sheet reads); `scheduleGoalAlerts` catches.
 */
export async function checkGoalAlerts(
  user: AlertUser,
  transactionDate: string,
  now: Date = new Date()
): Promise<number> {
  const table = (name: string) =>
    getUserTable(user.email, user.spreadsheetId, name);

  const goalsTable = await table('goals');
  const txAt = Date.parse(transactionDate);
  const candidates = ((await goalsTable.findMany({})) as Row[])
    .map((goal) => {
      const period = goal.period as GoalPeriod;
      const limit = Number(goal.limit_amount);
      if (!isTrue(goal.notify_telegram) || !PERIODS.includes(period)) {
        return null;
      }
      if (!(limit > 0)) return null;
      const periodStart = startOfPeriod(period, now);
      const periodEnd = startOfNextPeriod(period, now);
      // A back- or future-dated entry outside the current period changes
      // nothing.
      if (
        !Number.isNaN(txAt) &&
        (txAt < periodStart.getTime() || txAt >= periodEnd.getTime())
      ) {
        return null;
      }
      return { goal, period, limit, periodStart, periodEnd };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);
  if (candidates.length === 0) return 0;

  const [settings] = (await (await table('settings')).findMany({})) as Row[];
  if (!settings || !isTrue(settings.telegram_notifications)) return 0;

  const chat = await getLinkedChat(user.email);
  if (!chat) return 0;

  const transactions = (await (
    await table('transactions')
  ).findMany({})) as Row[];
  const currency = (settings.currency as string) || 'USD';

  let sent = 0;
  for (const { goal, period, limit, periodStart, periodEnd } of candidates) {
    const spent = sumSince(transactions, periodStart, periodEnd);
    const level = alertLevel(spent, limit);
    if (level === 0 || alreadySent(goal, level, periodStart)) continue;

    const ok = await sendText(
      chat.chatId,
      alertText({
        name: String(goal.name ?? ''),
        period,
        spent,
        limit,
        level,
        currency,
      })
    );
    // Not recorded on failure, so the next transaction tries again.
    if (!ok) continue;
    sent++;
    await goalsTable.update({
      where: { _id: goal._id as string },
      data: {
        last_alert_level: level,
        last_notified_at: now.toISOString(),
      },
    });
  }
  return sent;
}

// One check at a time per spreadsheet, in creation order: two quick
// creates would otherwise both read "not sent yet" and alert twice.
const chains = new Map<string, Promise<void>>();

function logFailure(error: unknown): void {
  // Error name only: Sheets/Telegram messages can carry ids or values.
  const kind = error instanceof Error ? error.name : typeof error;
  logger.warn(`Goal alert check failed (${kind})`);
}

/**
 * Fire-and-forget entry point for the create path. Starts after the
 * current turn (so the HTTP response / bot reply goes out first), never
 * throws and never rejects. The returned promise is for tests.
 */
export function scheduleGoalAlerts(
  user: AlertUser,
  transactionDate: string
): Promise<void> {
  try {
    const key = user.spreadsheetId;
    const previous = chains.get(key) ?? Promise.resolve();
    const next = previous
      .then(() => new Promise<void>((resolve) => setImmediate(resolve)))
      .then(() => checkGoalAlerts(user, transactionDate))
      .then(
        () => undefined,
        (error: unknown) => logFailure(error)
      );
    chains.set(key, next);
    void next.then(() => {
      if (chains.get(key) === next) chains.delete(key);
    });
    return next;
  } catch (error) {
    logFailure(error);
    return Promise.resolve();
  }
}

/** Test hook: resolves once every scheduled check has finished. */
export async function whenGoalAlertsIdle(): Promise<void> {
  while (chains.size > 0) {
    await Promise.all([...chains.values()]);
  }
}
