import { forwardRef, useCallback, useImperativeHandle, useRef, type MutableRefObject } from 'react';

import { SAMPLE_HZ, type GhostPose, type GhostStatus } from '../engine/ghost';
import { RaceSession, type RacePhase } from '../engine/race';
import { cueFor, kmh, type CueId } from '../engine/session';
import type { Control } from '../engine/sim';
import type { OtherRider } from '../rendering/view';
import type { HeldButtons } from './SubwayControls';
import { SubwaySurface, type Draw, type GameStatus } from './SubwaySurface';

const HUD_INTERVAL_MS = 120;

/** What the race overlay shows. `time` is the race clock (crashes included), the one the server will find in the tape. */
export interface RaceFrame {
  phase: RacePhase;
  started: boolean;
  time: number;
  kmh: number;
  lap: number;
  cue: CueId | null;
  attempt: number;
}

export interface RaceStageHandle {
  jump(): void;
  flip(): void;
  /** Ends my race on this phone (time up, gave up): the rider stops and no tape is sent. */
  stop(): void;
  /** Poses recorded since the last call, and my status (for the ghost packets). */
  takePoses(): { status: GhostStatus; poses: GhostPose[] };
}

interface Props {
  held: MutableRefObject<HeldButtons>;
  /** Seconds since the green light on the server clock (negative while counting down, null before the room is known). */
  raceClock: () => number | null;
  /** The other riders to draw this frame. */
  others: () => readonly OtherRider[];
  onFrame: (frame: RaceFrame) => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** The line is crossed: the tape to verify and the race clock at the finish. */
  onFinish: (tape: number[][], time: number) => void;
  /** The tape cannot go on (too many crashes or far too long): the rider is out. */
  onOut: () => void;
  attempt: number;
}

const STATUS_OF: Record<RacePhase, GhostStatus> = { riding: 'riding', down: 'down', finished: 'finished', out: 'out' };

/**
 * The 3D stage of a Subway race: the same view as the solo game, driven by a `RaceSession` (crash -> back to the checkpoint,
 * the clock keeps running) and showing the other riders as ghosts. Frozen on the start line until the server's green light.
 */
export const RaceStage = forwardRef<RaceStageHandle, Props>(function RaceStage({ held, raceClock, others, onFrame, onStatus, onFinish, onOut, attempt }, ref) {
  const session = useRef(new RaceSession());
  const stopped = useRef(false);
  const poses = useRef<GhostPose[]>([]);
  const seen = useRef<{ hud: number; sample: number; phase: RacePhase }>({ hud: 0, sample: 0, phase: 'riding' });
  const cb = useRef({ raceClock, others, onFrame, onStatus, onFinish, onOut });
  cb.current = { raceClock, others, onFrame, onStatus, onFinish, onOut };

  useImperativeHandle(ref, () => ({
    jump: () => session.current.press('jump'),
    flip: () => session.current.press('flip'),
    stop: () => {
      stopped.current = true;
    },
    takePoses: () => {
      const out = poses.current;
      poses.current = [];
      return { status: stopped.current ? 'out' : STATUS_OF[session.current.phase], poses: out };
    },
  }));

  const tick = useCallback(
    (now: number, dt: number, draw: Draw): boolean => {
      const s = session.current;
      const at = seen.current;
      const clock = cb.current.raceClock();
      const started = clock !== null && clock >= 0;
      if (started && !stopped.current) {
        const h = held.current;
        const control: Control = { steer: (h.right ? 1 : 0) - (h.left ? 1 : 0), throttle: (h.boost ? 1 : 0) - (h.brake ? 1 : 0) };
        s.advance(dt, control);
        if (s.phase === 'riding' && clock >= at.sample) {
          const g = s.run;
          poses.current.push({ at: clock, p: [g.p.x, g.p.y, g.p.z], q: [g.q.x, g.q.y, g.q.z, g.q.w], t: g.time, lean: g.steer, air: g.air });
          if (poses.current.length > 48) poses.current.shift();
          at.sample = clock + 1 / SAMPLE_HZ;
        }
      }
      draw(s.run, true, cb.current.others());
      if (s.phase !== at.phase) {
        at.phase = s.phase;
        if (s.phase === 'finished') {
          const tape = s.tape();
          if (tape) cb.current.onFinish(tape, s.officialTime());
        } else if (s.phase === 'out') cb.current.onOut();
        at.hud = 0;
      }
      if (now - at.hud > HUD_INTERVAL_MS) {
        at.hud = now;
        const g = s.run;
        cb.current.onFrame({ phase: s.phase, started, time: started ? s.officialTime() : 0, kmh: kmh(g.speed), lap: g.lap, cue: s.phase === 'riding' && started ? cueFor(g) : null, attempt: s.attempt });
      }
      return true;
    },
    [held],
  );

  return <SubwaySurface first={() => session.current.run} tick={tick} onReady={() => {}} onStatus={(s, e) => cb.current.onStatus(s, e)} attempt={attempt} />;
});
