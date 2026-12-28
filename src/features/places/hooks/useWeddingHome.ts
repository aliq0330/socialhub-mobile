import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useCurrentUserId } from '@/features/account/public';
import { useRefreshEconomy } from '@/features/rewards';

import { weddings, type PlaceResult } from '../services/placesService';

const KEY = 'weddings';
async function value<T>(r: Promise<PlaceResult<T>>): Promise<T> {
  const x = await r;
  if (!x.ok) throw new Error(x.message);
  return x.value;
}

/** Proposals, my couple, my wedding, my invitations. */
export function useWeddingHome(enabled = true) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [KEY, 'home', me ?? ''], enabled: enabled && !!me, staleTime: 15_000, refetchInterval: 45_000, retry: false, queryFn: () => value(weddings.home()) });
}
export function useCandidates(enabled: boolean) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [KEY, 'friends', me ?? ''], enabled: enabled && !!me, staleTime: 30_000, retry: false, queryFn: () => value(weddings.friends()) });
}
/** What a profile shows. Nothing where the server does not know weddings yet. */
export function useCoupleOf(userId: string) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [KEY, 'couple', me ?? '', userId], enabled: !!me, staleTime: 5 * 60_000, retry: false, queryFn: () => value(weddings.coupleOf(userId)) });
}

/** One action at a time: what it says when it fails, and everything asked again when it is done. */
export function useWeddingAction() {
  const client = useQueryClient();
  const refresh = useRefreshEconomy();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async <T>(name: string, act: () => Promise<PlaceResult<T>>): Promise<{ value: T } | { code: string }> => {
      setBusy(name);
      setError(null);
      const r = await act();
      setBusy(null);
      if (!r.ok) setError(r.message);
      if (r.ok || r.code !== 'network') {
        void client.invalidateQueries({ queryKey: [KEY] });
        refresh();
      }
      return r.ok ? { value: r.value } : { code: r.code };
    },
    [client, refresh],
  );
  /** Into the hall: the couple opens it, everybody else comes in, as a spectator when every place is taken. */
  const enter = useCallback(
    async (wedding: string) => {
      let watch = false;
      const r = await run(`enter:${wedding}`, async () => {
        const inside = await weddings.enter(wedding);
        watch = !inside.ok && inside.code === 'room_full';
        return watch ? weddings.watch(wedding) : inside;
      });
      if ('value' in r && r.value) router.push({ pathname: ROUTES.worldJoin(r.value), params: watch ? { watch: '1' } : {} });
    },
    [run],
  );
  return { busy, error, clear: () => setError(null), run, enter };
}
