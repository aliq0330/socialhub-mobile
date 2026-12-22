import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { createRigFor, rigKeyOf, rigKeyOfRig, type CreatorAvatarRig } from '@/features/avatar';
import { useTheme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import type { AvatarCreatorConfig } from '../../../avatar/public.ts';
import { ReactionArt } from '../../components/EmoteArt';
import type { WorldRendererProps } from '../rendererRegistry';

import { buildScene, cutAwayWalls, type BuiltScene } from './buildScene';
import { CAMERA_FAR, CAMERA_NEAR, chooseDetail, computeCamera } from './camera';
import { avatarHeightM, clipFor, defaultAvatarFor, sceneYaw, standInColors } from './roomAvatars';
import { groundHeight, signText, type VenueDecor } from './decor/index.ts';
import { tagAt } from './labelHit';
import { buildSeatRings, type SeatRings } from './seatRings';
import { seatAt, type SeatSpot } from './seatSpots';
import { createLoadLog, createPerfMeter, type LoadSummary, type PerfSnapshot } from './perfMeter';
import { buildSceneSpec } from './sceneSpec';
import { disposeShared, geo, lambertMaterial, sceneClock } from './threeShared';
import { buildAtmosphere, type BuiltAtmosphere } from './atmosphere';
import { useT, translate } from '@/core/i18n';
import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { track } from '@/core/analytics';
import { useSettingsStore } from '@/store/settingsStore';
import { createAutoQuality, profileFor } from './quality';

const EMOTE_ICON: Record<string, string> = { wave: '👋', dance: '💃', clap: '👏', laugh: '😂', cry: '😢', celebrate: '🎉', handOnHip: '💁' };
// Frame cap, avatar detail and seat range come from the quality profile (quality.ts); MEDIUM = the former fixed 30 fps / 8 avatars.
/** One performance sample per minute in a room goes to analytics (fps and draw time only). */
const PERF_SAMPLE_MS = 60_000;
/** A full 3D avatar no longer among the nearest is kept this long before it is freed (no churn at the edge of the range). */
const KEEP_MS = 5000;
/** How high a seated avatar's hips are above the top of the seat cushion, and how far they sit back from the seat's centre (metres). */
const HIP_ABOVE_SEAT = 0.1;
const SIT_BACK = 0.03;
/** Seconds an avatar takes to settle onto (or rise from) its seat. */
const SIT_EASE = 0.3;
/** Seat height of the plain (undressed) venues' chairs. */
const PLAIN_SEAT_HEIGHT = 0.45;

/** What the performance overlay shows (refreshed about once a second while it is on). */
interface PerfView extends PerfSnapshot {
  full: number;
  players: number;
  triangles: number;
  calls: number;
  loads: LoadSummary;
}

/** A word on the venue (a sign on a wall or a table) drawn over the 3D view. */
interface SignLabel {
  id: string;
  x: number;
  y: number;
  text: string;
}

interface Label {
  id: string;
  x: number;
  y: number;
  name: string;
  emoji: string;
  /** Reaction from the emote wheel, shown above the name. */
  reaction: string | null;
  self: boolean;
}

/** One player in the scene: the light stand-in (always there) and, when near enough, their full 3D avatar. */
interface Slot {
  standIn: THREE.Group;
  standInKey: string;
  rig: CreatorAvatarRig | null;
  ready: boolean;
  busy: boolean;
  failed: boolean;
  clip: string;
  yaw: number;
  placed: boolean;
  wantedAt: number;
  /** 0 standing .. 1 settled on a seat: eases the avatar onto the cushion (`HIP_ABOVE_SEAT`). */
  sit: number;
  /** The player left while their model was loading: the model is freed when it arrives. */
  gone: boolean;
}

/** Texture-free canvas stand-in, the same shim expo-three uses, so three.js accepts an expo-gl context. */
function canvasFor(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  const real = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas;
  if (real && typeof real.getContext === 'function') return real;
  return {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    clientHeight: gl.drawingBufferHeight,
  } as unknown as HTMLCanvasElement;
}

/** A light figure in the avatar's colours: drawn far away and while the full 3D avatar loads. Shared geometry, cached materials. */
function buildStandIn(config: AvatarCreatorConfig): THREE.Group {
  const c = standInColors(config);
  const h = avatarHeightM(config);
  const g = new THREE.Group();
  const part = (geometry: THREE.BufferGeometry, colour: string, sx: number, sy: number, sz: number, y: number) => {
    const m = new THREE.Mesh(geometry, lambertMaterial(colour));
    m.scale.set(sx, sy, sz);
    m.position.y = y;
    g.add(m);
  };
  part(geo.cylinder, c.legs, 0.13, h * 0.47, 0.11, h * 0.235);
  part(geo.cylinder, c.body, 0.17, h * 0.33, 0.12, h * 0.63);
  part(geo.sphere, c.skin, 0.1, 0.12, 0.11, h * 0.88);
  part(geo.cap, c.hair, 0.106, 0.1, 0.116, h * 0.9);
  return g;
}

/**
 * The 3D world: a Three.js scene drawn on an expo-gl surface. Every player is drawn with their own 3D avatar (the character
 * they made in the 3D creator): the nearest few (`chooseDetail`) as the full rigged model playing walk / run / sit / emote clips,
 * the others, and anyone whose model is still loading, as a light figure in their avatar's colours. Models are built one at a
 * time and freed when a player moves away or leaves. Venues come from the same layout the engine collides against. It reads the
 * engine's frame, never writes to it. Name tags are ordinary React Native views, so text stays crisp and tappable.
 */
function ThreeWorldViewBase(props: WorldRendererProps) {
  const t = useT();
  const { colors } = useTheme();
  const propsRef = useRef(props);
  propsRef.current = props;
  const qualitySetting = useSettingsStore((s) => s.graphicsQuality);
  const qualityRef = useRef(qualitySetting);
  qualityRef.current = qualitySetting;
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [labels, setLabels] = useState<Label[]>([]);
  const [signs, setSigns] = useState<SignLabel[]>([]);
  const [perf, setPerf] = useState<PerfView | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const labelsRef = useRef<Label[]>([]);
  labelsRef.current = labels;
  const seatSpotsRef = useRef<SeatSpot[]>([]);

  useEffect(() => {
    const ref = props.tapRef;
    if (!ref) return undefined;
    const handler = (x: number, y: number) => {
      const id = tagAt(labelsRef.current, x, y);
      if (id) {
        propsRef.current.onSelectPlayer?.(id);
        return;
      }
      const seat = seatAt(seatSpotsRef.current, x, y);
      if (seat) propsRef.current.onSelectSeat?.(seat);
    };
    ref.current = handler;
    return () => {
      if (ref.current === handler) ref.current = null;
    };
  }, [props.tapRef]);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      assertWebGL2(gl);
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas: canvasFor(gl), context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' }));
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(62, gl.drawingBufferWidth / gl.drawingBufferHeight, CAMERA_NEAR, CAMERA_FAR);
      const hemi = new THREE.HemisphereLight('#ffffff', '#5a5f6e', 1.3);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight('#fff4e8', 1.6);
      sun.position.set(4, 9, 5);
      scene.add(sun);

      let venueId = '';
      let built: BuiltScene | null = null;
      let decor: VenueDecor | null = null;
      let atmosphere: BuiltAtmosphere | null = null;
      let rings: SeatRings | null = null;
      const slots = new Map<string, Slot>();
      const tmp = new THREE.Vector3();
      let sizeW = gl.drawingBufferWidth;
      let sizeH = gl.drawingBufferHeight;
      let raf = 0;
      let lastDraw = 0;
      let lastLabels = 0;
      let alive = true;
      let signature = '';
      let signsSignature = '';
      /** Only one 3D avatar is built at a time (loading is the heavy part). */
      let building = false;
      const meter = createPerfMeter();
      const loads = createLoadLog();
      let lastPerf = 0;
      let lastSample: number | null = null; // the first minute (loading) is not sampled
      const auto = createAutoQuality();

      const freeRig = (slot: Slot) => {
        slot.rig?.dispose();
        slot.rig = null;
        slot.ready = false;
      };

      /** Builds (or rebuilds for a sex change) the full avatar of one slot, then applies its look. */
      const build = (slot: Slot, config: AvatarCreatorConfig) => {
        const startedAt = performance.now();
        building = true;
        slot.busy = true;
        if (slot.rig && rigKeyOfRig(slot.rig) !== rigKeyOf(config)) freeRig(slot);
        const make = slot.rig ? Promise.resolve(slot.rig) : createRigFor(config);
        void make
          .then(async (rig) => {
            if (!alive || slot.gone) {
              if (slot.rig === rig) slot.rig = null;
              rig.dispose();
              return;
            }
            if (slot.rig !== rig) {
              slot.rig = rig;
              rig.root.visible = false;
              scene.add(rig.root);
            }
            slot.clip = '';
            slot.ready = true;
            loads.add(performance.now() - startedAt);
          })
          .catch(() => {
            // the model could not be built: this player keeps the light figure, the room goes on
            slot.failed = true;
            freeRig(slot);
          })
          .then(() => {
            if (slot.gone) freeRig(slot);
          })
          .finally(() => {
            slot.busy = false;
            building = false;
          });
      };

      const loadVenue = (p: WorldRendererProps) => {
        if (built) {
          scene.remove(built.group);
          for (const g of built.owned) g.dispose();
        }
        if (atmosphere) {
          for (const o of atmosphere.objects) scene.remove(o);
          atmosphere.dispose();
          atmosphere = null;
        }
        const spec = buildSceneSpec(p.layout);
        built = buildScene(spec);
        scene.add(built.group);
        // An open-air venue with an atmosphere draws its own sky, sea and gulls on the scene clock, and its ground in sand.
        const air = spec.decor?.atmosphere;
        if (air) {
          atmosphere = buildAtmosphere(air);
          for (const o of atmosphere.objects) scene.add(o);
          if (atmosphere.ground) for (const m of built.ground) m.material = atmosphere.ground;
        }
        scene.background = new THREE.Color(spec.palette.sky);
        scene.fog = new THREE.Fog(spec.palette.fog, spec.decor?.fog.near ?? 16, spec.decor?.fog.far ?? 40);
        decor = spec.decor;
        if (rings) {
          scene.remove(rings.mesh);
          rings.dispose();
        }
        rings = buildSeatRings(p.layout.seats, (x, z) => groundHeight(decor, x, z));
        scene.add(rings.mesh);
        const light = spec.decor?.light;
        hemi.color.set(light?.sky ?? '#ffffff');
        hemi.groundColor.set(light?.ground ?? '#5a5f6e');
        hemi.intensity = light?.skyIntensity ?? 1.3;
        sun.color.set(light?.sun ?? '#fff4e8');
        sun.intensity = light?.sunIntensity ?? 1.6;
        // the light comes from where the sky draws the sun (engine z is scene -z); the plain venues keep the old fixed direction
        if (air) sun.position.set(air.sun[0] * 10, air.sun[1] * 10, -air.sun[2] * 10);
        else sun.position.set(4, 9, 5);
        venueId = p.layout.venueId;
      };

      const draw = (now: number, dt: number) => {
        const p = propsRef.current;
        if (p.layout.venueId !== venueId) loadVenue(p);
        const time = now / 1000;
        sceneClock.value = time;

        if (gl.drawingBufferWidth !== sizeW || gl.drawingBufferHeight !== sizeH) {
          sizeW = gl.drawingBufferWidth;
          sizeH = gl.drawingBufferHeight;
          renderer.setSize(sizeW, sizeH, false);
          camera.aspect = sizeW / sizeH;
        }

        const players = [...p.frame.others, p.frame.self];
        const distances = new Map<string, number>();
        for (const pl of players) distances.set(pl.userId, Math.hypot(pl.x - p.frame.self.x, pl.z - p.frame.self.z));
        const profile = profileFor(qualityRef.current, auto.level());
        const wantFull = chooseDetail(distances, profile.fullDetailCount, profile.fullDetailRange);
        rings?.update(p.frame.seats, p.frame.self.x, p.frame.self.z);

        const seen = new Set<string>();
        let nextBuild: { slot: Slot; config: AvatarCreatorConfig; d: number } | null = null;
        for (const pl of players) {
          seen.add(pl.userId);
          const config = p.avatars?.get(pl.userId) ?? defaultAvatarFor(pl.userId);
          const key = config.sex;
          let slot = slots.get(pl.userId);
          if (!slot) {
            slot = { standIn: buildStandIn(config), standInKey: key, rig: null, ready: false, busy: false, failed: false, clip: '', yaw: 0, placed: false, wantedAt: 0, sit: 0, gone: false };
            slots.set(pl.userId, slot);
            scene.add(slot.standIn);
          } else if (slot.standInKey !== key) {
            scene.remove(slot.standIn);
            slot.standIn = buildStandIn(config);
            slot.standInKey = key;
            scene.add(slot.standIn);
          }

          const wanted = pl.isSelf || wantFull.has(pl.userId);
          if (wanted) slot.wantedAt = now;
          else if (slot.rig && !slot.busy && now - slot.wantedAt > KEEP_MS) freeRig(slot);

          // the nearest wanted player whose model is missing or out of date is built next
          const stale = !slot.rig || rigKeyOfRig(slot.rig) !== rigKeyOf(config);
          if (wanted && stale && !slot.busy && !slot.failed) {
            const d = pl.isSelf ? -1 : (distances.get(pl.userId) ?? 99);
            if (!nextBuild || d < nextBuild.d) nextBuild = { slot, config, d };
          }

          const target = sceneYaw(pl.rot);
          if (!slot.placed) slot.yaw = target;
          else {
            let dy = target - slot.yaw;
            dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            slot.yaw += dy * 0.35;
          }
          slot.placed = true;

          const showRig = !!slot.rig && slot.ready;
          slot.standIn.visible = !showRig;
          const gy = groundHeight(decor, pl.x, pl.z);
          slot.standIn.position.set(pl.x, gy, -pl.z);
          slot.standIn.rotation.y = slot.yaw;
          if (slot.rig && showRig) {
            const rig = slot.rig;
            rig.root.visible = true;
            rig.root.position.set(pl.x, gy, -pl.z);
            rig.root.rotation.y = slot.yaw;
            const clip = clipFor(pl.movement, pl.animation);
            if (clip !== slot.clip) {
              rig.play(clip);
              slot.clip = clip;
            }
            rig.applyLook(config); // the face settings (a no-op while they stay the same)
            rig.update(dt, time);
            // Seated: ease the hips onto the seat's cushion (the sitting clip's own hip position is measured from the pose, not guessed).
            slot.sit = Math.min(1, Math.max(0, slot.sit + (pl.movement === 'sit' ? dt : -dt) / SIT_EASE));
            const hips = slot.sit > 0 ? rig.hipsLocal() : null;
            if (hips) {
              const fx = Math.sin(slot.yaw);
              const fz = Math.cos(slot.yaw);
              const wx = hips.x * fz + hips.z * fx;
              const wz = -hips.x * fx + hips.z * fz;
              const top = gy + (decor?.seatHeight ?? PLAIN_SEAT_HEIGHT) + HIP_ABOVE_SEAT;
              const k = slot.sit;
              const tx = pl.x - fx * SIT_BACK - wx;
              const ty = top - hips.y;
              const tz = -pl.z - fz * SIT_BACK - wz;
              rig.root.position.set(pl.x + (tx - pl.x) * k, gy + (ty - gy) * k, -pl.z + (tz + pl.z) * k);
            }
          }
        }
        if (!building && nextBuild) build(nextBuild.slot, nextBuild.config);
        for (const [id, slot] of slots) {
          if (seen.has(id)) continue;
          scene.remove(slot.standIn);
          slot.gone = true;
          if (!slot.busy) freeRig(slot);
          slots.delete(id);
        }

        const cam = computeCamera(p.frame.self, p.camera.yaw, p.camera.zoom, p.camera.pitch);
        camera.fov = cam.fov;
        camera.position.set(cam.position.x, cam.position.y, cam.position.z);
        camera.lookAt(cam.target.x, cam.target.y, cam.target.z);
        // Shift the picture up so the player sits above the thumb controls, not behind them.
        camera.setViewOffset(sizeW, sizeH, 0, Math.round(sizeH * 0.1), sizeW, sizeH);
        camera.updateProjectionMatrix();
        if (built) cutAwayWalls(built, p.layout.bounds, cam.position.x, -cam.position.z, cam.position.y);
        atmosphere?.follow(camera.position);
        renderer.render(scene, camera);
        (gl as { endFrameEXP?: () => void }).endFrameEXP?.();

        if (now - lastLabels >= 120) {
          lastLabels = now;
          const next: Label[] = [];
          for (const pl of players) {
            const slot = slots.get(pl.userId);
            if (!slot) continue;
            const standing = slot.rig && slot.ready ? slot.rig.height() : avatarHeightM(p.avatars?.get(pl.userId) ?? defaultAvatarFor(pl.userId));
            tmp.set(pl.x, groundHeight(decor, pl.x, pl.z) + (pl.movement === 'sit' ? standing * 0.75 : standing) + 0.25, -pl.z).project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.2 || Math.abs(tmp.y) > 1.2) continue;
            if (!pl.isSelf && (distances.get(pl.userId) ?? 0) > 22) continue;
            next.push({
              id: pl.userId,
              x: (tmp.x * 0.5 + 0.5) * p.width,
              y: (-tmp.y * 0.5 + 0.5) * p.height,
              name: pl.info.displayName,
              emoji: EMOTE_ICON[pl.animation] ?? '',
              reaction: pl.reaction ?? null,
              self: pl.isSelf,
            });
          }
          const sig = next.map((l) => `${l.id}:${Math.round(l.x / 2)}:${Math.round(l.y / 2)}:${l.emoji}:${l.reaction ?? ''}`).join('|');
          if (sig !== signature) {
            signature = sig;
            setLabels(next);
          }

          // where the seats are on the screen (a tap on one walks there and sits) ...
          const seatTop = decor?.seatHeight ?? PLAIN_SEAT_HEIGHT;
          const spots: SeatSpot[] = [];
          for (const seat of p.layout.seats) {
            if (seat.id === p.frame.self.seatId || Math.hypot(seat.x - p.frame.self.x, seat.z - p.frame.self.z) > profile.seatRingRange) continue;
            const floor = groundHeight(decor, seat.x, seat.z);
            tmp.set(seat.x, floor + seatTop, -seat.z).project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
            const x = (tmp.x * 0.5 + 0.5) * p.width;
            const y = (-tmp.y * 0.5 + 0.5) * p.height;
            tmp.set(seat.x, floor + 0.075, -seat.z).project(camera);
            spots.push({ id: seat.id, x, y, x2: (tmp.x * 0.5 + 0.5) * p.width, y2: (-tmp.y * 0.5 + 0.5) * p.height });
          }
          seatSpotsRef.current = spots;

          // ... and the venue's signs ("Registrar", "Memory wall"), shown near them and hidden together with the wall they hang on
          const nextSigns: SignLabel[] = [];
          for (const sign of decor?.signs ?? []) {
            if (sign.group && built?.outerWalls[sign.group as keyof BuiltScene['outerWalls']]?.visible === false) continue;
            if (camera.position.distanceTo(tmp.set(sign.x, sign.y, -sign.z)) > sign.within) continue;
            tmp.project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
            nextSigns.push({ id: sign.id, x: (tmp.x * 0.5 + 0.5) * p.width, y: (-tmp.y * 0.5 + 0.5) * p.height, text: signText(sign.id) });
          }
          const signSig = nextSigns.map((l) => `${l.id}:${Math.round(l.x / 2)}:${Math.round(l.y / 2)}:${l.text}`).join('|');
          if (signSig !== signsSignature) {
            signsSignature = signSig;
            setSigns(nextSigns);
          }
        }
      };

      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        if (propsRef.current.paused) {
          lastDraw = 0;
          return;
        }
        const frameMs = profileFor(qualityRef.current, auto.level()).frameMs;
        if (now - lastDraw < frameMs) return;
        const dt = lastDraw ? Math.min(0.1, (now - lastDraw) / 1000) : frameMs / 1000;
        lastDraw = now;
        try {
          const drawStart = performance.now();
          draw(now, dt);
          meter.frame(now, performance.now() - drawStart);
          if (now - lastPerf >= 1000) {
            lastPerf = now;
            const snap = meter.take();
            if (snap && qualityRef.current === 'auto') {
              const before = auto.level();
              const changed = auto.sample(snap);
              if (changed) track('quality_change', { from: before, to: changed, auto: true });
            }
            if (lastSample === null) lastSample = now;
            if (snap && now - lastSample >= PERF_SAMPLE_MS) {
              lastSample = now;
              track('perf_sample', { area: 'world', fps: snap.fps, ms: snap.drawMs });
            }
            if (snap && propsRef.current.showPerf) {
              let full = 0;
              for (const slot of slots.values()) if (slot.rig && slot.ready) full++;
              setPerf({ ...snap, full, players: slots.size, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, loads: loads.summary() });
            }
          }
        } catch (e) {
          alive = false;
          cancelAnimationFrame(raf);
          setFailure(e instanceof Error ? e.message : translate('multiplayer.threeWorldViewBase.text3DViewStopped'));
        }
      };
      raf = requestAnimationFrame(loop);

      stop.current = () => {
        alive = false;
        cancelAnimationFrame(raf);
        for (const slot of slots.values()) freeRig(slot);
        slots.clear();
        rings?.dispose();
        rings = null;
        if (built) for (const g of built.owned) g.dispose();
        atmosphere?.dispose();
        atmosphere = null;
        disposeShared();
        renderer.dispose();
      };
    } catch (e) {
      setFailure(e instanceof Error ? e.message : translate('multiplayer.threeWorldViewBase.couldStart3DView'));
    }
  }, []);

  if (failure) {
    return (
      <View style={[styles.failure, { width: props.width, height: props.height, backgroundColor: colors.background }]}>
        <Text variant="bodyStrong" style={{ textAlign: 'center' }}>
          {t('multiplayer.threeWorldViewBase.viewCouldNotStart', { reason: failure.slice(0, 80) })}
        </Text>
        <Button
          label={t('common.shared.retry')}
          onPress={() => {
            stop.current?.();
            stop.current = null;
            setFailure(null);
            setAttempt((a) => a + 1);
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ width: props.width, height: props.height }} accessibilityLabel={t('multiplayer.threeWorldViewBase.virtualWorld3DView')}>
      <GLView key={attempt} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      {labels.map((l) => (
        <View
          key={l.id}
          pointerEvents="none"
          style={[styles.tag, { left: l.x - 60, top: l.y - 22, backgroundColor: props.selectedUserId === l.id ? colors.primary : 'rgba(0,0,0,0.45)' }]}
          accessibilityRole={l.self || !props.onSelectPlayer ? undefined : 'button'}
          accessibilityLabel={l.self ? t('common.shared.you') : t('multiplayer.threeWorldViewBase.open', { name: l.name })}
        >
          <Text variant="caption" style={styles.tagText} numberOfLines={1}>
            {l.emoji ? `${l.emoji} ` : ''}
            {l.self ? t('common.shared.you') : l.name.length > 14 ? `${l.name.slice(0, 13)}…` : l.name}
          </Text>
        </View>
      ))}
      {labels.map((l) =>
        l.reaction ? (
          <View key={`${l.id}-reaction`} pointerEvents="none" style={[styles.reaction, { left: l.x - 23, top: l.y - 72, backgroundColor: colors.onPhoto }]}>
            <ReactionArt id={l.reaction} size={36} />
          </View>
        ) : null,
      )}
      {signs.map((l) => (
        <View key={l.id} pointerEvents="none" style={[styles.sign, { left: l.x - 70, top: l.y - 12 }]}>
          <Text variant="caption" style={styles.signText} numberOfLines={1}>
            {l.text}
          </Text>
        </View>
      ))}
      {props.showPerf && perf ? (
        <View style={styles.perf} pointerEvents="none" accessibilityLabel={t('multiplayer.perfOverlay.label')}>
          <Text variant="caption" style={styles.perfText}>
            {t('multiplayer.perfOverlay.speed', { fps: perf.fps.toFixed(1), worst: Math.round(perf.worstMs), draw: perf.drawMs.toFixed(1) })}
          </Text>
          <Text variant="caption" style={styles.perfText}>
            {t('multiplayer.perfOverlay.models', { full: perf.full, players: perf.players, triangles: Math.round(perf.triangles / 1000), calls: perf.calls })}
          </Text>
          <Text variant="caption" style={styles.perfText}>
            {perf.loads.count > 0
              ? t('multiplayer.perfOverlay.loads', { last: Math.round(perf.loads.lastMs), avg: Math.round(perf.loads.avgMs), max: Math.round(perf.loads.maxMs), count: perf.loads.count })
              : t('multiplayer.perfOverlay.loadsNone')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { position: 'absolute', width: 120, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 2, paddingHorizontal: 6 },
  tagText: { color: '#FFFFFF' },
  reaction: { position: 'absolute', width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sign: { position: 'absolute', width: 140, alignItems: 'center' },
  signText: { color: '#5A3D2B', backgroundColor: 'rgba(247,241,230,0.92)', borderColor: '#D9B25F', borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  perf: { position: 'absolute', left: 8, top: 150, gap: 2, padding: 6, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)' },
  perfText: { color: '#FFFFFF' },
  failure: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
});

export const ThreeWorldView = memo(ThreeWorldViewBase);
