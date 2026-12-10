import { useCallback, useState } from 'react';

import type { ServiceResult } from '@/shared/utils/result';

/** Runs one room command, keeps its error text for the screen, then refreshes the room snapshot. */
export function useRoomCommand(refresh: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(call: () => Promise<ServiceResult<T>>): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        const r = await call();
        if (!r.ok) {
          setError(r.error.message);
          return undefined;
        }
        return r.value;
      } finally {
        setBusy(false);
        void refresh();
      }
    },
    [refresh],
  );
  return { run, busy, error, setError };
}
