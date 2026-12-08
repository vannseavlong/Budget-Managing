import { z } from 'zod';

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export const createBudgetSchema = z.object({
  year: z.number().int().min(2000).max(3000),
  month: z.number().int().min(1).max(12),
  income: z.number().nonnegative('Income must be non-negative'),
});

export const updateBudgetSchema = z.object({
  year: z.number().int().min(2000).max(3000).optional(),
  month: z.number().int().min(1).max(12).optional(),
  income: z.number().nonnegative('Income must be non-negative').optional(),
});

export type CreateBudgetRequest = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetRequest = z.infer<typeof updateBudgetSchema>;

export interface BudgetResponse {
  id: string;
  year: number;
  month: number;
  income: number;
  user_id: string;
  created_at: string | undefined;
  updated_at: string | undefined;
}

// ---------------------------------------------------------------------------
// Budget items
// ---------------------------------------------------------------------------

export const createBudgetItemSchema = z.object({
  budget_id: z.string().min(1, 'Budget ID is required'),
  category_id: z.string().min(1, 'Category ID is required'),
  category_name: z.string().min(1, 'Category name is required'),
  amount: z.number().nonnegative('Amount must be non-negative'),
});

export const updateBudgetItemSchema = z.object({
  category_id: z.string().min(1, 'Category ID is required').optional(),
  category_name: z.string().min(1, 'Category name is required').optional(),
  amount: z.number().nonnegative('Amount must be non-negative').optional(),
  spent: z.number().nonnegative('Spent amount must be non-negative').optional(),
});

export type CreateBudgetItemRequest = z.infer<typeof createBudgetItemSchema>;
export type UpdateBudgetItemRequest = z.infer<typeof updateBudgetItemSchema>;

export interface BudgetItemResponse {
  id: string;
  budget_id: string;
  category_id: string;
  category_name: string;
  amount: number;
  spent: number;
  user_id: string;
  created_at: string | undefined;
  updated_at: string | undefined;
}

// ---------------------------------------------------------------------------
// Budget incomes
// ---------------------------------------------------------------------------

export const INCOME_STATUSES = ['pending', 'received', 'cancelled'] as const;
export type IncomeStatus = (typeof INCOME_STATUSES)[number];

// YYYY-MM-DD (date only); null clears it. Round-tripped through a UTC date
// so impossible days (2026-02-30) are rejected instead of rolling over.
const expectedDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected_date must be YYYY-MM-DD')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    const year = d.getUTCFullYear();
    return (
      !Number.isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === v &&
      year >= 2000 &&
      year <= 3000
    );
  }, 'expected_date is not a real date');

export const createIncomeSchema = z.object({
  year: z.number().int().min(2000).max(3000),
  month: z.number().int().min(1).max(12),
  amount: z.number().nonnegative('Amount must be non-negative'),
  source: z.string().optional(),
  status: z.enum(INCOME_STATUSES).default('received'),
  expected_date: expectedDateSchema.nullable().optional(),
});

export const updateIncomeSchema = z.object({
  year: z.number().int().min(2000).max(3000),
  month: z.number().int().min(1).max(12),
  amount: z.number().nonnegative('Amount must be non-negative'),
  source: z.string().optional(),
  // Omitted = keep the stored value.
  status: z.enum(INCOME_STATUSES).optional(),
  expected_date: expectedDateSchema.nullable().optional(),
});

export type CreateIncomeRequest = z.infer<typeof createIncomeSchema>;
export type UpdateIncomeRequest = z.infer<typeof updateIncomeSchema>;

export interface BudgetIncomeResponse {
  id: string;
  year: number;
  month: number;
  amount: number;
  source: string;
  status: IncomeStatus;
  expected_date: string | null;
  user_id: string;
  created_at: string | undefined;
  updated_at: string | undefined;
}

export interface IncomeSum {
  /** Same as `received`, kept so existing callers see unchanged numbers. */
  total: number;
  received: number;
  pending: number;
}

export interface BudgetQueryParams {
  year?: number;
  month?: number;
}

// ---------------------------------------------------------------------------
// Copy budget
// ---------------------------------------------------------------------------

/** Most items/incomes one copy will write (more than any real budget). */
export const COPY_BUDGET_MAX_ROWS = 100;

const monthRefSchema = z.object({
  year: z.number().int().min(2000).max(3000),
  month: z.number().int().min(1).max(12),
});

export const copyBudgetSchema = z
  .object({
    from: monthRefSchema,
    to: monthRefSchema,
    includeIncomes: z.boolean().default(true),
  })
  .refine((v) => v.from.year !== v.to.year || v.from.month !== v.to.month, {
    message: 'from and to must be different months',
    path: ['to'],
  });

export type CopyBudgetRequest = z.infer<typeof copyBudgetSchema>;

export interface CopyBudgetResponse {
  budget: BudgetResponse;
  items: BudgetItemResponse[];
  incomes: BudgetIncomeResponse[];
  /**
   * True when includeIncomes was set but the target month already had
   * income rows, so none were copied (avoids duplicating them).
   */
  incomes_skipped: boolean;
}
