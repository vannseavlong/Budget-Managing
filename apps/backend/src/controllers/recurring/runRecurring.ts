import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import {
  BatchWriteError,
  NewTransaction,
  createTransactionRecords,
} from '../../services/transactions/createTransactionRecord';
import { logger } from '../../utils/logger';
import { dayToTimestamp, utcToday } from '../../utils/money';
import { safeError } from '../../utils/safeError';
import {
  TransactionRecord,
  toTransactionResponse,
} from '../transactions/mapper';
import { dueOccurrences, isValidSchedule } from './schedule';
import { SheetUser, rulesTable, runsInProgress } from './store';
import {
  LsdbRecord,
  MAX_OCCURRENCES_PER_RULE,
  MAX_OCCURRENCES_PER_RUN,
  isActive,
  ruleAmount,
  scheduleOf,
} from './types';

/** Dedupe key of an occurrence; unique per rule and day. */
export const occurrenceSourceId = (ruleId: string, day: string) =>
  `${ruleId}:${day}`;

export type RuleSkipReason = 'missing_category' | 'invalid_rule';

interface RulePlan {
  rule: LsdbRecord;
  /** Every occurrence looked at this run, oldest first. */
  days: string[];
  /** Per day: index into the write list, or -1 when it already existed. */
  writeIndex: number[];
}

/**
 * The latest day of a plan whose occurrence (and every earlier one) is in
 * the sheet: already there, or among the first `written` rows of the write
 * list. Null when not even the first one is.
 */
function lastDoneDay(plan: RulePlan, written: number): string | null {
  let last: string | null = null;
  for (let i = 0; i < plan.days.length; i += 1) {
    const at = plan.writeIndex[i];
    if (at !== -1 && at >= written) break;
    last = plan.days[i];
  }
  return last;
}

/**
 * Moves each rule's `last_generated_date` up to its last done occurrence.
 * lsdb has no bulk update, so each is a tab read plus a row write (about 2
 * Sheets calls per rule that had something due).
 *
 * Best effort: on the first failed update (most likely a quota error) the
 * rest are left too; the next run recomputes the same occurrences and skips
 * them by `source_id`, so nothing duplicates.
 */
async function advanceRules(
  user: SheetUser,
  plans: RulePlan[],
  written: number
): Promise<void> {
  const table = await rulesTable(user);
  for (const plan of plans) {
    const day = lastDoneDay(plan, written);
    if (!day) continue;
    try {
      await table.update({
        where: { _id: plan.rule._id },
        data: { last_generated_date: day },
      });
    } catch (error) {
      logger.warn(
        `Could not advance recurring rule ${plan.rule._id}; left the rest`,
        safeError(error)
      );
      return;
    }
  }
}

/**
 * POST /api/v1/recurring/run — catch-up generation, called by the app once
 * per session (there is no cron). For each active rule, creates every
 * occurrence from the one after `last_generated_date` (or `start_date`) up to
 * today (UTC) and not past `end_date`, as an expense with
 * `source = recurring`, `source_id = <ruleId>:<YYYY-MM-DD>`, dated noon UTC.
 *
 * Idempotent: an occurrence whose `source_id` is already in the sheet
 * (deleted rows included, so a deleted occurrence isn't recreated) is
 * skipped, then `last_generated_date` advances. At most
 * MAX_OCCURRENCES_PER_RULE per rule and MAX_OCCURRENCES_PER_RUN in all are
 * looked at per call; `has_more` says the next call has more to do.
 *
 * Rules whose category was deleted, or whose stored cells don't parse, are
 * left as they are and reported in `rules_skipped`.
 */
