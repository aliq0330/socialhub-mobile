import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { reportNetworkFailure, reportNetworkSuccess, retryDelay, shouldRetryQuery } from '@/core/network';
import { isNetworkError } from '@/shared/utils';

/** Every request outcome tells the connection monitor whether the server was reachable (docs/PERFORMANCE_REPORT.md §Network). */
function unreachable(error: unknown): boolean {
  return isNetworkError(error) || (error as { code?: unknown } | null)?.code === 'network';
}

function observeError(error: unknown): void {
  if (unreachable(error)) reportNetworkFailure();
}

/** Write hooks often resolve with a `ServiceResult` instead of throwing; a `network` failure there counts too. */
function observeResult(data: unknown): void {
  const result = data as { ok?: unknown; error?: unknown } | null;
  if (result && result.ok === false && unreachable(result.error)) reportNetworkFailure();
  else reportNetworkSuccess();
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: observeError, onSuccess: reportNetworkSuccess }),
  mutationCache: new MutationCache({ onError: observeError, onSuccess: observeResult }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      // Only failures another try can fix (no network, timeout, 5xx), with backoff; refusals are final.
      retry: shouldRetryQuery,
      retryDelay: (attempt) => retryDelay(attempt, Math.random()),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      // A write is never repeated automatically: a timeout may have reached the server, and a second try could do it twice.
      retry: 0,
    },
  },
});
