import { createContext, useContext } from 'react';
import { useStore } from 'zustand';

import type { Person, RoomMessage } from '../../engine/types';
import { useRoomChat } from '../../hooks/gameQueries';
import { gamesService } from '../../services';

import { createLocalTalk, type LocalTalk } from './local';

/** Set by the desk of a match against the computer: what is written there stays on the phone. */
export const LocalTalkContext = createContext<{ talk: LocalTalk; me: Person } | null>(null);
export const useLocalTalk = () => useContext(LocalTalkContext);

const NOTHING = createLocalTalk().lines;

interface MatchLines {
  /** Undefined until the server has answered. */
  lines: RoomMessage[] | undefined;
  error: string | null;
  /** Null = written; otherwise why not. */
  say(body: string, clientId: string): Promise<{ code: string; message: string } | null>;
  /** Against the computer: nobody reads it and it is kept nowhere. */
  local: boolean;
}

/** The written chat of this match, wherever it is kept: every chat of a game reads and writes through here, so that a practice never reaches the server. */
export function useMatchChat(roomId: string, open: boolean, every?: number | false): MatchLines {
  const own = useLocalTalk();
  const mine = useStore(own?.talk.lines ?? NOTHING);
  const server = useRoomChat(roomId, open && !own, every);
  if (own) return { lines: mine, error: null, say: async (body) => { own.talk.say(own.me, body); return null; }, local: true };
  return {
    lines: server.data,
    error: server.isError ? server.error.message : null,
    say: async (body, clientId) => {
      const r = await gamesService.say(roomId, body, clientId);
      if (!r.ok) return r.error;
      void server.refetch();
      return null;
    },
    local: false,
  };
}
