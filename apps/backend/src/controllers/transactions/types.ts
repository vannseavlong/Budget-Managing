import { z } from 'zod';

/**
 * Expenses created by a savings entry's "count as spending" are owned by
 * that entry (controllers/savings): editing or deleting them here would
 * leave the entry and the expense out of step, so PUT/DELETE refuse them.
 */
export const SAVINGS_LINKED_MESSAGE =
  'This expense is linked to a savings entry; change it from Savings.';

// Validation schemas — ported from backend-v1's controllers/transactions/types.ts.
export const createTransactionSchema = z.object({
  name: z.string().min(1, 'Transaction name is required'),
  amount: z.number().positive('Amount must be positive'),
  category_id: z.string().min(1, 'Category ID is required'),
  category_name: z.string().min(1, 'Category name is required'),
  date: z.string().datetime('Invalid date format'),
  time: z.string().optional(),
  notes: z.string().optional(),
  receipt_url: z.string().url('Invalid URL format').optional(),
});

export const updateTransactionSchema = z.object({
  name: z.string().min(1, 'Transaction name is required').optional(),
  amount: z.number().positive('Amount must be positive').optional(),
  category_id: z.string().min(1, 'Category ID is required').optional(),
  category_name: z.string().min(1, 'Category name is required').optional(),
  date: z.string().datetime('Invalid date format').optional(),
  time: z.string().optional(),
  notes: z.string().optional(),
  receipt_url: z.string().url('Invalid URL format').optional(),
});

// lsdb's `where` is exact-match only, so category_id is the only filter
// applied at the findMany() level; date_from/date_to are applied afterward
// in application code, same as backend-v1's getTransactions.ts.
export const listTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  per_page: z.coerce.number().int().positive().max(500).optional().default(50),
  category_id: z.string().optional(),
  date_from: z.string().optional(),
  date_to: z.string().optional(),
});

export const transactionStatsQuerySchema = z.object({
  period: z
    .enum(['day', 'week', 'month', 'year', 'all'])
    .optional()
    .default('month'),
  year: z.coerce.number().int().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

/** Most rows one `POST /transactions/import` call may carry. */
export const IMPORT_MAX_ROWS = 500;

/**
 * `YYYY-MM-DD` that is a real calendar day (rejects 2026-02-30), from 1970
 * to a year ahead.
 */
const isoDay = z.string().superRefine((value, ctx) => {
  // One issue per bad date: Zod would run every check otherwise.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'Date must be YYYY-MM-DD' });
    return;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  const at = parsed.getTime();
  if (Number.isNaN(at) || parsed.toISOString().slice(0, 10) !== value) {
    ctx.addIssue({ code: 'custom', message: 'Invalid calendar date' });
  } else if (at < 0 || at > Date.now() + 366 * 24 * 60 * 60 * 1000) {
    ctx.addIssue({
      code: 'custom',
      message: 'Date must be between 1970-01-01 and one year from now',
    });
  }
});

/**
 * One parsed bank-statement row. Same money/name rules as a manual
 * transaction (name required, amount > 0), plus the bounds bulk input needs.
 * Amounts are rounded to cents (as the dedupe key is). `category_name` is
 * not accepted: the server fills it from the user's own category.
 */
export const importTransactionRowSchema = z.object({
  date: isoDay,
  name: z
    .string()
    .trim()
    .min(1, 'Transaction name is required')
    .max(200, 'Name must be at most 200 characters'),
  amount: z
    .number()
    .positive('Amount must be positive')
    .max(1_000_000_000, 'Amount is too large')
    .transform((value) => Math.round(value * 100) / 100)
    .refine((value) => value >= 0.01, 'Amount must be at least 0.01'),
  category_id: z
    .string()
    .min(1, 'Category ID is required')
    .max(100, 'Category ID is too long'),
  notes: z
    .string()
    .max(1000, 'Notes must be at most 1000 characters')
    .optional(),
});

export const importTransactionsSchema = z.object({
  rows: z
    .array(importTransactionRowSchema)
    .min(1, 'At least one row is required')
    .max(IMPORT_MAX_ROWS, `At most ${IMPORT_MAX_ROWS} rows per import`),
});

export type CreateTransactionRequest = z.infer<typeof createTransactionSchema>;
export type ImportTransactionRow = z.infer<typeof importTransactionRowSchema>;
export type UpdateTransactionRequest = z.infer<typeof updateTransactionSchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type TransactionStatsQuery = z.infer<typeof transactionStatsQuerySchema>;

/** Matches backend-v1's original snake_case shape (see task's response-shape contract). */
export interface TransactionResponse {
  id: string;
  name: string;
  amount: number;
  category_id: string;
  category_name?: string;
  date: string;
  time?: string;
  notes?: string;
  receipt_url?: string;
  user_id: string;
  created_at: string | undefined;
  updated_at: string | undefined;
}
