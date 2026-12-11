import type { DecorPart, VenueDecor } from '../decor/index.ts';

/** Axis-aligned solid of a part, or null when it is tilted, rotated off the grid, or not a box/cylinder. */
interface Solid {
  index: number;
  min: [number, number, number];
  max: [number, number, number];
  /** Cylinders only have flat tops and bottoms: their sides are not faces to compare. */
  round: boolean;
}

const QUARTER = Math.PI / 2;
/** Solids that top out below this are part of the floor (planks, tiles, rugs, mats). */
const FLOOR_LAYERS = 0.06;

function solidOf(p: DecorPart, index: number): Solid | null {
  if (p.shape !== 'box' && p.shape !== 'cyl') return null;
  if ((p.rx ?? 0) !== 0 || (p.rz ?? 0) !== 0) return null;
  const ry = p.ry ?? 0;
  const turns = ry / QUARTER;
  const aligned = Math.abs(turns - Math.round(turns)) < 1e-6;
  const swap = aligned && Math.abs(Math.round(turns)) % 2 === 1;
  if (p.shape === 'box') {
    const [w = 0, h = 0, d = 0] = p.size;
    if (!aligned) {
      // off the grid: only its top and bottom can be compared (a conservative square around it)
      const r = Math.hypot(w, d) / 2;
      return { index, min: [p.x - r * 0.7, p.y - h / 2, p.z - r * 0.7], max: [p.x + r * 0.7, p.y + h / 2, p.z + r * 0.7], round: true };
    }
    const hx = (swap ? d : w) / 2;
    const hz = (swap ? w : d) / 2;
    return { index, min: [p.x - hx, p.y - h / 2, p.z - hz], max: [p.x + hx, p.y + h / 2, p.z + hz], round: false };
  }
  const [rt = 0, rb = 0, h = 0] = p.size;
  const r = Math.max(rt, rb) * 0.7;
  return { index, min: [p.x - r, p.y - h / 2, p.z - r], max: [p.x + r, p.y + h / 2, p.z + r], round: true };
}

export interface CoplanarPair {
  a: DecorPart;
  b: DecorPart;
  axis: 'x' | 'y' | 'z';
  at: number;
}

/**
 * Pairs of parts whose faces point the same way, lie in the same plane (within `tolerance` metres) and overlap: the renderer cannot tell which is in front,
 * so on a phone (16-bit depth, far from the camera) they flicker and tear. Faces that point opposite ways (a box standing on another) are not a problem.
 */
export function coplanarFaces(decor: VenueDecor, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, tolerance = 0.0045, minOverlap = 0.02): CoplanarPair[] {
  const solids: Solid[] = [];
  decor.parts.forEach((p, i) => {
    const s = solidOf(p, i);
    if (s) solids.push(s);
  });
  const out: CoplanarPair[] = [];
  // two long wall members meet at the corners of the room: their overlap there is a few centimetres of a seam nobody looks at
  const longWall = (s: Solid) => s.max[0]! - s.min[0]! >= 8 || s.max[2]! - s.min[2]! >= 8;
  const axes = ['x', 'y', 'z'] as const;
  for (let i = 0; i < solids.length; i += 1) {
    const a = solids[i]!;
    for (let j = i + 1; j < solids.length; j += 1) {
      const b = solids[j]!;
      if (longWall(a) && longWall(b)) continue;
      // two faces of the same colour and lighting look the same whichever wins
      const pa0 = decor.parts[a.index]!;
      const pb0 = decor.parts[b.index]!;
      if (pa0.color.toLowerCase() === pb0.color.toLowerCase() && !pa0.unlit === !pb0.unlit) continue;
      for (let ax = 0; ax < 3; ax += 1) {
        if ((a.round || b.round) && ax !== 1) continue;
        const o1 = (ax + 1) % 3;
        const o2 = (ax + 2) % 3;
        const ov1 = Math.min(a.max[o1]!, b.max[o1]!) - Math.max(a.min[o1]!, b.min[o1]!);
        const ov2 = Math.min(a.max[o2]!, b.max[o2]!) - Math.max(a.min[o2]!, b.min[o2]!);
        if (ov1 < minOverlap || ov2 < minOverlap) continue;
        // underneath, nothing is seen; and a floor layer's sides are hidden by the wall or the next layer
        for (const side of ax === 1 ? (['max'] as const) : (['min', 'max'] as const)) {
          if (ax !== 1 && (a.max[1]! < FLOOR_LAYERS || b.max[1]! < FLOOR_LAYERS)) continue;
          const pa = a[side][ax]!;
          // the outer face of a wall is behind it
          if (ax === 0 && (Math.abs(pa - bounds.minX) < 0.011 || Math.abs(pa - bounds.maxX) < 0.011)) continue;
          if (ax === 2 && (Math.abs(pa - bounds.minZ) < 0.011 || Math.abs(pa - bounds.maxZ) < 0.011)) continue;
          const pb = b[side][ax]!;
          if (Math.abs(pa - pb) > tolerance) continue;
          // a face buried inside a third solid (a window pane inside its frame) is never seen
          const point: [number, number, number] = [0, 0, 0];
          point[ax] = pa + (side === 'max' ? 0.002 : -0.002);
          point[o1] = (Math.max(a.min[o1]!, b.min[o1]!) + Math.min(a.max[o1]!, b.max[o1]!)) / 2;
          point[o2] = (Math.max(a.min[o2]!, b.min[o2]!) + Math.min(a.max[o2]!, b.max[o2]!)) / 2;
          const buried = solids.some((c) => c !== a && c !== b && [0, 1, 2].every((k) => point[k]! > c.min[k]! && point[k]! < c.max[k]!));
          if (!buried) out.push({ a: decor.parts[a.index]!, b: decor.parts[b.index]!, axis: axes[ax]!, at: pa });
        }
      }
    }
  }
  return out;
}
