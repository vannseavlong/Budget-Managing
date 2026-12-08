/**
 * Savings Service - thin API layer for savings pots and their entries
 * (contract: docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/savings`).
 *
 * Every failure is rethrown as a SavingsServiceError carrying the server's
 * message and HTTP status, so callers can show the message as-is and tell a
 * 409 (business rule: duplicate name, over-withdrawal, archived pot, caps)
 * from anything else.
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';
import type {
  CreateSavingsEntryRequest,
  CreateSavingsEntryResult,
  CreateSavingsGoalRequest,
  DeleteSavingsEntryResult,
  DeleteSavingsGoalResult,
  SavingsEntry,
  SavingsGoal,
  SavingsGoalWithEntries,
  SavingsResponse,
  SavingsStatus,
  UpdateSavingsEntryRequest,
  UpdateSavingsEntryResult,
  UpdateSavingsGoalRequest,
} from '../types/savings';

export class SavingsServiceError extends Error {
  constructor(
    message: string,
    /** HTTP status, when the server answered. */
    readonly status?: number
  ) {
    super(message);
    this.name = 'SavingsServiceError';
  }
}

/** A 409 on create/rename that is about the name (not the goal cap). */
export function isDuplicateNameError(error: unknown): boolean {
  return (
    error instanceof SavingsServiceError &&
    error.status === 409 &&
    /name/i.test(error.message)
  );
}

type AxiosLikeError = {
  message?: string;
  response?: { status?: number; data?: { message?: unknown } };
};

async function call<T>(
  request: () => Promise<{ data: SavingsResponse<T> }>,
  fallback: string
): Promise<T> {
  let body: SavingsResponse<T>;
  try {
    body = (await request()).data;
  } catch (error) {
    const err = error as AxiosLikeError;
    const message = err?.response?.data?.message;
    throw new SavingsServiceError(
      typeof message === 'string' && message
        ? message
        : err?.message || fallback,
      err?.response?.status
    );
  }
  if (!body.success || body.data === undefined) {
    throw new SavingsServiceError(body.message || fallback);
  }
  return body.data;
}

export class SavingsService {
  static getGoals(status?: SavingsStatus): Promise<SavingsGoal[]> {
    const url = status
      ? `${API_ENDPOINTS.SAVINGS.LIST}?status=${status}`
      : API_ENDPOINTS.SAVINGS.LIST;
    return call(
      () => httpClient.get<SavingsResponse<SavingsGoal[]>>(url),
      'Failed to load savings'
    );
  }

  static getGoal(id: string): Promise<SavingsGoalWithEntries> {
    return call(
      () =>
        httpClient.get<SavingsResponse<SavingsGoalWithEntries>>(
          API_ENDPOINTS.SAVINGS.GET(id)
        ),
      'Failed to load savings goal'
    );
  }

  static createGoal(payload: CreateSavingsGoalRequest): Promise<SavingsGoal> {
    return call(
      () =>
        httpClient.post<SavingsResponse<SavingsGoal>>(
          API_ENDPOINTS.SAVINGS.CREATE,
          payload
        ),
      'Failed to create savings goal'
    );
  }

  static updateGoal(
    id: string,
    payload: UpdateSavingsGoalRequest
  ): Promise<SavingsGoal> {
    return call(
      () =>
        httpClient.put<SavingsResponse<SavingsGoal>>(
          API_ENDPOINTS.SAVINGS.UPDATE(id),
          payload
        ),
      'Failed to update savings goal'
    );
  }

  static deleteGoal(id: string): Promise<DeleteSavingsGoalResult> {
    return call(
      () =>
        httpClient.delete<SavingsResponse<DeleteSavingsGoalResult>>(
          API_ENDPOINTS.SAVINGS.DELETE(id)
        ),
      'Failed to delete savings goal'
    );
  }

  static getEntries(goalId: string): Promise<SavingsEntry[]> {
    return call(
      () =>
        httpClient.get<SavingsResponse<SavingsEntry[]>>(
          API_ENDPOINTS.SAVINGS.ENTRIES(goalId)
        ),
      'Failed to load savings entries'
    );
  }

  static createEntry(
    goalId: string,
    payload: CreateSavingsEntryRequest
  ): Promise<CreateSavingsEntryResult> {
    return call(
      () =>
        httpClient.post<SavingsResponse<CreateSavingsEntryResult>>(
          API_ENDPOINTS.SAVINGS.ENTRIES(goalId),
          payload
        ),
      'Failed to add savings entry'
    );
  }

  static updateEntry(
    goalId: string,
    entryId: string,
    payload: UpdateSavingsEntryRequest
  ): Promise<UpdateSavingsEntryResult> {
    return call(
      () =>
        httpClient.put<SavingsResponse<UpdateSavingsEntryResult>>(
          API_ENDPOINTS.SAVINGS.ENTRY(goalId, entryId),
          payload
        ),
      'Failed to update savings entry'
    );
  }

  static deleteEntry(
    goalId: string,
    entryId: string
  ): Promise<DeleteSavingsEntryResult> {
    return call(
      () =>
        httpClient.delete<SavingsResponse<DeleteSavingsEntryResult>>(
          API_ENDPOINTS.SAVINGS.ENTRY(goalId, entryId)
        ),
      'Failed to delete savings entry'
    );
  }
}

export default SavingsService;
