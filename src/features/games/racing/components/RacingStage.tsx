import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { COUNTDOWN_SECONDS, GHOST_HZ, MAX_STEPS_PER_FRAME, PHYSICS_HZ, STEP } from '../engine/config';
import type { GhostCar, GhostPose } from '../engine/ghost';
import { inputFromControls, NO_INPUT, steerFromButtons, type HeldControls, type SteerSensitivity } from '../engine/input';
import { smooth } from '../engine/math';
import { feedGovernor, newGovernor, QUALITY, type QualityLevel } from '../engine/quality';
import { countdownLeft, createRace, raceResults, raceTime, stepRace, type RaceEvent, type RaceResult, type RaceSettings, type RaceState } from '../engine/race';
import { createTapeRecorder, type RaceTape, type TapeRecorder } from '../engine/tape';
import { ghostSettings } from '../engine/verify';
import { createRacingView, type RacingView } from '../rendering/racingView';

/** HUD numbers go to React at most this often (the 3D view itself draws every frame). */
const HUD_INTERVAL_MS = 100;
const PLAYER = 'me';

export type StageStatus = 'loading' | 'ready' | 'error';

export interface RacingHudFrame {
  phase: RaceState['phase'];
  countdown: number;
  time: number;
  lap: number;
  laps: number;
  position: number;
  total: number;
  kmh: number;
  nitro: number;
  nitroOn: boolean;
  drifting: boolean;
  driftCombo: number;
  driftScore: number;
  nextCheckpoint: number;
  checkpoints: number;
  wrongWay: boolean;
  lastLapMs: number | null;
  bestLapMs: number | null;
  /** Cars on the minimap: x, z and whether it is the player. */
  dots: { x: number; z: number; me: boolean }[];
  /** Short-lived messages from race events (checkpoint, lap, drift points). */
  flash: { kind: 'checkpoint' | 'lap' | 'drift' | 'driftLost'; value: number; at: number } | null;
}

export interface RacingStageHandle {
  restart(): void;
  setPaused(paused: boolean): void;
  respawn(): void;
}

export interface RaceSetup {
  settings: RaceSettings;
  vehicleId: string;
  paint: number;
}

/**
 * A multiplayer (ghost) race: the server's clock starts it, the phone records the tape for the verifier, sends its pose for the
 * others and draws their ghosts. Without it the stage runs a practice race.
 */
export interface OnlineRace {
  /** Grid slot of this driver (its place in the room's player list). */
  slot: number;
  /** Server race clock: seconds since the green light (negative before it), null while unknown. */
  raceClock: () => number | null;
  /** The other drivers to draw this frame, at my own race time (s since my green light, negative on the grid). */
  ghosts: (raceTime: number) => readonly GhostCar[];
  /** Called GHOST_HZ times a second with this car's pose (for the ghost topic). */
  onPose: (pose: GhostPose, finished: boolean) => void;
  /** Live place among the ghosts drawn this frame, for the HUD. */
  place: (distance: number, finished: boolean, ghosts: readonly GhostCar[]) => { position: number; total: number };
  /** Set when this driver is out (time up, gave up): the car only brakes, nothing more is recorded. */
  stopped: MutableRefObject<boolean>;
}

interface Props {
  setup: RaceSetup;
  online?: OnlineRace;
  quality: QualityLevel;
  held: MutableRefObject<HeldControls>;
  sensitivity: MutableRefObject<SteerSensitivity>;
  onHud: (frame: RacingHudFrame) => void;
  /** `tape` only in an online race: what goes to the verifier. */
  onFinish: (results: RaceResult[], tape?: RaceTape) => void;
  onStatus: (status: StageStatus, error: string | null) => void;
  attempt: number;
}

/**
 * The 3D stage of SocialHub Racing: GLView + three.js renderer + the fixed-step race loop. Physics advances in whole 1/60 s
 * steps (an accumulator, at most MAX_STEPS_PER_FRAME per frame); the view draws between the last two steps. Touch buttons are
 * read from `held` every physics step; the HUD gets a snapshot ten times a second.
 */
