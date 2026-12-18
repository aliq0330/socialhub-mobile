import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type MutableRefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';

import { createSound, type SoundOut } from '../client/audio.ts';
import type { SpatialClip } from '../client/audioFiles.ts';
import { EMPTY_HUD, useNightfallHud, type HeldItem, type HudDot, type HudFrame } from '../client/hud.ts';
import { takeButtons, type InputState } from '../client/input.ts';
import { NightfallClient, nowMs, useNightfallNet } from '../client/net.ts';
import type { GraphicsSettings, NightfallSettings } from '../client/settingsModel.ts';
import { applyPreset, lowerPreset } from '../client/settingsModel.ts';
import type { Team } from '../engine/map.ts';
import { INDUSTRIAL_DISTRICT, isCovered, siteAt } from '../engine/map.ts';
import { BTN, eyeHeight, groundSpeed } from '../engine/movement.ts';
import type { RemoteView } from '../engine/netclient.ts';
import { HELD, PF, SLOT, type GameEvent, type Snapshot } from '../engine/protocol.ts';
import type { WeaponId } from '../engine/weapons.ts';
import { WEAPONS, inaccuracy, isWeaponId, recoilOffset } from '../engine/weapons.ts';
import { createNightfallView, type NightfallView } from '../render/view.ts';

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
  /** Automatic quality: the frame rate stayed low, use this graphics setting. */
  onQualityDrop: (g: GraphicsSettings) => void;
}

const MAP = INDUSTRIAL_DISTRICT;
const HUD_MS = 100;
const MAX_STEPS_PER_FRAME = 4;
const STEP_SOUND_EVERY = 2.3;

/** Sound for a weapon's shot (engine sound ids are the clip names). */
const fireClip = (w: WeaponId): SpatialClip => WEAPONS[w].sound;

