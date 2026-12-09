import type { ServiceError } from './result.ts';
import { translate } from '../../core/i18n/translate.ts';

/**
 * Recognises "the device is offline / the server cannot be reached" in the shapes the Supabase and
 * fetch libraries report it. Duck-typed on purpose: it must not import those libraries.
 */
interface ErrorLike {
  name?: string;
  message?: string;
  status?: number;
  details?: string;
}

const NETWORK_PATTERN = /network request failed|failed to fetch|fetch failed|network error|timed? ?out|econnrefused|enotfound|load failed/i;

export function isNetworkError(error: unknown): boolean {
  const e: ErrorLike = error && typeof error === 'object' ? (error as ErrorLike) : { message: typeof error === 'string' ? error : undefined };
  if (e.name === 'AuthRetryableFetchError') return true;
  if (e.status === 0) return true;
  return NETWORK_PATTERN.test(`${e.message ?? ''} ${e.details ?? ''}`);
}

export const NETWORK_ERROR: ServiceError = {
  code: 'network',
  get message() { return translate('common.netError.internetConnectionServerCouldReached'); },
};
