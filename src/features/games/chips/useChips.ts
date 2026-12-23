import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { create } from 'zustand';

import { useCurrentUserId } from '@/features/account/public';

import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gamesService } from '../services';

import { chosenTable, hasChips } from './engine';

/** My chips in one game. `data` is null for a game without chips, and while the server does not know chips yet: the screens then show only friendly tables. */
export function useChips(gameId: string) {
  const enabled = useCurrentUserId() !== null && hasChips(gameId);
  return useQuery({ queryKey: gameKeys.chips(gameId), queryFn: async () => unwrap(await gamesService.chipsMe(gameId)), enabled, staleTime: 5_000, retry: 1 });
}

/** The free chips: one tap, the new balance goes straight to the screen. */
export function useFreeChips(gameId: string) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const take = useCallback(async () => {
    setBusy(true);
    setError(null);
    const r = await gamesService.chipsFree(gameId);
    setBusy(false);
    if (r.ok) {
      if (r.value) client.setQueryData(gameKeys.chips(gameId), r.value);
      void client.invalidateQueries({ queryKey: [...gameKeys.all, 'chip-room'] });
      return true;
    }
    setError(r.error.message);
    void client.invalidateQueries({ queryKey: gameKeys.chips(gameId) });
    return false;
  }, [client, gameId]);
  return { take, busy, error };
}

/** Entry, pot and who is short in a waiting room. `people` = who sits there: the answer is read again when somebody comes or goes. */
export function useChipRoom(roomId: string, stake: number, people: string) {
  return useQuery({
    queryKey: [...gameKeys.chipRoom(roomId), people], queryFn: async () => unwrap(await gamesService.chipsRoom(roomId)), enabled: stake > 0, staleTime: 2_000, refetchInterval: 10_000,
    placeholderData: (before) => before,
  });
}

/** What everybody got in a match. Asks again while the pot is still on the table. */
export function useChipMatch(matchId: string | null, on: boolean) {
  return useQuery({
    queryKey: gameKeys.chipMatch(matchId ?? ''), queryFn: async () => unwrap(await gamesService.chipsMatch(matchId!)), enabled: on && !!matchId, staleTime: 60_000,
    refetchInterval: (q) => (q.state.data?.status === 'held' && q.state.dataUpdateCount < 10 ? 2_000 : false),
  });
}

interface Choice {
  tables: Readonly<Record<string, number>>;
  choose(gameId: string, stake: number): void;
}
const useChoice = create<Choice>((set) => ({
  tables: {},
  choose: (gameId, stake) => set((s) => ({ tables: { ...s.tables, [gameId]: stake } })),
}));

/** The table chosen on a game's page, kept while the app is open. 0 = the friendly one. */
export function useTableChoice(gameId: string): { stake: number; choose: (stake: number) => void } {
  const me = useChips(gameId).data ?? null;
  const wish = useChoice((s) => s.tables[gameId]);
  const choose = useChoice((s) => s.choose);
  return { stake: chosenTable(gameId, me, wish ?? null), choose: (stake) => choose(gameId, stake) };
}
