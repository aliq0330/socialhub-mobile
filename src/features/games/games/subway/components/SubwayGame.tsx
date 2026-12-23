import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, type MutableRefObject } from 'react';

import { Rival } from '../engine/race';
import type { RiderId, RunSetup } from '../engine/rules';
import { INTRO, Session, type RunResult } from '../engine/session';
import type { EventType, Run } from '../engine/sim';
import { eventReader, frameOf, showHud } from '../hud';
import type { HeldButtons, TapButton } from './SubwayControls';
import { SubwaySurface, type Draw, type GameStatus } from './SubwaySurface';

/** The display gets new numbers at most this often (the 3D view itself draws every frame). */
const HUD_INTERVAL_MS = 100;

export type { GameStatus };
export type RideSound = EventType | 'count' | 'go';

export interface SubwayGameHandle {
  /** The camera flies in, 3-2-1, and off. */
  start(setup: RunSetup): void;
  home(): void;
  tap(button: TapButton): void;
  setPaused(paused: boolean): void;
  /** The input tape of the run that just finished (for the server's leaderboard), or null. */
  tape(): number[] | null;
}

interface Props {
  /** The course on the home page and the riders of the next run. */
  setup: RunSetup;
  rider: RiderId;
  rival: RiderId;
  held: MutableRefObject<HeldButtons>;
  resting: boolean;
  hints: boolean;
  onMode: (mode: Session['mode']) => void;
  onResult: (result: RunResult) => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** Once per frame, for the sounds. */
  onFrame: (now: number, run: Run) => void;
  onSound: (sound: RideSound, run: Run) => void;
  /** Bumped to rebuild after an error. */
  attempt: number;
}

/**
 * Rüzgâr Kuryeleri alone: the 3D view (`SubwaySurface`) and the `Session` that runs the simulation at a fixed 120 Hz. Touch buttons are written into
 * `held`; the numbers of the display go through `hud.ts`, so nothing here draws the screen again during a run.
 */
export const SubwayGame = forwardRef<SubwayGameHandle, Props>(function SubwayGame(props, ref) {
  const { setup, rider, rival, resting, attempt } = props;
  const session = useRef<Session | null>(null);
  session.current ??= new Session(setup);
  const paused = useRef(false);
  const cb = useRef(props);
  cb.current = props;
  const seen = useRef({ hud: 0, mode: 'home' as Session['mode'], count: null as number | null });
  const read = useMemo(eventReader, []);
  const film = useRef<{ of: RunSetup; rival: Rival; time: number } | null>(null);

  // Another course on the home page: its own road under the film.
  const s = session.current;
  if (s.mode === 'home' && (s.setup.course !== setup.course || s.setup.level !== setup.level)) { s.setup = setup; s.home(); }

  useImperativeHandle(ref, () => ({
    start: (next) => { session.current!.start(next); seen.current.hud = 0; },
    home: () => { session.current!.home(); seen.current.hud = 0; },
    tap: (button) => session.current!.press(button),
    setPaused: (p) => { paused.current = p; },
    tape: () => session.current!.tape(),
  }));

  const tick = useCallback((now: number, dt: number, draw: Draw): boolean => {
    const game = session.current!;
    const { held, hints, onMode, onResult, onFrame, onSound } = cb.current;
    // Nothing runs while paused, and the first frame after it never carries the missed time.
    if (paused.current) return false;
    const h = held.current;
    game.advance(dt, { steer: (h.right ? 1 : 0) - (h.left ? 1 : 0) });
    const { run, mode } = game;
    if (mode === 'home') {
      // The film: the game's own rider goes through the chosen world again and again.
      let f = film.current;
      if (!f || f.of !== game.setup || f.rival.run.finish !== undefined) film.current = f = { of: game.setup, rival: new Rival(game.setup), time: 6 };
      f.time += Math.min(0.12, dt);
      f.rival.to(Math.floor(f.time * 120));
      draw(f.rival.run, { shot: 'home', rest: f.time - f.rival.run.time });
    }
    else if (mode === 'intro') draw(run, { shot: 'intro', intro: game.intro, introLength: INTRO, rival: game.rival.run });
    else draw(run, { rest: game.ride.rest, rival: game.rival.run });
    const count = game.countdown();
    if (count !== seen.current.count) {
      seen.current.count = count;
      seen.current.hud = 0;
      if (count !== null && mode !== 'home') onSound(count > 0 ? 'count' : 'go', run);
    }
    read(run, (type) => onSound(type, run));
    onFrame(now, run);
    if (mode !== seen.current.mode) {
      seen.current.mode = mode;
      seen.current.hud = 0;
      onMode(mode);
      if (mode === 'result') onResult(game.result());
    }
    if (now - seen.current.hud > HUD_INTERVAL_MS) {
      seen.current.hud = now;
      showHud(frameOf(run, { mode, count, rival: Math.min(1, game.rival.run.s / run.course.length), lives: true, hints }));
    }
    return true;
  }, [read]);

  const first = useCallback(() => session.current!.run, []);
  const ready = useCallback(() => {}, []);
  const status = useCallback((x: GameStatus, e: string | null) => cb.current.onStatus(x, e), []);
  return <SubwaySurface course={setup.course} rider={rider} rival={rival} resting={resting} first={first} tick={tick} onReady={ready} onStatus={status} attempt={attempt} />;
});
