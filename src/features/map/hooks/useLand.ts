import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useWorldContext } from '@/features/world';
import { newId } from '@/shared/utils/id';

import type { LandMap, MyLand, Neighbour, StyleId } from '../engine/land';
import { landServiceFor, type LandErrorCode, type LandLook, type LandResult } from '../services';

export class LandError extends Error {
  readonly code: LandErrorCode;
  constructor(code: LandErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
export async function need<T>(p: Promise<LandResult<T>>): Promise<T> {
  const r = await p;
  if (r.ok) return r.value;
  throw new LandError(r.code, r.message);
}

/** The land on the map: what is open and taken, my plot, and what can be done with it. `near`: the neighbourhoods somebody looks at from close by; only these are read in detail. */
export function useLand(near: readonly string[], focused: boolean) {
  const { live, me } = useWorldContext();
  const qc = useQueryClient();
  const service = landServiceFor(live, me.userId);
  const all = useMemo(() => ['land', live, me.userId] as const, [live, me.userId]);
  const land = useQuery<LandMap>({
    queryKey: [...all, 'map'],
    queryFn: () => need(service.map()),
    enabled: focused,
    staleTime: 30_000,
    refetchInterval: focused ? 90_000 : false,
    retry: (n, e) => n < 2 && !(e instanceof LandError && e.code === 'missing'),
  });
  const details = useQueries({
    queries: near.map((id) => ({
      queryKey: [...all, 'area', id],
      queryFn: () => need(service.area(id)),
      enabled: focused && land.isSuccess,
      staleTime: 25_000,
      refetchInterval: focused ? 45_000 : (false as const),
    })),
    combine: (r) => r.map((q) => q.data),
  });
  // a neighbourhood that was read once keeps its houses while the camera is elsewhere
  const kept = useRef(new Map<string, readonly Neighbour[]>());
  const homes = useMemo(() => {
    near.forEach((id, i) => {
      const d = details[i];
      if (d) kept.current.set(id, d);
    });
    return new Map(kept.current);
  }, [details, near]);
  useEffect(() => () => kept.current.clear(), [service]);

  const settle = useCallback(
    (next: LandMap) => {
      qc.setQueryData([...all, 'map'], next);
      void qc.invalidateQueries({ queryKey: [...all, 'area'] });
      // coins may have been spent
      void qc.invalidateQueries({ queryKey: ['economy'] });
    },
    [qc, all],
  );
  /** Somebody was faster, or a price has changed: what is shown must be read again. */
  const stale = useCallback(() => void qc.invalidateQueries({ queryKey: all }), [qc, all]);
  // one request per decision: the same one again after a lost answer, a new one for the next plot
  const request = useRef({ of: '', id: '' });
  const requestFor = (of: string) => {
    if (request.current.of !== of) request.current = { of, id: newId() };
    return request.current.id;
  };
  const done = () => void (request.current = { of: '', id: '' });

  const take = useMutation({
    mutationFn: (v: { area: string; no: number; expected: number; hide: boolean | null }) => need(service.take(v.area, v.no, requestFor(`${v.area}:${v.no}:${v.expected}`), v.expected, v.hide)),
    onSuccess: (next) => {
      done();
      settle(next);
    },
    onError: (e) => {
      if (!(e instanceof LandError && e.code === 'network')) stale();
    },
  });
  const buyStyle = useMutation({
    mutationFn: async (v: { id: StyleId; expected: number }) => {
      settle(await need(service.buyStyle(v.id, requestFor(`${v.id}:${v.expected}`), v.expected)));
      done();
      return need(service.look({ style: v.id }));
    },
    onSuccess: (mine) => put(mine),
    onError: stale,
  });
  const put = (mine: MyLand) => {
    qc.setQueryData<LandMap>([...all, 'map'], (old) => old && { ...old, mine });
    void qc.invalidateQueries({ queryKey: [...all, 'area', mine.area] });
  };
  const look = useMutation({ mutationFn: (c: LandLook) => need(service.look(c)), onSuccess: put });
  const leave = useMutation({ mutationFn: () => need(service.leave()), onSuccess: settle });

  return { live, kind: service.kind, land: land.data, homes, take, buyStyle, look, leave, all, settle, stale };
}
export type Land = ReturnType<typeof useLand>;
