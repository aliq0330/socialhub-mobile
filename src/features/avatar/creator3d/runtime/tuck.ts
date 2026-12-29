/**
 * A loose top over loose trousers or a skirt (pure, no three.js). Every garment is fitted to the bare body, so two loose ones would run through each
 * other. When both are worn, what lies under the top is drawn in to just inside it (it widens again below the hem) and what nobody can see is left out.
 * Works on the garments as they are made (T-pose): below the armpits the top is a tube round the trunk.
 */

const AROUND = 48;
const STEP = 0.02;
/** Where a garment is a tube (body file units): a top below the arms (above them sleeves lie in the way), a trouser leg below the knee. */
export type Part = 'trunk' | 'left' | 'right';
const PARTS: Readonly<Record<Part, { below: number; side: 0 | 1 | -1 }>> = { trunk: { below: 1.3, side: 0 }, left: { below: 0.4, side: 1 }, right: { below: 0.4, side: -1 } };
/** It has to hang at least so far down there: a short top that just reaches the waistband counts, one that ends under the bust does not. */
const REACH: Readonly<Record<Part, number>> = { trunk: 0.06, left: 0.16, right: 0.16 };
/** Room between the inside of the top and what is under it; more above the hem, where nobody sees it and a stride pushes hip against cloth. */
const ROOM = 0.01;
const ROOM_ABOVE = 0.022;
/** How quickly the lower garment may widen below the hem (metres per metre). */
const FLARE = 0.8;
/** This far above the hem what lies under it is still drawn: a hem lifts a little in a stride. */
const UNDER_HEM: Readonly<Record<Part, number>> = { trunk: 0.07, left: 0.03, right: 0.03 };

/** So far below the hem it stays as narrow as under it: a hem is never one height. */
const LIFT = 0.03;

export interface Tube {
  part: Part;
  x: number;
  z: number;
  /** The hem's height all round. */
  hem: Float32Array;
  low: number;
  rows: number;
  /** The narrowest radius of the top, by height (rows) and direction. */
  radius: Float32Array;
  /** The corner of the top that is there (-1: none). */
  corner: Int32Array;
}

/** Which joints carry the corners of a mesh, four each, as the file has them (bytes, shorts or floats). */
export interface Skin {
  joints: Uint8Array | Uint16Array;
  weights: Uint8Array | Uint16Array | Float32Array;
}
/** A garment worn under a top moves with it down to the hem and, this far below, by itself again: apart, a stride would push a hip through a jacket. */
const TOGETHER = 0.1;
/** Only under tops that end at the hips: a leg under a long coat goes its own way. */
const HIPS: readonly [number, number] = [0.88, 0.95];

const turn = (x: number, z: number) => ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * AROUND;

