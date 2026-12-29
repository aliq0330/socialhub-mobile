/**
 * The four arenas of Balon Savaşı as numbers: where one can stand, how it moves, and what each world does with people. Rules, computer players, scene and
 * Blender (`tools/games/balloons/`) read these tables. Every arena looks the same after a half turn. Metres; y up; team 0 begins at -z.
 * In every arena isle 0 is the heart, 1 and 2 are the homes of the teams.
 */
export type MapId = 'isles' | 'candy' | 'pirate' | 'space';
export const MAP_IDS: readonly MapId[] = ['isles', 'candy', 'pirate', 'space'];

/** Swings by `metres` to both sides, `rate` radians a second, beginning at `phase`. */
export type Swing = readonly [metres: number, rate: number, phase?: number];
export type Kind = 'home' | 'heart' | 'side' | 'step' | 'bridge' | 'lift' | 'jelly' | 'spin' | 'ship' | 'deck' | 'boat' | 'raft' | 'orbit';
export interface Isle {
  kind: Kind;
  x: number; z: number; y: number;
  /** Radius of a round one; half sizes of one with corners. */
  r: number; hx?: number; hz?: number;
  /** How far it reaches down; what is thinner than a metre is no wall. */
  deep: number;
  sway?: { x?: Swing; y?: Swing; z?: Swing };
  /** Goes round the middle of the arena: distance, where it begins, radians a second. */
  orbit?: { far: number; from: number; rate: number };
  /** Breaks away so many seconds before the end of a round of Takım Savaşı; without it, it stays. */
  falls?: number;
  /** Whoever lands is thrown up again, metres a second. */
  bounce?: number;
  /** 0..1: how much of the hold is left under the feet. */
  slip?: number;
  /** Turns round itself with everybody on it, radians a second. */
  turns?: number;
}
export interface Stone { on: number; x: number; z: number; r: number; h: number }
export interface Draft { x: number; z: number; r: number; top: number }
export interface Spot { on: number; x: number; z: number }
/** A rope one hangs on and glides along, from a to b. */
export interface Rope { ax: number; ay: number; az: number; bx: number; by: number; bz: number }
/** A ring of energy: whoever flies through is shot on in the way they came. */
export interface Ring { x: number; y: number; z: number; axis: 'x' | 'z'; r: number }
export interface Arena {
  id: MapId;
  isles: readonly Isle[];
  /** Things to hide behind and to jump on; higher than three metres = a trunk, a mast, a pole. */
  stones: readonly Stone[];
  drafts: readonly Draft[];
  /** Where a gift balloon can come down. */
  gifts: readonly Spot[];
  /** Places of a team on its own isle, counted from its middle towards the rivals. */
  starts: readonly (readonly [number, number])[];
  /** The nest of stolen balloons on the isle of team 0; the other one is its mirror. */
  nest: readonly [number, number];
  /** Kral Balon: how far from the middle the ring reaches. */
  zone: number;
  /** How much of the usual weight everybody has, and of the usual wind there is. */
  gravity: number; wind: number;
  /** Two arms with a lollipop turn round the middle of the heart, so high over the ground. */
  sweeper?: { y: number; r: number; rate: number };
  ropes: readonly Rope[];
  rings: readonly Ring[];
  /** Cannon balls come down, foretold; the core sends out a wave, foretold. Seconds between two. */
  cannons?: number; pulse?: number;
}

