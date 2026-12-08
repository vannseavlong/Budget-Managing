/**
 * Savings Types - matches the backend's snake_case response contract
 * (docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/savings`) directly.
 */

import type { ApiResponse } from './goals';
import type { Transaction } from './transactions';

export type SavingsStatus = 'active' | 'achieved' | 'archived';
export type SavingsEntryType = 'deposit' | 'withdrawal';

export interface SavingsGoal {
  id: string;
  name: string;
  emoji: string | null;
  target_amount: number;
  /** `YYYY-MM-DD` or null. */
  target_date: string | null;
  status: SavingsStatus;
  balance: number;
  total_deposited: number;
  total_withdrawn: number;
  /** target − balance, never below 0. */
  remaining: number;
  /** balance / target × 100, one decimal, may pass 100. */
  progress: number;
  /** Null without a target date, once achieved, or when archived. */
  months_left: number | null;
  monthly_needed: number | null;
  entry_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface SavingsEntry {
  id: string;
  goal_id: string;
  type: SavingsEntryType;
  amount: number;
  /** `YYYY-MM-DD`. */
  date: string;
  note: string | null;
  /** The linked "count as spending" expense, if any. */
  transaction_id: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SavingsGoalWithEntries extends SavingsGoal {
  /** Newest first. */
  entries: SavingsEntry[];
}

export interface CreateSavingsGoalRequest {
  name: string;
  emoji?: string;
  target_amount: number;
  target_date?: string;
}

export interface UpdateSavingsGoalRequest {
  name?: string;
  /** null clears it. */
  emoji?: string | null;
  target_amount?: number;
  /** null clears it. */
  target_date?: string | null;
  /** `active` un-archives; `achieved` is derived and can't be set. */
  status?: 'active' | 'archived';
}

export interface CreateSavingsEntryRequest {
  type: SavingsEntryType;
  amount: number;
  date: string;
  note?: string;
  /** Deposits only; also records an expense in the "Savings" category. */
  count_as_spending?: boolean;
}

export interface UpdateSavingsEntryRequest {
  amount?: number;
  date?: string;
  /** null clears it. */
  note?: string | null;
}

export interface DeleteSavingsGoalResult {
  deleted_entries: number;
  deleted_transactions: number;
}

export interface CreateSavingsEntryResult {
  entry: SavingsEntry;
  goal: SavingsGoal;
  transaction: Transaction | null;
}

export interface UpdateSavingsEntryResult {
  entry: SavingsEntry;
  goal: SavingsGoal;
}

export interface DeleteSavingsEntryResult {
  goal: SavingsGoal;
  deleted_transaction: boolean;
}

export type SavingsResponse<T> = ApiResponse<T>;