/** The inside of a garment as a tube round the trunk or a leg; null when nothing of it hangs there. `index`: its triangles, whose sides are followed too (corners alone can lie far apart). */
export function tubeOf(positions: ArrayLike<number>, part: Part = 'trunk', index: ArrayLike<number> | null = null): Tube | null {
  const { below, side } = PARTS[part];
  const lies = (i: number) => positions[i + 1]! < below && positions[i]! * side >= 0;
  let low = Infinity;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    if (!lies(i)) continue;
    low = Math.min(low, positions[i + 1]!);
    x0 = Math.min(x0, positions[i]!);
    x1 = Math.max(x1, positions[i]!);
    z0 = Math.min(z0, positions[i + 2]!);
    z1 = Math.max(z1, positions[i + 2]!);
  }
  if (!(low < below - REACH[part])) return null;
  const x = side ? (x0 + x1) / 2 : 0;
  const z = (z0 + z1) / 2;
  const rows = Math.ceil((below - low) / STEP);
  const radius = new Float32Array(rows * AROUND).fill(Infinity);
  const hem = new Float32Array(AROUND).fill(Infinity);
  const corner = new Int32Array(rows * AROUND).fill(-1);
  const meet = (px: number, y: number, pz: number, near: number) => {
    const dx = px - x;
    const dz = pz - z;
    const a = Math.floor(turn(dx, dz)) % AROUND;
    const at = Math.min(rows - 1, Math.max(0, Math.floor((y - low) / STEP))) * AROUND + a;
    const r = Math.hypot(dx, dz);
    if (r < radius[at]!) {
      radius[at] = r;
      corner[at] = near;
    }
    hem[a] = Math.min(hem[a]!, y);
  };
  for (let i = 0; i < positions.length; i += 3) if (lies(i)) meet(positions[i]!, positions[i + 1]!, positions[i + 2]!, i / 3);
  for (let t = 0; index && t < index.length; t += 1) {
    const v = index[t]!;
    const w = index[t % 3 === 2 ? t - 2 : t + 1]!;
    if (!lies(v * 3) || !lies(w * 3)) continue;
    const [ax, ay, az] = [positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!];
    const [bx, by, bz] = [positions[w * 3]! - ax, positions[w * 3 + 1]! - ay, positions[w * 3 + 2]! - az];
    const parts = Math.min(12, Math.ceil(Math.hypot(bx, by, bz) / (STEP / 2)));
    for (let k = 1; k < parts; k += 1) meet(ax + (bx * k) / parts, ay + (by * k) / parts, az + (bz * k) / parts, k * 2 < parts ? v : w);
  }
  // directions and rows no corner of the mesh fell into: what is round them
  for (let round = 0; round < AROUND; round += 1) {
    let open = false;
    const hemWas = hem.slice();
    const was = radius.slice();
    for (let a = 0; a < AROUND; a += 1) {
      const l = (a + AROUND - 1) % AROUND;
      const r = (a + 1) % AROUND;
      if (hem[a] === Infinity) hem[a] = Math.min(hemWas[l]!, hemWas[r]!);
      for (let y = 0; y < rows; y += 1) {
        const at = y * AROUND + a;
        if (radius[at] !== Infinity) continue;
        const near = [was[y * AROUND + l]!, was[y * AROUND + r]!, y ? was[at - AROUND]! : Infinity, y < rows - 1 ? was[at + AROUND]! : Infinity].filter((v) => v !== Infinity);
        if (near.length) radius[at] = near.reduce((s, v) => s + v, 0) / near.length;
        else open = true;
      }
    }
    if (!open) break;
  }
  return { part, x, z, hem, low, rows, radius, corner };
}

function limit(t: Tube, x: number, y: number, dz: number): { room: number; hem: number } {
  const a = turn(x, dz) - 0.5;
  const i = (Math.floor(a) + AROUND) % AROUND;
  const j = (i + 1) % AROUND;
  const k = a - Math.floor(a);
  const hem = t.hem[i]! * (1 - k) + t.hem[j]! * k;
  const h = Math.min(t.rows - 1.001, Math.max(0, (Math.max(y, hem) - t.low) / STEP - 0.5));
  const r = Math.floor(h);
  const f = h - r;
  const at = (row: number) => t.radius[row * AROUND + i]! * (1 - k) + t.radius[row * AROUND + j]! * k;
  return { room: at(r) * (1 - f) + at(Math.min(t.rows - 1, r + 1)) * f - (ROOM + (ROOM_ABOVE - ROOM) * Math.min(1, Math.max(0, y - hem) / 0.05)) + Math.max(0, hem - LIFT - y) * FLARE, hem };
}

const full = (a: ArrayLike<number>) => (a instanceof Float32Array ? 1 : a instanceof Uint16Array ? 65535 : 255);