const two = (q: Isle): Isle[] => {
  const turned = (s: Swing | undefined): Swing | undefined => (s ? [-s[0], s[1], s[2]] : undefined);
  return [q, {
    ...q, x: -q.x, z: -q.z,
    ...(q.sway ? { sway: { ...(q.sway.x ? { x: turned(q.sway.x)! } : {}), ...(q.sway.y ? { y: q.sway.y } : {}), ...(q.sway.z ? { z: turned(q.sway.z)! } : {}) } } : {}),
    ...(q.orbit ? { orbit: { ...q.orbit, from: q.orbit.from + 3.141592653589793 } } : {}),
  }];
};
const both = <T extends { x: number; z: number }>(list: readonly T[]): T[] => list.flatMap((q) => [q, { ...q, x: -q.x, z: -q.z }]);
/** Things on an isle of team 0 and the same on its twin. */
const pair = (a: number, b: number, list: readonly Omit<Stone, 'on'>[]): Stone[] => list.flatMap((q) => [{ on: a, ...q }, { on: b, ...q, x: -q.x, z: -q.z }]);
const ropes = (list: readonly Rope[]): Rope[] => list.flatMap((q) => [q, { ax: -q.ax, ay: q.ay, az: -q.az, bx: -q.bx, by: q.by, bz: -q.bz }]);
const ROUND: Arena['starts'] = [[-1.3, 4.2], [1.3, 4.2], [-3.9, 3.4], [3.9, 3.4]];

/** Gökyüzü Adaları: green isles, swinging bridges, strong gusts. */
const isles: Arena = {
  id: 'isles', zone: 6, gravity: 1, wind: 1, ropes: [], rings: [], starts: ROUND, nest: [0, -4.6],
  isles: [
    { kind: 'heart', x: 0, z: 0, y: 0, r: 9.5, deep: 9 },
    { kind: 'home', x: 0, z: -28, y: 1.2, r: 7.5, deep: 7.5, falls: 0 },
    { kind: 'home', x: 0, z: 28, y: 1.2, r: 7.5, deep: 7.5, falls: 0 },
    { kind: 'side', x: 19, z: 0, y: 2.2, r: 5.2, deep: 6.5, falls: 14 },
    { kind: 'side', x: -19, z: 0, y: 2.2, r: 5.2, deep: 6.5, falls: 14 },
    { kind: 'step', x: 11, z: -15.5, y: 0.6, r: 4.4, deep: 5.5, falls: 30 },
    { kind: 'step', x: -11, z: 15.5, y: 0.6, r: 4.4, deep: 5.5, falls: 30 },
    { kind: 'step', x: -11, z: -15.5, y: 2, r: 4.4, deep: 5.5, falls: 30 },
    { kind: 'step', x: 11, z: 15.5, y: 2, r: 4.4, deep: 5.5, falls: 30 },
    { kind: 'bridge', x: 0, z: -15, y: 0.5, r: 3.2, hx: 1.5, hz: 3, deep: 0.4, falls: 22, sway: { z: [-2.6, 0.55], y: [0.12, 0.9] } },
    { kind: 'bridge', x: 0, z: 15, y: 0.5, r: 3.2, hx: 1.5, hz: 3, deep: 0.4, falls: 22, sway: { z: [2.6, 0.55], y: [0.12, 0.9] } },
    { kind: 'lift', x: 17.5, z: -9.6, y: 1.8, r: 1.9, deep: 0.5, falls: 30, sway: { y: [2.9, 0.5] } },
    { kind: 'lift', x: -17.5, z: 9.6, y: 1.8, r: 1.9, deep: 0.5, falls: 30, sway: { y: [2.9, 0.5] } },
  ],
  stones: [
    { on: 0, x: 0, z: 0, r: 1.7, h: 1.15 },
    { on: 0, x: 5.6, z: 3.2, r: 0.95, h: 1.4 }, { on: 0, x: -5.6, z: -3.2, r: 0.95, h: 1.4 },
    { on: 0, x: -5, z: 4.6, r: 0.75, h: 1 }, { on: 0, x: 5, z: -4.6, r: 0.75, h: 1 },
    { on: 1, x: 3.4, z: 1.8, r: 0.9, h: 1.3 }, { on: 2, x: -3.4, z: -1.8, r: 0.9, h: 1.3 },
    { on: 1, x: -3.8, z: 1.4, r: 0.7, h: 0.95 }, { on: 2, x: 3.8, z: -1.4, r: 0.7, h: 0.95 },
    { on: 3, x: 1.6, z: 1.6, r: 0.85, h: 1.2 }, { on: 4, x: -1.6, z: -1.6, r: 0.85, h: 1.2 },
    // trees: only the trunk is in the way
    { on: 0, x: 3.6, z: 7.6, r: 0.3, h: 5 }, { on: 0, x: -3.6, z: -7.6, r: 0.3, h: 5 },
    { on: 1, x: -5, z: -3.4, r: 0.3, h: 5 }, { on: 2, x: 5, z: 3.4, r: 0.3, h: 5 }, { on: 1, x: 5, z: -3.4, r: 0.3, h: 5 }, { on: 2, x: -5, z: 3.4, r: 0.3, h: 5 },
    { on: 3, x: 2.9, z: -2.4, r: 0.3, h: 5 }, { on: 4, x: -2.9, z: 2.4, r: 0.3, h: 5 },
  ],
  drafts: [{ x: -17.5, z: -9.6, r: 2.3, top: 8.5 }, { x: 17.5, z: 9.6, r: 2.3, top: 8.5 }],
  gifts: [{ on: 0, x: 0, z: 6.4 }, { on: 3, x: 0, z: -2 }, { on: 4, x: 0, z: 2 }, { on: 0, x: 0, z: -6.4 }, { on: 7, x: 0, z: 0 }, { on: 8, x: 0, z: 0 }, { on: 0, x: 6.8, z: 0 }, { on: 0, x: -6.8, z: 0 }],
};

