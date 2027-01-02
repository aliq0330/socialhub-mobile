/**
 * Beards and moustaches (pure): hair that grows out of the skin of whichever head wears it, so that every style fits every face, follows its sliders and its smile, and needs
 * no file. Each lock is a narrow strip of hairs; its shader (`runtime/beard.ts`) draws the single hairs. Metres of the 1.9 m model, rest pose.
 */
import type { FaceLandmarks } from './faceLandmarks.ts';
import type { BeardId, MustacheId } from './extras.ts';
import { frontOf } from './headMap.ts';

export interface BeardHair {
  position: Float32Array;
  normal: Float32Array;
  /** The way the hair runs at each point. */
  along: Float32Array;
  /** Across the strip 0..1, along it 0..1, a number of the lock, how much light reaches it. */
  lock: Float32Array;
  index: Uint16Array;
  /** The three points of the head every point grows from, and how much of each: it goes where they go. */
  root: Uint16Array;
  share: Float32Array;
}

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
function step(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function along(points: ReadonlyArray<readonly [number, number]>, x: number): number {
  if (x <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i]!;
    const [x0, y0] = points[i - 1]!;
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1]![1];
}

/** Where a point of the head lies, in the words of a barber. */
interface Spot {
  x: number;
  /** Across, always positive. */
  a: number;
  /** Above the line where the lips meet. */
  up: number;
  z: number;
  /** Round the head: 0 in front, a quarter turn at the ear. */
  round: number;
}

export interface FaceFrame {
  lm: FaceLandmarks;
  spot(x: number, y: number, z: number): Spot;
  /** Half the width of the mouth. */
  half: number;
  /** From the line of the lips up to the nose. */
  nose: number;
}

export function frameOf(lm: FaceLandmarks): FaceFrame {
  const { at, two, four, half } = lm.lipLine;
  return {
    lm,
    half,
    nose: clamp(lm.nose.y - 0.0115 - at, 0.017, 0.026),
    spot(x, y, z) {
      const a = Math.abs(x);
      const q = Math.min(a, half) ** 2;
      return { x, a, up: y - (at + clamp(two * q + four * q * q, -0.004, 0.004)), z, round: Math.atan2(a, z + 0.0286) };
    },
  };
}

/** The upper edge of a beard on the cheek, and the jaw it ends at, above the line of the lips, by the way round the head. */
const CHEEK: ReadonlyArray<readonly [number, number]> = [[0.24, -0.002], [0.33, 0.009], [0.55, 0.0125], [0.8, 0.019], [1.0, 0.034], [1.12, 0.052], [1.22, 0.078], [1.35, 0.094]];
const JAW: ReadonlyArray<readonly [number, number]> = [[0, -0.05], [0.4, -0.046], [0.7, -0.034], [0.95, -0.022], [1.15, -0.006], [1.3, 0.012], [1.45, 0.03], [1.6, 0.05]];

/** Soft edge of a beard; a number below it is skin. */
const SOFT = 0.0045;

function lips(s: Spot, f: FaceFrame): number {
  const wide = s.a / (f.half + 0.0035);
  const high = s.up > 0 ? s.up / 0.0078 : -s.up / 0.0105;
  return step(0.96, 1.12, Math.hypot(wide, high));
}

/** All of the lower face that can have a beard, without the moustache: 0..1. */
function beardGround(s: Spot, f: FaceFrame): number {
  if (s.z < -0.032 || s.up > 0.11) return 0;
  const top = step(-0.001, SOFT, along(CHEEK, s.round) - s.up);
  const jaw = step(-SOFT, SOFT, s.up - along(JAW, s.round));
  const ear = 1 - (1 - step(-0.026, -0.012, s.z)) * step(0.02, 0.034, s.up);
  // the throat is shaved: what looks down stays only near the rim of the jaw
  const throat = s.up < -0.03 ? step(-0.004, 0.018, s.z - (0.02 - s.a * 0.55)) : 1;
  return top * jaw * ear * throat * lips(s, f);
}

/** The skin between the nose and the upper lip. */
function mustacheGround(s: Spot, f: FaceFrame, wide = 0.0355): number {
  if (s.z < 0.03) return 0;
  const over = step(0.0056, 0.0082, s.up + 0.0055 * step(f.half * 0.72, f.half * 1.15, s.a));
  const under = 1 - step(f.nose * 0.72, f.nose * 0.98, s.up + 0.006 * step(0.014, wide, s.a));
  return over * under * (1 - step(wide * 0.8, wide, s.a)) * lips(s, f);
}

interface Grow {
  /** How thick it grows here, 0..1. */
  much: number;
  /** How long it is here, metres. */
  long: number;
}
const NONE: Grow = { much: 0, long: 0 };

