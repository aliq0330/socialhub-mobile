import { useAudioPlayer } from 'expo-audio';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { cueFor, kmh, Session, TAKEOVER_END, type CueId, type ResetType, type RunResult, type SessionMode } from '../engine/session';
import type { Control } from '../engine/sim';
import { useWorn } from '@/features/rewards';
import { PLAIN_RIDER } from '../skins';
import { createView, type SubwayView } from '../rendering/view';
import type { HeldButtons } from './SubwayControls';
import { assertWebGL2, withWebGL2Context } from '@/core/gl';

/**
 * The phone renders the 3D scene at this share of the screen's pixels and the picture is scaled up to fill it: the world has large
 * transparent sky and cloud layers, and a full-resolution phone buffer is the most likely thing to cost frames. 1 = native resolution.
 */
export const RENDER_SCALE = 0.7;
/** HUD numbers are sent to React at most this often (the 3D view itself draws every frame). */
const HUD_INTERVAL_MS = 90;

export type GameStatus = 'loading' | 'ready' | 'error';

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
 * The 3D stage of the Subway Game: GLView + three.js renderer + the `Session` that runs the simulation at a fixed 120 Hz.
 * Touch buttons are written into `held`; everything the screen shows around the scene comes back through `onFrame` / `onResult`.
 * The replay of the winning line plays the original soundtrack and follows its clock.
 */
export const SubwayGame = forwardRef<SubwayGameHandle, Props>(function SubwayGame({ held, onFrame, onResult, onStatus, attempt }, ref) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const session = useRef<Session>(new Session());
  const paused = useRef(false);
  /** What I wear, read when the picture is built (never built again for a skin in the middle of a run). */
  const skins = useWorn('subway');
  const style = useRef(skins);
  style.current = skins;
  /** After a reset into play: the run waits, frozen on its first frame, until the first button goes down. */
  const armed = useRef(false);
  const stop = useRef<(() => void) | null>(null);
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
      stop.current?.();
      stop.current = null;
      try {
        musicRef.current.pause();
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((prev) => (prev && prev.w === width && prev.h === height ? prev : { w: width, h: height }));
  };

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      let alive = true;
      let raf = 0;
      let view: SubwayView | null = null;
      cb.current.onStatus('loading', null);
      // Let the "building the city" card paint first: building the world is one long synchronous step.
      const build = setTimeout(() => {
        if (!alive) return;
        try {
          const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
            width: gl.drawingBufferWidth,
            height: gl.drawingBufferHeight,
            style: {},
            addEventListener: () => {},
            removeEventListener: () => {},
            clientHeight: gl.drawingBufferHeight,
          }) as HTMLCanvasElement;
          assertWebGL2(gl);
          const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' }));
          renderer.setPixelRatio(1);
          view = createView(renderer, gl.drawingBufferWidth, gl.drawingBufferHeight, { suit: style.current.suit ?? PLAIN_RIDER.suit, jet: style.current.jet ?? PLAIN_RIDER.jet });
          session.current.reset('home');
          publish.current = true;
          cb.current.onStatus('ready', null);
        } catch (e) {
          cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
          return;
        }
        let last = 0;
        let lastHud = 0;
        const frame = (now: number) => {
          if (!alive || !view) return;
          raf = requestAnimationFrame(frame);
          const dt = last ? (now - last) / 1000 : 0;
          last = now;
          const s = session.current;
          const h = held.current;
          if (paused.current) {
            last = 0; // nothing runs while paused, and the first frame after it never carries the missed time
            return;
          }
          if (armed.current && s.mode === 'play') {
            if (h.left || h.right || h.boost || h.brake) {
              armed.current = false;
              publish.current = true;
            } else {
              // frozen on the first frame: draw it (the camera settles), but do not advance
              view.draw(s.run, true);
              gl.endFrameEXP();
              if (publish.current || now - lastHud > HUD_INTERVAL_MS) {
                publish.current = false;
                lastHud = now;
                cb.current.onFrame(snapshot(s, true));
              }
              last = 0;
              return;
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
          s.advance(dt, control, clock);
          view.draw(s.run, s.mode === 'play');
          gl.endFrameEXP();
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
          if (publish.current || now - lastHud > HUD_INTERVAL_MS) {
            publish.current = false;
            lastHud = now;
            cb.current.onFrame(snapshot(s, false));
          }
        };
        raf = requestAnimationFrame(frame);
      }, 60);
      stop.current = () => {
        alive = false;
        clearTimeout(build);
        cancelAnimationFrame(raf);
        view?.dispose();
        view = null;
      };
    },
    [held],
  );

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const glW = Math.max(1, Math.round(w * RENDER_SCALE));
  const glH = Math.max(1, Math.round(h * RENDER_SCALE));
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <GLView
          key={attempt}
          style={{ position: 'absolute', left: (w - glW) / 2, top: (h - glH) / 2, width: glW, height: glH, transform: [{ scale: 1 / RENDER_SCALE }] }}
          onContextCreate={onContextCreate}
        />
      ) : null}
    </View>
  );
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
