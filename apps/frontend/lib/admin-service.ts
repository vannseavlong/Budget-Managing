/**
 * Admin Service - Clean API layer for admin-only operations
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';

class AdminServiceError extends Error {}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  activeWindowDays: number;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

type AdminStatsResponse = ApiResponse<AdminStats>;

/**
 * Aggregate-only overview (GET /api/v1/admin/overview). Every field is a
 * count: the backend never sends per-user rows, see
 * docs/BACKEND_REBUILD_PLAN.md §4.7.
 */
export interface AdminOverview {
  generatedAt: string;
  registryReadMs: number;
  totals: {
    totalUsers: number;
    admins: number;
    activeUsers30d: number;
    activeUsers7d: number;
    newUsers30d: number;
    newUsersPrev30d: number;
  };
  activity: {
    today: number;
    thisWeek: number;
    thisMonth: number;
    lastQuarter: number;
    dormant: number;
    never: number;
  };
  signupsByMonth: { month: string; count: number }[];
  authMethods: { google: number; password: number; both: number };
  telegram: { linked: number; notLinked: number };
  emailVerification: { verified: number; unverified: number };
}

export interface AdminSystemStatus {
  serverTime: string;
  uptimeSeconds: number;
  version: string;
  nodeVersion: string;
  environment: string;
  integrations: {
    googleSignIn: boolean;
    emailDelivery: boolean;
    telegramBot: boolean;
    telegramWebhookSecret: boolean;
  };
  /** Measured in the browser: round trip of the system request. */
  responseMs: number;
}

export class AdminService {
  /**
   * Fetch aggregate user stats (total users, active users in the trailing window)
   */
  static async getStats(activeWindowDays?: number): Promise<AdminStats> {
    try {
      const url = activeWindowDays
        ? `${API_ENDPOINTS.ADMIN.STATS}?activeWindowDays=${activeWindowDays}`
        : API_ENDPOINTS.ADMIN.STATS;

      const response = await httpClient.get<AdminStatsResponse>(url);

      if (!response.data.success || !response.data.data) {
        throw new AdminServiceError(
          response.data.message || 'Failed to fetch admin stats'
        );
      }

      return response.data.data;
    } catch (error) {
      console.error('Error fetching admin stats:', error);
      throw this.handleError(error, 'Failed to fetch admin stats');
    }
  }

  /**
   * Fetch the aggregate overview (activity, signups, sign-in methods, ...)
   */
  static async getOverview(): Promise<AdminOverview> {
    try {
      const response = await httpClient.get<ApiResponse<AdminOverview>>(
        API_ENDPOINTS.ADMIN.OVERVIEW
      );
      if (!response.data.success || !response.data.data) {
        throw new AdminServiceError(
          response.data.message || 'Failed to fetch admin overview'
        );
      }
      return response.data.data;
    } catch (error) {
      console.error('Error fetching admin overview:', error);
      throw this.handleError(error, 'Failed to fetch admin overview');
    }
  }

  /**
   * Fetch server status and which integrations are configured
   */
  static async getSystem(): Promise<AdminSystemStatus> {
    const started =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const response = await httpClient.get<
        ApiResponse<Omit<AdminSystemStatus, 'responseMs'>>
      >(API_ENDPOINTS.ADMIN.SYSTEM);
      if (!response.data.success || !response.data.data) {
        throw new AdminServiceError(
          response.data.message || 'Failed to fetch system status'
        );
      }
      const ended =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        ...response.data.data,
        responseMs: Math.round(ended - started),
      };
    } catch (error) {
      console.error('Error fetching system status:', error);
      throw this.handleError(error, 'Failed to fetch system status');
    }
  }

  private static handleError(error: any, fallbackMessage: string): Error {
    if (error.response?.data?.message) {
      return new Error(error.response.data.message);
    }

    if (error instanceof AdminServiceError) {
      return new Error(error.message);
    }

    return new Error(fallbackMessage);
  }
}

export default AdminService;
