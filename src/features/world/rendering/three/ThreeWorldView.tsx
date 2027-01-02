import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import * as THREE from 'three';

import { createRigFor, figureInSteps, type Figure, type FigureOptions, STAFF_FILE, rigKeyOf, rigKeyOfRig, type CreatorAvatarRig } from '@/features/avatar';
import { useTheme } from '@/core/theme';
import { Button, Icon, ProgressBar, Text } from '@/shared/components';

import { clipPace, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import { ReactionArt } from '@/shared/venue/EmoteArt';
import type { CrewMember, CrewPose, WorldBoard, WorldRendererProps } from '../rendererRegistry';
import { unknownPlayer, type RenderPlayer } from '../../engine';

import { CAMERA_FAR, CAMERA_NEAR, FollowEase, HIDE_SELF_WITHIN, chooseDetail, computeCamera, easeReach, fitCamera, headHeight, hiddenBehind, lensFor, nearPlane, seatYaw } from '@/shared/venue/camera';
import { avatarHeightM, clipFor, defaultAvatarFor, sceneYaw, standInColors } from './roomAvatars';
import { PLAIN_SEAT_HEIGHT, decorFor, groundHeight, signText, type VenueDecor } from './decor/index.ts';
import { arrangeTags, tagAt } from './labelHit';
import { createCrewThings } from './crewThings';
import { createDanceLights, type DanceLights } from './danceLights';
import { createRegister, type Register } from './register';
import { filmCamera, screenRect, shotCamera } from './filmCamera';
import { seatAt, type SeatSpot } from './seatSpots';
import { createLoadLog, createPerfMeter, type LoadSummary, type PerfSnapshot } from './perfMeter';
import { ghostOf, setSeeThrough } from './ghost';
import { basicMaterial, contactShadowMaterial, disposeShared, geo, sceneClock } from './threeShared';
import { createVenueLayer, type VenueState } from './venue/venueLayer';
import { disposeStandIns, standInGeometry, standInMaterial, toneOf, toneRig } from './standIn';
import { useT, translate } from '@/core/i18n';
import { createSight } from '@/core/gl/sight';
import { SceneView, assertWebGL2, knownPhoneClass, lowPowerNow, memoryWarnings, memoryWasShort, phoneClass, watchView, withWebGL2Context } from '@/core/gl';
import { createGovernor, easeFor, NO_EASE, shareOf, type Ease } from '@/core/gl/governor';
import { halveLarge } from '@/core/gl/halve';
import { pictureCost, screenQueueOf } from '@/core/gl/pictures';
import { sendPictures } from '@/core/gl/sendPictures';
import { track } from '@/core/analytics';
import { useSettingsStore } from '@/store/settingsStore';
import { Pin, type PinSpots } from './Pins';
import { createPilot, easeAfter, profileFor, surfaceSize, QUALITY_PROFILES, type QualityLevel } from './quality';

const EMOTE_ICON: Record<string, string> = { wave: '👋', dance: '💃', clap: '👏', laugh: '😂', cry: '😢', celebrate: '🎉', handOnHip: '💁' };
// Avatar detail and seat range come from the quality profile (quality.ts), the pace from the governor (core/gl/governor.ts).
/** A full 3D avatar no longer among the nearest is drawn this much longer ... */
const SHOW_MS = 1500;
/** ... and kept, unseen, this long: building one again is a visible stop, and whoever walks to and fro did that to everybody at the edge of the range. */
const KEEP_MS = 90_000;
/** So many unseen ones are kept; more of them, or a phone short of memory, and they go after `KEEP_SHORT_MS`. Who works here is always kept. */
const KEEP_MOST = 4;
const KEEP_SHORT_MS = 5000;
/** The longest the last picture is held while the surface changes its size, ms. */
const RESIZE_MS = 250;
/** People farther off than this (metres) move with every second picture at the light levels; they are this long behind at most (seconds). */
const FAR_MOVES = 6;
const FAR_OWED = 0.045;
/** Metres between the top of a head and the name over it. */
const NAME_ABOVE = 0.06;
/** How high a seated avatar's hips are above the top of the seat cushion, and how far they sit back from the seat's centre (metres). */
const HIP_ABOVE_SEAT = 0.1;
const SIT_BACK = 0.03;
/** Metres between two pictures of a ceremony: nobody walks that fast, they were put there. */
const CUT = 0.25;
/** Seconds an avatar takes to settle onto (or rise from) its seat. */
const SIT_EASE = 0.3;
/** Signs over tables and machines: how wide they get, and from how far they are read (metres). */
const BOARD_WIDTH = 168;
const SAY_WIDTH = 230;
/** The round buttons stand at the right edge: words are not hidden under them. */
const SAY_ASIDE = 66;
/** Words begin below the buttons at the top (and the row of the venue's own button under them), even when the head of the speaker is up there. */
const SAY_BELOW = 52;
const SAY_LINE = 36;
const BOARD_RANGE = 13;
const TALK_RING = '#3DF08A';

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
  text: string;
}

interface BoardLabel extends WorldBoard {
  left: number;
  top: number;
}

/** What of a label React draws; where it stands is told by `PinSpots` with every picture. */
type Shown = Omit<Label, 'x' | 'y' | 'far'>;
const shownOf = ({ x: _x, y: _y, far: _far, ...rest }: Label): Shown => rest;

interface Label {
  id: string;
  x: number;
  y: number;
  name: string;
  emoji: string;
  /** Reaction from the emote wheel, shown above the name. */
  reaction: string | null;
  self: boolean;
  talks: boolean;
  /** Metres from you. */
  far: number;
  /** Somebody who works here: their name tag looks different, and what they say stands over it. */
  staff?: boolean;
  say?: string | null;
}

/** One player in the scene: the light stand-in (always there) and, when near enough, their full 3D avatar. */
interface Slot {
  standIn: THREE.Mesh;
  /** Soft dark spot under the feet: the venues' own shadows are baked, a person's is this. */
  shadow: THREE.Mesh;
  /** The ring under whoever is talking. */
  talk: THREE.Mesh | null;
  standInKey: string;
  /** Seconds its movement has not been worked out for yet. */
  owed: number;
  cloth: THREE.MeshLambertMaterial;
  rig: CreatorAvatarRig | null;
  /** The same person as one mesh, for whoever is not right in front of the camera; null: it could not be made, or not yet. */
  figure: Figure | null;
  /** That one is shown now. */
  light: boolean;
  /** What their picture was painted from. */
  painted: AvatarCreatorConfig | null;
  ready: boolean;
  busy: boolean;
  failed: boolean;
  clip: string;
  yaw: number;
  placed: boolean;
  wantedAt: number;
  /** 0 standing .. 1 settled on a seat: eases the avatar onto the cushion (`HIP_ABOVE_SEAT`). */
  sit: number;
  /** Where they were in the last picture and how fast they really go (metres a second, smoothed): the feet keep that pace. */
  x: number;
  z: number;
  speed: number;
  /** They were held in a movement in the last picture. */
  held: boolean;
  /** Where the body is beside its own place (a dance goes about on the floor): the shadow and the name follow it. */
  aside: { x: number; z: number };
  /** Knows the movements of who works in a venue. */
  learned: 'no' | 'soon' | 'yes';
  /** The player left while their model was loading: the model is freed when it arrives. */
  gone: boolean;
}

