/**
 * Recurring Service - thin API layer for recurring transaction rules and the
 * catch-up run (contract: docs/BACKEND_REBUILD_PLAN.md §7, `/api/v1/recurring`).
 *
 * Every failure is rethrown as a RecurringServiceError carrying the server's
 * message, HTTP status and, for a 400, the message of each invalid field, so
 * a dialog can show them on the fields and a 409 (rule cap, "busy") can be
 * told from anything else.
 */

import httpClient from './http-client';
import { API_ENDPOINTS } from './api-config';
import type {
  CreateRecurringRuleRequest,
  DeleteRecurringRuleResult,
  RecurringResponse,
  RecurringRule,
  RecurringRunResult,
  UpdateRecurringRuleRequest,
} from '../types/recurring';

/** Field of a rule a 400 can point at. */
export type RecurringField =
  | 'name'
  | 'amount'
  | 'category_id'
  | 'frequency'
  | 'start_date'
  | 'end_date'
  | 'notes';

const FIELDS: readonly string[] = [
  'name',
  'amount',
  'category_id',
  'frequency',
  'start_date',
  'end_date',
  'notes',
];

export type RecurringFieldErrors = Partial<Record<RecurringField, string>>;

export class RecurringServiceError extends Error {
  constructor(
    message: string,
    /** HTTP status, when the server answered. */
    readonly status?: number,
    /** Per-field messages of a 400. */
    readonly fieldErrors: RecurringFieldErrors = {},
    /** Rows a failed run still wrote (a 500 after a partial write). */
    readonly created = 0
  ) {
    super(message);
    this.name = 'RecurringServiceError';
  }
}

/** 409 "Recurring rules are busy …": a run or an edit is going; retry soon. */
export function isRecurringBusyError(error: unknown): boolean {
  return (
    error instanceof RecurringServiceError &&
    error.status === 409 &&
    /busy/i.test(error.message)
  );
}

/** A 400 the dialog can show on its fields. */
export function hasFieldErrors(error: unknown): boolean {
  return (
    error instanceof RecurringServiceError &&
    Object.keys(error.fieldErrors).length > 0
  );
}

