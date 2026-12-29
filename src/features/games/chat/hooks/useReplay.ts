import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Person, RoomSnapshot } from '../../engine/types';
import { refereeGame } from '../../games/referees';
import { createReplay, REPLAY_START, skipTo } from '../engine/tape';
import { pictureSnapshot, type WatchedTape } from '../engine/wire';

const STEP_MS = 60;
/** After the last move the picture stays this long before the round counts as seen. */
const TAIL_MS = 3500;

/**
 * Somebody's finished round once more: the same engine with the same chance and their moves at their moments, on the phone. The times in which they
 * were only thinking are left out.
 */
export function useReplay(watched: WatchedTape | undefined): { snapshot: RoomSnapshot | null; offset: number; ended: boolean; again(): void } {
  const [round, setRound] = useState(0);
  const [state, setState] = useState<{ snapshot: RoomSnapshot; offset: number } | null>(null);
  const [ended, setEnded] = useState(false);
  const person = useMemo<Person | null>(() => (watched ? (watched.person ?? { id: watched.userId, username: '', displayName: null, avatarUrl: null }) : null), [watched]);
  const at = useRef(0);
  useEffect(() => {
    const game = watched ? refereeGame(watched.tape.gameId) : null;
    if (!watched || !person || !game) return;
    const replay = createReplay(game, watched.userId, watched.tape);
    let version = 0;
    let last: unknown = null;
    let since = 0;
    let real = Date.now();
    at.current = 0;
    setEnded(false);
    const show = (offset: number) => {
      const step = replay.at(at.current);
      if (step === last) return;
      last = step;
      since = at.current;
      version += 1;
      setState({
        offset,
        snapshot: pictureSnapshot(`replay-${round}`, watched.tape.gameId, watched.tape.settings, person, [person], {
          players: [watched.userId], phase: step.phase, round: step.round, version, deadline: step.deadline === null ? null : new Date(step.deadline).toISOString(), startedAt: new Date(REPLAY_START).toISOString(),
          scores: step.state.scores, view: step.state.views[watched.userId], done: step.done,
        }),
      });
    };
    show(real - REPLAY_START);
    const id = setInterval(() => {
      const now = Date.now();
      // A phone that was busy or asleep goes on where it stood.
      at.current += Math.min(400, now - real);
      real = now;
      const to = skipTo(at.current, since, replay.next());
      const jumped = to !== at.current;
      at.current = to;
      const offset = now - (REPLAY_START + at.current);
      show(offset);
      if (jumped) setState((s) => (s ? { ...s, offset } : s));
      if (replay.next() === null && at.current > Math.max(replay.length, since) + TAIL_MS) {
        setEnded(true);
        clearInterval(id);
      }
    }, STEP_MS);
    return () => clearInterval(id);
  }, [watched, person, round]);
  return { snapshot: state?.snapshot ?? null, offset: state?.offset ?? 0, ended, again: useCallback(() => setRound((n) => n + 1), []) };
}