function beardAt(id: BeardId, s: Spot, f: FaceFrame): Grow {
  const g = beardGround(s, f);
  const chin = 1 - step(0.012, 0.045, s.a);
  switch (id) {
    case 'stubble':
      return { much: g, long: 0.0016 };
    case 'short':
      return { much: g, long: 0.0062 + 0.003 * chin * (1 - step(-0.034, -0.012, s.up)) };
    case 'full':
      return { much: g, long: 0.0075 + 0.012 * (1 - step(-0.03, 0.012, s.up)) * (0.45 + 0.55 * chin) };
    case 'long':
      return { much: g, long: 0.009 + 0.014 * (1 - step(-0.026, 0.012, s.up)) + 0.052 * (1 - step(0.008, 0.05, s.a)) * (1 - step(-0.036, -0.012, s.up)) };
    case 'goatee': {
      const patch = (1 - step(0.018, 0.0225, s.a + Math.max(0, s.up + 0.022) * 0.9)) * step(0.01, 0.028, s.z) * (s.up < -0.03 ? step(0.03, 0.042, s.z) : 1);
      return { much: g * patch, long: 0.005 + 0.012 * (1 - step(-0.036, -0.014, s.up)) };
    }
    case 'circle': {
      // the chin, and a narrow way round the corners of the mouth up to the moustache
      const way = 1 - step(0.0355, 0.039, s.a + Math.max(0, -s.up - 0.018) * 0.42);
      const side = step(f.half - 0.001, f.half + 0.003, s.a + Math.max(0, -s.up - 0.012) * 2.2);
      const ring = s.z > 0.01 && s.up < 0.012 ? way * side * lips(s, f) * step(-0.055, -0.046, s.up) * step(0.03, 0.042, s.z) * (s.up < -0.03 ? g : 1) : 0;
      return { much: ring, long: 0.0045 + 0.0075 * (1 - step(-0.036, -0.014, s.up)) * chin };
    }
    case 'chinstrap': {
      const band = 1 - step(0.0185, 0.0215, s.up - along(JAW, s.round) + 0.004 * step(0.7, 1.2, s.round));
      const burn = step(1.1, 1.2, s.round) * step(0.0, 0.012, s.up);
      return { much: g * Math.max(band, burn), long: 0.0042 };
    }
    case 'sideburns': {
      const back = step(0.62, 0.74, s.round + Math.max(0, 0.004 - s.up) * 7);
      return { much: g * back * step(-0.03, -0.022, s.up + (1.1 - s.round) * 0.012), long: 0.0055 + 0.006 * (1 - step(0.02, 0.05, s.up)) };
    }
  }
}

/** The moustache that belongs to a beard when no other was chosen. */
const WITH_BEARD: Readonly<Partial<Record<BeardId, { much: number; long: number }>>> = {
  stubble: { much: 0.9, long: 0.0016 },
  short: { much: 1, long: 0.0055 },
  full: { much: 1, long: 0.0095 },
  long: { much: 1, long: 0.0125 },
  circle: { much: 1, long: 0.0062 },
};

function mustacheAt(id: MustacheId, s: Spot, f: FaceFrame): Grow {
  const middle = step(0.0012, 0.004, s.a);
  switch (id) {
    case 'natural':
      return { much: mustacheGround(s, f) * (0.55 + 0.45 * middle), long: 0.0075 };
    case 'pencil': {
      const line = 0.0098 - 0.0045 * step(0.012, 0.034, s.a);
      return { much: s.z > 0.03 ? (1 - step(0.0019, 0.0026, Math.abs(s.up - line))) * step(0.001, 0.003, s.a) * (1 - step(0.03, 0.0335, s.a)) * lips(s, f) : 0, long: 0.0046 };
    }
    case 'thick':
      return { much: mustacheGround(s, f, 0.039), long: 0.0115 };
    case 'handlebar':
      return { much: mustacheGround(s, f, 0.033) * middle, long: 0.0115 + 0.02 * step(0.012, 0.026, s.a) };
    case 'horseshoe': {
      const bar = s.z > 0.015 && s.up <= 0.006 ? step(f.half + 0.0005, f.half + 0.0035, s.a) * (1 - step(f.half + 0.0105, f.half + 0.0135, s.a)) * step(-0.047, -0.04, s.up) : 0;
      return { much: Math.max(mustacheGround(s, f, 0.041), bar), long: 0.0075 };
    }
    case 'walrus':
      return { much: mustacheGround(s, f, 0.038), long: 0.0165 };
  }
}

export function growth(beard: BeardId | undefined, mustache: MustacheId | undefined, s: Spot, f: FaceFrame): { beard: Grow; mustache: Grow } {
  const own = beard && !mustache ? WITH_BEARD[beard] : undefined;
  return {
    beard: beard ? beardAt(beard, s, f) : NONE,
    mustache: mustache ? mustacheAt(mustache, s, f) : own ? { much: mustacheGround(s, f, 0.038) * own.much, long: own.long } : NONE,
  };
}

