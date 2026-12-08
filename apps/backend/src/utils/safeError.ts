/**
 * A loggable summary of an error: name, message, and the HTTP code/status
 * if any. Never the raw object — a gaxios (Google API) error carries
 * `config.headers.Authorization` (an OAuth bearer token) and the request
 * body (sheet row data), and winston would serialise all of it.
 */
export function safeError(error: unknown): {
  name?: string;
  message: string;
  code?: string | number;
  status?: number;
} {
  if (!(error instanceof Error)) {
    return {
      message: typeof error === 'string' ? error : 'Non-error value thrown',
    };
  }
  const e = error as Error & {
    code?: unknown;
    status?: unknown;
    response?: { status?: unknown };
  };
  const summary: ReturnType<typeof safeError> = {
    name: e.name,
    message: e.message,
  };
  if (typeof e.code === 'string' || typeof e.code === 'number')
    summary.code = e.code;
  const status =
    typeof e.status === 'number'
      ? e.status
      : typeof e.response?.status === 'number'
        ? e.response.status
        : undefined;
  if (status !== undefined) summary.status = status;
  return summary;
}
