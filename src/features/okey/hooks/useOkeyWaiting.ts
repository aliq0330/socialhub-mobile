import { useQuery } from '@tanstack/react-query';

import { configuredServerUrl } from '../client/config.ts';
import { statusUrl, waitingTables } from '../client/status.ts';

const TIMEOUT_MS = 4000;

/**
 * How many Okey tables are waiting for players; null while unknown (no server address set, or the server is asleep).
 * Only a configured address is asked: the built-in default is a guess, and the home screen must not call a guessed host.
 */
export function useOkeyWaiting(): number | null {
  const url = configuredServerUrl();
  const query = useQuery({
    queryKey: ['okey', 'waiting', url],
    enabled: url !== null,
    queryFn: async () => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      try {
        const response = await fetch(statusUrl(url!), { signal: abort.signal });
        return response.ok ? waitingTables(await response.json()) : null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
    staleTime: 60_000,
    retry: false,
  });
  return query.data ?? null;
}
