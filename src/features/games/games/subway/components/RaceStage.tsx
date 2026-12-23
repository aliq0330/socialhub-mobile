import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, type MutableRefObject } from 'react';
import { Quaternion, Vector3 } from 'three';

import { autopilot } from '../engine/autopilot';
import { SAMPLE_HZ, type GhostPose, type GhostStatus } from '../engine/ghost';
import { RaceSession, type RacePhase, type Tape } from '../engine/race';
import type { RiderId, RunSetup } from '../engine/rules';
import type { Run } from '../engine/sim';
import { eventReader, frameOf, showHud } from '../hud';
import { placeOf, roadOf, type OtherRider } from '../rendering/view';
import type { HeldButtons, TapButton } from './SubwayControls';
import type { RideSound } from './SubwayGame';
import { SubwaySurface, type Draw, type GameStatus } from './SubwaySurface';

const HUD_INTERVAL_MS = 100;

/** What the race screen must know: it changes a few times in a race (the numbers of every moment go through `hud.ts`). */
export interface RaceState { phase: RacePhase; started: boolean }

export interface RaceStageHandle {
  tap(button: TapButton): void;
  /** Ends my race on this phone (time up, gave up): the rider stops and no tape is sent. */
  stop(): void;
  /** Poses recorded since the last call, and my status (for the ghost packets). */
  takePoses(): { status: GhostStatus; poses: GhostPose[] };
  /** The race clock (falls included), the one the server will find in the tape. */
  time(): number;
}

interface Props {
  setup: RunSetup;
  rider: RiderId;
  held: MutableRefObject<HeldButtons>;
  hints?: boolean;
  /** Seconds since the green light on the server clock (negative while counting down, null before the room is known). */
  raceClock: () => number | null;
  /** The other riders to draw this frame. */
  others: () => readonly OtherRider[];
  onState: (state: RaceState) => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** The line is crossed: the tape to verify and the race clock at the finish. */
  onFinish: (tape: Tape, time: number) => void;
  /** Far too long: the rider is out. */
  onOut: () => void;
  /** The game rides by itself (the fitting room). */
  auto?: boolean;
  onFrame?: (now: number, run: Run) => void;
  onSound?: (sound: RideSound, run: Run) => void;
  attempt: number;
}

const STATUS_OF: Record<RacePhase, GhostStatus> = { riding: 'riding', down: 'down', finished: 'finished', out: 'out' };

/**
 * The 3D stage of a race: the same view as alone, driven by a `RaceSession` (a fall puts the rider back a little, the clock keeps running) and showing
 * the other riders as ghosts. Frozen on the start line until the server's green light. The setup never changes while it is mounted.
 */
export const RaceStage = forwardRef<RaceStageHandle, Props>(function RaceStage(props, ref) {
  const { setup, rider, attempt } = props;
  const session = useRef<RaceSession | null>(null);
  session.current ??= new RaceSession(setup);
  const stopped = useRef(false);
  const poses = useRef<GhostPose[]>([]);
  const seen = useRef<{ hud: number; sample: number; phase: RacePhase; started: boolean }>({ hud: 0, sample: 0, phase: 'riding', started: false });
  const cb = useRef(props);
  cb.current = props;
  const read = useMemo(eventReader, []);
  const pilot = useMemo(autopilot, []);
  const place = useMemo(() => ({ p: new Vector3(), q: new Quaternion(), up: new Vector3() }), []);
  const road = useMemo(() => roadOf(setup.course), [setup.course]);

  useImperativeHandle(ref, () => ({
    tap: (button) => session.current!.ride.press(button),
    stop: () => { stopped.current = true; },
    takePoses: () => {
      const out = poses.current;
      poses.current = [];
      return { status: stopped.current ? 'out' : STATUS_OF[session.current!.phase], poses: out };
    },
    time: () => session.current!.officialTime(),
  }));

  const tick = useCallback((now: number, dt: number, draw: Draw): boolean => {
    const s = session.current!;
    const at = seen.current;
    const clock = cb.current.raceClock();
    const started = clock !== null && clock >= 0;
    const g = s.run;
    if (started && !stopped.current) {
      const h = cb.current.held.current;
      const own = cb.current.auto ? pilot(g) : null;
      if (own?.jump) s.ride.press('jump');
      if (own?.flip) s.ride.press('flip');
      s.advance(dt, own ?? { steer: (h.right ? 1 : 0) - (h.left ? 1 : 0) });
      if (s.phase === 'riding' && clock >= at.sample) {
        const rail = g.mode === 'rail';
        const { p, q } = placeOf(road, g.s, g.x, g.h, g.angle, rail, place);
        poses.current.push({ at: clock, p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w], t: g.time, lean: g.steer, air: rail ? 0 : Math.min(1, g.h / 1.1) });
        if (poses.current.length > 48) poses.current.shift();
        at.sample = clock + 1 / SAMPLE_HZ;
      }
    }
    // Before the green light the camera flies in with the server's countdown.
    if (!started && clock !== null && clock > -4.2) draw(g, { shot: 'intro', intro: 4.2 + clock, introLength: 4.2, others: cb.current.others() });
    else draw(g, { shot: started ? 'ride' : 'home', rest: stopped.current ? 0 : s.ride.rest, others: cb.current.others() });
    read(g, (type) => cb.current.onSound?.(type, g));
    cb.current.onFrame?.(now, g);
    if (s.phase !== at.phase || started !== at.started) {
      const ended = s.phase !== at.phase;
      at.phase = s.phase;
      at.started = started;
      at.hud = 0;
      cb.current.onState({ phase: s.phase, started });
      if (ended && s.phase === 'finished') {
        const tape = s.ride.tape();
        if (tape) cb.current.onFinish(tape, s.officialTime());
      } else if (ended && s.phase === 'out') cb.current.onOut();
    }
    if (now - at.hud > HUD_INTERVAL_MS) {
      at.hud = now;
      showHud(frameOf(g, { mode: started ? 'play' : 'intro', count: null, rival: null, lives: false, hints: cb.current.hints !== false && s.phase === 'riding' }));
    }
    return true;
  }, [pilot, place, read, road]);

  const first = useCallback(() => session.current!.run, []);
  const ready = useCallback(() => {}, []);
  const status = useCallback((x: GameStatus, e: string | null) => cb.current.onStatus(x, e), []);
  return <SubwaySurface course={setup.course} rider={rider} rival="karayel" first={first} tick={tick} onReady={ready} onStatus={status} attempt={attempt} />;
});
