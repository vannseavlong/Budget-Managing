import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';
import {
  incomeStatus,
  toBudgetIncomeResponse,
  toBudgetItemResponse,
  toBudgetResponse,
} from './mappers';
import {
  COPY_BUDGET_MAX_ROWS,
  CopyBudgetRequest,
  CopyBudgetResponse,
  copyBudgetSchema,
} from './types';

type Row = Record<string, unknown>;

/**
 * Spreadsheets with a copy running in this process. The 409 / income checks
 * read before they write, so two concurrent copies (a double-click) would
 * both pass them; the second one is refused instead. In-process only, which
 * is enough for the single backend instance.
 */
const copiesInProgress = new Set<string>();

/** Non-negative number from a sheet cell (hand-typed values can be anything). */
const amountOf = (value: unknown): number => Math.max(0, Number(value) || 0);

/**
 * Moves a source expected_date to the same day of the target month, clamped
 * to the target month's last day (31 Jan -> 28/29 Feb). Returns null when
 * the source has no usable date.
 */
export function shiftExpectedDate(
  value: unknown,
  year: number,
  month: number
): string | null {
  if (value === undefined || value === null || value === '') return null;
  const str = value instanceof Date ? value.toISOString() : String(value);
  const match = /^\d{4}-\d{2}-(\d{2})/.exec(str);
  if (!match) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(parseInt(match[1], 10), lastDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * POST /api/v1/budgets/copy — `{ from, to, includeIncomes }`.
 *
 * Creates the target month's budget (or reuses an empty one) and copies the
 * source month's budget items with `spent` reset to 0. With includeIncomes
 * (default true), non-cancelled incomes are copied as `pending`, with
 * expected_date moved to the same day of the target month.
 *
 * - 404 when the source month has no budget items.
 * - 409 when the target month already has budget items.
 * - 400 for validation errors, from = to, or more than
 *   COPY_BUDGET_MAX_ROWS items/incomes.
 *
 * Writes are batched with lsdb createMany (one append per table). Incomes
 * are written before items so that a failure part-way can be retried: the
 * target still has no items (so no 409), and its incomes are not copied a
 * second time (incomes are skipped when the target already has
 * non-cancelled ones). Such a retry returns `incomes: []` with
 * `incomes_skipped: true`, since the incomes were written by the first try.
 *
 * A second copy for the same spreadsheet while one is running gets 409.
 */
export async function copyBudget(req: Request, res: Response): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { from, to, includeIncomes } = copyBudgetSchema.parse(req.body);

    if (copiesInProgress.has(user.spreadsheetId)) {
      res.status(409).json({
        success: false,
        message: 'A budget copy is already in progress',
      });
      return;
    }
    copiesInProgress.add(user.spreadsheetId);
    try {
      await runCopy(user, from, to, includeIncomes, res);
    } finally {
      copiesInProgress.delete(user.spreadsheetId);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.issues,
      });
      return;
    }

    logger.error('Error copying budget:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to copy budget',
    });
  }
}

type MonthRef = CopyBudgetRequest['from'];

async function runCopy(
  user: { email: string; spreadsheetId: string },
  from: MonthRef,
  to: MonthRef,
  includeIncomes: boolean,
  res: Response
): Promise<void> {
  const budgetsTable = await getUserTable(
    user.email,
    user.spreadsheetId,
    'budgets'
  );
  const itemsTable = await getUserTable(
    user.email,
    user.spreadsheetId,
    'budget_items'
  );

  // Source: the first budget of that month that has items.
  const sourceBudgets: Row[] = await budgetsTable.findMany({
    where: { year: from.year, month: from.month },
  });
  let sourceBudget: Row | undefined;
  let sourceItems: Row[] = [];
  for (const b of sourceBudgets) {
    const items: Row[] = await itemsTable.findMany({
      where: { budget_id: b._id as string },
    });
    if (items.length > 0) {
      sourceBudget = b;
      sourceItems = items;
      break;
    }
  }

  if (!sourceBudget) {
    res.status(404).json({
      success: false,
      message: `No budget items found for ${from.year}/${from.month}`,
    });
    return;
  }

  if (sourceItems.length > COPY_BUDGET_MAX_ROWS) {
    res.status(400).json({
      success: false,
      message: `Cannot copy more than ${COPY_BUDGET_MAX_ROWS} budget items`,
    });
    return;
  }

  // Target: refuse if any of its budgets already has items.
  const targetBudgets: Row[] = await budgetsTable.findMany({
    where: { year: to.year, month: to.month },
  });
  for (const b of targetBudgets) {
    const items: Row[] = await itemsTable.findMany({
      where: { budget_id: b._id as string },
    });
    if (items.length > 0) {
      res.status(409).json({
        success: false,
        message: `Budget for ${to.year}/${to.month} already has items`,
      });
      return;
    }
  }

  // Incomes to copy (read and checked before any write).
  let incomesToCopy: Row[] = [];
  let incomesSkipped = false;
  const incomesTable = includeIncomes
    ? await getUserTable(user.email, user.spreadsheetId, 'budget_incomes')
    : null;
  if (incomesTable) {
    const targetIncomes: Row[] = await incomesTable.findMany({
      where: { year: to.year, month: to.month },
    });
    // Cancelled incomes don't count: they are not money expected.
    if (targetIncomes.some((i) => incomeStatus(i) !== 'cancelled')) {
      incomesSkipped = true;
    } else {
      const sourceIncomes: Row[] = await incomesTable.findMany({
        where: { year: from.year, month: from.month },
      });
      incomesToCopy = sourceIncomes.filter(
        (i) => incomeStatus(i) !== 'cancelled'
      );
      if (incomesToCopy.length > COPY_BUDGET_MAX_ROWS) {
        res.status(400).json({
          success: false,
          message: `Cannot copy more than ${COPY_BUDGET_MAX_ROWS} incomes`,
        });
        return;
      }
    }
  }

  const targetBudget: Row =
    targetBudgets[0] ??
    (await budgetsTable.create({
      year: to.year,
      month: to.month,
      income: amountOf(sourceBudget.income),
    }));

  const createdIncomes: Row[] =
    incomesTable && incomesToCopy.length > 0
      ? await incomesTable.createMany(
          incomesToCopy.map((i) => {
            const expected = shiftExpectedDate(
              i.expected_date,
              to.year,
              to.month
            );
            return {
              year: to.year,
              month: to.month,
              amount: amountOf(i.amount),
              source: typeof i.source === 'string' ? i.source : '',
              status: 'pending',
              ...(expected ? { expected_date: expected } : {}),
            };
          })
        )
      : [];

  // The budget was just read or created, so skip lsdb's per-row
  // budget_id lookup (one sheet read per item otherwise).
  const createdItems: Row[] = await itemsTable.createMany(
    sourceItems.map((i) => ({
      budget_id: targetBudget._id as string,
      category_id: String(i.category_id),
      category_name: typeof i.category_name === 'string' ? i.category_name : '',
      amount: amountOf(i.amount),
      spent: 0,
    })),
    { skipFKValidation: true }
  );

  const data: CopyBudgetResponse = {
    budget: toBudgetResponse(targetBudget as any, user.email),
    items: createdItems.map((i) => toBudgetItemResponse(i as any, user.email)),
    incomes: createdIncomes.map((i) =>
      toBudgetIncomeResponse(i as any, user.email)
    ),
    incomes_skipped: incomesSkipped,
  };

  res.status(201).json({
    success: true,
    data,
    message: `Copied ${createdItems.length} items to ${to.year}/${to.month}`,
  });
}
