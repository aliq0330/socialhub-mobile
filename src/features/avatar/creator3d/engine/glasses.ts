/**
 * Glasses (pure): eight frames modelled by code and fitted to the head that wears them. The lenses stand before its own eyes, the rims make way for its nose, the
 * front stays off its brows and cheeks, and the arms follow its temples over its ears. So they fit every face with every slider, and need no file.
 * Metres of the 1.9 m model, rest pose.
 */
import { FRAME_COLORS, type FrameColorId, type GlassesId } from './extras.ts';
import type { FaceLandmarks } from './faceLandmarks.ts';
import { frontOf, sideOf } from './headMap.ts';

export interface Shape {
  position: Float32Array;
  normal: Float32Array;
  index: Uint16Array;
}
export interface Glasses {
  /** Rims, bridge, pads and arms. `color` linear; `made`: metal, roughness, 0, 0 (what `shadeCloth` reads). */
  frame: Shape & { color: Float32Array; made: Float32Array };
  /** `place`: height 0..1 (bottom to top), how near the edge 0..1. */
  lens: Shape & { place: Float32Array };
}

type V = [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V): V => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string): V => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as V;
function ease(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

interface Style {
  /** Half the width and half the height of a lens, how square it is (2 = an ellipse), and how far its middle lies under the eye. */
  wide: number;
  high: number;
  square: number;
  down: number;
  /** Width of the rim seen from the front, and its depth. 0 = no rim. */
  rim: number;
  deep: number;
  /** The upper part of the rim is this much thicker (a browline). */
  brow?: number;
  /** Outer upper corner pulled up and out. */
  cat?: number;
  /** A drop: narrower below and towards the nose. */
  drop?: number;
  /** Second bar over the bridge. */
  bar?: boolean;
  /** The bridge sits this far over the middle of the lens. */
  bridge: number;
  wire: boolean;
}
const STYLES: Readonly<Record<GlassesId, Style>> = {
  round: { wide: 0.0238, high: 0.0228, square: 2, down: 0.0025, rim: 0.0014, deep: 0.0018, bridge: 0.0055, wire: true },
  square: { wide: 0.0268, high: 0.0205, square: 3.6, down: 0.0025, rim: 0.0036, deep: 0.004, bridge: 0.0075, wire: false },
  rectangle: { wide: 0.0272, high: 0.0152, square: 4, down: 0.001, rim: 0.003, deep: 0.0036, bridge: 0.0045, wire: false },
  browline: { wide: 0.0258, high: 0.0195, square: 2.8, down: 0.002, rim: 0.0013, deep: 0.002, brow: 0.0042, bridge: 0.0085, wire: false },
  rimless: { wide: 0.0258, high: 0.0168, square: 3, down: 0.0015, rim: 0, deep: 0, bridge: 0.004, wire: true },
  catEye: { wide: 0.0262, high: 0.0178, square: 2.6, down: 0.002, rim: 0.0034, deep: 0.0038, cat: 1, bridge: 0.0065, wire: false },
  aviator: { wide: 0.0288, high: 0.0245, square: 2.35, down: 0.0055, rim: 0.0014, deep: 0.0018, drop: 1, bar: true, bridge: 0.0085, wire: true },
  oversized: { wide: 0.0305, high: 0.0262, square: 2.7, down: 0.0045, rim: 0.0036, deep: 0.0042, bridge: 0.0115, wire: false },
};

const ROUND = 64;

/** A mesh that grows. */
function builder() {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const made: number[] = [];
  const index: number[] = [];
  return { position, normal, color, made, index, count: () => position.length / 3 };
}
type Mesh = ReturnType<typeof builder>;

/** Draws a bar along `path`; `size(i)`: half its height and half its thickness there; `up(i)`: where its height points. `square`: how flat its four sides are. */
function bar(m: Mesh, path: readonly V[], size: (i: number) => readonly [number, number], up: (i: number) => V, closed: boolean, square: number, paint: (p: V) => readonly [V, number, number]): void {
  const sides = 10;
  const n = path.length;
  const first = m.count();
  for (let i = 0; i < n; i += 1) {
    const before = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!;
    const after = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const way = unit(sub(after, before));
    const u0 = up(i);
    const k = u0[0] * way[0] + u0[1] * way[1] + u0[2] * way[2];
    const u = unit(add(u0, way, -k));
    const s = cross(way, u);
    const [h, d] = size(i);
    for (let j = 0; j < sides; j += 1) {
      const t = (j / sides) * Math.PI * 2;
      const [c, q] = [Math.cos(t), Math.sin(t)];
      const e = 2 / square;
      const a = Math.sign(c) * Math.abs(c) ** e * h;
      const b = Math.sign(q) * Math.abs(q) ** e * d;
      const at = add(add(path[i]!, u, a), s, b);
      const nn = unit(add(add([0, 0, 0], u, (Math.sign(c) * Math.abs(c) ** (2 - e)) / h), s, (Math.sign(q) * Math.abs(q) ** (2 - e)) / d));
      const [col, metal, rough] = paint(at);
      m.position.push(...at);
      m.normal.push(...nn);
      m.color.push(...col);
      m.made.push(metal, rough, 0, 0);
    }
  }
  const face = (a: number, b: number, c: number) => m.index.push(a, b, c);
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    for (let j = 0; j < sides; j += 1) {
      const a = first + i * sides + j;
      const b = first + i * sides + ((j + 1) % sides);
      const c = first + ((i + 1) % n) * sides + j;
      const d = first + ((i + 1) % n) * sides + ((j + 1) % sides);
      face(a, b, c);
      face(b, d, c);
    }
  }
  if (closed) return;
  // round ends
  for (const end of [0, n - 1]) {
    const way = unit(end ? sub(path[n - 1]!, path[n - 2]!) : sub(path[0]!, path[1]!));
    const [h, d] = size(end);
    const tip = add(path[end]!, way, Math.min(h, d) * 0.7);
    const [col, metal, rough] = paint(tip);
    const o = m.count();
    m.position.push(...tip);
    m.normal.push(...way);
    m.color.push(...col);
    m.made.push(metal, rough, 0, 0);
    for (let j = 0; j < sides; j += 1) {
      const a = first + end * sides + j;
      const b = first + end * sides + ((j + 1) % sides);
      if (end) face(a, b, o);
      else face(b, a, o);
    }
  }
}

