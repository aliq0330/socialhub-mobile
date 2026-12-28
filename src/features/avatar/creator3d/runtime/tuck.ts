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
/** Room between the inside of the top and what is under it. */
const ROOM = 0.01;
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
}

const turn = (x: number, z: number) => ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * AROUND;

/** The inside of a garment as a tube round the trunk or a leg; null when nothing of it hangs there. */
export function tubeOf(positions: ArrayLike<number>, part: Part = 'trunk'): Tube | null {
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
  if (!(low < below - 8 * STEP)) return null;
  const x = side ? (x0 + x1) / 2 : 0;
  const z = (z0 + z1) / 2;
  const rows = Math.ceil((below - low) / STEP);
  const radius = new Float32Array(rows * AROUND).fill(Infinity);
  const hem = new Float32Array(AROUND).fill(Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    if (!lies(i)) continue;
    const y = positions[i + 1]!;
    const dx = positions[i]! - x;
    const dz = positions[i + 2]! - z;
    const a = Math.floor(turn(dx, dz)) % AROUND;
    const at = Math.min(rows - 1, Math.floor((y - low) / STEP)) * AROUND + a;
    radius[at] = Math.min(radius[at]!, Math.hypot(dx, dz));
    hem[a] = Math.min(hem[a]!, y);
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
  return { part, x, z, hem, low, rows, radius };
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
  return { room: at(r) * (1 - f) + at(Math.min(t.rows - 1, r + 1)) * f - ROOM + Math.max(0, hem - LIFT - y) * FLARE, hem };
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
