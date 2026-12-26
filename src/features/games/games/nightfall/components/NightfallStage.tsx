import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { Animated, PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { SAVING, assertWebGL2, lowPowerNow, phoneClass, phoneWasSlow, shareFor, watchView, withWebGL2Context, type PhoneClass } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Text } from '@/shared/components';

import { bufferOf, pictureCost, screenQueueOf } from '../../../kit/stage/frameCost.ts';
import { fitScale, tooEarly } from '../../../kit/stage/pace.ts';
import { createRelief, easedShare, type Relief } from '../../../kit/stage/relief.ts';
import { createSound, type SoundOut } from '../client/audio.ts';
import type { SpatialClip } from '../client/audioFiles.ts';
import { createFeel } from '../client/feel.ts';
import { tap } from '../client/haptics.ts';
import { EMPTY_HUD, useNightfallHud, type HeldItem, type HudDot, type HudFrame } from '../client/hud.ts';
import { takeButtons, type InputState } from '../client/input.ts';
import { NightfallClient, nowMs, useNightfallNet } from '../client/net.ts';
import type { GraphicsSettings, NightfallSettings } from '../client/settingsModel.ts';
import { PRESET_PIXELS, applyPreset, devicePreset, lowerPreset } from '../client/settingsModel.ts';
import type { Team } from '../engine/map.ts';
import { isCovered, mapById, siteAt } from '../engine/map.ts';
import { BTN, eyeHeight, groundSpeed } from '../engine/movement.ts';
import type { RemoteView } from '../engine/netclient.ts';
import { HELD, PF, SLOT, type GameEvent, type ItemWire, type Snapshot } from '../engine/protocol.ts';
import type { WeaponId } from '../engine/weapons.ts';
import { WEAPONS, inaccuracy, isWeaponId, recoilOffset } from '../engine/weapons.ts';
import { filesPending } from '../render/loader.ts';
import { surfaceNormal } from '../render/surface.ts';
import { lookOf } from '../render/looks.ts';
import { createNightfallView, type FrameInput, type NightfallView } from '../render/view.ts';

/**
 * The NIGHTFALL 3D stage: GLView + three.js + the 30 Hz input loop. Every frame it turns the controls into commands (paced on a
 * clock, exactly 30 per second), predicts the local player, draws the other players 100 ms in the past from the server's snapshots,
 * plays the events (shots, impacts, explosions, footsteps, the bomb's beeps) as effects and 3D sound, and hands the HUD its numbers
 * ten times a second. The network code (client/net.ts) knows nothing about this view; the server decides every hit.
 */
export interface NightfallStageHandle {
  /** Watch the next living teammate while dead. */
  nextSpectate(): void;
}

interface Props {
  client: NightfallClient;
  settings: NightfallSettings;
  input: MutableRefObject<InputState>;
  /** True while a menu covers the match (no commands are sent; the player stands still). */
  paused: MutableRefObject<boolean>;
  onError: (message: string) => void;
  /** Automatic quality: the frame rate stayed low with everything tried; use this graphics setting for the next match (called when the stage closes). */
  onQualityDrop: (g: GraphicsSettings) => void;
}

const HUD_MS = 100;
const MAX_STEPS_PER_FRAME = 4;
const STEP_SOUND_EVERY = 2.3;

/** Longest wait for the files behind the curtain; a slow phone then starts with what it has. */
const CURTAIN_MAX_MS = 9000;
/** Drawn once behind the curtain, one per frame, so nothing is uploaded or compiled for the first time in a fight. */
const WARM: NonNullable<HeldItem>[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'knife', 'he', 'smoke', 'bomb'];
const SHOT_WEIGHT: Record<string, number> = { rifle: 0.6, smg: 0.4, pistol: 0.55, sniper: 1.6, shotgun: 1.5, melee: 0 };

/** Sound for a weapon's shot (engine sound ids are the clip names). */
const fireClip = (w: WeaponId): SpatialClip => WEAPONS[w].sound;

