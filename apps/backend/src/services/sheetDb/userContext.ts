import { getAdapter } from './adapter';
import { logger } from '../../utils/logger';

type ContextualAdapter = ReturnType<
  Awaited<ReturnType<typeof getAdapter>>['withContext']
>;

// lsdb's withContext() unconditionally kicks off a schema-version check
// (one Sheets API read per registered user table) whenever it builds a
// fresh non-admin context. Calling withContext() again on every request —
// which every one of a page load's several endpoints does independently —
// re-runs that full check every time and burns through Google's per-user
// Sheets read quota in minutes. The schema can't change without a redeploy
// (which clears this cache), so checking once per process per sheet is
// enough — cache the context object instead of rebuilding it per call.
//
// Bounded (LRU by insertion/refresh order) so a long-lived process serving
// many users doesn't grow this map forever.
const MAX_CACHED_CONTEXTS = 500;
const contextCache = new Map<string, ContextualAdapter>();

/**
 * Tables every authenticated page needs soon after login. Warmed together
 * with a single `values.batchGet` (lsdb ≥0.1.48 `prefetch()`) instead of
 * one `values.get` per table as each endpoint is hit. `telegram_messages`
 * is left out on purpose — it's the one table that grows unbounded and is
 * only read by the Telegram screen.
 *
 * `savings_goals`/`savings_entries` (2026-12) are left out on purpose too:
 * for an existing user those tabs don't exist until auto-sync creates them,
 * and a missing tab is not harmless to prefetch. lsdb's getAllRowsBatch
 * (0.1.48) gets a 400 for the whole batchGet, falls back to one values.get
 * per tab — N reads instead of 1 — and then rejects the whole prefetch on
 * the missing tab's own 400. Only the Savings page reads them anyway.
 * Revisit once every active sheet has the tabs.
 */
export const WARM_USER_TABLES = [
  'categories',
  'transactions',
  'budgets',
  'budget_items',
  'budget_incomes',
  'goals',
  'settings',
  'telegram_connections',
  'spending_plans',
] as const;

async function getContext(
  email: string,
  actorSheetId: string
): Promise<ContextualAdapter> {
  let ctx = contextCache.get(actorSheetId);
  if (ctx) {
    // refresh recency
    contextCache.delete(actorSheetId);
    contextCache.set(actorSheetId, ctx);
    return ctx;
  }

  const adapter = await getAdapter();
  ctx = adapter.withContext({ userId: email, actor: 'user', actorSheetId });
  contextCache.set(actorSheetId, ctx);

  if (contextCache.size > MAX_CACHED_CONTEXTS) {
    const oldest = contextCache.keys().next().value;
    if (oldest !== undefined) contextCache.delete(oldest);
  }
  return ctx;
}

/**
 * lsdb's `userId` here is just an opaque label used for its own internal
 * bookkeeping (schema-version tracking) — the actual data scoping comes
 * from `actorSheetId`. Using the user's email keeps this consistent with
 * what's already on the JWT, with no need for a separate id concept.
 */
export async function getUserTable(
  email: string,
  actorSheetId: string,
  tableName: string
) {
  const ctx = await getContext(email, actorSheetId);
  return ctx.table(tableName);
}

// One in-flight warm-up per spreadsheet: the several parallel requests a
// page load fires all await the same promise instead of each issuing a
// batchGet. lsdb additionally skips tabs that are already cached and
// unexpired, so calling this on every request is a no-op once warm.
const inflightWarm = new Map<string, Promise<void>>();

/**
 * Loads all of a user's commonly-read tables into lsdb's read cache with a
 * single Sheets API request. Never throws — a failed warm-up just means
 * each endpoint falls back to reading its own table, as before.
 */
export function warmUserCache(
  email: string,
  actorSheetId: string
): Promise<void> {
  const existing = inflightWarm.get(actorSheetId);
  if (existing) return existing;

  const run = (async () => {
    try {
      const ctx = await getContext(email, actorSheetId);
      await ctx.prefetch([...WARM_USER_TABLES]);
    } catch (error) {
      logger.warn(
        `Cache warm-up failed for sheet ${actorSheetId}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    } finally {
      inflightWarm.delete(actorSheetId);
    }
  })();

  inflightWarm.set(actorSheetId, run);
  return run;
}

/** Test hook: forget memoized contexts/in-flight warm-ups. */
export function resetUserContextCache(): void {
  contextCache.clear();
  inflightWarm.clear();
}
