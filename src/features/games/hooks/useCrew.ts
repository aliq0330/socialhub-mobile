import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { ROUTES } from '@/core/config';
import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';

import { useCrewLine } from '../crew/crewVoice';
import { NO_CREWS, crewOpens, type CrewAction, type CrewState } from '../engine/crews';
import { gamesService } from '../services';
import { gameKeys, unwrap } from './gameQueries';

/** Matches this phone has opened by itself already: going back out of one does not lead in again. */
const opened = new Set<string>();

/** How often the group is asked for: often while a rival is looked for (asking is what looks), seldom while its news come by themselves, now and then for an invitation. */
const pace = (s: CrewState | undefined, live: boolean): number | false => (!s ? 30_000 : !s.available ? false : s.crew ? (s.crew.searching ? 2_500 : live ? 12_000 : 4_000) : 30_000);

/**
 * My group (docs/GAME-GROUPS.md). Only the page in front asks; when a match has been found it opens the room, for everybody of the group at about the
 * same time (`before` puts a screen that was turned upright first). `act` answers with an error text or null.
 */
export function useCrew(before?: () => void) {
  const me = useCurrentUserId();
  const enabled = !!me && me !== DEMO_USER_ID && gamesService.source !== 'unavailable';
  const focused = useIsFocused();
  const client = useQueryClient();
  const live = useCrewLine((s) => s.live);
  const [busy, setBusy] = useState<CrewAction['type'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What was tried when `error` came. */
  const [failed, setFailed] = useState<CrewAction['type'] | null>(null);
  const query = useQuery({
    queryKey: gameKeys.crew(), queryFn: async () => unwrap(await gamesService.crew()), enabled: enabled && focused, staleTime: 2_000,
    refetchInterval: (q) => pace(q.state.data, live),
  });
  // the voice of the group and its chat follow what this page knows
  const seen = query.data;
  useEffect(() => { if (seen?.available) client.setQueryData(gameKeys.crewGlance(), seen); }, [seen, client]);
  const state = enabled ? query.data ?? NO_CREWS : NO_CREWS;

  useEffect(() => {
    if (!focused) return;
    const room = crewOpens(state, opened);
    if (!room) return;
    opened.add(room + state.crew!.room!.at);
    before?.();
    router.push(ROUTES.gameRoom(room));
  }, [state, focused, before]);

  const act = useCallback(async (action: CrewAction): Promise<boolean> => {
    setBusy(action.type);
    setError(null);
    // an older answer on its way must not undo what this one says
    await client.cancelQueries({ queryKey: gameKeys.crew() });
    const r = await gamesService.crewDo(action);
    setBusy(null);
    if (r.ok) client.setQueryData(gameKeys.crew(), r.value);
    else {
      setError(r.error.message);
      setFailed(action.type);
      void client.invalidateQueries({ queryKey: gameKeys.crew() });
    }
    return r.ok;
  }, [client]);

  return { state, me, act, busy, error, failed, loading: enabled && query.isLoading };
}
