/**
 * Recurring Transaction Types - matches the backend's snake_case response
 * contract (docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/recurring`) directly.
 */

import type { ApiResponse } from './goals';
import type { Transaction } from './transactions';

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface RecurringRule {
  id: string;
  name: string;
  amount: number;
  category_id: string;
  category_name: string;
  frequency: RecurringFrequency;
  /** `YYYY-MM-DD`. */
  start_date: string;
  /** `YYYY-MM-DD`, inclusive, or null. */
  end_date: string | null;
  /** False while paused. */
  active: boolean;
  last_generated_date: string | null;
  notes: string | null;
  /**
   * The next occurrence still to generate (can be in the past until `run`
   * is called); null when paused or past `end_date`.
   */
  next_date: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateRecurringRuleRequest {
  name: string;
  amount: number;
  category_id: string;
  frequency: RecurringFrequency;
  start_date: string;
  end_date?: string;
  active?: boolean;
  notes?: string;
}

export interface UpdateRecurringRuleRequest {
  name?: string;
  amount?: number;
  category_id?: string;
  frequency?: RecurringFrequency;
  start_date?: string;
  /** null clears it. */
  end_date?: string | null;
  active?: boolean;
  /** null clears it. */
  notes?: string | null;
}

export type RuleSkipReason = 'missing_category' | 'invalid_rule';

export interface RecurringRunResult {
  created: number;
  skipped_existing: number;
  rules_processed: number;
  rules_skipped: { id: string; reason: RuleSkipReason }[];
  /** Another call has more occurrences to create. */
  has_more: boolean;
  transactions: Transaction[];
}

export interface DeleteRecurringRuleResult {
  id: string;
}

export type RecurringResponse<T> = ApiResponse<T>;
