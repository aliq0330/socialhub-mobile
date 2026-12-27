import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { PlaceContext } from '@/features/world';

import type { PlaceResult } from '../services/placesService';

export const placeKey = (what: string, room: string) => ['places', what, room] as const;

/**
 * One answer of the server about the place (its tables, its music, its film): asked again when the server says that something has changed, and slowly by
 * itself, because a hint can get lost. Nothing is asked while another screen covers the room, or in the demo.
 */
export function usePlaceState<T>(c: PlaceContext, what: string, ask: (room: string) => Promise<PlaceResult<T>>, every: number, hints: readonly string[]): { data: T | undefined; put: (v: T) => void; again: () => void } {
  const client: QueryClient = useQueryClient();
  const key = placeKey(what, c.room.room.id);
  const on = c.live && c.room.room.id !== '' && c.covered !== true;
  const q = useQuery({
    queryKey: key,
    enabled: on,
    refetchInterval: every,
    staleTime: 2000,
    retry: false,
    queryFn: async () => {
      const r = await ask(c.room.room.id);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
  });
  const { n, what: news } = c.news;
  const mine = hints.includes(news);
  useEffect(() => {
    if (on && mine && n > 0) void client.invalidateQueries({ queryKey: key });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new hint asks again
  }, [n, on]);
  return { data: q.data, put: (v) => client.setQueryData(key, v), again: () => void client.invalidateQueries({ queryKey: key }) };
}
