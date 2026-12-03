export type ApiErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'rate_limited'
  | 'server'
  | 'network'
  | 'unknown';

/** Field name -> message, taken from a FastAPI 422 body. */
export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  readonly fieldErrors: FieldErrors;

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kindFor(status);
    this.fieldErrors = fieldErrors;
  }
}

function kindFor(status: number): ApiErrorKind {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 422) return 'validation';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  return 'unknown';
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

interface PydanticIssue {
  loc?: unknown;
  msg?: unknown;
}

/**
 * FastAPI sends `detail` either as a string or as a list of pydantic issues
 * ({loc: ["body", "title"], msg: "..."}). Turn it into one summary message and
 * a per-field map. Values are kept as plain strings; they are rendered as text.
 */
export function parseErrorBody(body: unknown): { message: string; fieldErrors: FieldErrors } {
  const detail =
    typeof body === 'object' && body !== null ? (body as { detail?: unknown }).detail : undefined;
  if (typeof detail === 'string') return { message: detail, fieldErrors: {} };
  const fieldErrors: FieldErrors = {};
  if (Array.isArray(detail)) {
    for (const issue of detail as PydanticIssue[]) {
      const loc: unknown[] = Array.isArray(issue.loc) ? (issue.loc as unknown[]) : [];
      const field = loc.length > 1 ? loc[loc.length - 1] : undefined;
      const msg = typeof issue.msg === 'string' ? issue.msg : 'invalid value';
      if (typeof field === 'string' && !(field in fieldErrors)) fieldErrors[field] = msg;
    }
    return { message: 'Some fields are not valid.', fieldErrors };
  }
  return { message: '', fieldErrors };
}

const FALLBACK: Record<ApiErrorKind, string> = {
  unauthorized: 'Your session has ended. Sign in again.',
  forbidden: 'You do not have permission to do that.',
  not_found: 'Not found.',
  validation: 'Some fields are not valid.',
  rate_limited: 'Too many requests. Wait a few minutes and try again.',
  server: 'The API had an internal error. Try again shortly.',
  network: 'Could not reach the API. Check that it is running.',
  unknown: 'Unexpected response from the API.',
};

/** A message that is safe and useful to show the analyst. */
export function describeError(error: unknown): string {
  if (!isApiError(error)) return FALLBACK.unknown;
  if (error.kind === 'server' || error.kind === 'network') return FALLBACK[error.kind];
  return error.message || FALLBACK[error.kind];
}
