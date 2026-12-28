import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { create } from 'zustand';

import { useT, useTDynamic } from '@/core/i18n';
import { useCurrentUserId } from '@/features/account/public';

import { PairFailure, pairService } from '../services/pairService';

const KEY = ['avatar', 'pair'] as const;

/** Asked again when the page comes to the front: an answer may have arrived meanwhile. */
function useAgainInFront(q: { refetch: () => unknown; isStale: boolean; isFetched: boolean }) {
  const { refetch, isStale, isFetched } = q;
  useFocusEffect(
    useCallback(() => {
      if (isFetched && isStale) refetch();
      // only when the page comes to the front, not when the data grows old in front of it
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
}

/** With whom I stand, who asks me, whom I asked. `data` is null where the server knows no pairs. */
export function usePairHome() {
  const me = useCurrentUserId();
  const q = useQuery({ queryKey: [...KEY, 'home', me ?? ''], enabled: !!me, staleTime: 15_000, retry: false, queryFn: () => pairService.home() });
  useAgainInFront(q);
  return q;
}
export function usePairOf(userId: string) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...KEY, 'of', me ?? '', userId], enabled: !!me, staleTime: 60_000, retry: false, queryFn: () => pairService.of(userId) });
}
export function useMayPair(userId: string, enabled: boolean) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...KEY, 'may', me ?? '', userId], enabled: enabled && !!me && me !== userId, staleTime: 60_000, retry: false, queryFn: () => pairService.may(userId) });
}
export function usePairFriends(enabled: boolean) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...KEY, 'friends', me ?? ''], enabled: enabled && !!me, staleTime: 30_000, retry: false, queryFn: () => pairService.friends() });
}

/** One step (ask, answer, end); afterwards everything about pairs is asked again, also after a refusal (the page was out of date then). */
export function usePairAction() {
  const t = useT();
  const td = useTDynamic();
  const client = useQueryClient();
  const m = useMutation({ mutationFn: (act: () => Promise<unknown>) => act(), onSettled: () => client.invalidateQueries({ queryKey: KEY }) });
  const code = m.error instanceof PairFailure ? m.error.code : m.error ? 'unknown' : null;
  const known = ['not_friends', 'bond_too_low', 'pair_mine', 'pair_taken', 'pair_open', 'pair_waiting', 'not_found', 'rate_limited'];
  return {
    run: m.mutate,
    busy: m.isPending,
    reset: m.reset,
    error: code === null ? null : known.includes(code) ? td(`avatarCreator.pair.errors.${code}`) : code === 'network' ? t('common.shared.checkConnectionTryAgain') : t('common.shared.somethingWentWrongPleaseTry'),
  };
}

/** While a sheet shows two avatars, the page under it draws none: four characters at once are too much for a phone. */
const usePreview = create<{ open: number }>(() => ({ open: 0 }));
export const useHeroRests = () => usePreview((s) => s.open > 0);
export function useRestHero() {
  useEffect(() => {
    usePreview.setState((s) => ({ open: s.open + 1 }));
    return () => usePreview.setState((s) => ({ open: s.open - 1 }));
  }, []);
}

