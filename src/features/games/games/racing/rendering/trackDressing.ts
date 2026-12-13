import * as T from 'three';

import { hash01 } from '../engine/math';
import type { QualityProfile } from '../engine/quality';
import type { TrackDef } from '../engine/tracks';
import { pointAt, type Track } from '../engine/trackGeometry';
import { box, merge, type RGB } from './materials';

/**
 * Track dressing (phase 5): a grandstand with a crowd after the finish line, flags on the straights and chevron boards on the
 * outside of sharp corners. All of it stands behind the barriers (the cars never reach it) and is one vertex-coloured mesh:
 * one draw call. The amount follows the quality level (`propDensity`); the grandstand is always there.
 * Procedural like the rest of the circuit (no third-party files).
 */

export interface TrackDressing {
  group: T.Group;
  triangles: number;
  dispose(): void;
}

/** The grandstand: along the track from `from` to `to` (m after the line: every lap ends with it in view), right side, behind the barrier. */
export const STAND = { from: 12, to: 66, gap: 2, rows: 6, rowDepth: 1.1, rowRise: 0.45 } as const;
const STAND_DEPTH = STAND.gap + STAND.rows * STAND.rowDepth + 1;

/** Whether a prop at track sample `i`, `d` metres from the centre line, would stand inside the grandstand (environment.ts asks). */
export function inStand(track: Track, i: number, d: number, radius: number): boolean {
  const s = i * track.spacing;
  const fromLine = s > track.length / 2 ? s - track.length : s;
  if (fromLine < STAND.from - 6 || fromLine > STAND.to + 6) return false;
  return d < track.width[i]! / 2 + track.shape.shoulder + STAND_DEPTH + radius;
}

const CROWD: readonly RGB[] = [
  [0.75, 0.12, 0.1],
  [0.1, 0.3, 0.75],
  [0.9, 0.75, 0.15],
  [0.85, 0.85, 0.85],
  [0.15, 0.55, 0.25],
  [0.55, 0.2, 0.6],
  [0.95, 0.45, 0.1],
  [0.1, 0.1, 0.12],
];

