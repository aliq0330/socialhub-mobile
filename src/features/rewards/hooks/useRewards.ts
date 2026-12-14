import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';

import { demoRewardsSummary, ownedItemIds } from '../engine/mappers';
import { rewardsService } from '../services/rewardsService';
import { economyService } from '../services/economyService';
import type { RewardsSummary } from '../types';

export const rewardsKeys = {
  all: ['rewards'] as const,
  summary: (user: string | null) => [...rewardsKeys.all, 'summary', user ?? 'none'] as const,
};

/** Real progress for a signed-in user; demo numbers (marked) without an account or without a backend. */
function useRewardsUser(): { user: string | null; live: boolean } {
  const user = useCurrentUserId();
  return { user, live: !!rewardsService && !!user && user !== DEMO_USER_ID };
}

export function useRewardsSummary() {
  const { user, live } = useRewardsUser();
  return useQuery<RewardsSummary>({
    queryKey: rewardsKeys.summary(live ? user : null),
    queryFn: () => (live && rewardsService ? rewardsService.getSummary() : Promise.resolve(demoRewardsSummary())),
    staleTime: 30_000,
  });
}

/** The achievements of the summary (same query). */
export function useAchievements() {
  const q = useRewardsSummary();
  return { ...q, data: q.data?.achievements };
}

/**
 * Which reward items I own (empty while loading, in demo, on error or offline: locked content stays locked). `ready` once the
 * request is answered either way.
 */
export function useOwnedRewardItems(): { owned: Set<string>; summary: RewardsSummary | undefined; live: boolean; ready: boolean } {
  const { user, live } = useRewardsUser();
  const q = useRewardsSummary();
  // Racing cars, wheels, liveries ... (phase 8) come from the item tables; the phase-6 summary only knows the paints (same ids).
  const items = useQuery({
    queryKey: ['economy', 'items', user ?? 'none', 'racing'],
    queryFn: () => (economyService ? economyService.items('racing') : Promise.reject(new Error('not_configured'))),
    enabled: live && !!economyService,
    staleTime: 20_000,
    retry: false,
  });
  const ids = live ? ownedItemIds(q.data) : null;
  const more = (items.data?.items ?? []).filter((i) => i.owned).map((i) => i.id);
  const key = [...new Set([...(ids ?? []), ...more])].sort().join(',');
  // A stable Set while the owned ids do not change (it is a dependency of effects).
  const owned = useMemo(() => new Set(key ? key.split(',') : []), [key]);
  return { owned, summary: q.data, live, ready: !q.isPending && (!live || !economyService || !items.isPending) };
}

/** Spends coins on an item (the server checks level and coins); refreshes the summary afterwards. */
export function useUnlockReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => {
      if (!rewardsService) throw new Error('not_configured');
      const r = await rewardsService.unlock(itemId);
      if (!r.ok) throw new Error(r.error.message);
      return r.value;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['economy'] });
      return qc.invalidateQueries({ queryKey: rewardsKeys.all });
    },
  });
}

/** For other modules: call after something that may have earned rewards (e.g. a race completed). */
export function useRefreshRewards(): () => void {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: rewardsKeys.all });
    void qc.invalidateQueries({ queryKey: ['economy'] });
  }, [qc]);
}
