/**
 * Plans Service - thin API layer for spending plans (planner calendar).
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';
import type {
  Plan,
  PlanResponse,
  PlansListResponse,
  UpsertPlanRequest,
} from '../types/plans';

class PlanServiceError extends Error {}

export class PlansService {
  /** Plans overlapping `from`..`to` (inclusive `YYYY-MM-DD`, max 400 days). */
  static async getPlans(from: string, to: string): Promise<Plan[]> {
    const params = new URLSearchParams({ from, to });
    const response = await httpClient.get<PlansListResponse>(
      `${API_ENDPOINTS.PLANS.LIST}?${params.toString()}`
    );
    if (!response.data.success) {
      throw new PlanServiceError(
        response.data.message || 'Failed to fetch plans'
      );
    }
    return response.data.data || [];
  }

  /** Creates or updates the one plan for (period, start of period). */
  static async upsertPlan(payload: UpsertPlanRequest): Promise<Plan> {
    const response = await httpClient.post<PlanResponse>(
      API_ENDPOINTS.PLANS.UPSERT,
      payload
    );
    if (!response.data.success || !response.data.data) {
      throw new PlanServiceError(
        response.data.message || 'Failed to save plan'
      );
    }
    return response.data.data;
  }

  static async deletePlan(id: string): Promise<void> {
    const response = await httpClient.delete<PlanResponse>(
      API_ENDPOINTS.PLANS.DELETE(id)
    );
    if (!response.data.success) {
      throw new PlanServiceError(
        response.data.message || 'Failed to delete plan'
      );
    }
  }
}

export default PlansService;
