import { hashKey, useInfiniteQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ServiceResult } from '../utils/result.ts';
import { firstPageOnly, flatten, type Loaded, type Page } from './pages.ts';

interface Options<T, C> {
  queryKey: QueryKey;
  load(cursor: C | null): Promise<ServiceResult<Page<T, C>>>;
  idOf(item: NoInfer<T>): string;
  enabled?: boolean;
  staleTime?: number;
  refetchInterval?: number | false;
}

/**
 * A long list, a page at a time (docs/DATA-USE.md). `data` is everything loaded so far, so it fits `QueryBoundary`; `LoadMore` shows the
 * button for the rest. When the list is refreshed or left, only its first page is kept.
 */
export function usePaged<T, C = number>({ queryKey, load, idOf, enabled, staleTime, refetchInterval }: Options<T, C>) {
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey,
    enabled,
    staleTime,
    refetchInterval,
    initialPageParam: null as C | null,
    queryFn: async ({ pageParam }) => {
      const page = await load(pageParam as C | null);
      if (!page.ok) throw Object.assign(new Error(page.error.message), { code: page.error.code });
      return page.value;
    },
    getNextPageParam: (last) => last.next ?? undefined,
  });

  const hash = hashKey(queryKey);
  const shorten = useCallback(() => {
    client.setQueryData<Loaded<Page<T, C>>>(queryKey, (data) => firstPageOnly(data));
    // `hash` stands for the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, hash]);
  useEffect(
    () => () => {
      const found = client.getQueryCache().find({ queryKey, exact: true });
      if (found && found.getObserversCount() === 0 && ((found.state.data as Loaded<unknown> | undefined)?.pages.length ?? 0) > 1) shorten();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, hash, shorten],
  );

  const { refetch } = query;
  const refresh = useCallback(() => {
    shorten();
    return refetch();
  }, [shorten, refetch]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => flatten(query.data?.pages, idOf), [query.data]);
  return { ...query, data, refetch: refresh };
}

/** A search field's text once the typing has paused, so a word is one question to the server and not one per letter. */
export function useSettled(value: string, delayMs = 350): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