/** A small flattened ball (a pad, a rivet). */
function ball(m: Mesh, at: V, r: V, turn: number, paint: readonly [V, number, number]): void {
  const first = m.count();
  const [rows, cols] = [6, 10];
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
  const put = (x: number, y: number, z: number): V => [cs * x + sn * z, y, cs * z - sn * x];
  for (let i = 0; i <= rows; i += 1) {
    const a = (i / rows) * Math.PI;
    for (let j = 0; j < cols; j += 1) {
      const b = (j / cols) * Math.PI * 2;
      const d: V = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      m.position.push(...add(at, put(d[0] * r[0], d[1] * r[1], d[2] * r[2])));
      m.normal.push(...unit(put(d[0] / r[0], d[1] / r[1], d[2] / r[2])));
      m.color.push(...paint[0]);
      m.made.push(paint[1], paint[2], 0, 0);
      if (i < rows) {
        const [q, w] = [first + i * cols + j, first + i * cols + ((j + 1) % cols)];
        m.index.push(q, w, q + cols, w, w + cols, q + cols);
      }
    }
  }
}

/** A soft line through points. */
function curve(points: readonly V[], each: number): V[] {
  const out: V[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!];
    for (let k = 0; k < each; k += 1) {
      const t = k / each;
      out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t * t * t)) as V);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Tortoiseshell: soft dark and honey clouds. */
function cloud(p: V): number {
  const f = (x: number, y: number, z: number) => Math.sin(x * 410 + Math.sin(y * 330 + 1.3) * 1.7) * Math.sin(y * 460 + z * 210 + Math.sin(x * 290) * 1.9);
  return ease(-0.25, 0.45, f(p[0], p[1], p[2]) + 0.45 * f(p[1] * 1.9, p[2] * 1.7, p[0] * 2.1));
}

