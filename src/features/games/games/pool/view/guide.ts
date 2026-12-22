import { HALF_X, HALF_Z, R, type Layout } from '../engine/physics.ts';

/** What the aiming line shows: how far the cue ball rolls, what it meets there and where both go. Straight lines only, as at a real table. */
export interface Guide {
  /** Centre of the cue ball where it first meets something. */
  x: number; z: number;
  far: number;
  ball: number | null;
  /** The ways on from there: of the hit ball and of the cue ball (played without spin). */
  hit: { x: number; z: number } | null;
  cue: { x: number; z: number } | null;
  /** 1 = full, 0 = a hair's breadth. */
  full: number;
}

export function guideOf(layout: Layout, dx: number, dz: number): Guide {
  const [cx, cz] = layout[0] ?? [0, 0];
  let far = 9;
  let ball: number | null = null;
  layout.forEach((p, i) => {
    if (!p || i === 0) return;
    const [ox, oz] = [p[0] - cx, p[1] - cz];
    const along = ox * dx + oz * dz;
    const off = ox * ox + oz * oz - along * along;
    if (along <= 0 || off >= 4 * R * R) return;
    const d = along - Math.sqrt(4 * R * R - off);
    if (d < far) { far = Math.max(0, d); ball = i; }
  });
  const wx = dx > 0 ? (HALF_X - R - cx) / dx : dx < 0 ? (-HALF_X + R - cx) / dx : 9;
  const wz = dz > 0 ? (HALF_Z - R - cz) / dz : dz < 0 ? (-HALF_Z + R - cz) / dz : 9;
  const wall = Math.max(0, Math.min(wx, wz));
  if (wall < far) return { x: cx + dx * wall, z: cz + dz * wall, far: wall, ball: null, hit: null, cue: wx < wz ? { x: -dx, z: dz } : { x: dx, z: -dz }, full: 0 };
  const [x, z] = [cx + dx * far, cz + dz * far];
  if (ball === null) return { x, z, far, ball, hit: null, cue: null, full: 0 };
  const p = layout[ball]!;
  const nx = (p[0] - x) / (2 * R);
  const nz = (p[1] - z) / (2 * R);
  const full = dx * nx + dz * nz;
  const side = Math.hypot(dx - nx * full, dz - nz * full);
  return { x, z, far, ball, hit: { x: nx, z: nz }, cue: side < 0.02 ? null : { x: (dx - nx * full) / side, z: (dz - nz * full) / side }, full };
}