export const NightfallStage = memo(forwardRef<NightfallStageHandle, Props>(function NightfallStage({ client, settings, input, paused, onError, onQualityDrop }, ref) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // Share of the chosen sharpness this phone can carry (automatic quality; measured behind the curtain).
  const [fit, setFit] = useState(1);
  const fitted = useRef(fit);
  fitted.current = fit;
  // On the settings without a finishing pass the steps taken while playing go here as well (`relief`).
  const [eased, setEased] = useState(1);
  const graphics = settings.graphics;
  const pixels = graphics.autoQuality ? PRESET_PIXELS[graphics.preset] : null;
  const most = pixels !== null && size ? Math.min(graphics.renderScale, shareFor(size, PixelRatio.get(), pixels)) : graphics.renderScale;
  const scale = most * (graphics.autoQuality ? fit * eased : 1);
  const surface = useRef({ size, scale });
  surface.current = { size, scale };
  const settingsRef = useRef(settings);
  /** What I wear, read when the picture is built (never built again for a skin in the middle of a run). */
  const skins = useWorn('nightfall');
  const worn = useRef(skins);
  worn.current = skins;
  settingsRef.current = settings;
  const cb = useRef({ onError, onQualityDrop });
  cb.current = { onError, onQualityDrop };
  const spectate = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const rebuild = useRef<((g: GraphicsSettings) => void) | null>(null);
  const gfxKey = graphicsKey(settings.graphics);
  const t = useT();
  const { colors } = useTheme();
  const curtain = useRef(new Animated.Value(1)).current;
  const [closed, setClosed] = useState(true);

  useImperativeHandle(ref, () => ({
    nextSpectate: () => {
      spectate.current++;
    },
  }));

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  // Graphics changed in the settings (or by the automatic quality): rebuild the view on the same GL context.
  useEffect(() => {
    rebuild.current?.(settingsRef.current.graphics);
  }, [gfxKey]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((prev) => (prev && prev.w === width && prev.h === height ? prev : { w: width, h: height }));
  };

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      // The stage opens with a match and closes after it: one map for its whole life.
      const map = mapById(useNightfallNet.getState().match?.map);
      const air = lookOf(map).sound;
      let alive = true;
      let raf = 0;
      let renderer: THREE.WebGLRenderer | null = null;
      let view: NightfallView | null = null;
      let sound: SoundOut | null = null;
      let bufW = 0;
      let bufH = 0;
      let builtWith = '';

      const build = (g: GraphicsSettings) => {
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
          renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: g.antialias, powerPreference: 'high-performance' }));
          renderer.setPixelRatio(1);
          // Asking for a shader's messages waits for the graphics thread, several times per shader.
          renderer.debug.checkShaderErrors = __DEV__;
        }
        view?.dispose();
        const buffer = bufferOf(gl, surface.current.size, surface.current.scale);
        bufW = buffer.w;
        bufH = buffer.h;
        renderer.setSize(bufW, bufH, false);
        view = createNightfallView(renderer, bufW, bufH, map, g, worn.current.weapon);
        builtWith = graphicsKey(g);
        relief = newRelief(g);
        setEased(1);
        // A new view has intact glass and no smoke: show the round as it is now.
        brokenGlass.forEach((id) => view?.world.setGlassBroken(id, true));
      };

      const queue = screenQueueOf(gl);
      /** Pictures a second: my limit, or fewer while the phone saves power (unless I chose the quality by hand). */
      const rate = (): number => {
        const { fpsCap, autoQuality } = settingsRef.current.graphics;
        return autoQuality && lowPowerNow() ? SAVING.fps : fpsCap;
      };
      const newRelief = (g: GraphicsSettings) =>
        createRelief({
          // 45 a second is 30 on a screen that shows 60.
          fps: () => (rate() === 45 ? 30 : rate() || 60),
          workSteps: g.shadows === 'off' ? 1 : 2,
          measures: queue.measures,
        });
      let relief = newRelief(settingsRef.current.graphics);
      const ease = (r: Readonly<Relief>) => {
        const share = easedShare(r.picture, fitted.current);
        if (!view?.setPicture(share)) setEased(share);
        view?.setWork(r.work);
      };

      // ---- per-match state kept by the loop ----
      const brokenGlass = new Set<number>();
      let start = 0;
      let sent = 0;
      let last = 0;
      let lastDraw = 0;
      let lastHud = 0;
      let hudAt = 0;
      let roundNo = -1;
      let prevButtons = 0;
      let nextLocalShot = 0;
      let aimT = 0;
      let kickP = 0;
      let kickY = 0;
      const feel = createFeel();
      let wasAlive = false;
      let lastPhase = '';
      let shellAt = 0;
      let pumpAt = 0;
      let bobT = 0;
      let bobW = 0;
      let warm = 0;
      let openedAt = 0;
      let killNote: HudFrame['killNote'] = null;
      let seq = 0;
      let streak = 0;
      let streakAt = 0;
      const eye = new THREE.Vector3();
      const normal: [number, number, number] = [0, 0, 0];
      let stepDist = 0;
      let wasGround = true;
      let fallSpeed = 0;
      let lastBeep = 0;
      let thunderAt = 8 + Math.random() * 20;
      let thunderSoundAt = -1;
      let hitMarker: HudFrame['hitMarker'] = null;
      let hurt: HudFrame['hurt'] = [];
      const bornAt = Date.now();
      let lookDX = 0;
      let lookDY = 0;
      let prevYaw = 0;
      let prevPitch = 0;
      let fpsFrames = 0;
      let fpsT = 0;
      let fps = 0;
      let worst = 0;
      let worstNow = 0;
      // The whole match, for the performance numbers (docs/ANALYTICS_SPECIFICATION.md).
      const watch = watchView('nightfall', () => {
        const g = settingsRef.current.graphics;
        return { level: g.preset, auto: g.autoQuality, want: Math.min(60, rate() || 60), eased: relief.now.picture + relief.now.work };
      });
      let lastSnapAt = 0;
      let lastSnapTick = -1;
      const remoteSteps = new Map<number, { x: number; z: number; d: number }>();

      let is: PhoneClass = 'middle';
      const startTimer = setTimeout(async () => {
        is = await phoneClass(gl);
        if (!alive) return;
        try {
          let g = settingsRef.current.graphics;
          if (g.byPhone) {
            const fits = devicePreset(Platform.OS, (surface.current.size?.w ?? 0) * (surface.current.size?.h ?? 0) * PixelRatio.get() ** 2, is);
            if (fits !== g.preset) { g = applyPreset(g, fits); cb.current.onQualityDrop(g); }
          }
          build(g);
          sound = createSound();
          sound.setVolumes(settingsRef.current.audio);
        } catch (e) {
          cb.current.onError(e instanceof Error ? e.message : String(e));
          return;
        }
        rebuild.current = (g) => {
          if (!alive || graphicsKey(g) === builtWith) return;
          try {
            build(g);
          } catch (e) {
            cb.current.onError(e instanceof Error ? e.message : String(e));
          }
        };

        const frame = (now: number) => {
          if (!alive || !view) return;
          raf = requestAnimationFrame(frame);
          const set = settingsRef.current;
          // FPS cap: skip frames that come too early (the browser / phone still calls us at its own rate).
          const cap = rate();
          if (tooEarly(now, lastDraw, cap)) return;
          const frameMs = last ? now - last : 1000 / 60;
          const dt = Math.min(0.1, frameMs / 1000);
          last = now;
          lastDraw = now;
          const s = client.latest;
          const t = nowMs();
          if (s && s.k !== lastSnapTick) {
            lastSnapTick = s.k;
            lastSnapAt = t;
          }

          // ---- input → commands, 30 per second on a clock ----
          const inp = input.current;
          if (!start) start = t;
          const due = Math.floor((t - start) / NightfallClient.STEP_MS);
          let n = 0;
          while (sent < due && n < MAX_STEPS_PER_FRAME) {
            sent++;
            n++;
            client.pred.hold();
            if (!s || paused.current || useNightfallNet.getState().status !== 'match') continue;
            if (client.behind()) continue;
            sendStep(s, t);
          }
          if (due - sent > 30) sent = due;

          // ---- the local player (predicted) or the player we spectate ----
          const me = s?.me;
          const pred = client.pred;
          pred.decay(dt);
          const st = pred.state;
          const alivePlayer = !!me && me.alive;
          const rt = client.renderTick(t);
          const myTeam = client.teamOf(client.myId);
          const players: { id: number; team: Team; view: RemoteView; mate: boolean }[] = [];
          let specView: RemoteView | null = null;
          let specName: string | null = null;
          const mates: RemoteView[] = [];
          if (s) {
            for (const w of s.p) {
              const id = w[0];
              if (id === client.myId) continue;
              const v = client.interp.sample(id, rt, s.k);
              if (!v) continue;
              const team = client.teamOf(id);
              if (!team) continue;
              const mate = team === myTeam;
              players.push({ id, team, view: v, mate });
              if (mate && v.flags & PF.ALIVE) mates.push(v);
            }
          }
          if (!alivePlayer && mates.length) {
            const pick = spectate.current % mates.length;
            specView = mates[pick] ?? null;
            const entry = specView ? players.find((p) => p.view === specView) : undefined;
            specName = entry ? client.nameOf(entry.id) : null;
          }
          let yaw = inp.yaw;
          let pitch = inp.pitch;
          const own = pred.at((t - start) / NightfallClient.STEP_MS - sent);
          let crouch = own.crouch;
          if (alivePlayer) {
            eye.set(own.x, own.y + eyeHeight(own), own.z);
          } else if (specView) {
            eye.set(specView.x, specView.y + 1.62 - specView.crouch * 0.57, specView.z);
            yaw = specView.yaw;
            pitch = specView.pitch;
            crouch = specView.crouch;
          } else {
            // Nobody to watch (or no snapshot yet): a slow look over the district.
            eye.set(map.overview.x, map.overview.y, map.overview.z);
            yaw = t / 9000;
            pitch = -0.35;
          }
          const drawPlayers = specView ? players.filter((p) => p.view !== specView) : players;

          // ---- weapon in hand, aim, recoil view kick ----
          const held: HeldItem = alivePlayer && me ? heldOf(me.slot, me.inv) : specView ? (HELD[specView.held] ?? null) : null;
          const def = held && isWeaponId(held) ? WEAPONS[held] : null;
          const aimWanted = alivePlayer && (inp.held & BTN.AIM || inp.aimToggle) && def && def.cls !== 'melee' && (me?.rl ?? -1) < 0;
          aimT += ((aimWanted ? 1 : 0) - aimT) * Math.min(1, dt * 14);
          if (def && me) {
            const [ry, rp] = recoilOffset(def, me.sh);
            kickP += (rp * 0.55 - kickP) * Math.min(1, dt * 18);
            kickY += (-ry * 0.55 - kickY) * Math.min(1, dt * 18);
          } else {
            kickP *= 0.8;
            kickY *= 0.8;
          }
          if (alivePlayer !== wasAlive) {
            wasAlive = alivePlayer;
            if (alivePlayer) feel.reset();
          }
          if (feel.step(dt, t / 1000, me?.hp ?? 100, alivePlayer)) sound?.play('heartbeat', { volume: 0.35 + feel.low * 0.6 });
          sound?.setHearing(feel.hearing * (1 - feel.low * 0.35));
          // Walking: the head moves with the steps, less while aiming.
          const walk = alivePlayer && st.onGround ? Math.min(1, groundSpeed(st) / 5) * (1 - aimT * 0.8) : 0;
          bobW += (walk - bobW) * Math.min(1, dt * 8);
          bobT += dt * (5 + groundSpeed(st) * 1.15) * (walk > 0.05 ? 1 : 0);
          eye.y += Math.abs(Math.sin(bobT)) * 0.032 * bobW - 0.012 * bobW;
          const aspect = bufW / Math.max(1, bufH);
          const hfov = (set.gameplay.fov * Math.PI) / 180;
          let vfov = (2 * Math.atan(Math.tan(hfov / 2) / aspect) * 180) / Math.PI;
          const zoom = def ? 1 + (def.zoom - 1) * aimT : 1;
          vfov = vfov * zoom + feel.fov * (0.4 + 0.6 * zoom);
          const scoped = !!def && def.cls === 'sniper' && aimT > 0.9;
          lookDX += (wrapPi(yaw - prevYaw) / Math.max(dt, 1e-3) - lookDX) * Math.min(1, dt * 10);
          lookDY += ((pitch - prevPitch) / Math.max(dt, 1e-3) - lookDY) * Math.min(1, dt * 10);
          prevYaw = yaw;
          prevPitch = pitch;

          // ---- events ----
          if (s) {
            if (s.r.n !== roundNo) {
              if (roundNo !== -1) {
                view.world.resetGlass();
                view.fx.clearSmokes();
                brokenGlass.clear();
              }
              roundNo = s.r.n;
              feel.reset();
              streak = 0;
            }
            if (s.r.ph !== lastPhase) {
              if (lastPhase === 'buy' && s.r.ph === 'live') sound?.play('round_start', { channel: 'ui', volume: 0.8 });
              lastPhase = s.r.ph;
            }
          }
          const events = client.events.splice(0);
          for (const e of events) playEvent(e, s, myTeam);

          // ---- footsteps, landing, bomb beeps, ambience, thunder ----
          if (alivePlayer && me) {
            const sp = groundSpeed(st);
            if (st.onGround && sp > 2.6 && !(inp.held & BTN.CROUCH)) {
              stepDist += sp * dt;
              if (stepDist > STEP_SOUND_EVERY) {
                stepDist = 0;
                footstep(st.x, st.y, st.z, 0.55);
              }
            }
            if (!st.onGround) fallSpeed = Math.max(fallSpeed, -st.vy);
            if (st.onGround && !wasGround && fallSpeed > 4) {
              sound?.play('land', { volume: Math.min(1, fallSpeed / 10) });
              feel.landed(fallSpeed);
              if (fallSpeed > 7) tap('land', set.gameplay.haptics);
            }
            if (st.onGround) fallSpeed = 0;
            wasGround = st.onGround;
          }
          for (const p of players) {
            const v = p.view;
            const r = remoteSteps.get(p.id) ?? { x: v.x, z: v.z, d: 0 };
            const moved = Math.hypot(v.x - r.x, v.z - r.z);
            if (moved < 3 && v.flags & PF.ON_GROUND && Math.hypot(v.vx, v.vz) > 3 && v.crouch < 0.5) {
              r.d += moved;
              if (r.d > STEP_SOUND_EVERY) {
                r.d = 0;
                footstep(v.x, v.y, v.z, 0.8);
              }
            }
            r.x = v.x;
            r.z = v.z;
            remoteSteps.set(p.id, r);
          }
          // The empty case rings on the ground a moment after the shot; pump and bolt follow theirs.
          if (shellAt && t >= shellAt) {
            shellAt = 0;
            sound?.play('shell', { volume: 0.22 });
          }
          if (pumpAt && t >= pumpAt) {
            pumpAt = 0;
            if (held === 'breacher') sound?.play('shotgun_pump', { volume: 0.6 });
            else if (held === 'longbow') sound?.play('bolt', { volume: 0.6 });
          }
          let bombBlink = 0;
          if (s && s.b[0] === 2 && s.r.ph === 'planted') {
            const left = s.r.tl;
            const every = left > 20 ? 1 : left > 10 ? 0.6 : left > 5 ? 0.35 : 0.18;
            if (t - lastBeep > every * 1000) {
              lastBeep = t;
              sound?.at('beep', s.b[1], s.b[2] + 0.2, s.b[3], { ref: 6 });
            }
            bombBlink = Math.max(0, 1 - (t - lastBeep) / 150);
          }
          const roofed = isCovered(map, eye.x, eye.z, eye.y - 1.5);
          sound?.setAmbience({ rain: air.rain * (roofed ? 0.35 : 1), wind: air.wind * (roofed ? 0.15 : 0.45), city: air.city * 0.35, hum: air.hum * (roofed ? 0.4 : 0.05) });
          sound?.setListener({ x: eye.x, y: eye.y, z: eye.z, yaw });
          if (air.thunder) thunderAt -= dt;
          if (thunderAt <= 0) {
            thunderAt = 25 + Math.random() * 45;
            view.world.flash(0.6 + Math.random() * 0.4);
            thunderSoundAt = 1 + Math.random() * 2.5;
          }
          if (thunderSoundAt >= 0) {
            thunderSoundAt -= dt;
            if (thunderSoundAt < 0) sound?.play(Math.random() < 0.5 ? 'thunder_1' : 'thunder_2', { channel: 'ambience', volume: 0.8 });
          }

          sound?.frame(t);

          // ---- draw ----
          const waited = queue.wait();
          const buffer = bufferOf(gl, surface.current.size, surface.current.scale);
          if (buffer.w !== bufW || buffer.h !== bufH) {
            bufW = buffer.w;
            bufH = buffer.h;
            if (bufW > 1 && bufH > 1) view.resize(bufW, bufH);
          }
          view.setBrightness(set.graphics.brightness);
          const picture: FrameInput = {
            dt,
            time: t / 1000,
            eye,
            yaw,
            pitch,
            kickPitch: (alivePlayer ? kickP : 0) + feel.pitch,
            kickYaw: (alivePlayer ? kickY : 0) + feel.yaw,
            roll: feel.roll + Math.sin(bobT) * 0.0035 * bobW,
            fov: vfov,
            players: drawPlayers,
            held,
            speed: alivePlayer ? groundSpeed(st) : specView ? Math.hypot(specView.vx, specView.vz) : 0,
            onGround: alivePlayer ? st.onGround : true,
            crouch,
            aim: aimT,
            reload: me && alivePlayer ? me.rl : -1,
            lookDX: Math.max(-4, Math.min(4, lookDX)),
            lookDY: Math.max(-4, Math.min(4, lookDY)),
            firstPerson: alivePlayer || !!specView,
            bomb: s ? s.b : [5, 0, 0, 0, -1],
            grenades: s ? s.g : [],
            items: s ? s.it : [],
            bombBlink,
            team: (specView ? players.find((p) => p.view === specView)?.team : myTeam) ?? 'defenders',
            hurt: feel.hurt,
            dirX: feel.dirX,
            dirY: feel.dirY,
            low: feel.low,
            kill: feel.kill,
            white: feel.white,
          };
          if (!openedAt) {
            // Behind the curtain: wait for the files, then draw every weapon, soldier and effect once.
            const late = Date.now() - bornAt > CURTAIN_MAX_MS;
            if (((filesPending() === 0 && (sound?.ready() ?? true)) || late) && warm <= WARM.length) {
              if (warm < WARM.length) warmUp(picture, warm);
              else {
                for (const r of client.roster) if (r.id !== client.myId) view.chars.prepare(r.id, r.team);
                warmUp(picture, 0);
                view.warm(picture);
                view.fx.clearSmokes();
              }
              warm++;
            }
            if (warm > WARM.length) {
              openedAt = t;
              const v = view;
              const ms = set.graphics.autoQuality
                ? pictureCost(gl, () => {
                    v.render(picture);
                    gl.endFrameEXP();
                  })
                : null;
              if (ms !== null && fitScale(ms) < 1) setFit(fitScale(ms));
              lastDraw = 0;
              last = 0;
              fpsFrames = 0;
              fpsT = 0;
              watch.ready();
              Animated.timing(curtain, { toValue: 0, duration: 700, useNativeDriver: true }).start(() => alive && setClosed(false));
            }
          }
          view.render(picture);
          gl.endFrameEXP();

          // ---- frame rate and automatic quality ----
          fpsFrames++;
          fpsT += dt;
          if (fpsT >= 2) {
            fps = fpsFrames / fpsT;
            fpsFrames = 0;
            fpsT = 0;
            worst = worstNow;
            worstNow = 0;
          }
          worstNow = Math.max(worstNow, frameMs);
          if (openedAt) watch.frame(frameMs);
          if (openedAt && set.graphics.autoQuality) {
            // Small steps that cost nothing: the view is never built again in the middle of a match.
            const next = relief.frame(frameMs, waited);
            if (next) ease(next);
          }

          // ---- HUD ----
          if (t - lastHud >= HUD_MS * (relief.now.work > 0 ? 1.5 : 1)) {
            const since = Math.min(300, t - hudAt);
            lastHud = hudAt = t;
            hurt = hurt.map((h) => ({ a: h.a, age: h.age + since / 1000 })).filter((h) => h.age < 1.6);
            useNightfallHud.setState({ frame: hudFrame(s, held, aimT, scoped, players, yaw, eye, specName, fps, worst, t - lastSnapAt > 1500) });
          }
        };

        // ---- helpers that use the loop's state ----
        const warmUp = (f: FrameInput, i: number) => {
          const fx = Math.sin(f.yaw);
          const fz = Math.cos(f.yaw);
          const ahead = (d: number, side: number): [number, number] => [f.eye.x - fx * d + fz * side, f.eye.z - fz * d - fx * side];
          f.firstPerson = true;
          f.held = WARM[i] ?? null;
          f.team = i % 2 ? 'attackers' : 'defenders';
          f.players = [0, 1, 2, 3].map((n) => {
            const [x, z] = ahead(i % 2 ? 4 : 26, n - 1.5);
            const w = HELD.indexOf(WARM[(i + n) % WARM.length] ?? 'volk');
            return { id: -1 - n, team: n < 2 ? 'defenders' : 'attackers', mate: n < 2, view: { tick: 0, x, y: f.eye.y - 1.6, z, yaw: f.yaw, pitch: 0, flags: PF.ALIVE | PF.ON_GROUND, crouch: 0, held: w, hp: 100, vx: 0, vz: 0, stale: 0 } as RemoteView };
          });
          const [ix, iz] = ahead(3, 0);
          f.items = WARM.slice(0, 8).map((h, n) => [-1 - n, HELD.indexOf(h), ix + n * 0.2 - 0.8, f.eye.y - 1, iz] as ItemWire);
          if (i === 0) {
            view?.fx.explosion(ix, f.eye.y - 1, iz, false);
            view?.fx.tracer(f.eye.x, f.eye.y, f.eye.z, ix, f.eye.y, iz);
            view?.fx.impact(ix, f.eye.y - 0.5, iz, 'world', 0, 1, 0);
            view?.vm.fire();
          }
        };
        const haptic = (k: Parameters<typeof tap>[0]) => tap(k, settingsRef.current.gameplay.haptics);

        const sendStep = (s: Snapshot, at: number) => {
          const inp = input.current;
          let slot = inp.slot;
          inp.slot = -1;
          if (inp.cycle !== 0) {
            slot = cycleSlot(s, inp.cycle);
            inp.cycle = 0;
          }
          const b = takeButtons(inp);
          const limits = client.limits(s);
          client.sendCmd({ mx: inp.moveX, mz: inp.moveY, yaw: inp.yaw, pitch: inp.pitch, b, slot, rt: Math.round(client.renderTick(at)) }, limits);
          // The shot is shown at once (flash, sound, kick); the server decides whether and what it hit.
          const me = s.me;
          const held = heldOf(me.slot, me.inv);
          if (me.alive && held && isWeaponId(held) && s.r.ph !== 'buy' && me.act === null && me.rl < 0) {
            const def = WEAPONS[held];
            const fire = def.auto ? (b & BTN.FIRE) !== 0 : (b & BTN.FIRE) !== 0 && (prevButtons & BTN.FIRE) === 0;
            const mag = me.slot === SLOT.PRIMARY ? me.inv[1] : me.slot === SLOT.SECONDARY ? me.inv[4] : 1;
            if (fire && at >= nextLocalShot && (def.cls === 'melee' || mag > 0)) {
              nextLocalShot = at + def.interval * 1000;
              if (def.cls === 'melee') {
                view?.vm.knife(false);
                sound?.play('knife_swing', { volume: 0.8 });
              } else {
                view?.vm.fire();
                const m = view?.muzzleWorld();
                if (m) view?.fx.muzzle(m.x, m.y, m.z, def.cls !== 'pistol', true);
                sound?.play(fireClip(held), { volume: 0.95 });
                feel.shot(SHOT_WEIGHT[def.cls] ?? 0.5);
                haptic(def.cls === 'sniper' || def.cls === 'shotgun' || held === 'judge' ? 'heavyShot' : 'shot');
                if (def.cls === 'sniper' || def.cls === 'shotgun') pumpAt = at + 380;
                shellAt = at + 430 + Math.random() * 120;
              }
            }
            if (def.cls === 'melee' && b & BTN.ALT && (prevButtons & BTN.ALT) === 0 && at >= nextLocalShot) {
              nextLocalShot = at + 1000;
              view?.vm.knife(true);
              sound?.play('knife_swing', { volume: 0.9, rate: 0.85 });
            }
          }
          prevButtons = b;
        };

        const footstep = (x: number, y: number, z: number, volume: number) => {
          const wet = !isCovered(map, x, z, y) && map.puddles.some((p) => ((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 < 1);
          const clip: SpatialClip = wet ? (Math.random() < 0.5 ? 'step_wet_1' : 'step_wet_2') : (`step_${1 + Math.floor(Math.random() * 4)}` as SpatialClip);
          sound?.at(clip, x, y, z, { volume, ref: 3 });
          if (wet) view?.fx.splash(x, y, z);
        };

        const playEvent = (e: GameEvent, s: Snapshot | null, myTeam: Team | null) => {
          const fx = view?.fx;
          if (!fx || !view) return;
          const me = client.myId;
          switch (e.k) {
            case 'shot': {
              const def = WEAPONS[e.w];
              const mine = e.p === me && !!s?.me.alive;
              const from = mine ? view.muzzleWorld() : new THREE.Vector3(e.o[0], e.o[1], e.o[2]);
              if (!mine) {
                // The flash belongs at the end of the barrel in the soldier's hands.
                const tip = view.chars.muzzle(e.p);
                if (tip) from.copy(tip);
                fx.muzzle(from.x, from.y, from.z, def.cls !== 'pistol');
                sound?.at(fireClip(e.w), from.x, from.y, from.z, { ref: def.cls === 'pistol' ? 5 : 8 });
              }
              const foe = !mine && client.teamOf(e.p) !== myTeam && !!s?.me.alive;
              e.h.forEach((h, i) => {
                if (foe && i === 0) nearMiss(from, h);
                if (h[3] !== 3 && (def.tracer <= 1 || i % def.tracer === 0 || def.pellets > 1)) fx.tracer(from.x, from.y, from.z, h[0], h[1], h[2]);
                else if (h[3] === 3 && i === 0) fx.tracer(from.x, from.y, from.z, h[0], h[1], h[2]);
                if (h[3] === 0) {
                  const flat = surfaceNormal(map, h[0], h[1], h[2], normal);
                  fx.impact(h[0], h[1], h[2], 'world', flat ? normal[0] : 0, flat ? normal[1] : 0, flat ? normal[2] : 0);
                  if (i === 0) sound?.at(Math.random() < 0.3 ? 'ricochet' : 'impact', h[0], h[1], h[2], { ref: 2, volume: 0.6 });
                } else if (h[3] === 1) {
                  const l = Math.hypot(from.x - h[0], from.z - h[2]) || 1;
                  fx.impact(h[0], h[1], h[2], 'flesh', (from.x - h[0]) / l, 0, (from.z - h[2]) / l);
                }
                else if (h[3] === 2) fx.impact(h[0], h[1], h[2], 'glass', 0, 0, 0);
              });
              return;
            }
            case 'kill':
              if (e.v === me) {
                sound?.play('body_fall', { volume: 0.9 });
                spectate.current = 0;
                streak = 0;
              } else if (e.a === me) {
                const at = nowMs();
                streak = at - streakAt < 12000 ? streak + 1 : 1;
                streakAt = at;
                killNote = { name: client.nameOf(e.v), hs: e.hs, streak, seq: ++seq };
                feel.killed(e.hs);
                haptic('kill');
                sound?.play('kill_confirm', { channel: 'ui', volume: 0.85 });
                lastHud = 0;
              }
              view.chars.hit(e.v);
              return;
            case 'hurt': {
              const st = client.pred.state;
              const a = Math.atan2(-(e.x - st.x), -(e.z - st.z)) - input.current.yaw;
              hurt = [...hurt.slice(-4), { a, age: 0 }];
              sound?.play(Math.random() < 0.5 ? 'hurt_1' : 'hurt_2', { volume: Math.min(1, 0.55 + e.d / 80) });
              feel.hit(e.d, a);
              haptic('hurt');
              lastHud = 0;
              return;
            }
            case 'hit':
              // Shown on this very frame, not with the next HUD tick.
              hitMarker = { hs: e.hs, kill: e.kill, seq: ++seq };
              lastHud = 0;
              sound?.play(e.hs ? 'hit_head' : 'hit_tick', { channel: 'ui', volume: e.hs ? 0.75 : 0.6 });
              if (!e.kill) haptic('hit');
              return;
            case 'glass':
              brokenGlass.add(e.id);
              view.world.setGlassBroken(e.id, true);
              fx.shards(e.x, e.y, e.z);
              sound?.at('glass', e.x, e.y, e.z, { ref: 4 });
              return;
            case 'throw':
              if (e.p === me) sound?.play('knife_swing', { volume: 0.5, rate: 0.7 });
              return;
            case 'boom':
              fx.explosion(e.x, e.y, e.z, false);
              sound?.at('explosion', e.x, e.y, e.z, { ref: 10 });
              blast(dist(e.x, e.z), false);
              return;
            case 'smoke':
              fx.smokeCloud(e.x, e.y, e.z, 17);
              sound?.at('impact', e.x, e.y, e.z, { ref: 3, volume: 0.5, rate: 0.6 });
              return;
            case 'plant':
              sound?.play('bomb_armed', { channel: 'ui' });
              sound?.play('radio', { channel: 'ui', volume: 0.6 });
              return;
            case 'planting':
            case 'defusing':
              if (e.p === me) sound?.play('keypad', { volume: 0.8 });
              return;
            case 'defused':
              sound?.play('defuse_cut', { channel: 'ui' });
              return;
            case 'explode':
              fx.explosion(e.x, e.y, e.z, true);
              sound?.at('explosion', e.x, e.y, e.z, { ref: 40, volume: 1 });
              view.world.flash(1);
              blast(dist(e.x, e.z), true);
              return;
            case 'round':
              sound?.play(myTeam && e.win === myTeam ? 'round_win' : 'round_lose', { channel: 'ui', volume: 0.8 });
              return;
            case 'reload':
              if (e.p === me) sound?.play(WEAPONS[e.w].reloadSound, { volume: 0.8 });
              return;
            case 'knife':
              if (e.hit) {
                const st = client.pred.state;
                if (e.p === me) sound?.play('knife_hit', { volume: 0.9 });
                else sound?.at('knife_swing', st.x, st.y + 1, st.z, { ref: 2, volume: 0.6 });
              }
              return;
            case 'buy':
              sound?.play('ui_click', { channel: 'ui', volume: e.ok ? 0.7 : 0.4, rate: e.ok ? 1 : 0.7 });
              return;
            case 'pickup':
              if (e.p === me) sound?.play('switch', { volume: 0.7 });
              return;
            default:
              return;
          }
        };

        const blast = (d: number, big: boolean) => {
          if (feel.explosion(d, big)) sound?.play('ear_ring', { channel: 'ui', volume: 0.5 });
          if (d < (big ? 60 : 20)) haptic('blast');
        };

        /** An enemy bullet that flies past the head cracks in the ear. */
        const nearMiss = (o: THREE.Vector3, h: [number, number, number, number]) => {
          const dx = h[0] - o.x;
          const dy = h[1] - o.y;
          const dz = h[2] - o.z;
          const l2 = dx * dx + dy * dy + dz * dz;
          if (l2 < 1) return;
          const k = ((eye.x - o.x) * dx + (eye.y - o.y) * dy + (eye.z - o.z) * dz) / l2;
          if (k < 0.05 || k > 1) return;
          const x = o.x + dx * k;
          const y = o.y + dy * k;
          const z = o.z + dz * k;
          const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
          if (d > 2.6) return;
          sound?.at(Math.random() < 0.5 ? 'whiz_1' : 'whiz_2', x, y, z, { ref: 2, volume: 0.9 - d * 0.2 });
          if (d < 1.2) feel.shot(0.8);
        };

        const dist = (x: number, z: number) => {
          const st = client.pred.state;
          return Math.hypot(x - st.x, z - st.z);
        };

        const hudFrame = (
          s: Snapshot | null,
          held: HeldItem,
          aim: number,
          scoped: boolean,
          players: { id: number; team: Team; view: RemoteView; mate: boolean }[],
          yaw: number,
          eye: THREE.Vector3,
          spectating: string | null,
          fps: number,
          worst: number,
          lagging: boolean,
        ): HudFrame => {
          if (!s) return { ...EMPTY_HUD, fps: Math.round(fps), worst: Math.round(worst), lagging };
          const me = s.me;
          const inv = me.inv;
          const myTeam = client.teamOf(client.myId);
          const st = client.pred.state;
          const def = held && isWeaponId(held) ? WEAPONS[held] : null;
          const dots: HudDot[] = [];
          if (me.alive) dots.push({ x: st.x, z: st.z, yaw, kind: 'me' });
          for (const p of players) {
            if (!(p.view.flags & PF.ALIVE)) {
              if (p.mate) dots.push({ x: p.view.x, z: p.view.z, yaw: p.view.yaw, kind: 'dead' });
              continue;
            }
            if (p.mate || p.view.flags & PF.SPOTTED || p.view.stale < 6) dots.push({ x: p.view.x, z: p.view.z, yaw: p.view.yaw, kind: p.mate ? 'mate' : 'enemy' });
          }
          const site = me.alive ? siteAt(map, st.x, st.z, st.y) : null;
          const canPlant = myTeam === 'attackers' && inv[8] === 1 && !!site && s.r.ph === 'live';
          const canDefuse = myTeam === 'defenders' && s.b[0] === 2 && s.r.ph === 'planted' && Math.hypot(s.b[1] - st.x, s.b[3] - st.z) < 1.6;
          const sb = useNightfallNet.getState().scores;
          let matesAlive = 0;
          let enemiesAlive = 0;
          for (const r of sb) {
            if (!r[7]) continue;
            if (client.teamOf(r[0]) === myTeam) matesAlive++;
            else enemiesAlive++;
          }
          const speed01 = Math.min(1, groundSpeed(st) / 4.8);
          // Spread grows with every shot and recovers between them, as on the server (`sh` counts shots).
          const bloom = def && me.sh > 0 ? def.bloom + (me.sh - 1) * Math.max(0, def.bloom - def.recover * def.interval) : 0;
          const spread = def ? inaccuracy(def, { speed01, air: !st.onGround, crouch: st.crouch, aiming: aim > 0.5, bloom }) : 0;
          const bombVisible = s.b[0] === 1 || s.b[0] === 2 || (s.b[0] === 0 && myTeam === 'attackers');
          const carrier = s.b[0] === 0 ? players.find((p) => p.id === s.b[4]) : undefined;
          return {
            ready: true,
            alive: me.alive,
            hp: me.hp,
            armor: me.ar,
            helmet: me.hm,
            kit: me.kit,
            money: me.money,
            held,
            mag: me.slot === SLOT.PRIMARY ? inv[1] : me.slot === SLOT.SECONDARY ? inv[4] : me.slot === SLOT.HE ? inv[6] : me.slot === SLOT.SMOKE ? inv[7] : 0,
            reserve: me.slot === SLOT.PRIMARY ? inv[2] : me.slot === SLOT.SECONDARY ? inv[5] : 0,
            reload: me.rl,
            primary: isWeaponId(inv[0]) ? inv[0] : '',
            secondary: isWeaponId(inv[3]) ? inv[3] : '',
            he: inv[6],
            smoke: inv[7],
            bomb: inv[8] === 1,
            slot: me.slot,
            phase: s.r.ph,
            timeLeft: s.r.tl,
            buyLeft: s.r.bt,
            canBuy: me.canBuy,
            round: s.r.n,
            scoreA: s.r.sa,
            scoreD: s.r.sd,
            myTeam,
            bombState: s.b[0],
            bombSite: s.r.site,
            action: me.act,
            canUse: canPlant || canDefuse,
            aim,
            scoped,
            spread,
            hurt,
            hitMarker,
            killNote,
            edge: view?.finishing ? 0 : Math.max(feel.hurt, feel.low * 0.4),
            dots,
            bombDot: bombVisible ? (carrier ? { x: carrier.view.x, z: carrier.view.z } : s.b[0] === 0 && inv[8] ? { x: st.x, z: st.z } : s.b[0] !== 0 ? { x: s.b[1], z: s.b[3] } : null) : null,
            yaw,
            px: eye.x,
            pz: eye.z,
            spectating,
            roundEnd: (s.r.ph === 'end' || s.r.ph === 'half' || s.r.ph === 'over') && s.r.win && s.r.why ? { win: s.r.win, why: s.r.why } : null,
            matesAlive,
            enemiesAlive,
            fps: Math.round(fps),
            worst: Math.round(worst),
            ping: useNightfallNet.getState().ping,
            lagging,
          };
        };

        raf = requestAnimationFrame(frame);
      }, 60);

      stop.current = () => {
        alive = false;
        clearTimeout(startTimer);
        cancelAnimationFrame(raf);
        rebuild.current = null;
        const g = settingsRef.current.graphics;
        watch.close();
        const lower = relief.spent && g.autoQuality ? lowerPreset(g.preset) : null;
        if (lower) cb.current.onQualityDrop(applyPreset(g, lower));
        // The next match asks the phone again: it is one class weaker than its name promised.
        if (relief.spent && g.autoQuality && g.byPhone) phoneWasSlow(is);
        sound?.dispose();
        sound = null;
        view?.dispose();
        view = null;
        renderer = null;
      };
    },
    // The stage's GL context lives as long as the match screen; settings are read through refs.
    [client, input, paused, curtain],
  );

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const glW = Math.max(1, Math.round(w * scale));
  const glH = Math.max(1, Math.round(h * scale));
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <GLView
          style={{ position: 'absolute', left: (w - glW) / 2, top: (h - glH) / 2, width: glW, height: glH, transform: [{ scale: 1 / scale }] }}
          onContextCreate={onContextCreate}
          // Read once, when the context is made. With the finishing pass the scene is drawn elsewhere: samples here would only cost.
          msaaSamples={settings.graphics.antialias && !settings.graphics.effects ? 4 : 0}
        />
      ) : null}
      {closed ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: curtain, backgroundColor: colors.photoStage, alignItems: 'center', justifyContent: 'center', paddingBottom: 96 }]}>
          <Text variant="caption" style={{ color: colors.onPhoto, letterSpacing: 3 }}>{t('nightfall.hud.loading')}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}));

