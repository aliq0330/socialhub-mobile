import { buildTrack, type ControlPoint, type Track, type TrackShape } from './trackGeometry.ts';

/**
 * TrackRegistry: the three circuits of the first version. A track is data: the road (control points of a closed spline), its
 * checkpoints and the look of its world (read by `rendering/environment.ts`). Names are translated by id (`games.racing.tracks.<id>.*`).
 * All three were checked by tests: the road never overlaps itself, the tightest bend is drivable and the start grid fits.
 */

export type EnvironmentKind = 'city' | 'coast' | 'mountain';

export interface TrackLook {
  kind: EnvironmentKind;
  /** Sky: zenith, horizon, ground fog (linear RGB 0..1). */
  skyTop: readonly [number, number, number];
  skyHorizon: readonly [number, number, number];
  fog: readonly [number, number, number];
  fogDensity: number;
  /** Sun / moon direction (unit-ish), its colour and strength; hemisphere light colours. */
  sun: readonly [number, number, number];
  sunColor: readonly [number, number, number];
  sunIntensity: number;
  hemiSky: readonly [number, number, number];
  hemiGround: readonly [number, number, number];
  hemiIntensity: number;
  /** Ground around the road and the asphalt. */
  ground: readonly [number, number, number];
  asphalt: readonly [number, number, number];
  /** 0..1: how wet / mirror-like the asphalt looks (City Night). */
  wet: number;
  night: boolean;
}

export interface TrackDef {
  id: string;
  shape: TrackShape;
  /** Number of checkpoints, finish line included (checkpoint 0 is the finish line at s = 0). */
  checkpoints: number;
  look: TrackLook;
  /** Lap time a decent driver does (s); only for the menu. */
  parLapSeconds: number;
}

const P = (x: number, z: number, extra: Omit<ControlPoint, 'x' | 'z'> = {}): ControlPoint => ({ x, z, ...extra });

export const TRACKS: readonly TrackDef[] = [
  {
    id: 'city_night',
    checkpoints: 10,
    parLapSeconds: 52,
    shape: {
      width: 14,
      shoulder: 3,
      points: [
        P(0, -60), P(0, 100), P(8, 160), P(40, 188), P(160, 194), P(198, 210), P(214, 250), P(220, 320), P(240, 356), P(280, 368),
        P(370, 362), P(404, 332), P(414, 260), P(404, 130), P(372, 66), P(306, 44), P(266, 14), P(256, -110), P(240, -184), P(196, -212),
        P(60, -224), P(16, -216), P(0, -200),
      ],
    },
    look: {
      kind: 'city', night: true,
      skyTop: [0.004, 0.007, 0.024], skyHorizon: [0.10, 0.05, 0.17], fog: [0.045, 0.03, 0.085], fogDensity: 0.0034,
      sun: [-0.36, 0.42, 0.83], sunColor: [0.55, 0.65, 1.0], sunIntensity: 0.5,
      hemiSky: [0.22, 0.24, 0.5], hemiGround: [0.2, 0.1, 0.16], hemiIntensity: 0.8,
      ground: [0.03, 0.03, 0.04], asphalt: [0.05, 0.05, 0.065], wet: 0.85,
    },
  },
  {
    id: 'coastal_highway',
    checkpoints: 12,
    parLapSeconds: 62,
    shape: {
      width: 16,
      shoulder: 3.5,
      points: [
        P(0, -150), P(0, 200), P(30, 330), P(120, 400), P(260, 420, { y: 2 }), P(420, 390, { y: 7, bridge: true }), P(540, 300, { y: 8, bridge: true }),
        P(600, 160, { y: 5 }), P(620, 0, { y: 3, tunnel: true }), P(600, -160, { y: 3 }), P(520, -262, { y: 1 }), P(420, -300),
        P(320, -280), P(240, -220), P(160, -240), P(90, -330), P(30, -360), P(0, -300),
      ],
    },
    look: {
      kind: 'coast', night: false,
      skyTop: [0.12, 0.2, 0.55], skyHorizon: [1.2, 0.55, 0.36], fog: [0.95, 0.46, 0.36], fogDensity: 0.0014,
      sun: [-0.6, 0.12, -0.78], sunColor: [1.0, 0.55, 0.27], sunIntensity: 3.4,
      hemiSky: [0.62, 0.5, 0.72], hemiGround: [0.42, 0.28, 0.22], hemiIntensity: 1.0,
      ground: [0.42, 0.36, 0.22], asphalt: [0.09, 0.09, 0.1], wet: 0.15,
    },
  },
  {
    id: 'mountain_pass',
    checkpoints: 12,
    parLapSeconds: 70,
    shape: {
      width: 12,
      shoulder: 2.5,
      points: [
        P(0, -40, { y: 1.5 }), P(0, 80, { y: 4 }), P(14, 170, { y: 10 }), P(70, 222, { y: 16, bank: -0.06 }), P(150, 214, { y: 22 }),
        P(196, 160, { y: 26, bank: 0.06 }), P(196, 90, { y: 28, tunnel: true }), P(230, 30, { y: 30 }), P(300, 20, { y: 32, bank: -0.07 }),
        P(350, 70, { y: 36 }), P(330, 150, { y: 40, bank: 0.05 }), P(380, 220, { y: 38 }), P(460, 210, { y: 34, bank: -0.06 }),
        P(490, 120, { y: 28 }), P(470, 0, { y: 22 }), P(420, -90, { y: 16, tunnel: true }), P(330, -150, { y: 10 }),
        P(200, -170, { y: 6, bank: 0.05 }), P(90, -200, { y: 2 }), P(24, -184), P(0, -120),
      ],
    },
    look: {
      kind: 'mountain', night: false,
      skyTop: [0.18, 0.38, 0.75], skyHorizon: [0.7, 0.8, 1.0], fog: [0.6, 0.7, 0.88], fogDensity: 0.0016,
      sun: [0.45, 0.605, 0.3], sunColor: [1.0, 0.93, 0.8], sunIntensity: 3.0,
      hemiSky: [0.65, 0.75, 0.95], hemiGround: [0.25, 0.27, 0.2], hemiIntensity: 1.35,
      ground: [0.16, 0.24, 0.1], asphalt: [0.1, 0.1, 0.11], wet: 0.05,
    },
  },
];

export const DEFAULT_TRACK_ID = 'city_night';

export function getTrackDef(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0]!;
}

const cache = new Map<string, Track>();
/** The built track of a definition (built once per id; building is pure, so a cache is safe). */
export function getTrack(id: string): Track {
  const def = getTrackDef(id);
  let t = cache.get(def.id);
  if (!t) {
    t = buildTrack(def.shape);
    cache.set(def.id, t);
  }
  return t;
}

/** Checkpoint distances along the lap: checkpoint 0 = finish line (s = 0). */
export function checkpointDistances(def: TrackDef, track: Track): number[] {
  const out: number[] = [];
  for (let k = 0; k < def.checkpoints; k++) out.push((k * track.length) / def.checkpoints);
  return out;
}