export async function runRecurring(req: Request, res: Response): Promise<void> {
  const user = (req as AuthenticatedRequest).user!;
  const { email, spreadsheetId } = user;

  if (!runsInProgress.tryStart(spreadsheetId)) {
    res.status(409).json({
      success: false,
      message: 'Recurring transactions are already being generated',
    });
    return;
  }

  try {
    const [rulesTab, categoriesTab, transactionsTab] = await Promise.all([
      rulesTable(user),
      getUserTable(email, spreadsheetId, 'categories'),
      getUserTable(email, spreadsheetId, 'transactions'),
    ]);
    const [rules, categories, existing] = (await Promise.all([
      rulesTab.findMany({}),
      categoriesTab.findMany({}),
      transactionsTab.findMany({
        where: { source: 'recurring' },
        includeDeleted: true,
      }),
    ])) as [LsdbRecord[], LsdbRecord[], LsdbRecord[]];

    const categoryNames = new Map<string, string>();
    for (const c of categories) categoryNames.set(c._id, String(c.name ?? ''));
    const existingIds = new Set(
      existing.map((t) => String(t.source_id ?? '')).filter(Boolean)
    );

    // Oldest rule first, so a capped run always makes the same progress.
    const active = rules
      .filter(isActive)
      .sort(
        (a, b) =>
          String(a._created_at ?? '').localeCompare(
            String(b._created_at ?? '')
          ) || a._id.localeCompare(b._id)
      );

    const today = utcToday();
    const plans: RulePlan[] = [];
    const toWrite: NewTransaction[] = [];
    const skipped: { id: string; reason: RuleSkipReason }[] = [];
    let budget = MAX_OCCURRENCES_PER_RUN;
    let hasMore = false;
    let skippedExisting = 0;
    let processed = 0;

    for (const rule of active) {
      const schedule = scheduleOf(rule);
      const amount = ruleAmount(rule);
      const name = String(rule.name ?? '').trim();
      if (!isValidSchedule(schedule) || amount === null || !name) {
        skipped.push({ id: rule._id, reason: 'invalid_rule' });
        continue;
      }
      const categoryId = String(rule.category_id ?? '');
      const categoryName = categoryNames.get(categoryId);
      if (categoryName === undefined) {
        skipped.push({ id: rule._id, reason: 'missing_category' });
        continue;
      }
      processed += 1;
      if (budget === 0) {
        // Only says whether the next call has work; nothing is looked at.
        if (dueOccurrences(schedule, today, 1).days.length > 0) hasMore = true;
        continue;
      }

      const due = dueOccurrences(
        schedule,
        today,
        Math.min(MAX_OCCURRENCES_PER_RULE, budget)
      );
      if (due.more) hasMore = true;
      if (due.days.length === 0) continue;
      budget -= due.days.length;

      const plan: RulePlan = { rule, days: due.days, writeIndex: [] };
      for (const day of due.days) {
        const sourceId = occurrenceSourceId(rule._id, day);
        if (existingIds.has(sourceId)) {
          plan.writeIndex.push(-1);
          skippedExisting += 1;
          continue;
        }
        plan.writeIndex.push(toWrite.length);
        toWrite.push({
          name: name.slice(0, 100),
          amount,
          category_id: categoryId,
          // The category's current name, not the copy on the rule.
          category_name: categoryName,
          date: dayToTimestamp(day),
          notes: rule.notes ? String(rule.notes).slice(0, 500) : undefined,
          source: 'recurring',
          source_id: sourceId,
        });
      }
      plans.push(plan);
    }

    let created: Awaited<ReturnType<typeof createTransactionRecords>>;
    try {
      created = await createTransactionRecords(user, toWrite);
    } catch (error) {
      if (!(error instanceof BatchWriteError)) throw error;
      logger.error('Recurring run failed part-way:', safeError(error.reason));
      await advanceRules(user, plans, error.written.length);
      res.status(500).json({
        success: false,
        // A lower bound: a chunk whose append landed and then errored isn't
        // counted. Retry is safe (existing occurrences are skipped).
        message: `Recurring run failed part-way; at least ${error.written.length} transaction(s) saved. Retry: those are skipped.`,
        data: {
          created: error.written.length,
          not_written: toWrite.length - error.written.length,
        },
      });
      return;
    }

    await advanceRules(user, plans, created.length);

    res.status(200).json({
      success: true,
      data: {
        created: created.length,
        skipped_existing: skippedExisting,
        rules_processed: processed,
        rules_skipped: skipped,
        has_more: hasMore,
        transactions: created.map((row) =>
          toTransactionResponse(row as TransactionRecord, email)
        ),
      },
      message: `Created ${created.length} recurring transaction(s)`,
    });
  } catch (error) {
    logger.error('Error running recurring transactions:', safeError(error));
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: 'Failed to run recurring transactions',
      });
    }
  } finally {
    runsInProgress.finish(spreadsheetId);
  }
}
