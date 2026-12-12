import { clamp, mix, smooth } from './math.ts';

/**
 * TrackGeometry: a closed road built from a few control points with a centripetal Catmull-Rom spline, resampled at an even spacing
 * along its length. Everything the race needs from the road comes from here: where a car is along the lap (`s`) and across it
 * (`lat`, metres right of the centre line), the road height under it, and the direction of travel.
 *
 * Axes: x east, z north, y up (three.js convention). Heading θ: forward = (sin θ, cos θ) in (x, z); right = (−cos θ, sin θ).
 */

export interface ControlPoint {
  x: number;
  z: number;
  /** Road height (m). Default 0. */
  y?: number;
  /** Road width (m) from this point on. Default: the track's width. */
  width?: number;
  /** Bank: road height gained per metre to the right (−0.2..0.2). Default 0. */
  bank?: number;
  /** The road from this point on runs through a tunnel / over a bridge (decoration and camera only). */
  tunnel?: boolean;
  bridge?: boolean;
}

export interface TrackShape {
  points: readonly ControlPoint[];
  width: number;
  /** Run-off between the road edge and the barrier (m). */
  shoulder: number;
  /** Spacing of the resampled centre line (m). */
  spacing?: number;
}

/** The resampled centre line, as flat typed arrays (sample i covers s in [i·spacing, (i+1)·spacing)). */
export interface Track {
  shape: TrackShape;
  n: number;
  length: number;
  spacing: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  /** Unit tangent in the ground plane. */
  tx: Float64Array;
  tz: Float64Array;
  width: Float64Array;
  bank: Float64Array;
  /** Signed curvature (1/m, positive = bends left). */
  curve: Float64Array;
  tunnel: Uint8Array;
  bridge: Uint8Array;
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  width: number;
  bank: number;
}

export interface Projection {
  /** Sample index of the segment the point is beside (pass it back as the next `hint`). */
  i: number;
  /** Distance along the lap, 0..length. */
  s: number;
  /** Metres right of the centre line. */
  lat: number;
}

/** Centripetal Catmull-Rom (alpha 0.5) between p1 and p2; returns a point at u in [0,1]. */
function catmull(p0: number[], p1: number[], p2: number[], p3: number[], u: number): number[] {
  const d = (a: number[], b: number[]) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!)));
  const t0 = 0,
    t1 = t0 + d(p0, p1),
    t2 = t1 + d(p1, p2),
    t3 = t2 + d(p2, p3);
  const t = mix(t1, t2, u);
  const out: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a1 = ((t1 - t) / (t1 - t0)) * p0[k]! + ((t - t0) / (t1 - t0)) * p1[k]!;
    const a2 = ((t2 - t) / (t2 - t1)) * p1[k]! + ((t - t1) / (t2 - t1)) * p2[k]!;
    const a3 = ((t3 - t) / (t3 - t2)) * p2[k]! + ((t - t2) / (t3 - t2)) * p3[k]!;
    const b1 = ((t2 - t) / (t2 - t0)) * a1 + ((t - t0) / (t2 - t0)) * a2;
    const b2 = ((t3 - t) / (t3 - t1)) * a2 + ((t - t1) / (t3 - t1)) * a3;
    out.push(((t2 - t) / (t2 - t1)) * b1 + ((t - t1) / (t2 - t1)) * b2);
  }
  return out;
}

/** Builds the resampled track. Pure and deterministic: the same points always give the same arrays. */
export function buildTrack(shape: TrackShape): Track {
  const pts = shape.points;
  const m = pts.length;
  if (m < 4) throw new Error('track needs at least 4 control points');
  const P = (i: number) => {
    const p = pts[((i % m) + m) % m]!;
    return [p.x, p.y ?? 0, p.z];
  };
  // 1. Dense polyline with the control-point index and blend factor of every point.
  const dense: { x: number; y: number; z: number; seg: number; u: number }[] = [];
  const PER = 40;
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < PER; k++) {
      const u = k / PER;
      const q = catmull(P(i - 1), P(i), P(i + 1), P(i + 2), u);
      dense.push({ x: q[0]!, y: q[1]!, z: q[2]!, seg: i, u });
    }
  }
  const cum = new Float64Array(dense.length + 1);
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i]!,
      b = dense[(i + 1) % dense.length]!;
    cum[i + 1] = cum[i]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const total = cum[dense.length]!;
  const n = Math.max(16, Math.round(total / (shape.spacing ?? 2)));
  const spacing = total / n;
  const track: Track = {
    shape,
    n,
    length: total,
    spacing,
    x: new Float64Array(n),
    y: new Float64Array(n),
    z: new Float64Array(n),
    tx: new Float64Array(n),
    tz: new Float64Array(n),
    width: new Float64Array(n),
    bank: new Float64Array(n),
    curve: new Float64Array(n),
    tunnel: new Uint8Array(n),
    bridge: new Uint8Array(n),
  };
  // 2. Resample at even arc length.
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * spacing;
    while (j < dense.length - 1 && cum[j + 1]! <= s) j++;
    const a = dense[j]!,
      b = dense[(j + 1) % dense.length]!;
    const k = (s - cum[j]!) / Math.max(1e-9, cum[j + 1]! - cum[j]!);
    track.x[i] = mix(a.x, b.x, k);
    track.y[i] = mix(a.y, b.y, k);
    track.z[i] = mix(a.z, b.z, k);
    const p0 = pts[a.seg]!,
      p1 = pts[(a.seg + 1) % m]!;
    const e = smooth(0, 1, a.u + k / PER);
    track.width[i] = mix(p0.width ?? shape.width, p1.width ?? shape.width, e);
    track.bank[i] = mix(p0.bank ?? 0, p1.bank ?? 0, e);
    track.tunnel[i] = p0.tunnel ? 1 : 0;
    track.bridge[i] = p0.bridge ? 1 : 0;
  }
  // 3. Tangents and curvature from neighbours.
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n,
      b = (i + 1) % n;
    const dx = track.x[b]! - track.x[a]!,
      dz = track.z[b]! - track.z[a]!;
    const l = Math.hypot(dx, dz) || 1;
    track.tx[i] = dx / l;
    track.tz[i] = dz / l;
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n,
      b = (i + 1) % n;
    const ha = Math.atan2(track.tx[a]!, track.tz[a]!),
      hb = Math.atan2(track.tx[b]!, track.tz[b]!);
    track.curve[i] = Math.atan2(Math.sin(hb - ha), Math.cos(hb - ha)) / (2 * spacing);
  }
  return track;
}

