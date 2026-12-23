import { useAudioPlayer } from 'expo-audio';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type MutableRefObject } from 'react';

import { cueFor, kmh, Session, TAKEOVER_END, type CueId, type ResetType, type RunResult, type SessionMode } from '../engine/session';
import type { Control } from '../engine/sim';
import type { HeldButtons } from './SubwayControls';
import { SubwaySurface, type Draw, type GameStatus } from './SubwaySurface';

/** HUD numbers are sent to React at most this often (the 3D view itself draws every frame). */
const HUD_INTERVAL_MS = 120;

export type { GameStatus };

/** What the overlay around the 3D view shows. */
export interface SubwayFrame {
  mode: SessionMode;
  lap: number;
  /** Seconds of the run (or of the replay). */
  time: number;
  kmh: number;
  cue: CueId | null;
  training: boolean;
  /** The replay can hand over to the player from here. */
  canTakeOver: boolean;
  /** A run is set up and frozen on its first frame until a button goes down (a thumb must be on the steering button before the first barrier). */
  waiting: boolean;
  /** The waiting run is a full run from the start line (its first barrier needs the right button already held). */
  fromStart: boolean;
}

export interface SubwayGameHandle {
  /** Start a full run. */
  start(): void;
  watch(): void;
  /** Practise from the approach to the knot. */
  practiceKnot(): void;
  retry(): void;
  /** Practise the sector before where the last run ended. */
  previousSector(): void;
  menu(): void;
  takeOver(): void;
  jump(): void;
  flip(): void;
  setPaused(paused: boolean): void;
  /** The input tape of the full run that just finished (for the server leaderboard), or null. */
  fullRunTape(): number[][] | null;
}

interface Props {
  held: MutableRefObject<HeldButtons>;
  onFrame: (frame: SubwayFrame) => void;
  onResult: (result: RunResult) => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** Bumped to rebuild after an error. */
  attempt: number;
}

/**
 * The Subway Game on its own: the 3D view (`SubwaySurface`) and the `Session` that runs the simulation at a fixed 120 Hz.
 * Touch buttons are written into `held`; everything the screen shows around the scene comes back through `onFrame` / `onResult`.
 * The replay of the winning line plays the original soundtrack and follows its clock.
 */
export const SubwayGame = forwardRef<SubwayGameHandle, Props>(function SubwayGame({ held, onFrame, onResult, onStatus, attempt }, ref) {
  const session = useRef<Session>(new Session());
  const paused = useRef(false);
  /** After a reset into play: the run waits, frozen on its first frame, until the first button goes down. */
  const armed = useRef(false);
  const lastHud = useRef(0);
  const cb = useRef({ onFrame, onResult, onStatus });
  cb.current = { onFrame, onResult, onStatus };
  const music = useAudioPlayer(require('../assets/replay.m4a'));
  const musicRef = useRef(music);
  musicRef.current = music;
  /** Forces the next frame to publish the HUD (after a mode change). */
  const publish = useRef(true);
  const lastMode = useRef<SessionMode | null>(null);

  const reset = useCallback((type: ResetType) => {
    const player = musicRef.current;
    try {
      player.pause();
      void player.seekTo(0);
    } catch {
      /* audio is a bonus; the game never depends on it */
    }
    session.current.reset(type);
    armed.current = session.current.mode === 'play';
    if (type === 'replay') {
      try {
        player.play();
      } catch {
        /* the replay then runs on its own clock */
      }
    }
    publish.current = true;
  }, []);

  useImperativeHandle(ref, () => ({
    start: () => reset('start'),
    watch: () => reset('replay'),
    practiceKnot: () => reset('knot'),
    retry: () => reset('retry'),
    previousSector: () => reset('back'),
    menu: () => reset('home'),
    takeOver: () => {
      const ok = session.current.takeOver();
      if (ok) {
        armed.current = true; // the player starts from the replay's moment only when a thumb is down
        try {
          musicRef.current.pause();
        } catch {
          /* ignore */
        }
        publish.current = true;
      }
    },
    jump: () => {
      armed.current = false;
      publish.current = true;
      session.current.press('jump');
    },
    flip: () => {
      armed.current = false;
      publish.current = true;
      session.current.press('flip');
    },
    fullRunTape: () => session.current.fullRunTape(),
    setPaused: (p) => {
      paused.current = p;
      if (p) {
        try {
          musicRef.current.pause();
        } catch {
          /* ignore */
        }
      } else if (session.current.mode === 'replay') {
        try {
          musicRef.current.play();
        } catch {
          /* ignore */
        }
      }
    },
  }));

  useEffect(
    () => () => {
      try {
        musicRef.current.pause();
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const onReady = useCallback(() => {
    session.current.reset('home');
    publish.current = true;
  }, []);

  const tick = useCallback(
    (now: number, dt: number, draw: Draw): boolean => {
      const s = session.current;
      const h = held.current;
      const show = (waiting: boolean) => {
        if (!publish.current && now - lastHud.current <= HUD_INTERVAL_MS) return;
        publish.current = false;
        lastHud.current = now;
        cb.current.onFrame(snapshot(s, waiting));
      };
      // nothing runs while paused, and the first frame after it never carries the missed time
      if (paused.current) return false;
      if (armed.current && s.mode === 'play') {
        if (h.left || h.right || h.boost || h.brake) {
          armed.current = false;
          publish.current = true;
        } else {
          // frozen on the first frame: draw it (the camera settles), but do not advance
          draw(s.run, true);
          show(true);
          return false;
        }
      } else if (s.mode !== 'play') armed.current = false;
      const control: Control = { steer: (h.right ? 1 : 0) - (h.left ? 1 : 0), throttle: (h.boost ? 1 : 0) - (h.brake ? 1 : 0) };
      let clock: number | undefined;
      if (s.mode === 'replay') {
        try {
          const m = musicRef.current;
          if (m.playing) clock = m.currentTime;
        } catch {
          clock = undefined;
        }
      }
      // The home page lies over the picture: nobody sees what moves there.
      if (s.mode !== 'home') {
        s.advance(dt, control, clock);
        draw(s.run, s.mode === 'play');
      }
      if (s.mode !== lastMode.current) {
        if (s.mode === 'result') cb.current.onResult(s.result());
        if (s.mode === 'home') {
          try {
            musicRef.current.pause();
          } catch {
            /* ignore */
          }
        }
        lastMode.current = s.mode;
        publish.current = true;
      }
      show(false);
      return true;
    },
    [held],
  );

  return <SubwaySurface first={() => session.current.run} tick={tick} onReady={onReady} onStatus={(s, e) => cb.current.onStatus(s, e)} attempt={attempt} />;
});

function snapshot(s: Session, waiting: boolean): SubwayFrame {
  const g = s.run;
  return {
    waiting,
    fromStart: !s.training,
    mode: s.mode,
    lap: g.lap,
    time: s.mode === 'result' ? (g.dead ?? g.finish ?? g.time) : g.time,
    kmh: kmh(g.speed),
    cue: s.mode === 'play' ? cueFor(g) : null,
    training: s.training,
    canTakeOver: s.mode === 'replay' && g.time < TAKEOVER_END,
  };
}

/** True when nothing the overlay shows differs, so the screen does not re-render for an unchanged menu or result card. */
export function sameFrame(a: SubwayFrame, b: SubwayFrame): boolean {
  return a.mode === b.mode && a.lap === b.lap && a.time === b.time && a.kmh === b.kmh && a.cue === b.cue && a.training === b.training && a.canTakeOver === b.canTakeOver && a.waiting === b.waiting && a.fromStart === b.fromStart;
}
