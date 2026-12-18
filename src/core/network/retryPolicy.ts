/**
 * When TanStack Query should try a failed request again. Only failures that another try can fix are retried: no network, a timeout,
 * or a 5xx from the server. A refusal (forbidden, rate_limited, a validation error, a 4xx) is final: retrying it only costs quota.
 * Pure: relative imports only.
 */
import { isNetworkError } from '../../shared/utils/netError.ts';

export const MAX_QUERY_RETRIES = 3;
export const RETRY_BASE_MS = 1_000;
export const RETRY_MAX_MS = 15_000;

interface ErrorLike {
  code?: unknown;
  status?: unknown;
}

export function isTransientError(error: unknown): boolean {
  if (isNetworkError(error)) return true;
  if (!error || typeof error !== 'object') return false;
  const e = error as ErrorLike;
  if (e.code === 'network' || e.code === 'timeout') return true;
  return typeof e.status === 'number' && (e.status >= 500 || e.status === 408);
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_QUERY_RETRIES && isTransientError(error);
}

/** 1 s, 2 s, 4 s ... capped; `jitter` in [0, 1). */
export function retryDelay(attempt: number, jitter = 0): number {
  return Math.min(RETRY_MAX_MS, Math.round(RETRY_BASE_MS * 2 ** Math.max(0, attempt) * (1 + 0.3 * Math.min(Math.max(jitter, 0), 0.999))));
}