export const NightfallStage = forwardRef<NightfallStageHandle, Props>(function NightfallStage({ client, settings, input, paused, onError, onQualityDrop }, ref) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cb = useRef({ onError, onQualityDrop });
  cb.current = { onError, onQualityDrop };
  const spectate = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const rebuild = useRef<((g: GraphicsSettings) => void) | null>(null);
  const gfxKey = graphicsKey(settings.graphics);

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
        }
        view?.dispose();
        view = createNightfallView(renderer, gl.drawingBufferWidth, gl.drawingBufferHeight, MAP, g);
        bufW = gl.drawingBufferWidth;
        bufH = gl.drawingBufferHeight;
        builtWith = graphicsKey(g);
        // A new view has intact glass and no smoke: show the round as it is now.
        brokenGlass.forEach((id) => view?.world.setGlassBroken(id, true));
      };

      // ---- per-match state kept by the loop ----
      const brokenGlass = new Set<number>();
      let start = 0;
      let sent = 0;
      let last = 0;
      let lastDraw = 0;
      let lastHud = 0;
      let roundNo = -1;
      let prevButtons = 0;
      let nextLocalShot = 0;
      let aimT = 0;
      let kickP = 0;
      let kickY = 0;
      let shake = 0;
      let stepDist = 0;
      let wasGround = true;
      let fallSpeed = 0;
      let lastBeep = 0;
      let thunderAt = 8 + Math.random() * 20;
      let thunderSoundAt = -1;
      let hitMarker: HudFrame['hitMarker'] = null;
      let hurt: HudFrame['hurt'] = [];
      let lookDX = 0;
      let lookDY = 0;
      let prevYaw = 0;
      let prevPitch = 0;
      let fpsFrames = 0;
      let fpsT = 0;
      let fps = 0;
      let lowWindows = 0;
      let lastSnapAt = 0;
      let lastSnapTick = -1;
      const remoteSteps = new Map<number, { x: number; z: number; d: number }>();

      const startTimer = setTimeout(() => {
        if (!alive) return;
        try {
          build(settingsRef.current.graphics);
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
          const cap = set.graphics.fpsCap;
          if (cap > 0 && lastDraw && now - lastDraw < 1000 / cap - 2) return;
          const dt = Math.min(0.1, last ? (now - last) / 1000 : 1 / 60);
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
            if (!s || paused.current || useNightfallNet.getState().status !== 'match') continue;
            if (client.backlog() > 10) continue;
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
          const eye = new THREE.Vector3();
          let yaw = inp.yaw;
          let pitch = inp.pitch;
          let crouch = st.crouch;
          if (alivePlayer) {
            eye.set(st.x + pred.smooth.x, st.y + pred.smooth.y + eyeHeight(st), st.z + pred.smooth.z);
          } else if (specView) {
            eye.set(specView.x, specView.y + 1.62 - specView.crouch * 0.57, specView.z);
            yaw = specView.yaw;
            pitch = specView.pitch;
            crouch = specView.crouch;
          } else {
            // Nobody to watch (or no snapshot yet): a slow look over the district.
            eye.set(MAP.overview.x, MAP.overview.y, MAP.overview.z);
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
          shake = Math.max(0, shake - dt * 2.5);
          const sh = shake * shake * 0.03;
          const aspect = bufW / Math.max(1, bufH);
          const hfov = (set.gameplay.fov * Math.PI) / 180;
          let vfov = (2 * Math.atan(Math.tan(hfov / 2) / aspect) * 180) / Math.PI;
          const zoom = def ? 1 + (def.zoom - 1) * aimT : 1;
          vfov *= zoom;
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
              shake = Math.min(1, shake + fallSpeed / 25);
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
          const roofed = isCovered(MAP, eye.x, eye.z, eye.y - 1.5);
          sound?.setAmbience({ rain: roofed ? 0.35 : 1, wind: roofed ? 0.15 : 0.45, city: 0.35, hum: roofed ? 0.4 : 0.05 });
          sound?.setListener({ x: eye.x, y: eye.y, z: eye.z, yaw });
          thunderAt -= dt;
          if (thunderAt <= 0) {
            thunderAt = 25 + Math.random() * 45;
            view.world.flash(0.6 + Math.random() * 0.4);
            thunderSoundAt = 1 + Math.random() * 2.5;
          }
          if (thunderSoundAt >= 0) {
            thunderSoundAt -= dt;
            if (thunderSoundAt < 0) sound?.play(Math.random() < 0.5 ? 'thunder_1' : 'thunder_2', { channel: 'ambience', volume: 0.8 });
          }

          // ---- draw ----
          if (gl.drawingBufferWidth !== bufW || gl.drawingBufferHeight !== bufH) {
            bufW = gl.drawingBufferWidth;
            bufH = gl.drawingBufferHeight;
            if (bufW > 1 && bufH > 1) view.resize(bufW, bufH);
          }
          view.render({
            dt,
            time: t / 1000,
            eye,
            yaw: yaw + (Math.random() - 0.5) * sh,
            pitch: pitch + (Math.random() - 0.5) * sh,
            kickPitch: alivePlayer ? kickP : 0,
            kickYaw: alivePlayer ? kickY : 0,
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
          });
          gl.endFrameEXP();

          // ---- frame rate and automatic quality ----
          fpsFrames++;
          fpsT += dt;
          if (fpsT >= 2) {
            fps = fpsFrames / fpsT;
            fpsFrames = 0;
            fpsT = 0;
            const g = set.graphics;
            const target = g.fpsCap > 0 ? g.fpsCap : 60;
            if (g.autoQuality && fps < target * 0.72) lowWindows++;
            else lowWindows = 0;
            if (lowWindows >= 3) {
              lowWindows = 0;
              const next = lowerPreset(g.preset);
              if (next) cb.current.onQualityDrop(applyPreset(g, next));
            }
          }

          // ---- HUD ----
          if (t - lastHud >= HUD_MS) {
            lastHud = t;
            hurt = hurt.map((h) => ({ a: h.a, age: h.age + HUD_MS / 1000 })).filter((h) => h.age < 1.6);
            if (hitMarker) hitMarker = hitMarker.age > 0.5 ? null : { ...hitMarker, age: hitMarker.age + HUD_MS / 1000 };
            useNightfallHud.setState({ frame: hudFrame(s, held, aimT, scoped, players, yaw, eye, specName, fps, t - lastSnapAt > 1500) });
          }
        };

        // ---- helpers that use the loop's state ----
        const sendStep = (s: Snapshot, t: number) => {
          const inp = input.current;
          let slot = inp.slot;
          inp.slot = -1;
          if (inp.cycle !== 0) {
            slot = cycleSlot(s, inp.cycle);
            inp.cycle = 0;
          }
          const b = takeButtons(inp);
          const limits = client.limits(s);
          client.sendCmd({ mx: inp.moveX, mz: inp.moveY, yaw: inp.yaw, pitch: inp.pitch, b, slot, rt: Math.round(client.renderTick(t)) }, limits);
          // The shot is shown at once (flash, sound, kick); the server decides whether and what it hit.
          const me = s.me;
          const held = heldOf(me.slot, me.inv);
          if (me.alive && held && isWeaponId(held) && s.r.ph !== 'buy' && me.act === null && me.rl < 0) {
            const def = WEAPONS[held];
            const fire = def.auto ? (b & BTN.FIRE) !== 0 : (b & BTN.FIRE) !== 0 && (prevButtons & BTN.FIRE) === 0;
            const mag = me.slot === SLOT.PRIMARY ? me.inv[1] : me.slot === SLOT.SECONDARY ? me.inv[4] : 1;
            if (fire && t >= nextLocalShot && (def.cls === 'melee' || mag > 0)) {
              nextLocalShot = t + def.interval * 1000;
              if (def.cls === 'melee') {
                view?.vm.knife(false);
                sound?.play('knife_swing', { volume: 0.8 });
              } else {
                view?.vm.fire();
                const m = view?.muzzleWorld();
                if (m) view?.fx.muzzle(m.x, m.y, m.z, def.cls !== 'pistol');
                sound?.play(fireClip(held), { volume: 0.9 });
              }
            }
            if (def.cls === 'melee' && b & BTN.ALT && (prevButtons & BTN.ALT) === 0 && t >= nextLocalShot) {
              nextLocalShot = t + 1000;
              view?.vm.knife(true);
              sound?.play('knife_swing', { volume: 0.9, rate: 0.85 });
            }
          }
          prevButtons = b;
        };

        const footstep = (x: number, y: number, z: number, volume: number) => {
          const wet = !isCovered(MAP, x, z, y) && MAP.puddles.some((p) => ((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 < 1);
          const clip: SpatialClip = wet ? (Math.random() < 0.5 ? 'step_wet_1' : 'step_wet_2') : (`step_${1 + Math.floor(Math.random() * 4)}` as SpatialClip);
          sound?.at(clip, x, y, z, { volume, ref: 3 });
          if (wet && Math.random() < 0.5) view?.fx.impact(x, y + 0.02, z, 'world');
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
                fx.muzzle(from.x, from.y, from.z, def.cls !== 'pistol');
                sound?.at(fireClip(e.w), from.x, from.y, from.z, { ref: def.cls === 'pistol' ? 5 : 8 });
              }
              e.h.forEach((h, i) => {
                if (h[3] !== 3 && (def.tracer <= 1 || i % def.tracer === 0 || def.pellets > 1)) fx.tracer(from.x, from.y, from.z, h[0], h[1], h[2]);
                else if (h[3] === 3 && i === 0) fx.tracer(from.x, from.y, from.z, h[0], h[1], h[2]);
                if (h[3] === 0) {
                  fx.impact(h[0], h[1], h[2], 'world');
                  if (i === 0) sound?.at(Math.random() < 0.3 ? 'ricochet' : 'impact', h[0], h[1], h[2], { ref: 2, volume: 0.6 });
                } else if (h[3] === 1) fx.impact(h[0], h[1], h[2], 'flesh');
                else if (h[3] === 2) fx.impact(h[0], h[1], h[2], 'glass');
              });
              return;
            }
            case 'kill':
              if (e.v === me) {
                sound?.play('body_fall', { volume: 0.9 });
                spectate.current = 0;
              }
              view.chars.hit(e.v);
              return;
            case 'hurt': {
              const st = client.pred.state;
              const a = Math.atan2(-(e.x - st.x), -(e.z - st.z)) - input.current.yaw;
              hurt = [...hurt.slice(-4), { a, age: 0 }];
              sound?.play('hit_flesh', { volume: 0.8 });
              shake = Math.min(1, shake + e.d / 80);
              return;
            }
            case 'hit':
              hitMarker = { hs: e.hs, kill: e.kill, age: 0 };
              sound?.play(e.hs ? 'metal_hit' : 'hit_flesh', { channel: 'ui', volume: 0.55 });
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
              shake = Math.min(1, shake + 0.6 / Math.max(1, dist(e.x, e.z) / 8));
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
              view.world.flash(0.8);
              shake = 1;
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
          lagging: boolean,
        ): HudFrame => {
          if (!s) return { ...EMPTY_HUD, fps: Math.round(fps), lagging };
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
          const site = me.alive ? siteAt(MAP, st.x, st.z, st.y) : null;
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
          const spread = def ? inaccuracy(def, { speed01, air: !st.onGround, crouch: st.crouch, aiming: aim > 0.5, bloom: me.sh }) : 0;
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
        sound?.dispose();
        sound = null;
        view?.dispose();
        view = null;
        renderer = null;
      };
    },
    // The stage's GL context lives as long as the match screen; settings are read through refs.
    [client, input, paused],
  );

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const scale = settings.graphics.renderScale;
  const glW = Math.max(1, Math.round(w * scale));
  const glH = Math.max(1, Math.round(h * scale));
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size ? (
        <GLView
          style={{ position: 'absolute', left: (w - glW) / 2, top: (h - glH) / 2, width: glW, height: glH, transform: [{ scale: 1 / scale }] }}
          onContextCreate={onContextCreate}
        />
      ) : null}
    </View>
  );
});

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
  return [g.preset, g.shadows, g.textures, g.particles, g.reflections, g.dynamicLights, g.viewDistance, g.antialias].join('|');
}

