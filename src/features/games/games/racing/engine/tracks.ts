import { buildTrack, type ControlPoint, type Track, type TrackShape } from './trackGeometry.ts';

/**
 * TrackRegistry: the six circuits. A track is data: the road (control points of a closed spline), its
 * checkpoints and the look of its world (read by `rendering/environment.ts`). Names are translated by id (`games.racing.tracks.<id>.*`).
 * All were checked by tests: the road never overlaps itself, the tightest bend is drivable and the start grid fits.
 */

/** The world around a circuit: every one has its own models, pictures, people and sounds (`rendering/scenery/`). */
export type EnvironmentKind = 'city' | 'neo' | 'coast' | 'forest' | 'canyon' | 'desert';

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
  /** 0..1: how wet / mirror-like the asphalt looks (the two night cities). */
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
      skyTop: [0.004, 0.007, 0.024], skyHorizon: [0.12, 0.08, 0.17], fog: [0.052, 0.042, 0.08], fogDensity: 0.0026,
      sun: [-0.36, 0.42, 0.83], sunColor: [0.55, 0.65, 1.0], sunIntensity: 0.5,
      hemiSky: [0.24, 0.27, 0.5], hemiGround: [0.24, 0.16, 0.17], hemiIntensity: 0.85,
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
      skyTop: [0.19, 0.4, 0.6], skyHorizon: [1.1, 0.92, 0.72], fog: [0.86, 0.72, 0.6], fogDensity: 0.00115,
      sun: [0.55, 0.3, 0.8], sunColor: [1.0, 0.72, 0.46], sunIntensity: 2.9,
      hemiSky: [0.56, 0.66, 0.86], hemiGround: [0.42, 0.35, 0.27], hemiIntensity: 1.15,
      ground: [0.42, 0.36, 0.22], asphalt: [0.1, 0.1, 0.105], wet: 0.1,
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
      kind: 'forest', night: false,
      skyTop: [0.18, 0.38, 0.75], skyHorizon: [0.62, 0.74, 0.86], fog: [0.5, 0.62, 0.68], fogDensity: 0.0021,
      sun: [0.55, 0.62, 0.56], sunColor: [1.0, 0.92, 0.76], sunIntensity: 2.7,
      hemiSky: [0.58, 0.7, 0.86], hemiGround: [0.2, 0.24, 0.15], hemiIntensity: 1.2,
      ground: [0.16, 0.24, 0.1], asphalt: [0.085, 0.088, 0.095], wet: 0.12,
    },
  },
  {
    id: 'neo_city',
    checkpoints: 12,
    parLapSeconds: 58,
    // An elevated motorway: flat all the way, so that its wet surface can mirror the towers.
    shape: {
      width: 16,
      shoulder: 3,
      points: [
        P(0, -120, { y: 18 }), P(0, 160, { y: 18 }), P(36, 290, { y: 18 }), P(140, 350, { y: 18 }), P(260, 320, { y: 18 }), P(350, 240, { y: 18 }),
        P(460, 210, { y: 18, tunnel: true }), P(580, 230, { y: 18, tunnel: true }), P(680, 190, { y: 18 }), P(710, 80, { y: 18 }), P(660, -20, { y: 18 }),
        P(550, -60, { y: 18 }), P(440, -70, { y: 18 }), P(380, -140, { y: 18 }), P(340, -250, { y: 18 }), P(230, -320, { y: 18 }), P(100, -310, { y: 18 }), P(20, -240, { y: 18 }),
      ],
    },
    look: {
      kind: 'neo', night: true,
      skyTop: [0.03, 0.02, 0.12], skyHorizon: [0.3, 0.14, 0.42], fog: [0.105, 0.06, 0.2], fogDensity: 0.0021,
      sun: [0.3, 0.3, 0.9], sunColor: [0.8, 0.45, 1.0], sunIntensity: 0.55,
      hemiSky: [0.3, 0.26, 0.72], hemiGround: [0.14, 0.24, 0.42], hemiIntensity: 0.95,
      ground: [0.02, 0.02, 0.04], asphalt: [0.045, 0.047, 0.07], wet: 0.8,
    },
  },
  {
    id: 'canyon_rise',
    checkpoints: 14,
    parLapSeconds: 78,
    shape: {
      width: 13,
      shoulder: 3,
      points: [
        P(0, -120, { y: 10 }), P(0, 60, { y: 12 }), P(-10, 180, { y: 18 }), P(40, 280, { y: 26, bank: -0.05 }), P(150, 310, { y: 34 }), P(250, 270, { y: 40, bridge: true }),
        P(350, 260, { y: 44, bridge: true }), P(440, 320, { y: 48 }), P(550, 330, { y: 52, bank: -0.05 }), P(620, 250, { y: 54 }), P(600, 150, { y: 50, tunnel: true }),
        P(520, 90, { y: 44 }), P(500, 0, { y: 38, bank: 0.05 }), P(570, -80, { y: 32 }), P(580, -180, { y: 26, bank: -0.05 }), P(500, -260, { y: 22, bridge: true }),
        P(390, -270, { y: 18, bridge: true }), P(290, -220, { y: 14 }), P(190, -230, { y: 10, bank: 0.05 }), P(110, -300, { y: 8 }), P(30, -290, { y: 8, bank: -0.05 }), P(0, -220, { y: 9 }),
      ],
    },
    look: {
      kind: 'canyon', night: false,
      skyTop: [0.34, 0.31, 0.56], skyHorizon: [0.95, 0.56, 0.5], fog: [0.62, 0.38, 0.36], fogDensity: 0.00135,
      sun: [-0.72, 0.34, 0.65], sunColor: [1.0, 0.62, 0.36], sunIntensity: 3.3,
      hemiSky: [0.56, 0.5, 0.76], hemiGround: [0.42, 0.25, 0.18], hemiIntensity: 1.05,
      ground: [0.4, 0.2, 0.12], asphalt: [0.095, 0.09, 0.092], wet: 0.06,
    },
  },
  {
    id: 'desert_mirage',
    checkpoints: 14,
    parLapSeconds: 82,
    shape: {
      width: 17,
      shoulder: 3.5,
      points: [
        P(0, -300, { y: 1 }), P(0, 300, { y: 2 }), P(60, 460, { y: 4 }), P(200, 520, { y: 8 }), P(420, 500, { y: 13, bridge: true }), P(620, 480, { y: 13, bridge: true }),
        P(780, 400, { y: 8 }), P(820, 260, { y: 5 }), P(780, 120, { y: 4 }), P(700, 0, { y: 6, tunnel: true }), P(690, -150, { y: 6 }), P(740, -300, { y: 4 }),
        P(700, -440, { y: 3 }), P(560, -500, { y: 2 }), P(380, -470, { y: 5 }), P(240, -520, { y: 6 }), P(90, -500, { y: 3 }), P(10, -420, { y: 1 }),
      ],
    },
    look: {
      kind: 'desert', night: false,
      skyTop: [0.24, 0.38, 0.6], skyHorizon: [1.3, 0.95, 0.66], fog: [0.95, 0.68, 0.47], fogDensity: 0.00115,
      sun: [0.55, 0.3, 0.79], sunColor: [1.0, 0.71, 0.42], sunIntensity: 3.4,
      hemiSky: [0.6, 0.6, 0.74], hemiGround: [0.5, 0.36, 0.23], hemiIntensity: 1.1,
      ground: [0.6, 0.42, 0.26], asphalt: [0.12, 0.112, 0.105], wet: 0.0,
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