export function buildTrackDressing(def: TrackDef, track: Track, quality: QualityProfile, groundAt: (x: number, z: number) => number): TrackDressing {
  const look = def.look;
  const density = quality.propDensity;
  const parts: T.BufferGeometry[] = [];
  const concrete: RGB = look.kind === 'mountain' ? [0.33, 0.31, 0.29] : [0.4, 0.4, 0.43];
  const steel: RGB = [0.22, 0.23, 0.26];
  const accent: RGB = look.kind === 'city' ? [0.55, 0.12, 0.6] : look.kind === 'coast' ? [0.05, 0.45, 0.6] : [0.7, 0.25, 0.08];
  const flagColours: readonly RGB[] = look.kind === 'city' ? [[0.9, 0.15, 0.55], [0.1, 0.7, 0.85], [0.95, 0.9, 0.95]] : [[0.85, 0.12, 0.1], [0.95, 0.95, 0.95], [0.08, 0.35, 0.8]];
  const ok = (i: number) => !track.tunnel[i] && !track.bridge[i];
  /** A point `lat` metres to the right of the centre line (negative: left) at distance `s`, and the heading there. */
  const at = (s: number, lat: number) => {
    const p = pointAt(track, s);
    return { x: p.x - p.tz * lat, y: p.y + p.bank * lat, z: p.z + p.tx * lat, tx: p.tx, tz: p.tz, yaw: Math.atan2(p.tx, p.tz), half: p.width / 2 };
  };
  const index = (s: number) => ((Math.floor(s / track.spacing) % track.n) + track.n) % track.n;
  const barrier = (half: number) => half + track.shape.shoulder;

  // ---------- Grandstand after the line, on the side where the ground is lower (not dug into a hillside) ----------
  const seg = 2;
  let rise = 0;
  for (let s = STAND.from; s < STAND.to; s += 6) {
    const b = at(s, 0);
    const out = barrier(b.half) + STAND.gap + 4;
    const r = at(s, out),
      l = at(s, -out);
    rise += groundAt(r.x, r.z) - groundAt(l.x, l.z);
  }
  const standSide = rise <= 0 ? 1 : -1;
  for (let s = STAND.from; s < STAND.to; s += seg) {
    const sc = s + seg / 2;
    const base = at(sc, 0);
    if (!ok(index(sc))) continue;
    const edge = barrier(base.half) + STAND.gap;
    for (let r = 0; r < STAND.rows; r++) {
      const lat = edge + (r + 0.5) * STAND.rowDepth;
      const p = at(sc, standSide * lat);
      const top = base.y + 0.5 + (r + 1) * STAND.rowRise;
      const ground = Math.min(groundAt(p.x, p.z), base.y) - 0.5;
      parts.push(box(STAND.rowDepth, top - ground, seg + 0.02, p.x, (top + ground) / 2, p.z, r % 2 ? concrete : [concrete[0] * 0.9, concrete[1] * 0.9, concrete[2] * 0.9], 0, base.yaw));
      // The crowd: one block per seat, some seats empty (fewer people on lower quality).
      for (let k = 0; k < 3; k++) {
        const h = hash01(s * 7.31 + r * 13.7 + k * 3.1);
        if (h > 0.35 + 0.6 * density) continue;
        const along = sc - seg / 2 + (k + 0.5) * (seg / 3);
        const q = at(along, standSide * (lat + 0.15));
        const c = CROWD[Math.floor(hash01(h * 91.7) * CROWD.length)]!;
        parts.push(box(0.4, 0.62, 0.42, q.x, top + 0.31, q.z, c, 0, base.yaw));
      }
    }
    // Back wall and a roof on posts every 8 m.
    const back = at(sc, standSide * (edge + STAND.rows * STAND.rowDepth + 0.15));
    const roofY = base.y + 0.5 + STAND.rows * STAND.rowRise + 3.2;
    const backGround = Math.min(groundAt(back.x, back.z), base.y) - 0.5;
    parts.push(box(0.3, roofY - backGround, seg + 0.02, back.x, (roofY + backGround) / 2, back.z, concrete, 0, base.yaw));
    const roof = at(sc, standSide * (edge + (STAND.rows * STAND.rowDepth) / 2));
    parts.push(box(STAND.rows * STAND.rowDepth + 1.2, 0.18, seg + 0.02, roof.x, roofY, roof.z, accent, 0, base.yaw));
    if (Math.round(s - STAND.from) % 8 === 0) {
      const post = at(sc, standSide * (edge + 0.2));
      parts.push(box(0.2, roofY - base.y, 0.2, post.x, (roofY + base.y) / 2, post.z, steel, 0, base.yaw));
    }
  }

  // ---------- Flags on the straights, chevron boards on the outside of sharp corners ----------
  const yellow: RGB = [0.95, 0.72, 0.05];
  const black: RGB = [0.02, 0.02, 0.025];
  for (let s = 0; s < track.length; s += 6) {
    const i = index(s);
    if (!ok(i)) continue;
    const fromLine = s > track.length / 2 ? s - track.length : s;
    if (fromLine > -12 && fromLine < STAND.to + 10) continue; // the finish gantry and the grandstand
    const curve = track.curve[i]!;
    const edge = barrier(track.width[i]! / 2);
    if (Math.abs(curve) > 1 / 75 && Math.round(s) % 12 === 0) {
      if (hash01(s * 1.7) > 0.4 + 0.6 * density) continue;
      // Outside of the bend (curvature > 0 bends left, so the outside is on the right); arrows point the way the road turns.
      const side = curve > 0 ? 1 : -1;
      const p = at(s, side * (edge + 0.5));
      const y = p.y + 1.6;
      parts.push(box(0.12, 1.2, 0.12, p.x, p.y + 0.6, p.z, steel, 0, p.yaw));
      parts.push(box(0.08, 1.0, 2.6, p.x, y, p.z, yellow, 0, p.yaw));
      const face = at(s, side * (edge + 0.5) - side * 0.06);
      for (const dz of [-0.55, 0.45]) {
        for (const up of [1, -1]) {
          // ">" made of two strokes that meet toward the direction of travel (+z along the track).
          const sx = face.x + face.tx * (dz - 0.18),
            sz = face.z + face.tz * (dz - 0.18);
          parts.push(box(0.03, 0.5, 0.15, sx, y + up * 0.17, sz, black, up * -0.8, p.yaw));
        }
      }
    } else if (Math.abs(curve) < 1 / 250 && Math.round(s) % 36 === 0 && hash01(s * 0.37) < density) {
      for (const side of [-1, 1]) {
        const p = at(s, side * (edge + 1.2));
        const y0 = Math.min(groundAt(p.x, p.z), p.y);
        const c = flagColours[Math.floor(hash01(s * 3.3 + side) * flagColours.length)]!;
        parts.push(box(0.12, p.y + 7 - y0, 0.12, p.x, (p.y + 7 + y0) / 2, p.z, steel, 0, p.yaw));
        // The banner hangs from the pole toward the road, facing along the track.
        const f = at(s, side * (edge + 1.2 - 0.8));
        parts.push(box(1.5, 2.6, 0.05, f.x, p.y + 5.5, f.z, c, 0, p.yaw));
      }
    }
  }

  const group = new T.Group();
  let triangles = 0;
  let geo: T.BufferGeometry | null = null;
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  if (parts.length) {
    geo = merge(parts);
    triangles = geo.getAttribute('position').count / 3;
    group.add(new T.Mesh(geo, mat));
  }
  return {
    group,
    triangles,
    dispose: () => {
      geo?.dispose();
      mat.dispose();
    },
  };
}
