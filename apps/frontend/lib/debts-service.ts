/**
 * Debts Service - thin API layer for debts and their payments
 * (contract: docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/debts`).
 *
 * Every failure is rethrown as a DebtsServiceError carrying the server's
 * message and HTTP status, so callers can show the message as-is and tell a
 * 409 (business rule: duplicate name, overpayment, archived debt, caps) from
 * anything else.
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';
import type {
  CreateDebtPaymentRequest,
  CreateDebtPaymentResult,
  CreateDebtRequest,
  Debt,
  DebtPayment,
  DebtStatus,
  DebtWithPayments,
  DebtsResponse,
  DeleteDebtPaymentResult,
  DeleteDebtResult,
  UpdateDebtPaymentRequest,
  UpdateDebtPaymentResult,
  UpdateDebtRequest,
} from '../types/debts';

export class DebtsServiceError extends Error {
  constructor(
    message: string,
    /** HTTP status, when the server answered. */
    readonly status?: number
  ) {
    super(message);
    this.name = 'DebtsServiceError';
  }
}

/** A 409 on create/rename that is about the name (not the debt cap). */
export function isDuplicateDebtNameError(error: unknown): boolean {
  return (
    error instanceof DebtsServiceError &&
    error.status === 409 &&
    /name already exists/i.test(error.message)
  );
}

type AxiosLikeError = {
  message?: string;
  response?: { status?: number; data?: { message?: unknown } };
};

async function call<T>(
  request: () => Promise<{ data: DebtsResponse<T> }>,
  fallback: string
): Promise<T> {
  let body: DebtsResponse<T>;
  try {
    body = (await request()).data;
  } catch (error) {
    const err = error as AxiosLikeError;
    const message = err?.response?.data?.message;
    throw new DebtsServiceError(
      typeof message === 'string' && message
        ? message
        : err?.message || fallback,
      err?.response?.status
    );
  }
  if (!body.success || body.data === undefined) {
    throw new DebtsServiceError(body.message || fallback);
  }
  return body.data;
}

export class DebtsService {
  static getDebts(status?: DebtStatus): Promise<Debt[]> {
    const url = status
      ? `${API_ENDPOINTS.DEBTS.LIST}?status=${status}`
      : API_ENDPOINTS.DEBTS.LIST;
    return call(
      () => httpClient.get<DebtsResponse<Debt[]>>(url),
      'Failed to load debts'
    );
  }

  static getDebt(id: string): Promise<DebtWithPayments> {
    return call(
      () =>
        httpClient.get<DebtsResponse<DebtWithPayments>>(
          API_ENDPOINTS.DEBTS.GET(id)
        ),
      'Failed to load debt'
    );
  }

  static createDebt(payload: CreateDebtRequest): Promise<Debt> {
    return call(
      () =>
        httpClient.post<DebtsResponse<Debt>>(
          API_ENDPOINTS.DEBTS.CREATE,
          payload
        ),
      'Failed to create debt'
    );
  }

  static updateDebt(id: string, payload: UpdateDebtRequest): Promise<Debt> {
    return call(
      () =>
        httpClient.put<DebtsResponse<Debt>>(
          API_ENDPOINTS.DEBTS.UPDATE(id),
          payload
        ),
      'Failed to update debt'
    );
  }

  static deleteDebt(id: string): Promise<DeleteDebtResult> {
    return call(
      () =>
        httpClient.delete<DebtsResponse<DeleteDebtResult>>(
          API_ENDPOINTS.DEBTS.DELETE(id)
        ),
      'Failed to delete debt'
    );
  }

  static getPayments(debtId: string): Promise<DebtPayment[]> {
    return call(
      () =>
        httpClient.get<DebtsResponse<DebtPayment[]>>(
          API_ENDPOINTS.DEBTS.PAYMENTS(debtId)
        ),
      'Failed to load payments'
    );
  }

  static createPayment(
    debtId: string,
    payload: CreateDebtPaymentRequest
  ): Promise<CreateDebtPaymentResult> {
    return call(
      () =>
        httpClient.post<DebtsResponse<CreateDebtPaymentResult>>(
          API_ENDPOINTS.DEBTS.PAYMENTS(debtId),
          payload
        ),
      'Failed to record payment'
    );
  }

  static updatePayment(
    debtId: string,
    paymentId: string,
    payload: UpdateDebtPaymentRequest
  ): Promise<UpdateDebtPaymentResult> {
    return call(
      () =>
        httpClient.put<DebtsResponse<UpdateDebtPaymentResult>>(
          API_ENDPOINTS.DEBTS.PAYMENT(debtId, paymentId),
          payload
        ),
      'Failed to update payment'
    );
  }

  static deletePayment(
    debtId: string,
    paymentId: string
  ): Promise<DeleteDebtPaymentResult> {
    return call(
      () =>
        httpClient.delete<DebtsResponse<DeleteDebtPaymentResult>>(
          API_ENDPOINTS.DEBTS.PAYMENT(debtId, paymentId)
        ),
      'Failed to delete payment'
    );
  }
}

export default DebtsService;