/** The first field message of a 400, else the error's own message. */
export function recurringErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof RecurringServiceError) {
    return Object.values(error.fieldErrors)[0] || error.message || fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

type AxiosLikeError = {
  message?: string;
  response?: {
    status?: number;
    data?: {
      message?: unknown;
      errors?: unknown;
      data?: { created?: unknown };
    };
  };
};

/** `{ path: ['end_date'], message }` Zod issues → one message per field. */
function fieldErrorsOf(
  status: number | undefined,
  message: string,
  issues: unknown
): RecurringFieldErrors {
  const errors: RecurringFieldErrors = {};
  if (status !== 400) return errors;
  if (/invalid category/i.test(message)) {
    errors.category_id = message;
    return errors;
  }
  if (!Array.isArray(issues)) return errors;
  for (const issue of issues) {
    const path = (issue as { path?: unknown })?.path;
    const text = (issue as { message?: unknown })?.message;
    const field = Array.isArray(path) ? path[0] : undefined;
    if (
      typeof field === 'string' &&
      FIELDS.includes(field) &&
      typeof text === 'string' &&
      !errors[field as RecurringField]
    ) {
      errors[field as RecurringField] = text;
    }
  }
  return errors;
}

async function call<T>(
  request: () => Promise<{ data: RecurringResponse<T> }>,
  fallback: string
): Promise<T> {
  let body: RecurringResponse<T>;
  try {
    body = (await request()).data;
  } catch (error) {
    const err = error as AxiosLikeError;
    const status = err?.response?.status;
    const data = err?.response?.data;
    const message =
      typeof data?.message === 'string' && data.message
        ? data.message
        : err?.message || fallback;
    const created = Number(data?.data?.created);
    throw new RecurringServiceError(
      message,
      status,
      fieldErrorsOf(status, message, data?.errors),
      Number.isFinite(created) && created > 0 ? created : 0
    );
  }
  if (!body.success || body.data === undefined) {
    throw new RecurringServiceError(body.message || fallback);
  }
  return body.data;
}

/** A run can backfill many rows; give it longer than the default 10 s. */
const RUN_TIMEOUT_MS = 60_000;

/** Wait before retrying a run that got 409 "busy". */
export const BUSY_RETRY_DELAY_MS = 1500;
/** At most this many `run` calls while `has_more` is true. */
export const MAX_RUN_CALLS = 5;

export interface RunAllResult {
  /** Rows created over every call. */
  created: number;
  /** Rules skipped by any call, once each. */
  rules_skipped: RecurringRunResult['rules_skipped'];
  /** True when the last call still said `has_more` (call cap reached). */
  has_more: boolean;
  /** The error that stopped the loop, if one did (after the busy retry). */
  error?: RecurringServiceError;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export class RecurringService {
  static getRules(): Promise<RecurringRule[]> {
    return call(
      () =>
        httpClient.get<RecurringResponse<RecurringRule[]>>(
          API_ENDPOINTS.RECURRING.LIST
        ),
      'Failed to load recurring transactions'
    );
  }

  static createRule(
    payload: CreateRecurringRuleRequest
  ): Promise<RecurringRule> {
    return call(
      () =>
        httpClient.post<RecurringResponse<RecurringRule>>(
          API_ENDPOINTS.RECURRING.CREATE,
          payload
        ),
      'Failed to create recurring transaction'
    );
  }

  static updateRule(
    id: string,
    payload: UpdateRecurringRuleRequest
  ): Promise<RecurringRule> {
    return call(
      () =>
        httpClient.put<RecurringResponse<RecurringRule>>(
          API_ENDPOINTS.RECURRING.UPDATE(id),
          payload
        ),
      'Failed to update recurring transaction'
    );
  }

  static deleteRule(id: string): Promise<DeleteRecurringRuleResult> {
    return call(
      () =>
        httpClient.delete<RecurringResponse<DeleteRecurringRuleResult>>(
          API_ENDPOINTS.RECURRING.DELETE(id)
        ),
      'Failed to delete recurring transaction'
    );
  }

  /** One `POST /recurring/run`: creates due occurrences up to today. */
  static run(): Promise<RecurringRunResult> {
    return call(
      () =>
        httpClient.post<RecurringResponse<RecurringRunResult>>(
          API_ENDPOINTS.RECURRING.RUN,
          {},
          { timeout: RUN_TIMEOUT_MS }
        ),
      'Failed to run recurring transactions'
    );
  }

  /**
   * Runs until nothing is left: a 409 "busy" is retried once after
   * `delayMs`; while `has_more` is true it calls again, at most `maxCalls`
   * times. Never throws: the error that stopped it (429, a second busy,
   * anything else) is returned with what earlier calls created.
   */
  static async runAll({
    delayMs = BUSY_RETRY_DELAY_MS,
    maxCalls = MAX_RUN_CALLS,
    sleep = wait,
  }: {
    delayMs?: number;
    maxCalls?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {}): Promise<RunAllResult> {
    const total: RunAllResult = {
      created: 0,
      rules_skipped: [],
      has_more: false,
    };
    const skipped = new Set<string>();

    const runOnce = async () => {
      try {
        return await RecurringService.run();
      } catch (error) {
        if (!isRecurringBusyError(error)) throw error;
        await sleep(delayMs);
        return RecurringService.run();
      }
    };

    for (let i = 0; i < maxCalls; i += 1) {
      let result: RecurringRunResult;
      try {
        result = await runOnce();
      } catch (error) {
        const err =
          error instanceof RecurringServiceError
            ? error
            : new RecurringServiceError(
                error instanceof Error ? error.message : 'Run failed'
              );
        total.created += err.created;
        total.error = err;
        return total;
      }
      total.created += result.created;
      for (const rule of result.rules_skipped) {
        if (skipped.has(rule.id)) continue;
        skipped.add(rule.id);
        total.rules_skipped.push(rule);
      }
      total.has_more = result.has_more;
      if (!result.has_more) break;
    }
    return total;
  }
}

export default RecurringService;
