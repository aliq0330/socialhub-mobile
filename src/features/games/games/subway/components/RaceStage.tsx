import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { SAMPLE_HZ, type GhostPose, type GhostStatus } from '../engine/ghost';
import { RaceSession, type RacePhase } from '../engine/race';
import { cueFor, kmh, type CueId } from '../engine/session';
import type { Control } from '../engine/sim';
import { PLAIN_RIDER } from '../skins';
import { createView, type OtherRider, type SubwayView } from '../rendering/view';
import { RENDER_SCALE, type GameStatus } from './SubwayGame';
import type { HeldButtons } from './SubwayControls';
import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useWorn } from '@/features/rewards';

const HUD_INTERVAL_MS = 90;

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
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const session = useRef(new RaceSession());
  const stopped = useRef(false);
  /** What I wear, read when the picture is built (never built again for a skin in the middle of a run). */
  const skins = useWorn('subway');
  const style = useRef(skins);
  style.current = skins;
  const poses = useRef<GhostPose[]>([]);
  const stop = useRef<(() => void) | null>(null);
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

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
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
          cb.current.onStatus('ready', null);
        } catch (e) {
          cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
          return;
        }
        let last = 0;
        let lastHud = 0;
        let nextSample = 0;
        let reported: RacePhase = 'riding';
        const frame = (now: number) => {
          if (!alive || !view) return;
          raf = requestAnimationFrame(frame);
          const dt = last ? (now - last) / 1000 : 0;
          last = now;
          const s = session.current;
          const clock = cb.current.raceClock();
          const started = clock !== null && clock >= 0;
          if (started && !stopped.current) {
            const h = held.current;
            const control: Control = { steer: (h.right ? 1 : 0) - (h.left ? 1 : 0), throttle: (h.boost ? 1 : 0) - (h.brake ? 1 : 0) };
            s.advance(dt, control);
            if (s.phase === 'riding' && clock >= nextSample) {
              const g = s.run;
              poses.current.push({ at: clock, p: [g.p.x, g.p.y, g.p.z], q: [g.q.x, g.q.y, g.q.z, g.q.w], t: g.time, lean: g.steer, air: g.air });
              if (poses.current.length > 48) poses.current.shift();
              nextSample = clock + 1 / SAMPLE_HZ;
            }
          }
          view.draw(s.run, true, cb.current.others());
          gl.endFrameEXP();
          if (s.phase !== reported) {
            reported = s.phase;
            if (s.phase === 'finished') {
              const tape = s.tape();
              if (tape) cb.current.onFinish(tape, s.officialTime());
            } else if (s.phase === 'out') cb.current.onOut();
            lastHud = 0;
          }
          if (now - lastHud > HUD_INTERVAL_MS) {
            lastHud = now;
            const g = s.run;
            cb.current.onFrame({ phase: s.phase, started, time: started ? s.officialTime() : 0, kmh: kmh(g.speed), lap: g.lap, cue: s.phase === 'riding' && started ? cueFor(g) : null, attempt: s.attempt });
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