/** Şeker Dünyası: a cake with a turning lollipop, jelly that throws one up, icing that slides, lollipops that turn, fizzing springs. */
const candy: Arena = {
  id: 'candy', zone: 6, gravity: 1, wind: 0.8, ropes: [], rings: [], starts: ROUND, nest: [0, -4.6],
  sweeper: { y: 0.8, r: 6.4, rate: 0.8 },
  isles: [
    { kind: 'heart', x: 0, z: 0, y: 0, r: 9.8, deep: 7 },
    ...two({ kind: 'home', x: 0, z: -28, y: 1.2, r: 7.5, deep: 7, falls: 0 }),
    ...two({ kind: 'jelly', x: 19.5, z: 0, y: 0.8, r: 3.7, deep: 2.6, falls: 14, bounce: 17.5 }),
    ...two({ kind: 'step', x: 11, z: -15.5, y: 0.6, r: 4.5, deep: 3.4, falls: 30, slip: 0.24 }),
    ...two({ kind: 'step', x: -11, z: -15.5, y: 1.9, r: 4.5, deep: 3.4, falls: 30, slip: 0.24 }),
    ...two({ kind: 'jelly', x: 0, z: -15.2, y: -0.2, r: 2.4, deep: 1.9, falls: 22, bounce: 14.5 }),
    ...two({ kind: 'spin', x: 18.6, z: -10.4, y: 1.7, r: 3, deep: 0.7, falls: 30, turns: 0.8 }),
  ],
  stones: [
    { on: 0, x: 0, z: 0, r: 0.6, h: 2.2 },
    ...pair(0, 0, [{ x: 8.2, z: 1.9, r: 0.75, h: 1.05 }, { x: 7.7, z: -3.6, r: 0.6, h: 0.85 }, { x: 3.4, z: 8.4, r: 0.24, h: 4.2 }]),
    ...pair(1, 2, [{ x: 3.6, z: 1.2, r: 0.95, h: 1.25 }, { x: -4, z: 0.8, r: 0.75, h: 1 }, { x: -5.4, z: -3, r: 0.24, h: 4.2 }, { x: 5.4, z: -3, r: 0.24, h: 4.2 }]),
  ],
  drafts: [{ x: -18.6, z: -10.4, r: 2.2, top: 8.5 }, { x: 18.6, z: 10.4, r: 2.2, top: 8.5 }],
  gifts: [{ on: 0, x: 0, z: 8 }, { on: 0, x: 0, z: -8 }, ...both([{ on: 0, x: 5.6, z: -6.2 }]), { on: 7, x: 0, z: 0 }, { on: 8, x: 0, z: 0 }, { on: 11, x: 0, z: 0 }, { on: 12, x: 0, z: 0 }],
};

