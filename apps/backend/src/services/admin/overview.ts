import { getAdminUsersTable } from '../sheetDb/adminStats';

/**
 * Aggregate-only overview for the admin dashboard.
 *
 * Everything here is computed from the `admin.users` registry (account and
 * auth metadata) and reduced to counts before it leaves this module. No
 * response built from it may carry a per-user row, an email, a name, a sheet
 * id or a password hash, and nothing here ever opens a user's spreadsheet:
 * see docs/BACKEND_REBUILD_PLAN.md §4.7.
 */

export interface ActivityBuckets {
  /** Signed in within the last 24 hours. */
  today: number;
  /** 1 to 7 days ago. */
  thisWeek: number;
  /** 7 to 30 days ago. */
  thisMonth: number;
  /** 30 to 90 days ago. */
  lastQuarter: number;
  /** More than 90 days ago. */
  dormant: number;
  /** No recorded sign-in. */
  never: number;
}

export interface AdminOverview {
  generatedAt: string;
  totals: {
    /** Accounts with role `user` (admins are counted separately). */
    totalUsers: number;
    admins: number;
    /** Users who signed in within the last 30 days. */
    activeUsers30d: number;
    /** Users who signed in within the last 7 days. */
    activeUsers7d: number;
    /** Users whose account was created within the last 30 days. */
    newUsers30d: number;
    /** Users whose account was created in the 30 days before that. */
    newUsersPrev30d: number;
  };
  activity: ActivityBuckets;
  /** Oldest first, one entry per calendar month (UTC), `YYYY-MM`. */
  signupsByMonth: { month: string; count: number }[];
  authMethods: {
    google: number;
    password: number;
    both: number;
  };
  telegram: {
    linked: number;
    notLinked: number;
  };
  /** Only accounts that have a password; Google-only accounts are skipped. */
  emailVerification: {
    verified: number;
    unverified: number;
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const SIGNUP_MONTHS = 12;

function parseTime(value: unknown): number | null {
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof value !== 'string' || !value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function isFilled(value: unknown): boolean {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function isTrue(value: unknown): boolean {
  return value === true || value === 'true' || value === 'TRUE';
}

function monthKey(time: number): string {
  const d = new Date(time);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** The last `count` calendar months (UTC) ending with the month of `now`. */
function lastMonths(now: number, count: number): string[] {
  const d = new Date(now);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    keys.push(monthKey(m.getTime()));
  }
  return keys;
}

/**
 * Pure reduction of registry rows into counts. Exported for tests.
 */
export function summarizeUsers(
  rows: Record<string, unknown>[],
  now: number = Date.now()
): AdminOverview {
  // Same rule as getUserStats (/admin/stats), so both report one total.
  const users = rows.filter((row) => row.role === 'user');
  const admins = rows.filter((row) => row.role === 'admin').length;

  const activity: ActivityBuckets = {
    today: 0,
    thisWeek: 0,
    thisMonth: 0,
    lastQuarter: 0,
    dormant: 0,
    never: 0,
  };
  const authMethods = { google: 0, password: 0, both: 0 };
  const telegram = { linked: 0, notLinked: 0 };
  const emailVerification = { verified: 0, unverified: 0 };

  const months = lastMonths(now, SIGNUP_MONTHS);
  const signupCounts = new Map(months.map((m) => [m, 0]));

  let newUsers30d = 0;
  let newUsersPrev30d = 0;

  for (const row of users) {
    const lastLogin = parseTime(row.last_login_at);
    if (lastLogin === null) {
      activity.never += 1;
    } else {
      // A time slightly in the future is clock skew between servers: count
      // it as now rather than letting a negative age fall through.
      const age = Math.max(0, now - lastLogin);
      if (age < DAY_MS) activity.today += 1;
      else if (age < 7 * DAY_MS) activity.thisWeek += 1;
      else if (age < 30 * DAY_MS) activity.thisMonth += 1;
      else if (age < 90 * DAY_MS) activity.lastQuarter += 1;
      else activity.dormant += 1;
    }

    const created = parseTime(row._created_at ?? row.created_at);
    if (created !== null) {
      const age = now - created;
      if (age >= 0 && age < 30 * DAY_MS) newUsers30d += 1;
      else if (age >= 30 * DAY_MS && age < 60 * DAY_MS) newUsersPrev30d += 1;
      const key = monthKey(created);
      if (signupCounts.has(key)) {
        signupCounts.set(key, (signupCounts.get(key) ?? 0) + 1);
      }
    }

    const hasGoogle = isFilled(row.google_sub);
    const hasPassword = isFilled(row.password_hash);
    if (hasGoogle && hasPassword) authMethods.both += 1;
    else if (hasPassword) authMethods.password += 1;
    else if (hasGoogle) authMethods.google += 1;
    // Neither: a half-provisioned row. Left out rather than guessed.

    // Same rule as the webhook: a chat id without chat_linked_at predates
    // signed links and does not count as linked.
    if (isFilled(row.chat_id) && isFilled(row.chat_linked_at)) {
      telegram.linked += 1;
    } else {
      telegram.notLinked += 1;
    }

    if (hasPassword) {
      if (isTrue(row.email_verified)) emailVerification.verified += 1;
      else emailVerification.unverified += 1;
    }
  }

  return {
    generatedAt: new Date(now).toISOString(),
    totals: {
      totalUsers: users.length,
      admins,
      activeUsers30d: activity.today + activity.thisWeek + activity.thisMonth,
      activeUsers7d: activity.today + activity.thisWeek,
      newUsers30d,
      newUsersPrev30d,
    },
    activity,
    signupsByMonth: months.map((month) => ({
      month,
      count: signupCounts.get(month) ?? 0,
    })),
    authMethods,
    telegram,
    emailVerification,
  };
}

/**
 * `registryReadMs` times only the Sheets read (not adapter start-up), as a
 * health signal for the system card.
 */
export async function getAdminOverview(): Promise<
  AdminOverview & { registryReadMs: number }
> {
  const usersTable = await getAdminUsersTable();
  const started = Date.now();
  const rows = (await usersTable.findMany()) as Record<string, unknown>[];
  const registryReadMs = Date.now() - started;
  return { ...summarizeUsers(rows), registryReadMs };
}
