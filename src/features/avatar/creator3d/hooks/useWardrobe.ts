import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useCurrentUserId } from '@/features/account/public';

import { BOUTIQUE } from '../engine/boutique';
import type { ClothId } from '../engine/types';
import { wardrobeService, type Bought } from '../services/wardrobeService';

const keyOf = (userId: string | null) => ['avatar', 'wardrobe', userId ?? ''];

/** Which clothes cost coins, which of them are mine. */
export function useWardrobe() {
  const userId = useCurrentUserId();
  const client = useQueryClient();
  const q = useQuery({ queryKey: keyOf(userId), enabled: !!userId, staleTime: 5 * 60_000, queryFn: () => wardrobeService.mine() });
  const data = q.data ?? null;
  const set = useCallback((b: Bought) => client.setQueryData(keyOf(userId), b), [client, userId]);
  return {
    /** What a garment costs me now: null when it is free or already mine. */
    priceOf: useCallback((id: ClothId): number | null => (BOUTIQUE[id] === undefined || data?.owned.includes(id) ? null : (data?.prices[id] ?? BOUTIQUE[id]!)), [data]),
    /** The shop is known to be missing: its clothes are not shown. */
    closed: q.isSuccess && data === null,
    set,
    refetch: q.refetch,
  };
}