/** Korsan Filosu: a great ship and two of the teams, boats that sail, ropes to glide along, cannon balls from far. */
const pirate: Arena = {
  id: 'pirate', zone: 5, gravity: 1, wind: 1.15, rings: [], cannons: 11, nest: [0, -2.5],
  starts: [[-1.4, 2.2], [1.4, 2.2], [-3.9, 1.6], [3.9, 1.6]],
  isles: [
    { kind: 'heart', x: 0, z: 0, y: 0, r: 5.2, hx: 13, hz: 5.2, deep: 6.4 },
    ...two({ kind: 'ship', x: 0, z: -26.5, y: 1.2, r: 4.2, hx: 9.5, hz: 4.2, deep: 5.6, falls: 0 }),
    ...two({ kind: 'boat', x: 19.4, z: 0, y: 0.6, r: 2.3, hx: 2.3, hz: 4.2, deep: 2.6, falls: 14, sway: { z: [9, 0.32], y: [0.22, 0.8] } }),
    ...two({ kind: 'step', x: 10.5, z: -14.4, y: 0.3, r: 4.1, deep: 5.4, falls: 30 }),
    ...two({ kind: 'step', x: -10.5, z: -14.4, y: 1.5, r: 4.1, deep: 5.4, falls: 30 }),
    ...two({ kind: 'raft', x: 0, z: -13.8, y: 0.5, r: 2.1, deep: 0.7, falls: 22, sway: { x: [3, 0.5], y: [0.16, 0.9] } }),
    ...two({ kind: 'deck', x: -10.3, z: 0, y: 1.5, r: 2.7, hx: 2.7, hz: 4.3, deep: 1.5 }),
  ],
  stones: [
    { on: 0, x: 0, z: 0, r: 0.95, h: 0.85 },
    ...pair(0, 0, [{ x: 5.4, z: 0, r: 0.36, h: 9 }, { x: 2.6, z: 4, r: 0.55, h: 1 }, { x: -2.4, z: 3.8, r: 0.6, h: 0.9 }, { x: 7, z: -3.6, r: 0.75, h: 1.1 }]),
    ...pair(1, 2, [{ x: 5.8, z: 0, r: 0.32, h: 8 }, { x: -5.8, z: 0, r: 0.32, h: 8 }, { x: 8, z: 1.6, r: 0.7, h: 1.05 }, { x: -7.9, z: -1.8, r: 0.55, h: 1 }, { x: 2.4, z: 3.1, r: 0.55, h: 0.85 }]),
    ...pair(5, 6, [{ x: 1.5, z: -1.4, r: 0.22, h: 4.4 }, { x: -1.7, z: 1.2, r: 0.7, h: 0.8 }]),
    ...pair(7, 8, [{ x: -1.6, z: -1.2, r: 0.22, h: 4.4 }, { x: 1.6, z: 1.3, r: 0.8, h: 1.2 }]),
  ],
  drafts: [{ x: -18.8, z: -18.6, r: 2.2, top: 8.5 }, { x: 18.8, z: 18.6, r: 2.2, top: 8.5 }],
  ropes: ropes([{ ax: -7.6, ay: 5.6, az: -24, bx: -3.6, by: 2.9, bz: -3.4 }, { ax: 7.6, ay: 5.6, az: -24, bx: 3.4, by: 2.9, bz: -3.4 }]),
  gifts: [{ on: 0, x: 0, z: 3 }, { on: 0, x: 0, z: -3 }, { on: 11, x: 0, z: 0 }, { on: 12, x: 0, z: 0 }, { on: 5, x: 0, z: 0 }, { on: 6, x: 0, z: 0 }, { on: 7, x: 0, z: 0 }, { on: 8, x: 0, z: 0 }],
};