export function buildGlasses(id: GlassesId, colorId: FrameColorId, positions: ArrayLike<number>, index: ArrayLike<number>, lm: FaceLandmarks): Glasses {
  const st = STYLES[id];
  const front = frontOf(positions, index);
  const side = sideOf(positions, index);
  const metal = FRAME_COLORS[colorId].metal === 1;
  const own = rgb(FRAME_COLORS[colorId].hex);
  const silver = rgb('#c9ccd2');
  const gold = rgb('#d9ac5a');
  const dark: V = [own[0] * 0.13, own[1] * 0.09, own[2] * 0.08];
  const honey: V = [own[0] * 1.9, own[1] * 1.7, own[2] * 1.1];
  const body = (p: V): readonly [V, number, number] => {
    if (metal) return [own, 1, 0.24];
    if (colorId !== 'tortoise') return [own, 0, 0.24];
    const k = cloud(p);
    return [[0, 1, 2].map((j) => dark[j]! * k + honey[j]! * (1 - k)) as V, 0, 0.22];
  };
  // wire parts of an acetate pair, and acetate tips on a wire pair
  const wireTone: V = metal ? own : colorId === 'tortoise' ? gold : silver;
  const wire = (): readonly [V, number, number] => [st.wire && !metal ? own : wireTone, st.wire && !metal ? 0.35 : 1, 0.26];
  const rimPaint = st.wire || st.brow ? (st.wire ? body : wire) : body;

  // ---- where the front stands
  const eye = { x: (lm.eyes[1].irisX + (lm.eyes[1].lid.x[0] + lm.eyes[1].lid.x[1])) / 3, y: (lm.eyes[0].irisY + lm.eyes[1].irisY) / 2 };
  const mid = { x: Math.max(eye.x + 0.0012, st.wide + 0.0088), y: eye.y - st.down };
  const WRAP = 2.1; // the front bends round the face
  const TILT = 0.10; // and leans: nearer to the cheeks than to the brows
  const bend = (x: number, y: number) => -WRAP * x * x + TILT * (y - mid.y);
  const raw = (t: number): [number, number] => {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const e = 2 / st.square;
    let x = Math.sign(c) * Math.abs(c) ** e * st.wide;
    let y = Math.sign(s) * Math.abs(s) ** e * st.high;
    const [fx, fy] = [x / st.wide, y / st.high];
    if (st.cat) {
      const k = ease(-0.1, 1, fx) * ease(-0.3, 1, fy);
      x += 0.0058 * k;
      y += 0.0105 * k * k - 0.0012 * ease(0.2, -1, fx) * Math.max(0, fy);
    }
    if (st.drop) {
      const low = ease(0.3, -1, fy);
      x = x * (1 - 0.16 * low) + 0.0016 * low;
      y -= 0.0035 * ease(0.9, -0.6, fx) * ease(0.2, -1, fy) * -0.9;
      y -= 0.0022 * ease(0.1, 1, -fx) * ease(0, 1, fy);
    }
    if (!st.cat && !st.drop && st.square > 2.2) x *= 1 + 0.035 * fy; // a little narrower below
    return [mid.x + x, mid.y + y];
  };
  const outline = Array.from({ length: ROUND }, (_, i) => raw((i / ROUND) * Math.PI * 2));
  const bridgeY = mid.y + st.bridge;
  let z0 = Math.max(0, front.at(0, bridgeY) + 0.0012 + (st.wire ? 0.0008 : 0.0022));
  for (const [x, y] of outline) {
    for (const k of [1, 0.75, 0.45]) {
      const [px, py] = [mid.x + (x - mid.x) * k, mid.y + (y - mid.y) * k];
      if (px < 0.0215) continue;
      z0 = Math.max(z0, front.at(px, py) + 0.0042 + st.deep / 2 - bend(px, py));
    }
  }
  /** Half the width of the nose where the front passes it. */
  const noseAt = (y: number) => {
    const z = z0 + bend(0.012, y) - 0.002;
    let x = 0;
    while (x < 0.022 && front.at(x, y) > z) x += 0.0006;
    return x;
  };
  const fitted = outline.map(([x, y]): V => {
    const room = noseAt(y) + st.rim / 2 + 0.0016;
    // a soft maximum: the rim swings out round the nose instead of breaking off
    const k = 0.0022;
    const nx = x > 0.03 ? x : x + k * Math.log(1 + Math.exp((room - x) / k));
    return [nx, y, z0 + bend(nx, y)];
  });
  const centre: V = [mid.x, mid.y, z0 + bend(mid.x, mid.y)];

  const m = builder();
  const glass = { position: [] as number[], place: [] as number[], index: [] as number[] };
  const [loY, hiY] = [Math.min(...fitted.map((p) => p[1])), Math.max(...fitted.map((p) => p[1]))];

  // where the ear begins: over it the arm lies
  const earZ = lm.head.centerZ < -0.035 ? -0.056 : -0.047;
  let earY = 1.79;
  const skull = side.at(earZ, 1.797);
  while (earY > 1.75 && side.at(earZ, earY) < skull + 0.0035) earY -= 0.001;
  earY += 0.0035;

  for (const s of [1, -1]) {
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    const rim = fitted.map(M);
    const flip = s < 0;
    if (st.rim) {
      const outward = (i: number): V => unit(sub(rim[i]!, M(centre)));
      const thick = (i: number) => (st.brow ? 1 + ((st.brow / st.rim) * 1.0 - 1) * ease(0.15, 0.55, (fitted[i]![1] - mid.y) / st.high) : 1);
      if (st.brow) {
        // below a thin wire, above a bar of acetate
        bar(m, rim, () => [st.rim / 2, st.deep / 2], outward, true, 2.2, wire);
        const top: number[] = [];
        for (let i = 0; i < ROUND; i += 1) if ((fitted[i]![1] - mid.y) / st.high > 0.16) top.push(i);
        bar(m, top.map((i) => add(rim[i]!, outward(i), 0.0006)), (j) => [(st.rim / 2) * thick(top[j]!) * ease(-1.5, 3, Math.min(j, top.length - 1 - j)), 0.0021], (j) => outward(top[j]!), false, 3, body);
      } else bar(m, rim, () => [st.rim / 2, st.deep / 2], outward, true, st.wire ? 2.2 : 3.2, rimPaint);
    }

    // ---- the lens: a shallow dome inside the rim
    const rings = 5;
    const o = glass.position.length / 3;
    const middle = M(centre);
    for (let r = 0; r <= rings; r += 1) {
      const k = r / rings;
      for (let i = 0; i < ROUND; i += 1) {
        const p = add(middle, sub(rim[i]!, middle), k);
        const back = bend(Math.abs(p[0]), p[1]) + z0;
        glass.position.push(p[0], p[1], back + 0.0011 * (1 - k * k));
        glass.place.push((p[1] - loY) / (hiY - loY), k);
        if (r < rings) {
          const [a, b] = [o + r * ROUND + i, o + r * ROUND + ((i + 1) % ROUND)];
          if (flip) glass.index.push(a, b, a + ROUND, b, b + ROUND, a + ROUND);
          else glass.index.push(a, a + ROUND, b, b, a + ROUND, b + ROUND);
        }
      }
    }

    // ---- pads on the nose
    const padY = mid.y - 0.0025;
    const padZ = z0 - 0.0075;
    let padX = 0.004;
    while (padX < 0.02 && front.at(padX, padY) > padZ) padX += 0.0004;
    if (st.wire || st.brow) {
      const pad: V = [s * (padX + 0.0014), padY, padZ];
      ball(m, pad, [0.0011, 0.0046, 0.0026], s * 0.55, [[0.62, 0.58, 0.54], 0, 0.3]);
      const nearest = fitted.reduce((best, p) => (p[0] < mid.x && Math.abs(p[1] - padY - 0.003) < Math.abs(best[1] - padY - 0.003) ? p : best), fitted[ROUND / 2]!);
      bar(m, curve([M(nearest), [s * (nearest[0] + 0.0004), padY + 0.0035, padZ + 0.0015], [s * (padX + 0.0022), padY, padZ]], 5), () => [0.00042, 0.00042], () => [0, 1, 0], false, 2, wire);
    }

    // ---- the arm
    const hingeY = Math.min(hiY - st.rim, mid.y + st.high * (st.cat ? 0.95 : 0.5));
    const outer = fitted.reduce((best, p) => (p[0] > mid.x && Math.abs(p[1] - hingeY) < Math.abs(best[1] - hingeY) ? p : best), fitted[0]!);
    const beside = (z: number, y: number) => side.at(z, y) + 0.0024;
    const corner: V = [Math.max(outer[0] + 0.0035, beside(outer[2] - 0.012, hingeY)), hingeY, outer[2] - 0.0035];
    const points: V[] = [outer, corner];
    const rest: V[] = [];
    const startZ = corner[2] - 0.006;
    const endZ = earZ + 0.012;
    for (let i = 0; i <= 5; i += 1) {
      const t = i / 5;
      const z = startZ + (endZ - startZ) * t;
      const y = hingeY + (earY - hingeY) * t;
      rest.push([Math.max(corner[0] + 0.0006 + (beside(endZ, earY) - corner[0]) * t, beside(z, y)), y, z]);
    }
    points.push(...rest);
    const behind = earZ - 0.021;
    points.push([Math.max(beside(earZ, earY + 0.001) - 0.0006, 0.088), earY + 0.0002, earZ], [beside(behind, earY - 0.004) - 0.0004, earY - 0.0045, behind + 0.004], [side.at(behind - 0.004, earY - 0.018) + 0.0016, earY - 0.019, behind - 0.003], [side.at(behind - 0.005, earY - 0.03) + 0.001, earY - 0.03, behind - 0.004]);
    const way = curve(points.map(M), 4);
    const n = way.length - 1;
    const thinArm = st.wire;
    const size = (i: number): readonly [number, number] => {
      const t = i / n;
      if (thinArm) return t > 0.72 ? [0.0008 + 0.0012 * ease(0.72, 0.78, t), 0.0008 + 0.0006 * ease(0.72, 0.78, t)] : [0.0008, 0.0008];
      return [0.0031 - 0.0011 * ease(0.1, 0.7, t) + 0.0006 * ease(0.8, 1, t), 0.00125];
    };
    bar(m, way, size, () => [0, 1, 0], false, thinArm ? 2.2 : 3.2, (p) => (thinArm && p[2] < earZ + 0.012 && metal ? [[0.02, 0.016, 0.014], 0, 0.35] : body(p)));
    // two rivets where the arm meets the front
    if (!st.wire) for (const d of [-0.00115, 0.00115]) ball(m, [s * (outer[0] - 0.0002), hingeY + d, outer[2] + st.deep * 0.52], [0.00058, 0.00058, 0.0004], 0, wire());
    if (!st.rim) {
      // no rim: a small screw holds the lens at the arm and at the bridge
      for (const x of [outer[0] - 0.0022, 2 * mid.x - outer[0] + 0.0022]) ball(m, [s * x, x > mid.x ? hingeY : bridgeY, z0 + bend(x, hingeY) + 0.0009], [0.0009, 0.0009, 0.0008], 0, wire());
    }
  }

  // ---- the bridge
  const inner = (y: number) => fitted.reduce((best, p) => (p[0] < mid.x && Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best), fitted[ROUND / 2]!);
  const span = (y: number, arch: number, size: readonly [number, number], square: number, paint: typeof body) => {
    const a = inner(y);
    const top = Math.max(a[2] + 0.0012, front.at(0, a[1] + arch) + size[1] + 0.0008);
    bar(m, curve([[-a[0], a[1], a[2]], [-a[0] * 0.5, a[1] + arch * 0.8, (a[2] + top * 2) / 3], [0, a[1] + arch, top], [a[0] * 0.5, a[1] + arch * 0.8, (a[2] + top * 2) / 3], [a[0], a[1], a[2]]], 5), () => size, () => [0, 1, 0], false, square, paint);
  };
  if (st.wire || st.brow) span(bridgeY, 0.0022, st.brow ? [0.0012, 0.001] : [0.0009, 0.0009], 2.2, st.wire ? body : wire);
  else span(bridgeY, 0.0012, [0.0025, st.deep / 2], 3, body);
  if (st.bar) span(hiY - 0.0026, 0.0006, [0.0009, 0.0009], 2.2, body);

  const lensPosition = Float32Array.from(glass.position);
  return {
    frame: { position: Float32Array.from(m.position), normal: Float32Array.from(m.normal), color: Float32Array.from(m.color), made: Float32Array.from(m.made), index: Uint16Array.from(m.index) },
    lens: { position: lensPosition, normal: smooth(lensPosition, glass.index), place: Float32Array.from(glass.place), index: Uint16Array.from(glass.index) },
  };
}

function smooth(p: Float32Array, index: readonly number[]): Float32Array {
  const n = new Float32Array(p.length);
  const at = (i: number): V => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [at(index[t]!), at(index[t + 1]!), at(index[t + 2]!)];
    const w = cross(sub(b, a), sub(c, a));
    for (let k = 0; k < 3; k += 1) for (let j = 0; j < 3; j += 1) n[index[t + k]! * 3 + j]! += w[j]!;
  }
  for (let i = 0; i < n.length; i += 3) {
    const u = n[i]! === 0 && n[i + 1]! === 0 && n[i + 2]! === 0 ? ([0, 0, 1] as V) : unit([n[i]!, n[i + 1]!, n[i + 2]!]);
    n.set(u, i);
  }
  return n;
}
