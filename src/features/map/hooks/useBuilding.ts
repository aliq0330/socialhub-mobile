import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { newId } from '@/shared/utils/id';

import type { BuildingDetail } from '../engine/buildingDetail';
import { buildingServiceFor, landFailure, type BuildingDraft, type BuildingService, type LandResult } from '../services';
import { LandError, need, type Land } from './useLand';

/** Everything that can be done in and around an apartment building. `id`: the one whose sheet is open. */
export function useBuilding(land: Land, id: string | null) {
  const service = buildingServiceFor(land.live);
  const detail = useQuery<BuildingDetail>({
    queryKey: [...land.all, 'building', id],
    queryFn: () => need(service!.get(id!)),
    enabled: service !== null && id !== null,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
  const run = <T>(work: (s: BuildingService) => Promise<LandResult<T>>): Promise<T> => need(service ? work(service) : Promise.resolve(landFailure('not_signed_in')));
  // everything on the map may look different afterwards
  const after = { onSettled: land.stale };
  // one request per decision: sent again after a lost answer, a new one for another floor
  const request = useRef({ of: '', id: '' });
  const requestFor = (of: string) => {
    if (request.current.of !== of) request.current = { of, id: newId() };
    return request.current.id;
  };

  const found = useMutation({ mutationFn: (v: { draft: BuildingDraft; community: string | null }) => run((s) => s.create(v.draft, v.community)), ...after });
  const change = useMutation({ mutationFn: (c: Partial<BuildingDraft>) => run((s) => s.change(id!, c)), ...after });
  const dress = useMutation({ mutationFn: (look: { balcony?: number; windows?: number }) => run((s) => s.dress(look)), ...after });
  const invite = useMutation({ mutationFn: (person: string) => run((s) => s.invite(id!, person)), ...after });
  const ask = useMutation({ mutationFn: (floor: number | null) => run((s) => s.ask(id!, floor)), ...after });
  const answer = useMutation({ mutationFn: (v: { person: string; yes: boolean }) => run((s) => s.answer(id!, v.person, v.yes)), ...after });
  const decline = useMutation({ mutationFn: () => run((s) => s.decline(id!)), ...after });
  const vote = useMutation({ mutationFn: (v: { floor: number; since: string; out: boolean }) => run((s) => s.vote(v.floor, v.since, v.out)), ...after });
  const chat = useMutation({ mutationFn: (title: string) => run((s) => s.chat(title)) });
  const handOver = useMutation({ mutationFn: (person: string) => run((s) => s.handOver(person)), ...after });
  // the answer is the whole map
  const settled = { onSuccess: land.settle, onSettled: land.stale };
  const changeFloor = useMutation({ mutationFn: (floor: number) => run((s) => s.changeFloor(floor)), ...settled });
  const dissolve = useMutation({ mutationFn: () => run((s) => s.dissolve()), ...settled });
  const moveIn = useMutation({
    mutationFn: (v: { floor: number; expected: number; hide: boolean | null }) => run((s) => s.moveIn(id!, v.floor, requestFor(`${id}:${v.floor}:${v.expected}`), v.expected, v.hide)),
    onSuccess: (next) => {
      request.current = { of: '', id: '' };
      land.settle(next);
      land.stale();
    },
    onError: (e) => {
      if (!(e instanceof LandError && e.code === 'network')) land.stale();
    },
  });
  // an error belongs to the building in which it happened
  const all = useRef([change, dress, invite, ask, answer, decline, vote, chat, moveIn, handOver, changeFloor, dissolve]);
  useEffect(() => {
    all.current = [change, dress, invite, ask, answer, decline, vote, chat, moveIn, handOver, changeFloor, dissolve];
  });
  useEffect(() => () => all.current.forEach((m) => (m.isError ? m.reset() : undefined)), [id]);
  return { possible: service !== null, detail: detail.data ?? null, failed: detail.error, found, change, dress, invite, ask, answer, decline, vote, chat, moveIn, handOver, changeFloor, dissolve };
}
export type BuildingActions = ReturnType<typeof useBuilding>;
