import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { rememberFace } from '@/core/faces';

import type { Participant } from '../engine/types';
import { gamesService } from '../services';

import { gameKeys, unwrap } from './gameQueries';

/**
 * The faces of everybody in my room. Lists elsewhere only know the faces of people whose profile I may see; whoever plays together sees each other as they
 * are, friends or not. Kept for the whole app, so the match, its chat and its results have them too. Asked again when somebody new comes.
 */
export function useRoomFaces(roomId: string, people: readonly Participant[] | undefined): void {
  const ids = (people ?? []).map((p) => p.userId).sort().join();
  const q = useQuery({ queryKey: gameKeys.roomFaces(roomId, ids), queryFn: async () => unwrap(await gamesService.roomFaces(roomId)), enabled: roomId !== '' && ids.includes(','), staleTime: Infinity, retry: 1 });
  useEffect(() => { for (const [id, face] of Object.entries(q.data ?? {})) rememberFace(id, face); }, [q.data]);
}