/** What the local player holds, from the inventory on the wire. */
export function heldOf(slot: number, inv: Snapshot['me']['inv']): HeldItem {
  if (slot === SLOT.PRIMARY) return isWeaponId(inv[0]) ? inv[0] : null;
  if (slot === SLOT.SECONDARY) return isWeaponId(inv[3]) ? inv[3] : null;
  if (slot === SLOT.KNIFE) return 'knife';
  if (slot === SLOT.HE) return 'he';
  if (slot === SLOT.SMOKE) return 'smoke';
  if (slot === SLOT.BOMB) return 'bomb';
  return null;
}

/** Slots the player owns, in wheel order. */
export function ownedSlots(inv: Snapshot['me']['inv']): number[] {
  const out: number[] = [];
  if (inv[0]) out.push(SLOT.PRIMARY);
  if (inv[3]) out.push(SLOT.SECONDARY);
  out.push(SLOT.KNIFE);
  if (inv[6] > 0) out.push(SLOT.HE);
  if (inv[7] > 0) out.push(SLOT.SMOKE);
  if (inv[8]) out.push(SLOT.BOMB);
  return out;
}

function cycleSlot(s: Snapshot, dir: number): number {
  const owned = ownedSlots(s.me.inv);
  const i = owned.indexOf(s.me.slot);
  const next = owned[(((i < 0 ? 0 : i) + dir) % owned.length + owned.length) % owned.length];
  return next ?? -1;
}

function wrapPi(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Everything that changes what the view builds (FPS cap and the FPS counter do not). */
function graphicsKey(g: GraphicsSettings): string {
  return [g.preset, g.shadows, g.textures, g.particles, g.reflections, g.dynamicLights, g.effects, g.viewDistance, g.antialias].join('|');
}

