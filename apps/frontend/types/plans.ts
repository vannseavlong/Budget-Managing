/**
 * Spending plan types - match the backend's snake_case contract
 * (see apps/backend/src/controllers/plans/types.ts) directly.
 */

export type PlanPeriod = 'day' | 'week' | 'month';

export interface Plan {
  id: string;
  period: PlanPeriod;
  /** `YYYY-MM-DD`: the day, the Monday of the week, or the 1st of the month. */
  start_date: string;
  amount: number;
  note: string;
  created_at?: string;
  updated_at?: string;
}

export interface UpsertPlanRequest {
  period: PlanPeriod;
  /** Any day inside the period; the server normalises it. */
  start_date: string;
  amount: number;
  note?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export type PlansListResponse = ApiResponse<Plan[]>;
export type PlanResponse = ApiResponse<Plan>;