/** How dark the skin is under the hair, for every point of the head (0..1). */
export function beardShade(positions: ArrayLike<number>, lm: FaceLandmarks, beard?: BeardId, mustache?: MustacheId): Float32Array {
  const f = frameOf(lm);
  const out = new Float32Array(Math.floor(positions.length / 3));
  if (!beard && !mustache) return out;
  for (let i = 0; i < out.length; i += 1) {
    const [x, y, z] = [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!];
    if (y > 1.8 || z < -0.05) continue;
    const g = growth(beard, mustache, f.spot(x, y, z), f);
    out[i] = Math.max(g.beard.much, mustache === 'pencil' ? 0 : g.mustache.much);
  }
  return out;
}

/** Numbers between 0 and 1, the same every time. */
function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V = [number, number, number];
const norm = (v: V): V => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Strips of this style are this wide, and so many lie over each other on the same skin. */
const WIDE = 0.0027;
const MOST_TRIANGLES = 13000;

/** The hair itself. Null for what is only a shadow on the skin (or nothing). */
export function beardHair(positions: ArrayLike<number>, normals: ArrayLike<number>, index: ArrayLike<number>, lm: FaceLandmarks, beard?: BeardId, mustache?: MustacheId): BeardHair | null {
  const grows = beard === 'stubble' ? undefined : beard;
  if (!grows && !mustache) return null;
  const f = frameOf(lm);
  const front = frontOf(positions, index);
  const roll = dice(20270102);
  interface Lock { at: V; n: V; tri: [number, number, number]; k: V; long: number; mus: boolean; s: Spot; much: number }
  const locks: Lock[] = [];
  const P = (i: number): V => [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!];
  const N = (i: number): V => [normals[i * 3]!, normals[i * 3 + 1]!, normals[i * 3 + 2]!];
  for (let t = 0; t + 2 < index.length; t += 3) {
    const tri: [number, number, number] = [index[t]!, index[t + 1]!, index[t + 2]!];
    const [a, b, c] = [P(tri[0]), P(tri[1]), P(tri[2])];
    if (a[1] > 1.79 || a[2] < -0.045 || a[1] < 1.6) continue;
    const mid = f.spot((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3);
    if (mid.up > 0.12) continue;
    const area = Math.hypot(...cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])) / 2;
    const g = growth(grows, mustache, mid, f);
    for (const mus of [false, true]) {
      const long = mus ? g.mustache.long : g.beard.long;
      if (!long) continue;
      // so many strips that they lie about three deep over the skin, and no fewer than what hides the roots
      const layers = !mus ? 3.2 + 3 * step(0.03, 0.05, long) : mustache === 'pencil' ? 16 : 7;
      let want = (area * layers) / (WIDE * Math.min(Math.max(long, 0.0045), 0.0085));
      want = Math.floor(want) + (roll() < want % 1 ? 1 : 0);
      for (let q = 0; q < want; q += 1) {
        let [u, v] = [roll(), roll()];
        if (u + v > 1) [u, v] = [1 - u, 1 - v];
        const k: V = [1 - u - v, u, v];
        const at: V = [0, 1, 2].map((j) => a[j]! * k[0] + b[j]! * k[1] + c[j]! * k[2]) as V;
        const s = f.spot(...at);
        const here = growth(grows, mustache, s, f)[mus ? 'mustache' : 'beard'];
        if (here.much < 0.3 || roll() > here.much * 1.3) continue;
        const [na, nb, nc] = [N(tri[0]), N(tri[1]), N(tri[2])];
        const n = norm([0, 1, 2].map((j) => na[j]! * k[0] + nb[j]! * k[1] + nc[j]! * k[2]) as V);
        locks.push({ at, n, tri, k, long: here.long * (0.78 + 0.44 * roll()) * (0.55 + 0.45 * here.much), mus, s, much: here.much });
      }
    }
  }
  const rowsOf = (l: Lock) => (l.long > 0.02 ? 6 : l.long > 0.011 ? 4 : l.long > 0.0062 ? 3 : 2);
  // (a wide style on a wide face: every second one of the last is left out rather than the edge of the beard)
  const triangles = locks.reduce((n, l) => n + (rowsOf(l) - 1) * 2, 0);
  const most = Math.min(locks.length, Math.floor((locks.length * MOST_TRIANGLES) / Math.max(triangles, 1)));
  const keep = most < locks.length ? locks.filter((_, i) => Math.floor((i * most) / locks.length) !== Math.floor(((i - 1) * most) / locks.length)) : locks;
  const corners = keep.reduce((n, l) => n + rowsOf(l) * 2, 0);
  const out: BeardHair = {
    position: new Float32Array(corners * 3),
    normal: new Float32Array(corners * 3),
    along: new Float32Array(corners * 3),
    lock: new Float32Array(corners * 4),
    index: new Uint16Array(keep.reduce((n, l) => n + (rowsOf(l) - 1) * 6, 0)),
    root: new Uint16Array(corners * 3),
    share: new Float32Array(corners * 3),
  };
  let c = 0;
  let e = 0;
  for (const l of keep) {
    const rows = rowsOf(l);
    const side = l.at[0] < 0 ? -1 : 1;
    const tall = roll();
    const own = roll();
    const stray = (roll() - 0.5) * 2;
    // which way it is combed: [at the root, at the tip], before it is laid on the skin
    let [from, to, lift]: [V, V, number] = [[l.at[0] * 3, -1, 0.1], [0, -1, 0.1], 0.3];
    if (l.mus) {
      from = [side * (0.35 + l.s.a * 22), -1, 0.15];
      to = from;
      lift = 0.3;
      if (mustache === 'handlebar') {
        from = [side * (0.7 + l.s.a * 60), -0.75, 0.1];
        to = l.long > 0.018 ? [side * 0.55, 1.6, 0.1] : [side * 1.4, -0.3, 0.1];
      } else if (mustache === 'walrus') {
        from = [side * (0.15 + l.s.a * 14), -1, 0.3];
        to = [side * 0.1, -1.2, -0.05];
        lift = 0.55;
      } else if (mustache === 'horseshoe' && l.s.up < 0.006) from = to = [side * 0.02, -1, 0];
      else if (mustache === 'pencil') from = to = [side * 1.6, -0.55, 0];
    } else if (l.s.round > 0.95) from = to = [0, -1, 0.35];
    else if (grows === 'long') to = [-l.at[0] * 15, -1, -0.02];
    const wide = WIDE * (0.8 + 0.5 * own) * (l.mus && mustache === 'pencil' ? 0.85 : 1) * (l.long > 0.03 ? 1.6 : 1);
    const pos: V[] = [[l.at[0] - l.n[0] * 0.0006, l.at[1] - l.n[1] * 0.0006, l.at[2] - l.n[2] * 0.0006]];
    const ways: V[] = [];
    for (let r = 0; r < rows; r += 1) {
      const t = r / (rows - 1);
      const way: V = [0, 1, 2].map((j) => from[j]! * (1 - t) + to[j]! * t) as V;
      way[0] += stray * 0.13;
      way[2] += (own - 0.5) * 0.2;
      // laid on the skin at the root, free further out
      const free = l.long > 0.02 ? step(0.1, 0.55, t) : 0;
      const into = dot(way, l.n) * (1 - free);
      let d = norm([way[0] - l.n[0] * into, way[1] - l.n[1] * into, way[2] - l.n[2] * into]);
      const up = lift * (0.6 + 0.8 * tall) * (1 - 0.75 * t) * (l.mus && mustache === 'handlebar' ? 0.7 : 1);
      d = norm([d[0] + l.n[0] * up, d[1] + l.n[1] * up, d[2] + l.n[2] * up]);
      ways.push(d);
      if (r === rows - 1) break;
      const p = pos[r]!;
      const step1 = l.long / (rows - 1);
      const next: V = [p[0] + d[0] * step1, p[1] + d[1] * step1, p[2] + d[2] * step1];
      // never into the face it hangs before
      const skin = front.at(next[0], next[1]);
      if (skin > -0.5 && Math.abs(next[0]) < 0.06 && next[2] < skin + 0.0012 && next[2] > skin - 0.02) next[2] = skin + 0.0012 + 0.0016 * own;
      pos.push(next);
    }
    const light = 0.72 + 0.28 * tall;
    for (let r = 0; r < rows; r += 1) {
      const t = r / (rows - 1);
      const d = ways[r]!;
      // rounded like the face under it, a little turned with the hair: a beard is lit as one soft form
      const n = norm([l.n[0], l.n[1] * 0.75 + 0.12 + 0.1 * stray, l.n[2] + 0.12]);
      const across = norm(cross(d, l.n));
      const w = (wide / 2) * (1 - 0.35 * t * t);
      for (const s of [-1, 1]) {
        const o = c * 3;
        for (let j = 0; j < 3; j += 1) {
          out.position[o + j] = pos[r]![j]! + across[j]! * w * s;
          out.normal[o + j] = n[j]! ;
          out.along[o + j] = d[j]!;
          out.root[o + j] = l.tri[j]!;
          out.share[o + j] = l.k[j]!;
        }
        out.lock.set([(s + 1) / 2, t, own, light * (0.7 + 0.3 * step(0, 0.5, t))], c * 4);
        c += 1;
      }
      if (r > 0) {
        const q = c - 4;
        out.index.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], e);
        e += 6;
      }
    }
  }
  return out;
}
