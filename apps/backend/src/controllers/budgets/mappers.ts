import { withId, mapTimestamps } from '../../utils/response';
import {
  BudgetResponse,
  BudgetItemResponse,
  BudgetIncomeResponse,
  INCOME_STATUSES,
  IncomeStatus,
  IncomeSum,
} from './types';

type LsdbRecord = Record<string, unknown> & {
  _id: string;
  _created_at?: string;
  _updated_at?: string;
  _deleted_at?: string | null;
};

/**
 * None of budgets/budget_items/budget_incomes store a `user_id` column
 * (actorSheetId already scopes the whole sheet to one user — see
 * apps/backend/src/services/sheetDb/schemas/user/*). `user_id` in the
 * response is synthesized from the authenticated request instead of read
 * off the record.
 */
export function toBudgetResponse(
  record: LsdbRecord,
  email: string
): BudgetResponse {
  return {
    ...(withId(record) as unknown as Omit<
      BudgetResponse,
      'user_id' | 'created_at' | 'updated_at'
    >),
    user_id: email,
    ...mapTimestamps(record, 'snake'),
  };
}

export function toBudgetItemResponse(
  record: LsdbRecord,
  email: string
): BudgetItemResponse {
  const mapped = withId(record) as unknown as Omit<
    BudgetItemResponse,
    'user_id' | 'created_at' | 'updated_at'
  >;
  return {
    ...mapped,
    spent: mapped.spent ?? 0,
    user_id: email,
    ...mapTimestamps(record, 'snake'),
  };
}

export function toBudgetIncomeResponse(
  record: LsdbRecord,
  email: string
): BudgetIncomeResponse {
  const mapped = withId(record) as unknown as Omit<
    BudgetIncomeResponse,
    'user_id' | 'created_at' | 'updated_at'
  >;
  return {
    ...mapped,
    source: mapped.source || '',
    status: incomeStatus(record),
    expected_date: toDateOnly(record.expected_date),
    user_id: email,
    ...mapTimestamps(record, 'snake'),
  };
}

/**
 * Rows created before `status` existed have an empty cell. They were all
 * counted as money in, so they read as 'received'.
 */
export function incomeStatus(record: Record<string, unknown>): IncomeStatus {
  const raw = record.status;
  return typeof raw === 'string' &&
    (INCOME_STATUSES as readonly string[]).includes(raw)
    ? (raw as IncomeStatus)
    : 'received';
}

function toDateOnly(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const str = value instanceof Date ? value.toISOString() : String(value);
  return str.slice(0, 10);
}

export function sumIncomes(records: Record<string, unknown>[]): IncomeSum {
  let received = 0;
  let pending = 0;
  for (const r of records) {
    const amount = parseFloat(String(r.amount ?? 0)) || 0;
    const status = incomeStatus(r);
    if (status === 'received') received += amount;
    else if (status === 'pending') pending += amount;
  }
  return { total: received, received, pending };
}