/** What lies under the top takes on its joints, all of them above the hem and less and less below (`skin` is changed). */
export function moveWith(positions: ArrayLike<number>, skin: Skin, over: Tube, its: Skin): void {
  if (over.part !== 'trunk') return;
  const [mine, theirs] = [full(skin.weights), full(its.weights)];
  for (let v = 0; v < positions.length / 3; v += 1) {
    const y = positions[v * 3 + 1]!;
    const a = Math.floor(turn(positions[v * 3]! - over.x, positions[v * 3 + 2]! - over.z)) % AROUND;
    const hem = over.hem[a]!;
    const near = Math.min(1, Math.max(0, (hem - HIPS[0]) / (HIPS[1] - HIPS[0])));
    const k = Math.min(1, Math.max(0, (y - hem) / TOGETHER + 1));
    const share = k * k * (3 - 2 * k) * near;
    if (share <= 0) continue;
    const row = Math.min(over.rows - 1, Math.max(0, Math.floor((Math.max(y, hem) - over.low) / STEP)));
    let from = -1;
    for (let up = 0; from < 0 && up < 4; up += 1) {
      for (const side of [0, 1, -1, 2, -2]) {
        const at = (row + up) * AROUND + ((a + side + AROUND) % AROUND);
        if (from < 0 && row + up < over.rows) from = over.corner[at]!;
      }
    }
    if (from < 0) continue;
    const sum = new Map<number, number>();
    for (let i = 0; i < 4; i += 1) {
      const [j, w] = [skin.joints[v * 4 + i]!, (skin.weights[v * 4 + i]! / mine) * (1 - share)];
      const [j2, w2] = [its.joints[from * 4 + i]!, (its.weights[from * 4 + i]! / theirs) * share];
      sum.set(j, (sum.get(j) ?? 0) + w);
      sum.set(j2, (sum.get(j2) ?? 0) + w2);
    }
    const best = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const all = best.reduce((s, [, w]) => s + w, 0) || 1;
    let left = mine;
    for (let i = 3; i >= 0; i -= 1) {
      const [j, w] = best[i] ?? [0, 0];
      const part = i === 0 ? left : mine === 1 ? w / all : Math.round((w / all) * mine);
      left -= part;
      skin.joints[v * 4 + i] = j;
      skin.weights[v * 4 + i] = part;
    }
  }
}

/** Draws what is worn under it in under the hem (its positions are changed); the triangles that still have to be drawn, or null for all of them. */
export function tuckUnder<T extends Uint16Array | Uint32Array>(positions: Float32Array, index: T, over: Tube): T | null {
  const { side } = PARTS[over.part];
  const hidden = new Uint8Array(positions.length / 3);
  for (let v = 0; v < hidden.length; v += 1) {
    const x = positions[v * 3]!;
    if (x * side < 0) continue;
    const y = positions[v * 3 + 1]!;
    const dx = x - over.x;
    const dz = positions[v * 3 + 2]! - over.z;
    const r = Math.hypot(dx, dz);
    const { room, hem } = limit(over, dx, y, dz);
    if (y > hem + UNDER_HEM[over.part]) hidden[v] = 1;
    // a shoe is no cloth: only what lies under the hem gives way
    if (r > room && r > 1e-4 && (!side || y > hem)) {
      const k = Math.max(0.02, room) / r;
      positions[v * 3] = over.x + dx * k;
      positions[v * 3 + 2] = over.z + dz * k;
    }
  }
  const kept: number[] = [];
  for (let i = 0; i + 2 < index.length; i += 3) if (!(hidden[index[i]!] && hidden[index[i + 1]!] && hidden[index[i + 2]!])) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  return kept.length === index.length ? null : new (index.constructor as { new (values: number[]): T })(kept);
}

/** How high a garment worn under a top reaches, all round the trunk. */
export function rimOf(positions: ArrayLike<number>, over: Tube): Float32Array {
  const rim = new Float32Array(AROUND).fill(-Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    const a = Math.floor(turn(positions[i]! - over.x, positions[i + 2]! - over.z)) % AROUND;
    rim[a] = Math.max(rim[a]!, positions[i + 1]!);
  }
  return rim;
}

/** The skin at a tight top's hem would lie outside the waistband that was drawn in under it: where both cover it, it is not drawn. The triangles left, or null for all. */
export function skinAtHem<T extends Uint16Array | Uint32Array>(positions: ArrayLike<number>, index: T, over: Tube, rim: Float32Array): T | null {
  const covered = (v: number) => {
    const y = positions[v * 3 + 1]!;
    if (y > PARTS[over.part].below) return false;
    const a = Math.floor(turn(positions[v * 3]! - over.x, positions[v * 3 + 2]! - over.z)) % AROUND;
    const hem = over.hem[a]!;
    return rim[a]! > hem + 0.02 && y > hem - 2 * LIFT && y < Math.max(hem, rim[a]! - 0.01);
  };
  const kept: number[] = [];
  for (let i = 0; i + 2 < index.length; i += 3) if (!(covered(index[i]!) && covered(index[i + 1]!) && covered(index[i + 2]!))) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  return kept.length === index.length ? null : new (index.constructor as { new (values: number[]): T })(kept);
}