const wrapS = (t: Track, s: number) => ((s % t.length) + t.length) % t.length;

/** The centre line at distance `s` (wraps around the lap). */
export function pointAt(t: Track, s: number): TrackPoint {
  const w = wrapS(t, s) / t.spacing;
  const i = Math.floor(w) % t.n,
    j = (i + 1) % t.n,
    k = w - Math.floor(w);
  let tx = mix(t.tx[i]!, t.tx[j]!, k),
    tz = mix(t.tz[i]!, t.tz[j]!, k);
  const l = Math.hypot(tx, tz) || 1;
  tx /= l;
  tz /= l;
  return {
    x: mix(t.x[i]!, t.x[j]!, k),
    y: mix(t.y[i]!, t.y[j]!, k),
    z: mix(t.z[i]!, t.z[j]!, k),
    tx,
    tz,
    width: mix(t.width[i]!, t.width[j]!, k),
    bank: mix(t.bank[i]!, t.bank[j]!, k),
  };
}

function projectOn(t: Track, x: number, z: number, i: number): { d2: number; s: number; lat: number } {
  const j = (i + 1) % t.n;
  const ax = t.x[i]!,
    az = t.z[i]!;
  const ex = t.x[j]! - ax,
    ez = t.z[j]! - az;
  const len2 = ex * ex + ez * ez || 1;
  const k = clamp(((x - ax) * ex + (z - az) * ez) / len2);
  const px = ax + ex * k,
    pz = az + ez * k;
  const dx = x - px,
    dz = z - pz;
  const tl = Math.sqrt(len2);
  // right = (−tz, tx)
  const lat = dx * (-ez / tl) + dz * (ex / tl);
  return { d2: dx * dx + dz * dz, s: (i + k) * t.spacing, lat };
}

/**
 * Where (x, z) is relative to the road. `hint` is the segment of the last answer (−1 = unknown): the search looks a few segments
 * around it first, so roads that pass close to each other never swap, and falls back to the whole lap when the point is far away.
 */
export function project(t: Track, x: number, z: number, hint = -1): Projection {
  let best = { d2: Infinity, s: 0, lat: 0 },
    bi = 0;
  if (hint >= 0) {
    for (let o = -10; o <= 10; o++) {
      const i = (((hint + o) % t.n) + t.n) % t.n;
      const r = projectOn(t, x, z, i);
      if (r.d2 < best.d2) {
        best = r;
        bi = i;
      }
    }
    const reach = t.width[bi]! * 0.5 + t.shape.shoulder + 8;
    if (best.d2 <= reach * reach) return { i: bi, s: wrapS(t, best.s), lat: best.lat };
  }
  best = { d2: Infinity, s: 0, lat: 0 };
  for (let i = 0; i < t.n; i++) {
    const r = projectOn(t, x, z, i);
    if (r.d2 < best.d2) {
      best = r;
      bi = i;
    }
  }
  return { i: bi, s: wrapS(t, best.s), lat: best.lat };
}

/** Road height under a projected point (the bank tilts the surface; the run-off continues the road plane). */
export function groundHeight(t: Track, p: Projection): number {
  const c = pointAt(t, p.s);
  const edge = c.width * 0.5 + t.shape.shoulder;
  return c.y + c.bank * clamp(p.lat, -edge, edge);
}

/** Half width of the drivable road at s, and the distance of the barrier from the centre line. */
export function edges(t: Track, s: number): { road: number; barrier: number } {
  const w = pointAt(t, s).width * 0.5;
  return { road: w, barrier: w + t.shape.shoulder };
}

/** Signed shortest distance from s0 to s1 along the lap, in (−length/2, length/2]. */
export function deltaS(t: Track, s0: number, s1: number): number {
  let d = s1 - s0;
  if (d > t.length / 2) d -= t.length;
  else if (d <= -t.length / 2) d += t.length;
  return d;
}

/** Smallest radius of the centre line (m): a sanity number for tests and track design. */
export function minRadius(t: Track): number {
  let r = Infinity;
  for (let i = 0; i < t.n; i++) {
    const c = Math.abs(t.curve[i]!);
    if (c > 1e-6) r = Math.min(r, 1 / c);
  }
  return r;
}

/**
 * Closest distance between two parts of the road that are not neighbours along the lap (to prove no two parts overlap):
 * returns the smallest centre-line gap between samples more than `skip` metres apart along the lap.
 */
export function selfClearance(t: Track, skip = 120): number {
  let best = Infinity;
  const step = Math.max(1, Math.round(4 / t.spacing));
  for (let i = 0; i < t.n; i += step) {
    for (let j = i + step; j < t.n; j += step) {
      const along = Math.min((j - i) * t.spacing, t.length - (j - i) * t.spacing);
      if (along < skip) continue;
      const d = Math.hypot(t.x[i]! - t.x[j]!, t.z[i]! - t.z[j]!);
      if (d < best) best = d;
    }
  }
  return best;
}
