import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useMemo, useRef } from 'react';

import { useWorldContext } from '@/features/world';
import { supabase } from '@/services/supabase/client';
import { seenAnswers } from '@/shared/utils/seen';

import { keepPlaces, streetOf, type Street } from '../engine/street';
import { fetchStreet } from '../services/streetService';

/** My street: my home and my friends' homes. Asked again every minute while the Home tab is in view. */
export function useStreet() {
  const { live, me } = useWorldContext();
  const focused = useIsFocused();
  const q = useQuery<Street>({
    queryKey: ['street', live, me.userId],
    queryFn: () => (live && supabase ? fetchStreet(supabase, seenAnswers) : Promise.resolve(streetOf(null))),
    enabled: focused,
    staleTime: 20_000,
    refetchInterval: focused && live ? 60_000 : false,
  });
  // nobody's house moves while somebody looks at the street
  const places = useRef<{ of: string; ids: readonly string[] }>({ of: '', ids: [] });
  const street = useMemo(() => {
    if (!q.data) return undefined;
    if (places.current.of !== me.userId) places.current = { of: me.userId, ids: [] };
    const friends = keepPlaces(places.current.ids, q.data.friends);
    places.current.ids = friends.map((f) => f.id);
    return { ...q.data, friends };
  }, [q.data, me.userId]);
  return { street, live, me, focused, failed: q.isError && !q.data, retry: () => void q.refetch() };
}