export const RacingStage = forwardRef<RacingStageHandle, Props>(function RacingStage({ setup, online, quality, held, sensitivity, onHud, onFinish, onStatus, attempt }, ref) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const paused = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const restartRef = useRef<(() => void) | null>(null);
  const respawnAsk = useRef(false);
  const cb = useRef({ onHud, onFinish, onStatus });
  cb.current = { onHud, onFinish, onStatus };
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const onlineRef = useRef(online);
  onlineRef.current = online;

  useImperativeHandle(ref, () => ({
    restart: () => restartRef.current?.(),
    setPaused: (p) => {
      paused.current = p;
    },
    respawn: () => {
      respawnAsk.current = true;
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
      let view: RacingView | null = null;
      let race: RaceState | null = null;
      let renderer: THREE.WebGLRenderer | null = null;
      cb.current.onStatus('loading', null);
      const governor = newGovernor(quality);
      let steer = 0;
      let acc = 0;
      let last = 0;
      let lastHud = 0;
      let finished = false;
      let flash: RacingHudFrame['flash'] = null;
      const pending: RaceEvent[] = [];
      let recorder: TapeRecorder | null = null;
      let started = false;
      let lastPose = 0;

      const build = () => {
        const s = setupRef.current;
        view?.dispose();
        view = null;
        const net = onlineRef.current;
        race = net
          ? createRace(ghostSettings(s.settings), [{ id: PLAYER, vehicleId: s.vehicleId, paint: s.paint, slot: net.slot }], COUNTDOWN_SECONDS)
          : createRace(s.settings, [{ id: PLAYER, vehicleId: s.vehicleId, paint: s.paint }]);
        recorder = net ? createTapeRecorder() : null;
        started = !net;
        if (!renderer) {
          const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
            width: gl.drawingBufferWidth,
            height: gl.drawingBufferHeight,
            style: {},
            addEventListener: () => {},
            removeEventListener: () => {},
            clientHeight: gl.drawingBufferHeight,
          }) as HTMLCanvasElement;
          renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' });
          renderer.setPixelRatio(1);
        }
        view = createRacingView(renderer, gl.drawingBufferWidth, gl.drawingBufferHeight, race, PLAYER, governor.level);
        view.camera.intro = 1;
        steer = 0;
        acc = 0;
        last = 0;
        finished = false;
        flash = null;
        pending.length = 0;
      };

      // Let the loading card paint first: building the circuit is one synchronous step.
      const startTimer = setTimeout(() => {
        if (!alive) return;
        try {
          build();
          cb.current.onStatus('ready', null);
        } catch (e) {
          cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
          return;
        }
        const frame = (now: number) => {
          if (!alive || !view || !race) return;
          raf = requestAnimationFrame(frame);
          const dtMs = last ? now - last : 16.7;
          last = now;
          const net = onlineRef.current;
          if (paused.current && !net) {
            last = 0; // nothing runs while paused; the first frame after it carries no missed time
            return;
          }
          // Online: the race (with its 3-2-1) starts on the server's clock, the same moment on every phone.
          if (!started) {
            const sec = net?.raceClock() ?? null;
            if (sec !== null && sec >= -COUNTDOWN_SECONDS) {
              started = true;
              acc = 0;
            }
          }
          const lowered = feedGovernor(governor, dtMs);
          if (lowered) view.setQuality(lowered);
          if (started) acc += Math.min(dtMs / 1000, MAX_STEPS_PER_FRAME * STEP);
          let steps = 0;
          const mine = race.cars[0]!;
          while (acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
            steer = steerFromButtons(steer, held.current, STEP, sensitivity.current);
            let input = inputFromControls(steer, held.current, respawnAsk.current);
            respawnAsk.current = false;
            const out = net?.stopped.current === true;
            // The tape holds exactly the inputs the car got, up to and including the step that crosses the line.
            const recording = recorder !== null && !out && mine.progress.finishTick === null;
            if (out) input = { ...NO_INPUT, brake: 1 };
            else if (recording) input = recorder!.input(input);
            stepRace(race, { [PLAYER]: input });
            if (recording) recorder!.after(mine.state);
            for (const e of race.events) {
              if (e.carId !== PLAYER && e.otherId !== PLAYER && e.type !== 'go') continue;
              pending.push(e);
              if (e.type === 'checkpoint') flash = { kind: 'checkpoint', value: e.value, at: now };
              else if (e.type === 'lap') flash = { kind: 'lap', value: e.value, at: now };
              else if (e.type === 'driftBanked') flash = { kind: 'drift', value: e.value, at: now };
              else if (e.type === 'driftLost') flash = { kind: 'driftLost', value: 0, at: now };
            }
            acc -= STEP;
            steps++;
          }
          if (steps === MAX_STEPS_PER_FRAME) acc = 0;
          view.camera.intro = !started ? 1 : race.phase === 'countdown' ? smooth(0.2, 3, countdownLeft(race)) : 0;
          const myTime = (race.tick - race.goTick) / PHYSICS_HZ;
          const ghosts = net ? net.ghosts(myTime) : [];
          if (net) {
            view.setGhosts(ghosts);
            if (started && now - lastPose >= 1000 / GHOST_HZ) {
              lastPose = now;
              const c = mine.state;
              net.onPose({ t: myTime, x: c.x, y: c.y, z: c.z, heading: c.heading, vx: c.vx, vz: c.vz, d: mine.progress.distance, lap: mine.progress.lap }, mine.progress.finishTick !== null);
            }
          }
          view.draw(acc / STEP, dtMs / 1000, pending);
          pending.length = 0;
          gl.endFrameEXP();
          if (race.phase === 'finished' && !finished) {
            finished = true;
            if (!(net?.stopped.current === true)) cb.current.onFinish(raceResults(race), recorder?.tape());
          }
          if (now - lastHud > HUD_INTERVAL_MS) {
            lastHud = now;
            const hud = hudOf(race, flash);
            if (net) {
              const place = net.place(mine.progress.distance, mine.progress.finishTick !== null, ghosts);
              hud.position = place.position;
              hud.total = place.total;
              for (const g of ghosts) hud.dots.push({ x: g.x, z: g.z, me: false });
              if (!started) hud.countdown = 0;
            }
            cb.current.onHud(hud);
          }
        };
        raf = requestAnimationFrame(frame);
      }, 60);

      restartRef.current = () => {
        try {
          build();
        } catch (e) {
          cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
        }
      };
      stop.current = () => {
        alive = false;
        clearTimeout(startTimer);
        cancelAnimationFrame(raf);
        view?.dispose();
        view = null;
        renderer = null;
        restartRef.current = null;
      };
    },
    // The stage is rebuilt (new GL context) only through `attempt` / the key; setup changes go through restart().
    [held, sensitivity],
  );

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const scale = QUALITY[quality].renderScale;
  const glW = Math.max(1, Math.round(w * scale));
  const glH = Math.max(1, Math.round(h * scale));
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <GLView
          key={attempt}
          style={{ position: 'absolute', left: (w - glW) / 2, top: (h - glH) / 2, width: glW, height: glH, transform: [{ scale: 1 / scale }] }}
          onContextCreate={onContextCreate}
        />
      ) : null}
    </View>
  );
});

