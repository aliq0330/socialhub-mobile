import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Person, RoomMessage } from '../../engine/types.ts';

/** The written chat of a match against the computer: it lives in this phone's memory until the practice is left. Nothing is sent and nothing is stored. */
export interface LocalTalk {
  lines: StoreApi<RoomMessage[]>;
  say(me: Person, body: string): void;
}

/** More than this nobody scrolls back to. */
export const LOCAL_LINES = 100;

export function createLocalTalk(now: () => number = Date.now): LocalTalk {
  const lines = createStore<RoomMessage[]>(() => []);
  let id = 0;
  return {
    lines,
    say(me, body) {
      id += 1;
      const line: RoomMessage = { id, user: me, userId: me.id, body, createdAt: new Date(now()).toISOString(), mine: true, note: null };
      lines.setState((x) => [...x, line].slice(-LOCAL_LINES), true);
    },
  };
}
