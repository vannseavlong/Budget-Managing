/**
 * Budgets Service - thin client wrapper for budgets API
 */
import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface Budget {
  id: string;
  year: number;
  month: number;
  income: number;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface BudgetItem {
  id: string;
  budget_id: string;
  category_id: string;
  category_name: string;
  amount: number;
  spent: number;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface GetBudgetsFilters {
  year?: number;
  month?: number;
}

export const INCOME_STATUSES = ['received', 'pending', 'cancelled'] as const;
export type IncomeStatus = (typeof INCOME_STATUSES)[number];

export interface BudgetIncome {
  id: string;
  year: number;
  month: number;
  amount: number;
  source: string;
  /** Rows saved before statuses existed come back as 'received'. */
  status: IncomeStatus;
  /** YYYY-MM-DD, or null when not set. */
  expected_date: string | null;
  user_id: string;
  created_at: string;
  updated_at: string;
}

/** `total` equals `received`; cancelled incomes are in neither sum. */
export interface IncomeSum {
  total: number;
  received: number;
  pending: number;
}

export interface MonthRef {
  year: number;
  /** 1-12 */
  month: number;
}

export interface CopyBudgetResult {
  budget: Budget;
  items: BudgetItem[];
  incomes: BudgetIncome[];
  /** Incomes were asked for but not copied: the target already had some. */
  incomes_skipped: boolean;
}

/** A copy writes every row in one request, so it gets more time than reads. */
const COPY_TIMEOUT_MS = 30000;

export class BudgetsService {
  static async getBudgets(filters?: GetBudgetsFilters): Promise<Budget[]> {
    const params = new URLSearchParams();
    if (filters?.year) params.append('year', String(filters.year));
    if (filters?.month) params.append('month', String(filters.month));

    const url = params.toString()
      ? `${API_ENDPOINTS.BUDGETS.LIST}?${params.toString()}`
      : API_ENDPOINTS.BUDGETS.LIST;

    const resp = await httpClient.get<ApiResponse<Budget[]>>(url);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data || [];
  }

  static async getBudgetItems(budgetId: string): Promise<BudgetItem[]> {
    // Use the listing endpoint which supports optional ?budget_id= filter
    const url = `${API_ENDPOINTS.BUDGETS.ITEMS}?budget_id=${encodeURIComponent(
      budgetId
    )}`;
    const resp = await httpClient.get<ApiResponse<BudgetItem[]>>(url);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data || [];
  }

  static async createBudget(payload: {
    year: number;
    month: number;
    income: number;
  }): Promise<Budget> {
    const resp = await httpClient.post<ApiResponse<Budget>>(
      API_ENDPOINTS.BUDGETS.CREATE,
      payload
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data as Budget;
  }

  /**
   * Copies one month's budget items (spent reset to 0) and, with
   * includeIncomes, its incomes as pending into another month. Fails with
   * 404 when the source has no items and 409 when the target already has
   * items or a copy is already running.
   */
  static async copyBudget(payload: {
    from: MonthRef;
    to: MonthRef;
    includeIncomes: boolean;
  }): Promise<CopyBudgetResult> {
    const resp = await httpClient.post<ApiResponse<CopyBudgetResult>>(
      API_ENDPOINTS.BUDGETS.COPY,
      payload,
      { timeout: COPY_TIMEOUT_MS }
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data as CopyBudgetResult;
  }

  static async createIncome(payload: {
    year: number;
    month: number;
    amount: number;
    source?: string;
    status?: IncomeStatus;
    expected_date?: string | null;
  }): Promise<BudgetIncome> {
    const resp = await httpClient.post<ApiResponse<BudgetIncome>>(
      API_ENDPOINTS.BUDGETS.INCOMES,
      payload
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data as BudgetIncome;
  }

  /**
   * GET /budgets/incomes returns every income entry for the user (no
   * server-side year/month filter) — filtered here client-side, same
   * pattern as date-range filtering for transactions.
   */
  static async getIncomes(filters?: {
    year?: number;
    month?: number;
  }): Promise<BudgetIncome[]> {
    const resp = await httpClient.get<ApiResponse<BudgetIncome[]>>(
      API_ENDPOINTS.BUDGETS.INCOMES
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    const all = resp.data.data || [];
    if (!filters) return all;
    return all.filter(
      (i) =>
        (filters.year === undefined || i.year === filters.year) &&
        (filters.month === undefined || i.month === filters.month)
    );
  }

  static async updateIncome(
    id: string,
    payload: {
      year: number;
      month: number;
      amount: number;
      source?: string;
      /** Omit to keep the stored status. */
      status?: IncomeStatus;
      /** Omit to keep the stored date; null clears it. */
      expected_date?: string | null;
    }
  ): Promise<BudgetIncome> {
    const resp = await httpClient.put<ApiResponse<BudgetIncome>>(
      API_ENDPOINTS.BUDGETS.INCOMES_UPDATE(id),
      payload
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data as BudgetIncome;
  }

  static async deleteIncome(id: string) {
    const resp = await httpClient.delete<ApiResponse<void>>(
      API_ENDPOINTS.BUDGETS.INCOMES_DELETE(id)
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return true;
  }

  static async getIncomeSum(year: number, month: number): Promise<number> {
    const params = new URLSearchParams();
    params.append('year', String(year));
    params.append('month', String(month));
    const url = `${API_ENDPOINTS.BUDGETS.INCOMES_SUM}?${params.toString()}`;
    // `total` is received income only, so the dashboard and summary keep
    // showing money actually in.
    const resp = await httpClient.get<ApiResponse<IncomeSum>>(url);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data?.total || 0;
  }

  static async createBudgetItem(payload: {
    budget_id: string;
    category_id: string;
    category_name: string;
    amount: number;
  }) {
    const url = `${API_ENDPOINTS.BUDGETS.LIST}/items`;
    const resp = await httpClient.post<ApiResponse<any>>(url, payload);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data;
  }

  static async updateBudget(id: string, payload: any) {
    const resp = await httpClient.put<ApiResponse<Budget>>(
      API_ENDPOINTS.BUDGETS.UPDATE(id),
      payload
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data as Budget;
  }

  static async updateBudgetItem(id: string, payload: any) {
    const url = `${API_ENDPOINTS.BUDGETS.LIST}/items/${id}`;
    const resp = await httpClient.put<ApiResponse<any>>(url, payload);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return resp.data.data;
  }

  static async deleteBudget(id: string) {
    const resp = await httpClient.delete<ApiResponse<void>>(
      API_ENDPOINTS.BUDGETS.DELETE(id)
    );
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return true;
  }

  static async deleteBudgetItem(id: string) {
    const url = `${API_ENDPOINTS.BUDGETS.LIST}/items/${id}`;
    const resp = await httpClient.delete<ApiResponse<void>>(url);
    if (!resp.data.success) throw new Error(resp.data.message || 'Failed');
    return true;
  }
}

export default BudgetsService;
