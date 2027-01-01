import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { PixelRatio, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { ClockFollower, stepPlan, targetTick } from '../engine/clock';
import { COUNTDOWN_SECONDS, GHOST_HZ, MAX_STEPS_PER_FRAME, PHYSICS_HZ, STEP } from '../engine/config';
import type { GhostCar, GhostPose } from '../engine/ghost';
import { inputFromControls, steerFromButtons, stopInput, type HeldControls, type SteerSensitivity } from '../engine/input';
import { smooth } from '../engine/math';
import { levelFor, lowerQuality, QUALITY, type QualityChoice, type QualityLevel } from '../engine/quality';
import { feel } from '../../../kit/feel';
import type { Resolution } from '../../../kit/options';
import { countdownLeft, createRace, raceResults, raceTime, stepRace, type RaceEvent, type RaceResult, type RaceSettings, type RaceState } from '../engine/race';
import { getTrackDef } from '../engine/tracks';
import { getVehicle } from '../engine/vehicles';
import { isRival, rivalEntries, rivalInput, RIVALS, type Minds, type RivalLevel } from '../engine/rivals';
import { replayInto } from '../engine/resume';
import { createTapeRecorder, type RaceTape, type TapeRecorder } from '../engine/tape';
import { ghostSettings } from '../engine/verify';
import { loadRacingAssets, type RacingAssets } from '../rendering/assets';
import { useWorn } from '@/features/rewards';
import { PLAIN_CAR } from '../skins';
import type { CameraMode } from '../rendering/chaseCamera';
import { createRacingView, type RacingView } from '../rendering/racingView';
import { gearbox } from '../audio/mix';
import { useRacingMusic } from '../audio/useRacingMusic';
import { useRacingSound } from '../audio/useRacingSound';
import { bufferOf, pictureCost, screenQueueOf } from '../../../kit/stage/frameCost';
import { fitScale, LEAST_FIT, tooEarly } from '../../../kit/stage/pace';
import { createRelief, easedShare, type Relief } from '../../../kit/stage/relief';
import type { RacingHudFrame } from '../hudStore';
import { SceneView, SAVING, assertWebGL2, knownPhoneClass, lowPowerNow, phoneClass, phoneWasSlow, shareFor, watchView, withWebGL2Context, type PhoneClass } from '@/core/gl';

/** HUD numbers go to React at most this often (the 3D view itself draws every frame). */
const HUD_INTERVAL_MS = 100;
/** How long a message (checkpoint, lap, drift points) stays. */
const FLASH_MS = 1600;
/** Pictures a second: a 120 Hz screen would ask for twice as many, and the simulation runs at 60. */
const FPS = 60;
/** An online race hands its tape so far to the screen this often, to be kept on the phone (resume after the app was closed). */
const SAVE_INTERVAL_MS = 3000;
const PLAYER = 'me';

export type StageStatus = 'loading' | 'ready' | 'error';

export interface RacingStageHandle {
  restart(): void;
  setPaused(paused: boolean): void;
  respawn(): void;
  /** Online race: hands the tape recorded so far to `onTape` now (e.g. when the app goes to the background). */
  saveTape(): void;
}

export interface RaceSetup {
  settings: RaceSettings;
  vehicleId: string;
  paint: number;
  /** The computer's drivers of a race alone; an online race has only people. */
  rivals?: RivalLevel;
}

/** What the stage tells the live order about my own car (engine/standings.ts). */
export interface MyLiveCar {
  distance: number;
  lap: number;
  /** My race time (ms) when I crossed the line, null before. */
  crossedMs: number | null;
}

/**
 * A multiplayer (ghost) race: the server's clock starts it AND keeps it going (the simulation is always at the step the room's
 * clock says; time missed in the background is driven with the brake, engine/clock.ts), the phone records the tape for the
 * verifier, sends its pose for the others and draws their ghosts. Without it the stage runs a practice race.
 */
export interface OnlineRace {
  /** The cars the other drivers chose in the lobby: loaded before the race, so that no file arrives during it. */
  vehicles: readonly string[];
  /** The race's number: the same weather for everybody (rendering/scenery/weather.ts). */
  weather: number;
  /** Grid slot of this driver (its place in the room's player list). */
  slot: number;
  /** Server race clock: seconds since the green light (negative before it), null while unknown. */
  raceClock: () => number | null;
  /** The other drivers to draw this frame, at my own race time (s since my green light, negative on the grid). */
  ghosts: (raceTime: number) => readonly GhostCar[];
  /** Called GHOST_HZ times a second with this car's pose (for the ghost topic). */
  onPose: (pose: GhostPose, finished: boolean) => void;
  /** Live place among all drivers (server statuses + the ghosts drawn this frame), for the HUD. */
  place: (me: MyLiveCar, ghosts: readonly GhostCar[]) => { position: number; total: number };
  /** Set when this driver is out (time up, gave up): the car only brakes, nothing more is recorded. */
  stopped: MutableRefObject<boolean>;
  /** The tape kept on the phone for this race, replayed before the race goes on (null: start from the grid). */
  resume: RaceTape | null;
  /** The tape so far (every SAVE_INTERVAL_MS while recording, and on saveTape()). */
  onTape: (tape: RaceTape) => void;
}

interface Props {
  setup: RaceSetup;
  online?: OnlineRace;
  quality: QualityChoice;
  /** The player's own sharpness; `auto`: what the quality and the phone allow. */
  resolution: Resolution;
  held: MutableRefObject<HeldControls>;
  sensitivity: MutableRefObject<SteerSensitivity>;
  onHud: (frame: RacingHudFrame) => void;
  /** `tape` only in an online race: what goes to the verifier. */
  onFinish: (results: RaceResult[], tape?: RaceTape) => void;
  onStatus: (status: StageStatus, error: string | null) => void;
  /** Share of the race's models and pictures that is loaded (0..1). */
  onProgress?: (share: number) => void;
  attempt: number;
  /** Race sounds on (the player's choice; default on). */
  /** Volumes, 0..1. */
  sound?: number;
  music?: number;
  /** Pictures a second at most. */
  fps?: number;
  haptics?: boolean;
  /** Where the camera is (the player's choice); changes glide, also in the middle of a race. */
  camera?: CameraMode;
}

/**
 * The 3D stage of SocialHub Racing: GLView + three.js renderer + the fixed-step race loop. Physics advances in whole 1/60 s
 * steps (an accumulator, at most MAX_STEPS_PER_FRAME per frame); the view draws between the last two steps. Touch buttons are
 * read from `held` every physics step; the HUD gets a snapshot ten times a second.
 */
export const RacingStage = memo(forwardRef<RacingStageHandle, Props>(function RacingStage({ setup, online, quality, resolution, held, sensitivity, onHud, onFinish, onStatus, onProgress, attempt, sound = 0.9, music = 0.6, fps = FPS, haptics = true, camera = 'chase' }, ref) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // The quality now in use: a phone that cannot carry the chosen one starts lower. `fit`: what this phone can carry of its sharpness;
  // `eased`: the steps taken while racing where there is no finishing pass to take them (Low).
  const [level, setLevel] = useState<QualityLevel>(() => levelFor(quality, knownPhoneClass() ?? 'middle'));
  const [fit, setFit] = useState(1);
  const [eased, setEased] = useState(1);
  const fitted = useRef(fit);
  fitted.current = fit;
  useEffect(() => {
    setLevel(levelFor(quality, knownPhoneClass() ?? 'middle'));
    setFit(1);
    setEased(1);
  }, [quality, attempt]);
  const own = resolution !== 'auto';
  const scaleAt = useRef<(l: QualityLevel) => number>(() => 1);
  scaleAt.current = (l) => (own ? Number(resolution) / 100 : size ? Math.min(QUALITY[l].renderScale, shareFor(size, PixelRatio.get(), QUALITY[l].pixels)) : QUALITY[l].renderScale);
  const scale = scaleAt.current(level) * (own ? 1 : fit * eased);
  const wanted = useRef({ quality, own, fps });
  wanted.current = { quality, own, fps };
  const surface = useRef({ size, scale });
  surface.current = { size, scale };
  // Read when the picture is built; a race is never built again for a skin.
  const skins = useWorn('racing');
  const worn = useRef(skins);
  worn.current = skins;
  const audio = useRacingSound(sound, getTrackDef(setup.settings.trackId).look.kind);
  const [live, setLive] = useState(false);
  useRacingMusic(music, getTrackDef(setup.settings.trackId).look.kind, live);
  const buzz = useRef(haptics);
  buzz.current = haptics;
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const audioRef = useRef(audio);
  audioRef.current = audio;
  const paused = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const restartRef = useRef<(() => void) | null>(null);
  const saveRef = useRef<(() => void) | null>(null);
  const respawnAsk = useRef(false);
  const cb = useRef({ onHud, onFinish, onStatus, onProgress });
  cb.current = { onHud, onFinish, onStatus, onProgress };
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const onlineRef = useRef(online);
  onlineRef.current = online;

  useImperativeHandle(ref, () => ({
    restart: () => restartRef.current?.(),
    setPaused: (p) => {
      paused.current = p;
      setLive(!p);
    },
    respawn: () => {
      respawnAsk.current = true;
    },
    saveTape: () => saveRef.current?.(),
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
      /** Models and pictures of the circuit in `assetsFor`; kept over a restart. */
      let assets: RacingAssets | null = null;
      let assetsFor = '';
      let loading = 0;
      cb.current.onStatus('loading', null);
      let is: PhoneClass = knownPhoneClass() ?? 'middle';
      let using: QualityLevel = levelFor(wanted.current.quality, is);
      const queue = screenQueueOf(gl);
      /** The phone saves power: 30 pictures a second (the race itself is worked out as often as always), unless the quality was chosen by hand. */
      const rate = () => (lowPowerNow() && wanted.current.quality === 'auto' ? SAVING.fps : Math.min(FPS, wanted.current.fps));
      const newRelief = () => createRelief({ fps: rate, workSteps: 1, measures: queue.measures });
      let relief = newRelief();
      const ease = (r: Readonly<Relief>) => {
        const share = easedShare(r.picture, fitted.current);
        if (!wanted.current.own && !view?.setPicture(share)) setEased(share);
        view?.setWork(r.work);
      };
      // The whole race, for the performance numbers (docs/ANALYTICS_SPECIFICATION.md).
      const watch = watchView('racing', () => ({ level: using, auto: wanted.current.quality === 'auto', want: rate(), eased: relief.now.picture + relief.now.work }));
      let steer = 0;
      let acc = 0;
      let last = 0;
      let silent = false;
      let lastHud = 0;
      let finished = false;
      let flash: RacingHudFrame['flash'] = null;
      const pending: RaceEvent[] = [];
      let recorder: TapeRecorder | null = null;
      let started = false;
      let lastPose = 0;
      let lastSave = 0;
      let crossedMs: number | null = null;
      let lastBuzz = 0;
      let minds: Minds = new Map();
      /** Everybody on the grid: alone on this phone with the computer's drivers, fewer of them on an old phone. */
      const grid = () => {
        const s = setupRef.current;
        const level = onlineRef.current ? 'off' : (s.rivals ?? 'off');
        return rivalEntries({ id: PLAYER, vehicleId: s.vehicleId, paint: s.paint }, level, is === 'weak' ? RIVALS.few : RIVALS.most);
      };
      const clock = new ClockFollower();
      // Size of the drawing buffer the view was set up for: the screen can turn (landscape / portrait toggle, phase 7).
      let bufW = 0;
      let bufH = 0;

      const load = async (): Promise<boolean> => {
        const turn = ++loading;
        const s = setupRef.current;
        const kind = getTrackDef(s.settings.trackId).look.kind;
        const vehicles = [...new Set(grid().map((c) => getVehicle(c.vehicleId).id))];
        const key = `${kind}:${s.vehicleId}`;
        if (!assets || assetsFor !== key) {
          const next = await loadRacingAssets(kind, s.vehicleId, onlineRef.current ? onlineRef.current.vehicles : vehicles, (k) => alive && turn === loading && cb.current.onProgress?.(k));
          if (!alive || turn !== loading) {
            next.dispose();
            return false;
          }
          view?.dispose();
          view = null;
          assets?.dispose();
          assets = next;
          assetsFor = key;
        } else await Promise.all(vehicles.map((v) => assets!.ensureCar(v)));
        return alive && turn === loading;
      };
      const warm = () => view?.warm(onlineRef.current?.vehicles.length ? onlineRef.current.vehicles : [setupRef.current.vehicleId]);
      const build = () => {
        if (!assets) throw new Error('assets');
        const s = setupRef.current;
        // The old scene goes after the new one was drawn: the shaders they share are then not compiled again.
        const old = view;
        view = null;
        if (relief.spent) {
          // Everything was tried in the race before and it was still slow: this one starts lower.
          if (wanted.current.quality === 'auto') phoneWasSlow(is);
          using = lowerQuality(using);
          setLevel(using);
        }
        relief = newRelief();
        setEased(1);
        const net = onlineRef.current;
        race = net
          ? createRace(ghostSettings(s.settings), [{ id: PLAYER, vehicleId: s.vehicleId, paint: s.paint, slot: net.slot }], COUNTDOWN_SECONDS)
          : createRace(s.settings, grid());
        minds = new Map();
        recorder = net ? createTapeRecorder() : null;
        started = !net;
        crossedMs = null;
        // Back in a race this phone already drove: the same engine replays the kept tape to the same car (engine/resume.ts).
        if (net?.resume && recorder && race && !replayInto(race, PLAYER, recorder, net.resume)) {
          race = createRace(ghostSettings(s.settings), [{ id: PLAYER, vehicleId: s.vehicleId, paint: s.paint, slot: net.slot }], COUNTDOWN_SECONDS);
          recorder = createTapeRecorder();
        }
        if (net && race && race.tick > 0) {
          started = true;
          const done = race.cars[0]!.progress.finishTick;
          if (done !== null) crossedMs = Math.round(((done - race.goTick) * 1000) / PHYSICS_HZ);
          race.events.length = 0;
        }
        if (!renderer) {
          const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
            width: gl.drawingBufferWidth,
            height: gl.drawingBufferHeight,
            style: {},
            addEventListener: () => {},
            removeEventListener: () => {},
            clientHeight: gl.drawingBufferHeight,
          }) as HTMLCanvasElement;
          assertWebGL2(gl);
          renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' }));
          renderer.setPixelRatio(1);
          // Asking for a shader's messages waits for the graphics thread, several times per shader.
          renderer.debug.checkShaderErrors = __DEV__;
        }
        const buffer = bufferOf(gl, surface.current.size, surface.current.scale);
        bufW = buffer.w;
        bufH = buffer.h;
        renderer.setSize(bufW, bufH, false);
        view = createRacingView(renderer, bufW, bufH, race, PLAYER, using, assets, { ...PLAIN_CAR, ...worn.current }, net ? net.weather : Math.floor(Math.random() * 1000));
        view.camera.intro = 1;
        view.camera.mode = cameraRef.current;
        warm();
        if (old) {
          old.dispose();
          warm();
        }
        steer = 0;
        acc = 0;
        last = 0;
        finished = false;
        flash = null;
        pending.length = 0;
      };

      /** Behind the loading card: a phone that cannot carry the chosen picture gets a softer one before the race, not a slow race. */
      const settle = () => {
        const v = view;
        while (v) {
          const ms = pictureCost(gl, () => {
            v.draw(0, 1 / FPS, []);
            gl.endFrameEXP();
          });
          const share = ms === null ? 1 : fitScale(ms);
          if (share > LEAST_FIT || using === 'verylow') {
            if (share < 1 && !wanted.current.own) setFit(share);
            return;
          }
          using = lowerQuality(using);
          v.setQuality(using);
          setLevel(using);
          // The view itself gets its smaller size a moment later: until then only a part of it is drawn on.
          const buffer = bufferOf(gl, surface.current.size, scaleAt.current(using));
          bufW = buffer.w;
          bufH = buffer.h;
          if (bufW > 1 && bufH > 1) v.resize(bufW, bufH);
          warm();
        }
      };
      /** A black picture is found here, not in the race. */
      const verify = () => {
        if (view && !view.verify()) warm();
      };

      // Let the loading card paint first: building the circuit is one synchronous step.
      const startTimer = setTimeout(async () => {
        if (!alive) return;
        try {
          is = await phoneClass(gl);
          if (!alive) return;
          using = levelFor(wanted.current.quality, is);
          setLevel(using);
          surface.current.scale = scaleAt.current(using);
          if (!(await load())) return;
          build();
          settle();
          verify();
          watch.ready();
          setLive(true);
          cb.current.onStatus('ready', null);
        } catch (e) {
          if (alive) cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
          return;
        }
        const frame = (now: number) => {
          if (!alive) return;
          raf = requestAnimationFrame(frame);
          if (!view || !race) return; // a restart is loading another car
          if (tooEarly(now, last, rate())) return;
          const dtMs = last ? now - last : 16.7;
          last = now;
          const net = onlineRef.current;
          if (paused.current && !net) {
            last = 0; // nothing runs while paused; the first frame after it carries no missed time
            if (!silent) audioRef.current.silence();
            silent = true;
            return;
          }
          silent = false;
          // Online: the race (with its 3-2-1) starts on the server's clock, the same moment on every phone, and keeps to it.
          const sec = net ? clock.read(net.raceClock(), Date.now()) : null;
          if (!started && sec !== null && sec >= -COUNTDOWN_SECONDS) {
            started = true;
            acc = 0;
          }
          const mine = race.cars[0]!;
          const step = (away: boolean) => {
            let input;
            if (away) input = stopInput(mine.state.speed);
            else {
              steer = steerFromButtons(steer, held.current, STEP, sensitivity.current);
              input = inputFromControls(steer, held.current, respawnAsk.current);
              respawnAsk.current = false;
            }
            const out = net?.stopped.current === true;
            // The tape holds exactly the inputs the car got, up to and including the step that crosses the line.
            const recording = recorder !== null && !out && mine.progress.finishTick === null;
            if (out) input = stopInput(mine.state.speed);
            else if (recording) input = recorder!.input(input);
            const inputs: Record<string, typeof input> = { [PLAYER]: input };
            const level = setupRef.current.rivals ?? 'off';
            if (!net) for (const c of race!.cars) if (isRival(c.id)) inputs[c.id] = rivalInput(race!, c, level, minds);
            stepRace(race!, inputs);
            if (recording) recorder!.after(mine.state);
            if (recording && mine.progress.finishTick !== null) crossedMs = Math.round(((mine.progress.finishTick - race!.goTick) * 1000) / PHYSICS_HZ);
            for (const e of race!.events) {
              if (e.carId !== PLAYER && e.otherId !== PLAYER && e.type !== 'go') continue;
              if (away) continue; // nothing to show for time that went by unseen
              pending.push(e);
              if (e.type === 'wall' || e.type === 'car') audioRef.current.impact(e.value);
              if (buzz.current && now - lastBuzz > 160) {
                const kind = e.type === 'wall' || e.type === 'car' ? (e.value > 9 ? 'heavy' : e.value > 3 ? 'hit' : null) : e.type === 'go' ? 'heavy' : e.type === 'nitroStart' ? 'hit' : e.type === 'lap' ? 'good' : e.type === 'checkpoint' ? 'pick' : e.type === 'land' && e.value > 4 ? 'hit' : null;
                if (kind) { lastBuzz = now; feel(kind, true); }
              }
              if (e.type === 'checkpoint') flash = { kind: 'checkpoint', value: e.value, at: now };
              else if (e.type === 'lap') flash = { kind: 'lap', value: e.value, at: now };
              else if (e.type === 'driftBanked') flash = { kind: 'drift', value: e.value, at: now };
              else if (e.type === 'driftLost') flash = { kind: 'driftLost', value: 0, at: now };
            }
          };
          let alpha = 0;
          if (net) {
            if (started && sec !== null) {
              const plan = stepPlan(race.tick, targetTick(sec, race.goTick));
              for (let k = 0; k < plan.away; k++) step(true);
              for (let k = 0; k < plan.play; k++) step(false);
              alpha = Math.min(1, Math.max(0, sec * PHYSICS_HZ + race.goTick - race.tick));
            }
          } else {
            acc += Math.min(dtMs / 1000, MAX_STEPS_PER_FRAME * STEP);
            let steps = 0;
            while (acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
              step(false);
              acc -= STEP;
              steps++;
            }
            if (steps === MAX_STEPS_PER_FRAME) acc = 0;
            alpha = acc / STEP;
          }
          if (net && recorder && started && mine.progress.finishTick === null && now - lastSave >= SAVE_INTERVAL_MS) {
            lastSave = now;
            net.onTape(recorder.tape());
          }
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
          const buffer = bufferOf(gl, surface.current.size, surface.current.scale);
          if (buffer.w !== bufW || buffer.h !== bufH) {
            // The GL view has a new buffer (the screen turned, the quality stepped down): camera aspect and viewport follow.
            bufW = buffer.w;
            bufH = buffer.h;
            if (bufW > 1 && bufH > 1) view.resize(bufW, bufH);
          }
          view.camera.mode = cameraRef.current;
          const waited = queue.wait();
          view.draw(alpha, Math.min(dtMs, 100) / 1000, pending);
          // Small steps that cost nothing: the scene is never built again in the middle of a race.
          const eased = relief.frame(dtMs, waited);
          if (eased) ease(eased);
          watch.frame(dtMs);
          const me = mine.state;
          audioRef.current.sample({
            vehicleId: mine.spec.id,
            speed: me.speed,
            maxSpeed: mine.spec.stats.maxSpeed,
            throttle: held.current.gas ? 1 : 0,
            slip: me.slip,
            drifting: me.drifting,
            braking: me.braking,
            grounded: me.grounded,
            nitroOn: me.nitroOn,
            tunnel: view.heard.tunnel,
            water: view.heard.water,
            rain: view.weather.air === 'rain',
            live: started && mine.progress.finishTick === null && !(net?.stopped.current === true),
          });
          audioRef.current.flash(view.heard.flash);
          pending.length = 0;
          gl.endFrameEXP();
          // alone with the computer's drivers one does not wait for the last of them
          const home = !net && mine.progress.finishTick !== null && race.tick > mine.progress.finishTick + PHYSICS_HZ * 1.6;
          if ((race.phase === 'finished' || home) && !finished) {
            finished = true;
            if (!(net?.stopped.current === true)) cb.current.onFinish(raceResults(race), recorder?.tape());
          }
          if (now - lastHud > HUD_INTERVAL_MS) {
            lastHud = now;
            if (flash && now - flash.at > FLASH_MS) flash = null;
            const hud = hudOf(race, flash);
            if (net) {
              const place = net.place({ distance: mine.progress.distance, lap: mine.progress.lap, crossedMs }, ghosts);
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

      saveRef.current = () => {
        const net = onlineRef.current;
        if (net && recorder && started && race && race.cars[0]!.progress.finishTick === null) net.onTape(recorder.tape());
      };
      restartRef.current = () => {
        cb.current.onStatus('loading', null);
        load()
          // Let the loading card paint first.
          .then((ok) => new Promise<boolean>((done) => setTimeout(() => done(ok && alive), 60)))
          .then((ok) => {
            if (!ok) return;
            build();
            verify();
            cb.current.onStatus('ready', null);
          })
          .catch((e: unknown) => {
            if (alive) cb.current.onStatus('error', e instanceof Error ? e.message : String(e));
          });
      };
      stop.current = () => {
        alive = false;
        clearTimeout(startTimer);
        cancelAnimationFrame(raf);
        audioRef.current.silence();
        watch.close();
        view?.dispose();
        view = null;
        assets?.dispose();
        assets = null;
        renderer?.dispose();
        renderer = null;
        restartRef.current = null;
        saveRef.current = null;
      };
    },
    // The stage is rebuilt (new GL context) only through `attempt` / the key; setup changes go through restart().
    [held, sensitivity],
  );

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const glW = Math.max(1, Math.round(w * scale));
  const glH = Math.max(1, Math.round(h * scale));
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <SceneView
          key={attempt}
          style={{ position: 'absolute', left: (w - glW) / 2, top: (h - glH) / 2, width: glW, height: glH, transform: [{ scale: 1 / scale }] }}
          onContextCreate={onContextCreate}
          msaaSamples={0}
        />
      ) : null}
    </View>
  );
}));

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
    ...gearbox(Math.abs(s.speed) / Math.max(1, me.spec.stats.maxSpeed)),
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