function hudOf(r: RaceState, flash: RacingHudFrame['flash']): RacingHudFrame {
  const me = r.cars.find((c) => c.id === PLAYER) ?? r.cars[0]!;
  const s = me.state;
  const laps = me.progress.lapTicks;
  const ms = (t: number) => Math.round((t * 1000) / 60);
  return {
    phase: r.phase,
    countdown: Math.ceil(countdownLeft(r)),
    time: Math.max(0, raceTime(r)),
    lap: Math.max(1, Math.min(r.settings.laps, me.progress.lap)),
    laps: r.settings.laps,
    position: me.position,
    total: r.cars.length,
    kmh: Math.round(Math.abs(s.speed) * 3.6),
    nitro: s.nitro,
    nitroOn: s.nitroOn,
    drifting: s.drifting,
    driftCombo: Math.round(s.driftCombo),
    driftScore: Math.round(s.driftScore),
    nextCheckpoint: me.progress.next,
    checkpoints: r.checkpoints.length,
    wrongWay: s.wrongWayTime > 0.8,
    lastLapMs: laps.length ? ms(laps[laps.length - 1]!) : null,
    bestLapMs: laps.length ? ms(Math.min(...laps)) : null,
    dots: r.cars.map((c) => ({ x: c.state.x, z: c.state.z, me: c.id === PLAYER })),
    flash,
  };
}
