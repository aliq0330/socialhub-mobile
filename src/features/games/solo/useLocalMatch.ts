import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { GameAction, Person, RoomSnapshot } from '../engine/types';
import { refereeGame } from '../games/referees';
import { createLocalMatch, type LocalMatch } from '../referee/local';
import type { BotLevel } from '../referee/types';

export interface LocalSetup {
  gameId: string;
  me: Person;
  bots: readonly { person: Person; level: BotLevel }[];
  settings: Record<string, string | number>;
  clock: boolean;
}

const STEP_MS = 150;

/** Runs a match against the computer: the referee on the phone, its clock (which stands still in the background) and the computers' moves. */
export function useLocalMatch(setup: LocalSetup | null): { snapshot: RoomSnapshot | null; offset: number; act(action: GameAction): Promise<string | null> } {
  const match = useRef<LocalMatch | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const game = setup ? refereeGame(setup.gameId) : null;
    if (!setup || !game) {
      match.current = null;
      setSnapshot(null);
      return;
    }
    const m = createLocalMatch({ game, me: setup.me, bots: setup.bots, settings: setup.settings, clock: setup.clock, rand: Math.random });
    match.current = m;
    let last = Date.now();
    setOffset(last - m.now());
    setSnapshot(m.snapshot());
    const id = setInterval(() => {
      const now = Date.now();
      const passed = now - last;
      last = now;
      // The phone slept or was busy: that time does not count against the player.
      const lost = passed > 1500 || AppState.currentState === 'background';
      const changed = m.advance(lost ? 0 : passed);
      if (lost) setOffset(now - m.now());
      if (changed) setSnapshot(m.snapshot());
      if (m.snapshot().room.status !== 'in_progress') clearInterval(id);
    }, STEP_MS);
    return () => clearInterval(id);
  }, [setup]);

  const act = useCallback(async (action: GameAction): Promise<string | null> => {
    const m = match.current;
    if (!m) return 'not_in_progress';
    const code = m.act(action as { type: string; [key: string]: unknown });
    setSnapshot(m.snapshot());
    return code;
  }, []);
  return { snapshot, offset, act };
}