/** From so many metres to the camera on, a person is drawn as one mesh with one picture instead of five to eight. */
const LIGHT_FROM = 4.5;
const USUAL_LENS = Math.tan((62 * Math.PI) / 360);
/** How finely that one mesh is made. On a light level it is the only one: a person's own pictures leave the memory once it is painted. */
const figureFor = (spare: boolean, self: boolean): FigureOptions =>
  spare ? { cell: 0.03, fine: 0.013, size: 1024, relief: false, whole: false } : { cell: self ? 0.018 : 0.024, fine: self ? 0.009 : 0.011, size: self ? 1024 : 512, relief: true, whole: true };
/** What may be worked at with one picture of the room (ms). */
const SLICE_MS = 2.5;
/** Somebody's one mesh while the room goes on. Null when it is not wanted any more or cannot be made: then they are drawn with all their parts. */
async function inSlices(steps: Generator<void, Figure>, go: () => boolean): Promise<Figure | null> {
  try {
    for (;;) {
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      if (!go()) { steps.return(undefined as never); return null; }
      const until = performance.now() + SLICE_MS;
      do { const r = steps.next(); if (r.done) return r.value; } while (performance.now() < until);
    }
  } catch { return null; }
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

/** Somebody of the venue as the drawing loop knows people. */
const crewPlayer = (m: CrewMember, pose?: CrewPose): RenderPlayer => ({
  userId: m.id, x: pose?.x ?? m.x, z: pose?.z ?? m.z, rot: pose?.rot ?? m.rot, movement: m.movement ?? 'idle', animation: m.animation, held: m.held ?? null, seatId: null, isSelf: false, info: unknownPlayer(m.id),
});

/** The seat a seated player is on: the engine says it for you, for others it is the one they are at. */
function nearestSeat(seats: readonly { id: string; x: number; z: number }[], x: number, z: number): string | null {
  let best: string | null = null;
  let d = 1;
  for (const s of seats) {
    const e = Math.hypot(s.x - x, s.z - z);
    if (e < d) {
      d = e;
      best = s.id;
    }
  }
  return best;
}

/**
 * The 3D world: a Three.js scene drawn on an expo-gl surface. Every player is drawn with their own 3D avatar (the character
 * they made in the 3D creator): the nearest few (`chooseDetail`) as the full rigged model playing walk / run / sit / emote clips,
 * the others, and anyone whose model is still loading, as a light figure in their avatar's colours. Models are built one at a
 * time and freed when a player moves away or leaves. The venue is a dressed scene file (`venue/venueLayer.ts`) made for the same layout the engine
 * collides against. The camera stays inside the venue (`fitCamera`). It reads the engine's frame, never writes to it. Name tags are ordinary React Native views, so text stays crisp and tappable.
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
  const [labels, setLabels] = useState<Shown[]>([]);
  const spots = useSharedValue<PinSpots>({});
  const [signs, setSigns] = useState<SignLabel[]>([]);
  const [boards, setBoards] = useState<BoardLabel[]>([]);
  const boardsRef = useRef<BoardLabel[]>([]);
  const [perf, setPerf] = useState<PerfView | null>(null);
  const [venueState, setVenueState] = useState<VenueState>({ kind: 'loading', done: 0 });
  const [level, setLevel] = useState<QualityLevel>(() => profileFor(qualitySetting, 'medium').level);
  /** Share of the level's sharpness (each side) while the phone cannot carry all of it. */
  const [share, setShare] = useState(1);
  const stop = useRef<(() => void) | null>(null);
  const labelsRef = useRef<Label[]>([]);
  /** The drawing surface as it is laid out now. */
  const surfaceRef = useRef<ReturnType<typeof surfaceSize> | null>(null);
  /** The size (points) the phone has really given the surface: it comes a moment after the size asked for. */
  const laidRef = useRef<{ w: number; h: number } | null>(null);
  const seatSpotsRef = useRef<SeatSpot[]>([]);
  /** The place on my floor under a point of the phone, in the world's own coordinates. */
  const groundRef = useRef<((x: number, y: number) => { x: number; z: number } | null) | null>(null);

  useEffect(() => {
    const ref = props.tapRef;
    if (!ref) return undefined;
    const handler = (x: number, y: number) => {
      // a sign is meant when it is hit itself; around it the name of a person comes first
      const hit = (w: number, h: number) => boardsRef.current.find((b) => Math.abs(x - b.left) < w && Math.abs(y - b.top) < h);
      const sign = hit(BOARD_WIDTH / 2 - 14, 20);
      if (sign) {
        propsRef.current.onSelectBoard?.(sign.id);
        return;
      }
      const id = tagAt(labelsRef.current, x, y);
      if (id) {
        if (labelsRef.current.some((l) => l.id === id && l.staff)) propsRef.current.onSelectBoard?.(id);
        else propsRef.current.onSelectPlayer?.(id);
        return;
      }
      const board = hit(BOARD_WIDTH / 2 + 6, 30);
      if (board) {
        propsRef.current.onSelectBoard?.(board.id);
        return;
      }
      const seat = seatAt(seatSpotsRef.current, x, y);
      if (seat) {
        propsRef.current.onSelectSeat?.(seat);
        return;
      }
      const p = propsRef.current;
      const { minX, maxX, minZ, maxZ } = p.layout.bounds;
      const spot = p.film || p.shot ? null : (groundRef.current?.(x, y) ?? null);
      if (spot && spot.x > minX && spot.x < maxX && spot.z > minZ && spot.z < maxZ) p.onSelectGround?.(spot.x, spot.z);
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
      // the curve of the venue's own shaders, so people and room go bright the same way
      renderer.toneMapping = THREE.NeutralToneMapping;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(62, gl.drawingBufferWidth / gl.drawingBufferHeight, CAMERA_NEAR, CAMERA_FAR);
      groundRef.current = (x, y) => {
        const { width: w, height: h, frame: f } = propsRef.current;
        const to = new THREE.Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        const far = (groundHeight(decor, f.self.x, f.self.z) - camera.position.y) / to.y;
        // the sky, or a floor so far off that a finger cannot mean one spot of it
        return to.y < -0.02 && far > 0 && far < 22 ? { x: camera.position.x + to.x * far, z: -(camera.position.z + to.z * far) } : null;
      };
      // two lights for people only: the venue carries its own, and lends these its colours where the player stands
      const hemi = new THREE.HemisphereLight('#ffffff', '#5a5f6e', 1.3);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight('#fff4e8', 1.6);
      sun.position.set(4, 9, 5);
      scene.add(sun);
      let shownLevel = '';
      let alive = true;
      /** The venue is there: from now on the pace counts. */
      let inside = false;
      const here = new THREE.Color();
      const there = new THREE.Color();
      const layer = createVenueLayer(scene, renderer, (s) => {
        if (!alive) return;
        setVenueState(s);
        if (s.kind !== 'loading') watch.ready();
        inside = s.kind !== 'loading';
      }, () => smallPictures());

      let venueId = '';
      let decor: VenueDecor | null = null;
      /** 0 standing, 1 sitting: the camera comes down with the player. */
      let sitting = 0;
      /** The chair the view was turned for, the yaw asked for, and what is left of the way there. */
      let seatSeen: string | null = null;
      let wanted: number | null = null;
      let swing = 0;
      let yawBefore = propsRef.current.camera.yaw;
      /** How far from the player's head the camera may be now (metres): short at once when a wall is in the way, long again gently. */
      let reach = Infinity;
      const slots = new Map<string, Slot>();
      const sight = createSight();
      const tmp = new THREE.Vector3();
      let sizeW = gl.drawingBufferWidth;
      let sizeH = gl.drawingBufferHeight;
      let raf = 0;
      let lastDraw = 0;
      let lastLabels = 0;
      let signature = '';
      let signsSignature = '';
      let boardsSignature = '';
      let filmSignature = '';
      let dance: DanceLights | null = null;
      const things = createCrewThings(scene);
      const poses = new Map<string, CrewPose>();
      let register: Register | null = null;
      /** Only one 3D avatar is built at a time (loading is the heavy part). */
      let building = false;
      const meter = createPerfMeter();
      const loads = createLoadLog();
      let lastPerf = 0;
      const pilot = createPilot(qualityRef.current, knownPhoneClass(), memoryWasShort());
      let weak = knownPhoneClass() === 'weak';
      const queue = screenQueueOf(gl);
      // the phone saves power: half the pictures, unless the level was chosen by hand
      const saving = () => qualityRef.current === 'auto' && lowPowerNow();
      const paceFrom = (start: Readonly<Ease>) => createGovernor({ start, measures: queue.measures, saving });
      // an old phone is given an even 30 from the first picture
      let pace = paceFrom(weak ? { ...NO_EASE, half: true } : NO_EASE);
      let measured = false;
      void phoneClass(gl).then((is) => {
        if (!alive) return;
        if ((is === 'weak') !== weak && !measured) pace = paceFrom(is === 'weak' ? { ...NO_EASE, half: true } : NO_EASE);
        weak = is === 'weak';
        pilot.phoneIs(is);
      });
      let shownShare = 1;
      const view = new FollowEase();
      /** What stands over the picture, and where in the world: names, signs, boards. `up`: how far a name was moved out of the way of another (points). */
      let pins: { name: string; id?: string; at?: THREE.Vector3; up: number; lift: number }[] = [];
      const lifts = new Map<string, number>();
      /** A phone that ran short of memory gets smaller pictures whatever was chosen: a softer wall is better than an app that closes. */
      const smallPictures = () => memoryWasShort() || pilot.profile().spare || (weak && qualityRef.current !== 'medium' && qualityRef.current !== 'high');
      let areSmall = smallPictures();
      const makeSmall = () => {
        areSmall = true;
        layer.lighten();
        for (const slot of slots.values()) if (slot.rig && slot.ready) halveLarge(renderer, slot.rig.root);
      };
      let warned = memoryWarnings();
      const watch = watchView('world', () => { return { level: pilot.profile().level, auto: qualityRef.current === 'auto', want: pace.ease.half || saving() ? 30 : 60, eased: pace.ease.picture + pace.ease.work }; });

      const freeRig = (slot: Slot) => {
        slot.figure?.dispose();
        slot.figure = null;
        slot.rig?.dispose();
        slot.rig = null;
        slot.ready = false;
      };

      /** Builds (or rebuilds for a sex change) the full avatar of one slot, then applies its look. */
      const build = (slot: Slot, config: AvatarCreatorConfig, staff: boolean, self: boolean) => {
        const startedAt = performance.now();
        building = true;
        slot.busy = true;
        if (slot.rig && (slot.figure || rigKeyOfRig(slot.rig) !== rigKeyOf(config))) freeRig(slot);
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
              // where there is a register there is a ceremony: the movements for two are there before the couple comes in
              if (propsRef.current.register) void rig.ready('Arm_in_arm_lead');
            }
            slot.learned = staff ? 'yes' : 'no';
            if (staff) await rig.learn(STAFF_FILE).catch(() => undefined); // without them they only stand and walk
            // one after the other while the light figure is still seen; who works here is seen from a few steps away: small pictures are enough
            const go = () => alive && !slot.gone && slot.rig === rig;
            const look = figureFor(pilot.profile().spare, self);
            await sendPictures(renderer, rig.root, { go, small: () => staff || smallPictures(), ...(look.whole ? { place: { scene, camera } } : {}) });
            if (!go()) return;
            rig.root.updateMatrixWorld(true);
            slot.figure = await inSlices(figureInSteps(rig, look, renderer), go);
            if (!go()) return;
            slot.painted = config;
            slot.light = !look.whole;
            await sendPictures(renderer, rig.root, { go, place: { scene, camera } });
            if (!go()) return;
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

      const enterVenue = (p: WorldRendererProps) => {
        layer.open(p.layout);
        decor = decorFor(p.layout);
        reach = Infinity;
        view.reset();
        venueId = p.layout.venueId;
      };

      /** What the picture before was spent on: the time between two pictures is the earlier one's. */
      let spent = { rules: 0, scene: 0, draw: 0, chip: 0 };
      /** One picture; answers how long it waited for the graphics chip (ms). */
      const draw = (now: number, dt: number): number => {
        const from = performance.now();
        const given = propsRef.current;
        const fresh = given.live?.();
        const p = fresh ? { ...given, frame: fresh } : given;
        if (p.layout.venueId !== venueId) enterVenue(p);
        const time = now / 1000;
        sceneClock.value = time;

        // On a phone expo-gl resizes the surface with the view (a turned phone, another quality) but gl.drawingBufferWidth keeps its first value for good.
        const native = Platform.OS === 'web' ? null : surfaceRef.current;
        const bufferW = native?.pixelW ?? gl.drawingBufferWidth;
        const bufferH = native?.pixelH ?? gl.drawingBufferHeight;
        if (bufferW !== sizeW || bufferH !== sizeH) {
          sizeW = bufferW;
          sizeH = bufferH;
          renderer.setSize(sizeW, sizeH, false);
          camera.aspect = sizeW / sizeH;
        }

        const crew = new Map((p.crew ?? []).map((m) => [m.id, m]));
        const avatarOf = (id: string) => crew.get(id)?.avatar ?? p.avatars?.get(id) ?? defaultAvatarFor(id);
        poses.clear();
        // too far away to be a full avatar: at work as the light figure
        const far = (m: { id: string; x: number; z: number }) => { const at = slots.get(m.id) ?? m; return Math.hypot(at.x - p.frame.self.x, at.z - p.frame.self.z) > pilot.profile().staffRange; };
        for (const m of p.crew ?? []) if (m.live) poses.set(m.id, m.live(Date.now() / 1000, inside && (!!slots.get(m.id)?.ready || far(m))));
        const players = [...p.frame.others, p.frame.self, ...(p.crew ?? []).map((m) => crewPlayer(m, poses.get(m.id)))];
        const distances = new Map<string, number>();
        // a ceremony shows others from near: what it looks at is what must be complete, wherever I stand
        const middle = p.shot?.at ?? p.frame.self;
        for (const pl of players) distances.set(pl.userId, Math.hypot(pl.x - middle.x, pl.z - middle.z));
        const profile = pilot.profile();
        if (profile.level !== shownLevel) {
          shownLevel = profile.level;
          p.onLevel?.(profile.level);
          setLevel(profile.level); // the drawing surface gets the profile's number of pixels
          if (!areSmall && smallPictures()) makeSmall();
        }
        layer.tone(p.frame.self.x, p.frame.self.z, here);
        const wantFull = chooseDetail(distances, profile.fullDetailCount, profile.fullDetailRange);

        // less to work out: the level says so, or the phone is late
        const light = profile.spare || pace.ease.work > 0;
        let unseen = 0;
        for (const [id, slot] of slots) if (slot.rig && !crew.has(id) && now - slot.wantedAt > SHOW_MS) unseen += 1;
        const keepMs = memoryWarnings() > 0 || unseen > KEEP_MOST ? KEEP_SHORT_MS : KEEP_MS;
        sight.look(camera);
        const turnStep = 1 - Math.exp(-dt * 13);

        const seen = new Set<string>();
        let nextBuild: { slot: Slot; config: AvatarCreatorConfig; d: number; staff: boolean } | null = null;
        for (const pl of players) {
          seen.add(pl.userId);
          const config = avatarOf(pl.userId);
          const key = config.sex;
          let slot = slots.get(pl.userId);
          if (!slot) {
            slot = { standIn: new THREE.Mesh(standInGeometry(avatarHeightM(config), false, standInColors(config)), standInMaterial()), cloth: standInMaterial().clone(), shadow: new THREE.Mesh(geo.plane, contactShadowMaterial()), standInKey: key, owed: 0, rig: null, figure: null, light: false, painted: null, ready: false, busy: false, failed: false, clip: '', yaw: 0, placed: false, wantedAt: 0, sit: 0, talk: null, x: pl.x, z: pl.z, speed: 0, held: false, aside: { x: 0, z: 0 }, learned: 'no', gone: false };
            slots.set(pl.userId, slot);
            slot.shadow.rotation.x = -Math.PI / 2;
            slot.shadow.renderOrder = 3;
            scene.add(slot.standIn, slot.shadow);
          } else if (slot.standInKey !== key) {
            slot.standInKey = key;
          }

          const act = pl.held || poses.has(pl.userId) || pl.movement !== 'idle' || pl.animation !== 'idle' ? null : (p.acting?.(pl, Date.now()) ?? null);
          // whom everybody watches is complete from everywhere in the hall
          const wanted = pl.isSelf || (crew.has(pl.userId) ? !!p.shot || (distances.get(pl.userId) ?? 0) <= profile.staffRange : wantFull.has(pl.userId)) || (p.star === pl.userId && !profile.spare);
          if (wanted) slot.wantedAt = now;
          else if (slot.rig && !slot.busy && now - slot.wantedAt > (crew.has(pl.userId) && memoryWarnings() === 0 ? Infinity : keepMs)) freeRig(slot);

          // the nearest wanted player whose model is missing or out of date is built next
          // other colours, another face: their one picture is painted anew, from the beginning
          if (slot.figure && slot.painted !== config) { if (JSON.stringify(slot.painted) === JSON.stringify(config)) slot.painted = config; }
          const stale = !slot.rig || rigKeyOfRig(slot.rig) !== rigKeyOf(config) || (!!slot.figure && slot.painted !== config);
          if (wanted && stale && !slot.busy && !slot.failed) {
            const d = pl.isSelf ? -1 : (distances.get(pl.userId) ?? 99);
            if (!nextBuild || d < nextBuild.d) nextBuild = { slot, config, d, staff: poses.has(pl.userId) };
          }

          if (act && slot.rig && slot.ready && slot.learned === 'no') {
            const s = slot;
            slot.learned = 'soon';
            void slot.rig.learn(STAFF_FILE).then(() => (s.learned = 'yes')).catch(() => undefined);
          }
          const target = sceneYaw(act?.rot ?? pl.rot);
          // moved at once to another place: a cut, nothing glides
          const cut = slot.placed && (slot.held || !!pl.held) && Math.hypot(pl.x - slot.x, pl.z - slot.z) > CUT;
          if (!slot.placed || cut) slot.yaw = target;
          else {
            let dy = target - slot.yaw;
            dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            slot.yaw += dy * turnStep;
          }
          slot.placed = true;

          const showRig = !!slot.rig && slot.ready && now - slot.wantedAt < SHOW_MS;
          if (slot.rig && !showRig) slot.rig.root.visible = false;
          slot.standIn.visible = !showRig;
          const gy = groundHeight(decor, pl.x, pl.z);
          toneOf(slot.cloth.color, layer.tone(pl.x, pl.z, there), here);
          if (showRig) toneRig(slot.rig!.root, slot.cloth.color);
          if (slot.standIn.visible) {
            const sits = pl.movement === 'sit';
            slot.standIn.geometry = standInGeometry(avatarHeightM(config), sits, standInColors(config));
            const seat = sits ? ((pl.isSelf ? pl.seatId : null) ?? nearestSeat(p.layout.seats, pl.x, pl.z)) : null;
            slot.standIn.position.set(pl.x, sits ? gy + (seat && decor ? decor.seatTop(seat) : PLAIN_SEAT_HEIGHT) : gy, -pl.z);
          }
          slot.standIn.rotation.y = slot.yaw;
          const talks = p.speaking?.has(pl.userId) ?? false;
          if (talks && !slot.talk) {
            slot.talk = new THREE.Mesh(geo.ring, basicMaterial(TALK_RING, 0.9));
            slot.talk.rotation.x = -Math.PI / 2;
            slot.talk.renderOrder = 4;
            scene.add(slot.talk);
          }
          if (slot.talk) {
            slot.talk.visible = talks;
            slot.talk.position.set(pl.x, gy + 0.03, -pl.z);
            slot.talk.scale.setScalar(0.62 + 0.07 * Math.sin(time * 7));
          }
          // a spectator sees only themselves, and sees through
          const ghost = pl.ghost === true;
          slot.standIn.material = ghost ? ghostOf(standInMaterial()) : slot.cloth;
          slot.shadow.visible = !ghost;
          if (slot.rig && slot.ready && (ghost || slot.rig.root.userData.seeThrough)) setSeeThrough(slot.rig.root, ghost);
          slot.shadow.position.set(pl.x + slot.aside.x, gy + 0.014, -pl.z + slot.aside.z);
          slot.shadow.scale.setScalar(pl.movement === 'sit' ? 1.15 : 0.95);
          if (slot.rig && showRig) {
            const rig = slot.rig;
            // who works here carries things in hands that must be where they are; the others rest while the camera does not see them
            const inView = pl.isSelf || poses.has(pl.userId) || sight.sees(pl.x, gy, -pl.z);
            rig.root.visible = inView;
            rig.root.position.set(pl.x, gy, -pl.z);
            if (slot.figure) {
              // as large on the picture as somebody this far off is with the usual lens
              const off = Math.hypot(camera.position.x - pl.x, camera.position.z + pl.z) * (Math.tan((camera.fov * Math.PI) / 360) / USUAL_LENS);
              const light = off > (slot.light ? LIGHT_FROM - 0.4 : LIGHT_FROM);
              if (light !== slot.light) slot.figure.show((slot.light = light));
            }
            rig.root.rotation.y = slot.yaw;
            const pose = poses.get(pl.userId);
            const held = pl.held ?? null;
            const usual = clipFor(pl.movement, pl.animation);
            const clip = held?.clip ?? pose?.clip ?? (slot.learned === 'yes' ? act?.clip : undefined) ?? usual;
            // a movement for two is fetched when it is first asked for: until it is here they stand
            if (clip !== slot.clip) {
              if (rig.play(clip)) slot.clip = clip;
              else rig.play(usual);
            }
            if (cut) {
              rig.cut();
              slot.speed = 0;
            }
            if (dt > 0 && !cut) slot.speed += (Math.min(8, Math.hypot(pl.x - slot.x, pl.z - slot.z) / dt) - slot.speed) * Math.min(1, dt * 8);
            slot.x = pl.x;
            slot.z = pl.z;
            rig.talk(p.speaking?.has(pl.userId) ?? false);
            slot.held = held !== null;
            const at = held?.at ?? pose?.at ?? act?.at;
            if (at !== undefined && slot.clip === clip) rig.seek(at);
            else rig.pace(clipPace(pose?.clip ?? usual, config.sex, pose?.speed ?? slot.speed, avatarHeightM(config)));
            if (pose) {
              const to = pose.look ? sceneYaw(Math.atan2(pose.look.x - pose.x, pose.look.z - pose.z)) - slot.yaw : 0;
              const turn = ((to + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
              rig.look(Math.abs(turn) < 1.9 ? turn : 0);
            }
            rig.applyLook(config); // the face settings (a no-op while they stay the same)
            slot.owed = Math.min(0.3, slot.owed + dt);
            if (!inView) { /* their bones wait */ } else if (!light || pl.isSelf || (distances.get(pl.userId) ?? 0) < FAR_MOVES || slot.owed > FAR_OWED) {
              rig.update(slot.owed, time);
              slot.owed = 0;
            }
            // Seated: ease the hips onto the seat's cushion (the sitting clip's own hip position is measured from the pose, not guessed).
            slot.sit = Math.min(1, Math.max(0, slot.sit + (pl.movement === 'sit' ? dt : -dt) / SIT_EASE));
            const hips = slot.sit > 0 || held ? rig.hipsLocal() : null;
            slot.aside.x = held && hips && slot.sit === 0 ? hips.x * Math.cos(slot.yaw) + hips.z * Math.sin(slot.yaw) : 0;
            slot.aside.z = held && hips && slot.sit === 0 ? hips.z * Math.cos(slot.yaw) - hips.x * Math.sin(slot.yaw) : 0;
            if (hips && slot.sit > 0) {
              const fx = Math.sin(slot.yaw);
              const fz = Math.cos(slot.yaw);
              const wx = hips.x * fz + hips.z * fx;
              const wz = -hips.x * fx + hips.z * fz;
              const seat = (pl.isSelf ? pl.seatId : null) ?? nearestSeat(p.layout.seats, pl.x, pl.z);
              const top = gy + (seat && decor ? decor.seatTop(seat) : PLAIN_SEAT_HEIGHT) + HIP_ABOVE_SEAT;
              const k = slot.sit;
              const tx = pl.x - fx * SIT_BACK - wx;
              const ty = top - hips.y;
              const tz = -pl.z - fz * SIT_BACK - wz;
              rig.root.position.set(pl.x + (tx - pl.x) * k, gy + (ty - gy) * k, -pl.z + (tz + pl.z) * k);
            }
          }
        }
        for (const [id, pose] of poses) {
          const slot = slots.get(id);
          things.update(id, pose.things, (side, out) => !!slot?.rig && slot.ready && slot.rig.hand(side, out), slot?.yaw ?? 0, time, dt);
        }
        things.keep(new Set(poses.keys()));
        // the venue first, then one after the other: everything at once is what a phone's memory does not survive
        if (!building && nextBuild && (inside || nextBuild.d < 0)) build(nextBuild.slot, nextBuild.config, nextBuild.staff, nextBuild.d < 0);
        for (const [id, slot] of slots) {
          if (seen.has(id)) continue;
          scene.remove(slot.standIn, slot.shadow);
          slot.cloth.dispose();
          if (slot.talk) scene.remove(slot.talk);
          slot.gone = true;
          if (!slot.busy) freeRig(slot);
          slots.delete(id);
        }

        const me = p.frame.self;
        const landscape = sizeW > sizeH;
        const ground = groundHeight(decor, me.x, me.z);
        sitting += ((me.seatId ? 1 : 0) - sitting) * (1 - Math.exp(-dt * 3));
        const space = layer.space();
        if (me.seatId !== seatSeen && layer.state().kind !== 'loading') {
          seatSeen = me.seatId;
          if (me.seatId) p.onTurn?.((wanted = seatYaw(me, me.rot, space, { landscape, ground }, p.camera.yaw)));
        }
        if (wanted !== null && Math.abs(p.camera.yaw - wanted) < 1e-6) {
          swing = Math.atan2(Math.sin(yawBefore - wanted), Math.cos(yawBefore - wanted));
          wanted = null;
        }
        yawBefore = p.camera.yaw;
        swing *= Math.exp(-dt * 3.2);
        view.step(me, ground, { yaw: p.camera.yaw + swing, pitch: p.camera.pitch, zoom: p.camera.zoom }, dt);
        const cam = computeCamera(view, view.yaw, view.zoom, view.pitch, { landscape, ground: view.ground, sit: sitting });
        const free = fitCamera(view, cam, space, view.ground, Infinity, sitting);
        reach = easeReach(reach, free.distance, dt);
        const fit = reach < free.distance - 0.01 ? fitCamera(view, cam, space, view.ground, reach, sitting) : free;
        camera.fov = lensFor(cam.fov, fit.squeezed);
        camera.near = nearPlane(fit.distance);
        camera.position.set(fit.position.x, fit.position.y, fit.position.z);
        camera.lookAt(cam.target.x, cam.target.y, cam.target.z);
        // Shift the picture up so the player sits above the thumb controls, not behind them; in landscape the controls are in the corners.
        camera.setViewOffset(sizeW, sizeH, 0, Math.round(sizeH * (landscape ? 0.03 : 0.1)), sizeW, sizeH);
        camera.updateProjectionMatrix();
        // squeezed against a wall the camera is where the player's head is: look past them, not through them
        const film = p.film ?? null;
        if (film) {
          filmCamera(camera, film.screen, me, ground, sizeW, sizeH, film.fit ? { ...film.fit, scale: sizeH / p.height } : null);
          const rect = screenRect(camera, film.screen, p.width, p.height);
          const sig = `${rect.left}:${rect.top}:${rect.width}:${rect.height}`;
          if (sig !== filmSignature) {
            filmSignature = sig;
            film.onScreen(rect);
          }
        } else {
          filmSignature = '';
          if (p.shot) shotCamera(camera, p.shot, sizeW, sizeH);
        }
        if (p.register && !register) scene.add((register = createRegister()).root);
        if (register) register.update(p.register ?? null, p.register ? groundHeight(decor, p.register.x, p.register.z) : 0);
        if (p.mood && !dance) scene.add((dance = createDanceLights()).root);
        if (dance) dance.update(p.mood ?? null, Date.now(), dt, profile.level === 'verylow');
        const mine = slots.get(me.userId);
        if (mine && film) {
          mine.standIn.visible = false;
          if (mine.rig) mine.rig.root.visible = false;
        }
        const near = fit.distance < HIDE_SELF_WITHIN && !p.shot;
        if (mine && near) {
          mine.standIn.visible = false;
          if (mine.rig) mine.rig.root.visible = false;
        }
        layer.light(me.x, me.z, hemi, sun, dt);
        dance?.light(hemi, sun);
        layer.show(p.mood ?? null, Date.now(), dt);
        layer.update(camera, profile.level, film || p.shot ? null : tmp.set(me.x, ground + headHeight(sitting), -me.z));
        const moved = performance.now();
        const waited = queue.wait();
        renderer.render(scene, camera);
        (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
        spent = { rules: 0, scene: moved - from, draw: performance.now() - moved - waited, chip: waited };

        if (now - lastLabels >= profile.labelMs) {
          lastLabels = now;
          const next: Label[] = [];
          const places = new Map<string, THREE.Vector3>();
          for (const pl of players) {
            const slot = slots.get(pl.userId);
            const pose = poses.get(pl.userId);
            if (!slot || (crew.has(pl.userId) && !pose)) continue;
            const standing = slot.rig && slot.ready ? slot.rig.height() : avatarHeightM(p.avatars?.get(pl.userId) ?? defaultAvatarFor(pl.userId));
            if (!pl.isSelf && (distances.get(pl.userId) ?? 0) > 22) continue;
            tmp.set(pl.x + slot.aside.x, groundHeight(decor, pl.x, pl.z) + (pl.movement === 'sit' ? standing * 0.75 : standing) + NAME_ABOVE, -pl.z + slot.aside.z);
            if (!pl.isSelf && hiddenBehind(camera.position, tmp, space.solids)) continue;
            tmp.project(camera);
            if (pl.isSelf && near) continue;
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.2 || Math.abs(tmp.y) > 1.2) continue;
            next.push({
              id: pl.userId,
              x: (tmp.x * 0.5 + 0.5) * p.width,
              y: (-tmp.y * 0.5 + 0.5) * p.height,
              name: pl.away ? translate('multiplayer.playersSheet.awayName', { name: pl.info.displayName }) : pl.info.displayName,
              emoji: EMOTE_ICON[pl.animation] ?? '',
              reaction: pl.reaction ?? null,
              self: pl.isSelf,
              talks: p.speaking?.has(pl.userId) ?? false,
              far: distances.get(pl.userId) ?? 0,
              ...(pose ? { name: crew.get(pl.userId)?.title ?? '', staff: true, say: pose.say } : null),
            });
          }
          // a ceremony is a picture: no names over the heads, only what people throw in
          const shown = film ? [] : arrangeTags(p.shot ? next.filter((l) => l.reaction) : next, p.topEdge ?? 0);
          labelsRef.current = shown;
          for (const l of shown) lifts.set(l.id, l.y - (next.find((n) => n.id === l.id)?.y ?? l.y));
          const sig = shown.map((l) => `${l.id}:${l.emoji}:${l.name}:${l.reaction ?? ''}:${l.talks ? 1 : 0}:${l.say ?? ''}`).join('|');
          if (sig !== signature) {
            signature = sig;
            setLabels(shown.map(shownOf));
          }

          // where the seats are on the screen (a tap on one walks there and sits) ...
          const spots: SeatSpot[] = [];
          for (const seat of p.layout.seats) {
            if (seat.id === p.frame.self.seatId || Math.hypot(seat.x - p.frame.self.x, seat.z - p.frame.self.z) > profile.seatTapRange) continue;
            const floor = groundHeight(decor, seat.x, seat.z);
            tmp.set(seat.x, floor + (decor ? decor.seatTop(seat.id) : PLAIN_SEAT_HEIGHT), -seat.z).project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
            const x = (tmp.x * 0.5 + 0.5) * p.width;
            const y = (-tmp.y * 0.5 + 0.5) * p.height;
            tmp.set(seat.x, floor + 0.075, -seat.z).project(camera);
            spots.push({ id: seat.id, x, y, x2: (tmp.x * 0.5 + 0.5) * p.width, y2: (-tmp.y * 0.5 + 0.5) * p.height });
          }
          seatSpotsRef.current = spots;

          // ... and the venue's signs ("Registrar", "Memory wall"), shown near them and never through a wall
          const nextSigns: SignLabel[] = [];
          for (const sign of p.shot ? [] : (decor?.signs ?? [])) {
            if (camera.position.distanceTo(tmp.set(sign.x, sign.y, -sign.z)) > sign.within) continue;
            if (hiddenBehind(camera.position, tmp, space.solids)) continue;
            tmp.project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
            if ((-tmp.y * 0.5 + 0.5) * p.height - 14 < (p.topEdge ?? 0)) continue;
            nextSigns.push({ id: sign.id, text: signText(sign.id) });
            places.set(`sign:${sign.id}`, new THREE.Vector3(sign.x, sign.y, -sign.z));
          }
          const signSig = nextSigns.map((l) => `${l.id}:${l.text}`).join('|');
          const nextBoards: BoardLabel[] = [];
          for (const b of film ? [] : (p.boards ?? [])) {
            if (Math.hypot(b.x - me.x, b.z - me.z) > BOARD_RANGE) continue;
            tmp.set(b.x, b.y, -b.z);
            if (hiddenBehind(camera.position, tmp, space.solids)) continue;
            tmp.project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) continue;
            const top = (-tmp.y * 0.5 + 0.5) * p.height;
            if (top - 24 < (p.topEdge ?? 0)) continue;
            nextBoards.push({ ...b, left: (tmp.x * 0.5 + 0.5) * p.width, top });
          }
          // the nearest one wins where two would cover each other
          nextBoards.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
          const words = (p.topEdge ?? 0) + SAY_BELOW + SAY_LINE;
          const covered = (b: BoardLabel) => shown.some((l) => l.say && Math.abs(l.x - b.left) < (SAY_WIDTH + BOARD_WIDTH) / 2 && b.top > l.y - 90 && b.top < Math.max(l.y, words) + 30);
          const clear = nextBoards.filter((b, i) => !nextBoards.slice(0, i).some((o) => Math.abs(o.left - b.left) < BOARD_WIDTH && Math.abs(o.top - b.top) < 44) && !covered(b));
          boardsRef.current = clear;
          for (const b of clear) places.set(`board:${b.id}`, new THREE.Vector3(b.x, b.y, -b.z));
          pins = [...shown.map((l) => ({ name: l.id, id: l.id, up: lifts.get(l.id) ?? 0, lift: pins.find((o) => o.name === l.id)?.lift ?? lifts.get(l.id) ?? 0 })), ...[...places].map(([name, at]) => ({ name, at, up: 0, lift: 0 }))];
          const boardSig = clear.map((b) => `${b.id}:${b.title}:${b.note ?? ''}:${b.tone}`).join('|');
          if (boardSig !== boardsSignature) {
            boardsSignature = boardSig;
            setBoards(clear);
          }
          if (signSig !== signsSignature) {
            signsSignature = signSig;
            setSigns(nextSigns);
          }
        }
        // where they all stand in this very picture
        const now3d: PinSpots = {};
        for (const pin of pins) {
          if (pin.at) tmp.copy(pin.at);
          else {
            const pl = players.find((o) => o.userId === pin.id);
            const slot = pl && slots.get(pl.userId);
            if (!pl || !slot) continue;
            const standing = slot.rig && slot.ready ? slot.rig.height() : avatarHeightM(p.avatars?.get(pl.userId) ?? defaultAvatarFor(pl.userId));
            tmp.set(pl.x + slot.aside.x, groundHeight(decor, pl.x, pl.z) + standing * (1 - 0.25 * (pl.movement === 'sit' ? 1 : 0)) + NAME_ABOVE, -pl.z + slot.aside.z);
          }
          tmp.project(camera);
          if (tmp.z > 1 || tmp.z < -1) continue;
          pin.lift += (pin.up - pin.lift) * (1 - Math.exp(-dt * 12));
          now3d[pin.name] = [(tmp.x * 0.5 + 0.5) * p.width, (-tmp.y * 0.5 + 0.5) * p.height + pin.lift];
        }
        spots.value = now3d;
        return waited;
      };

      /**
       * The surface is on its way to another size: a picture drawn now would cover only a part of the screen, so the last one stays (the phone stretches it).
       * Never for long: a size that is not reported must not stop the room.
       */
      let waitsSince = 0;
      const resizing = (now: number): boolean => {
        const want = surfaceRef.current;
        const laid = laidRef.current;
        const there = !want || (Platform.OS === 'web' ? Math.abs(gl.drawingBufferWidth - want.pixelW) <= 2 && Math.abs(gl.drawingBufferHeight - want.pixelH) <= 2 : !laid || (Math.abs(laid.w - want.w) < 1 && Math.abs(laid.h - want.h) < 1));
        if (there) waitsSince = 0;
        else waitsSince ||= now;
        return !there && now - waitsSince < RESIZE_MS;
      };
      let held = false;

      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        if (propsRef.current.paused) {
          lastDraw = 0;
          return;
        }
        pilot.choose(qualityRef.current);
        const running = pilot.profile();
        if (resizing(now)) {
          held = true;
          return;
        }
        if (!pace.due(now)) return;
        const dt = lastDraw ? Math.min(0.1, (now - lastDraw) / 1000) : 1 / 60;
        if (lastDraw && inside) watch.frame(now - lastDraw, undefined, spent);
        const began = lastDraw === 0;
        lastDraw = now;
        try {
          const drawStart = performance.now();
          if (inside && !measured) {
            // the venue stands: how long a whole picture takes this phone decides on the pace it begins with
            measured = true;
            const ms = pictureCost(gl, () => void draw(now, 0), 3);
            if (ms !== null) {
              const need = easeFor(ms) ?? { picture: 3, half: true, work: 1 };
              pace = paceFrom({ ...need, half: need.half || weak });
              lastDraw = 0;
              return;
            }
          }
          const turned = held || shownShare !== shareOf(pace.ease);
          held = false;
          const waited = draw(now, dt);
          const sums = performance.now() - drawStart - waited;
          pace.frame(now, sums, waited, inside && !began && !turned);
          if (shownShare !== shareOf(pace.ease)) setShare((shownShare = shareOf(pace.ease)));
          meter.frame(now, sums);
          if (now - lastPerf >= 1000) {
            lastPerf = now;
            const snap = meter.take();
            const before = running.level;
            let changed: QualityLevel | null = null;
            if (memoryWarnings() !== warned) {
              // the phone may close the app next: a lighter picture and smaller pictures at once
              warned = memoryWarnings();
              changed = pilot.drop();
              makeSmall();
            } else if (snap && inside) {
              const { ease } = pace;
              changed = pilot.sample({ ...snap, eased: ease.picture > 0 || ease.work > 0 || saving(), half: ease.half }); // the seconds behind the loading screen say nothing
            }
            // a level down is easier to draw: some of the sharpness may come back, but never more pixels than were too many a moment ago
            if (changed) pace = paceFrom(easeAfter(pace.ease, before, changed, propsRef.current.width, propsRef.current.height, PixelRatio.get()));
            if (changed) track('quality_change', { from: before, to: changed, auto: qualityRef.current === 'auto' });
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
        watch.close();
        for (const slot of slots.values()) {
          freeRig(slot);
          slot.cloth.dispose();
        }
        slots.clear();
        dance?.dispose();
        things.dispose();
        register?.dispose();
        layer.dispose();
        disposeShared();
        disposeStandIns();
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

  // fewer pixels than the screen has, stretched to it (whole points, so the surface is not resized by a rounding)
  const surface = surfaceSize(QUALITY_PROFILES[level], props.width, props.height, PixelRatio.get(), Platform.OS !== 'web', share);
  surfaceRef.current = surface;
  const { w: surfaceW, h: surfaceH } = surface;
  const sayTop = (props.topEdge ?? 0) + SAY_BELOW;

  return (
    <View style={{ width: props.width, height: props.height, overflow: 'hidden' }} accessibilityLabel={t('multiplayer.threeWorldViewBase.virtualWorld3DView')}>
      <SceneView key={attempt} style={[styles.surface, { width: surfaceW, height: surfaceH, transform: [{ translateX: (props.width - surfaceW) / 2 }, { translateY: (props.height - surfaceH) / 2 }, { scaleX: props.width / surfaceW }, { scaleY: props.height / surfaceH }] }]} onContextCreate={onContextCreate} onLayout={(e) => void (laidRef.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} msaaSamples={0} />
      {venueState.kind === 'loading' ? (
        <View style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: colors.background }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text variant="bodyStrong">{t('multiplayer.threeWorldViewBase.preparingVenue')}</Text>
          <View style={styles.loadingBar}>
            <ProgressBar value={venueState.done} />
          </View>
        </View>
      ) : null}
      {(venueState.kind === 'loading' ? [] : labels).map((l) => (
        <Pin
          key={l.id}
          name={l.id}
          spots={spots}
          dx={-60}
          dy={-22}
          style={[styles.tag, { backgroundColor: props.selectedUserId === l.id ? colors.primary : l.staff ? colors.primary : 'rgba(0,0,0,0.45)' }]}
          accessibilityRole={l.self || !props.onSelectPlayer ? undefined : 'button'}
          accessibilityLabel={l.self ? t('common.shared.you') : t('multiplayer.threeWorldViewBase.open', { name: l.name })}
        >
          {l.talks ? <Icon name="mic" size={12} color={TALK_RING} /> : null}
          <Text variant="caption" style={[styles.tagText, l.staff && { color: colors.onPrimary }]} numberOfLines={1}>
            {l.emoji ? `${l.emoji} ` : ''}
            {l.self ? t('common.shared.you') : l.name.length > 14 ? `${l.name.slice(0, 13)}…` : l.name}
          </Text>
        </Pin>
      ))}
      {(venueState.kind === 'loading' ? [] : labels).map((l) =>
        l.reaction ? (
          <Pin key={`${l.id}-reaction`} name={l.id} spots={spots} dx={-23} dy={-72} style={[styles.reaction, { backgroundColor: colors.onPhoto }]}>
            <ReactionArt id={l.reaction} size={36} />
          </Pin>
        ) : null,
      )}
      {(venueState.kind === 'loading' ? [] : signs).map((l) => (
        <Pin key={l.id} name={`sign:${l.id}`} spots={spots} dx={-70} dy={-12} style={styles.sign}>
          <Text variant="caption" style={styles.signText} numberOfLines={1}>
            {l.text}
          </Text>
        </Pin>
      ))}
      {(venueState.kind === 'loading' ? [] : boards).map((b) => (
        <Pin key={b.id} name={`board:${b.id}`} spots={spots} dx={-BOARD_WIDTH / 2} dy={-22} style={styles.board} accessibilityRole="button" accessibilityLabel={b.note ? `${b.title}. ${b.note}` : b.title}>
          <View style={[styles.boardCard, { backgroundColor: colors.hud, borderColor: b.tone === 'wait' ? colors.primary : b.tone === 'live' ? colors.success : colors.hud }]}>
            <Text variant="captionStrong" style={[styles.boardTitle, { color: colors.onHud }]} numberOfLines={1}>{b.title}</Text>
            {b.note ? <Text variant="caption" style={[styles.boardNote, { color: colors.onHud }]} numberOfLines={1}>{b.note}</Text> : null}
          </View>
        </Pin>
      ))}
      {(venueState.kind === 'loading' ? [] : labels).map((l) =>
        l.say ? (
          <Pin key={`${l.id}-say`} name={l.id} spots={spots} dx={-SAY_WIDTH / 2} dy={-28} within={{ left: 6, right: Math.max(6, props.width - SAY_WIDTH - SAY_ASIDE), top: sayTop + SAY_LINE }} hangs={{ height: props.height }} style={styles.say} accessibilityLiveRegion="polite">
            <View style={[styles.sayCard, { backgroundColor: colors.onPhoto }]}>
              <Text variant="bodyStrong" style={[styles.sayText, { color: colors.photoShade }]}>{l.say}</Text>
            </View>
          </Pin>
        ) : null,
      )}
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
  surface: { position: 'absolute', left: 0, top: 0 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  loadingBar: { width: '70%', maxWidth: 260 },
  tag: { width: 120, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 2, paddingHorizontal: 6 },
  tagText: { color: '#FFFFFF', flexShrink: 1 },
  reaction: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  say: { width: SAY_WIDTH, alignItems: 'center' },
  sayCard: { maxWidth: SAY_WIDTH, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
  sayText: { textAlign: 'center', fontSize: 14, lineHeight: 18 },
  sign: { width: 140, alignItems: 'center' },
  signText: { color: '#5A3D2B', backgroundColor: 'rgba(247,241,230,0.92)', borderColor: '#D9B25F', borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  board: { width: BOARD_WIDTH, alignItems: 'center' },
  boardCard: { maxWidth: BOARD_WIDTH, alignItems: 'center', borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 5 },
  boardTitle: { fontSize: 12, lineHeight: 15 },
  boardNote: { fontSize: 11, lineHeight: 14, opacity: 0.8 },
  perf: { position: 'absolute', left: 8, top: 150, gap: 2, padding: 6, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)' },
  perfText: { color: '#FFFFFF' },
  failure: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
});

export const ThreeWorldView = memo(ThreeWorldViewBase);
