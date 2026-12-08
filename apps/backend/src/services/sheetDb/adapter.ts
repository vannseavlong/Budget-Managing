import { createSheetAdapter, type SheetAdapter } from 'longcelot-sheet-db';
import { logger } from '../../utils/logger';
import usersSchema from './schemas/admin/users';
import categoriesSchema from './schemas/user/categories';
import transactionsSchema from './schemas/user/transactions';
import budgetsSchema from './schemas/user/budgets';
import budgetItemsSchema from './schemas/user/budgetItems';
import budgetIncomesSchema from './schemas/user/budgetIncomes';
import goalsSchema from './schemas/user/goals';
import telegramConnectionsSchema from './schemas/user/telegramConnections';
import telegramMessagesSchema from './schemas/user/telegramMessages';
import settingsSchema from './schemas/user/settings';
import spendingPlansSchema from './schemas/user/spendingPlans';
import savingsGoalsSchema from './schemas/user/savingsGoals';
import savingsEntriesSchema from './schemas/user/savingsEntries';
import debtsSchema from './schemas/user/debts';
import debtPaymentsSchema from './schemas/user/debtPayments';
import recurringTransactionsSchema from './schemas/user/recurringTransactions';

export interface AdminOAuthTokens {
  access_token: string;
  refresh_token: string;
  scope?: string;
  token_type?: string;
  expiry_date?: number;
}

/**
 * The admin actor needs its own long-lived Google OAuth tokens to construct
 * the adapter (used for the central admin sheet and for createUserSheet's
 * admin-side bookkeeping). These are static config, not something the app
 * captures at runtime: run any lsdb CLI command once locally (e.g. `npx
 * lsdb doctor` from apps/backend/) to complete the interactive Google OAuth
 * login — it writes apps/backend/.lsdb-tokens.json — then copy that file's
 * contents into GOOGLE_ADMIN_TOKENS as a single-line JSON string.
 *
 * Caveat: while the Google Cloud OAuth consent screen is in "Testing"
 * publishing status, Google expires refresh tokens after 7 days
 * (`refresh_token_expires_in: 604799` in the token JSON is the tell) and
 * every Sheets call then fails with `invalid_grant`. Publish the app to
 * "In production" for a refresh token that lasts until revoked.
 * See services/sheetDb/adminTokenCheck.ts for the boot-time probe.
 */
function loadAdminTokens(): AdminOAuthTokens | null {
  const raw = process.env.GOOGLE_ADMIN_TOKENS;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AdminOAuthTokens;
  } catch {
    throw new Error(
      'GOOGLE_ADMIN_TOKENS is set but is not valid JSON — it should be the ' +
        'exact contents of apps/backend/.lsdb-tokens.json as a single line.'
    );
  }
}

/**
 * lsdb's read cache defaults to a 2s TTL, which only de-duplicates
 * concurrent reads — a user clicking between pages re-reads every tab each
 * time, and Google's default quota is 60 reads/min per OAuth identity (and
 * every request here runs under the one shared admin grant). Every write
 * goes through this process and invalidates the tab it touched, so a long
 * TTL only risks staleness for edits made directly in the Sheet UI or by
 * another server instance — bounded by this value. Override with
 * SHEETS_CACHE_TTL_MS (set 0 to fall back to lsdb's own default).
 */
const DEFAULT_CACHE_TTL_MS = 60_000;

export function getCacheTtlMs(): number {
  const raw = process.env.SHEETS_CACHE_TTL_MS;
  if (raw === undefined || raw === '') return DEFAULT_CACHE_TTL_MS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 2_000;
}

let adapterPromise: Promise<SheetAdapter> | null = null;

export async function getAdapter(): Promise<SheetAdapter> {
  if (adapterPromise) return adapterPromise;

  adapterPromise = (async () => {
    const tokens = loadAdminTokens();
    if (!tokens) {
      throw new Error(
        'Sheet-DB admin adapter is not bootstrapped yet: set ' +
          'GOOGLE_ADMIN_TOKENS (see services/sheetDb/adapter.ts for how to ' +
          'obtain it) before admin-dependent features work.'
      );
    }

    const adminSheetId = process.env.ADMIN_SHEET_ID;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;

    if (!adminSheetId || !clientId || !clientSecret || !redirectUri) {
      throw new Error(
        'Missing lsdb configuration: ADMIN_SHEET_ID, GOOGLE_CLIENT_ID, ' +
          'GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must all be set.'
      );
    }

    const adapter = createSheetAdapter({
      adminSheetId,
      credentials: { clientId, clientSecret, redirectUri },
      tokens,
      // 'auto-sync': missing tabs/columns on a user's sheet get created
      // automatically instead of just logging a warning.
      onSchemaMismatch: 'auto-sync',
      cache: { enabled: true, ttlMs: getCacheTtlMs() },
    });

    adapter.registerSchema(usersSchema);
    adapter.registerSchema(categoriesSchema);
    adapter.registerSchema(transactionsSchema);
    adapter.registerSchema(budgetsSchema);
    adapter.registerSchema(budgetItemsSchema);
    adapter.registerSchema(budgetIncomesSchema);
    adapter.registerSchema(goalsSchema);
    adapter.registerSchema(telegramConnectionsSchema);
    adapter.registerSchema(telegramMessagesSchema);
    adapter.registerSchema(settingsSchema);
    adapter.registerSchema(spendingPlansSchema);
    adapter.registerSchema(savingsGoalsSchema);
    adapter.registerSchema(savingsEntriesSchema);
    adapter.registerSchema(debtsSchema);
    adapter.registerSchema(debtPaymentsSchema);
    adapter.registerSchema(recurringTransactionsSchema);

    return adapter;
  })();

  adapterPromise.catch(() => {
    // Let a failed bootstrap be retried on the next call instead of
    // permanently caching the rejection.
    adapterPromise = null;
  });

  return adapterPromise;
}
