import { useQuery } from '@tanstack/react-query';

import { okeyServerUrl } from '../client/config.ts';
import { statusUrl, waitingTables } from '../client/status.ts';

const TIMEOUT_MS = 4000;

/**
 * How many Okey tables are waiting for players; null while unknown (the server does not answer).
 */
export function useOkeyWaiting(): number | null {
  const url = okeyServerUrl();
  const query = useQuery({
    queryKey: ['okey', 'waiting', url],
    queryFn: async () => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      try {
        const response = await fetch(statusUrl(url), { signal: abort.signal });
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