/** Uzay İstasyonu: little weight, platforms that go round, rings of energy, a core that throws everybody up. */
const space: Arena = {
  id: 'space', zone: 6, gravity: 0.6, wind: 0, ropes: [], pulse: 15, starts: ROUND, nest: [0, -4.4],
  isles: [
    { kind: 'heart', x: 0, z: 0, y: 0, r: 9, deep: 3.6 },
    ...two({ kind: 'home', x: 0, z: -30, y: 1, r: 7.2, deep: 3.4, falls: 0 }),
    ...two({ kind: 'side', x: 25.6, z: 0, y: 2.4, r: 4.8, deep: 6, falls: 14 }),
    ...two({ kind: 'orbit', x: 12, z: -12, y: 0.4, r: 2.9, deep: 0.9, falls: 30, orbit: { far: 17, from: -0.785, rate: 0.17 } }),
    ...two({ kind: 'orbit', x: -12, z: -12, y: 1.4, r: 2.9, deep: 0.9, falls: 26, orbit: { far: 17, from: -2.356, rate: 0.17 } }),
    ...two({ kind: 'lift', x: 18.4, z: -18.4, y: 2.2, r: 2.3, deep: 0.6, falls: 30, sway: { y: [3, 0.45] } }),
  ],
  stones: [
    { on: 0, x: 0, z: 0, r: 1.5, h: 0.95 },
    ...pair(0, 0, [{ x: 5.4, z: 3.2, r: 0.85, h: 1.3 }, { x: -5, z: 4.4, r: 0.65, h: 0.95 }, { x: 6.6, z: -4.6, r: 0.24, h: 4.4 }]),
    ...pair(1, 2, [{ x: 3.5, z: 1.4, r: 0.85, h: 1.25 }, { x: -3.8, z: 1, r: 0.65, h: 0.95 }, { x: -5.2, z: -3, r: 0.24, h: 4.4 }, { x: 5.2, z: -3, r: 0.24, h: 4.4 }]),
    ...pair(3, 4, [{ x: 1.4, z: 1.7, r: 0.8, h: 1.2 }]),
  ],
  drafts: [{ x: -18.4, z: -18.4, r: 2.3, top: 9.5 }, { x: 18.4, z: 18.4, r: 2.3, top: 9.5 }],
  rings: [...both([{ x: 0, y: 4.8, z: -19.6, axis: 'z' as const, r: 2.3 }]), ...both([{ x: 17.6, y: 5, z: 0, axis: 'x' as const, r: 2.3 }])],
  gifts: [{ on: 0, x: 0, z: 6 }, { on: 0, x: 0, z: -6 }, { on: 3, x: 0, z: -1.6 }, { on: 4, x: 0, z: 1.6 }, { on: 9, x: 0, z: 0 }, { on: 10, x: 0, z: 0 }, { on: 0, x: 7, z: 0 }, { on: 0, x: -7, z: 0 }],
};

export const ARENAS: Readonly<Record<MapId, Arena>> = { isles, candy, pirate, space };

/** From the settings of a room: a chosen arena, or one drawn from the match itself (the same on the server and on every phone). */
export function mapOf(settings: Readonly<Record<string, unknown>>): MapId {
  const m = settings.map;
  if (typeof m === 'string' && (MAP_IDS as readonly string[]).includes(m)) return m as MapId;
  if (m !== 'surprise') return 'isles';
  let h = 2166136261;
  for (const c of String(settings.match ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return MAP_IDS[((h ^ (h >>> 15)) >>> 0) % MAP_IDS.length]!;
}

export type ModeId = 'team' | 'king' | 'survival' | 'steal' | 'giant';
export const MODE_IDS: readonly ModeId[] = ['team', 'king', 'survival', 'steal', 'giant'];
export const modeOf = (settings: Readonly<Record<string, unknown>>): ModeId => ((MODE_IDS as readonly unknown[]).includes(settings.mode) ? (settings.mode as ModeId) : 'team');
/** Whoever falls comes back after a moment. */
export const RETURNS: Readonly<Record<ModeId, boolean>> = { team: false, survival: false, king: true, steal: true, giant: true };
