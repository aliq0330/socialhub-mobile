import { onSegment } from '../engine/geom.ts';
import { openingOf } from '../engine/openings.ts';
import { joinWalls, type Plan, type Side } from '../engine/plan.ts';
import type { Finish, HomeDoc, Opening, Wall } from '../engine/types.ts';
import { bar, MeshBuilder, type MaterialRows, type Tag, type V3 } from './mesh.ts';
import type { Steps } from './steps.ts';

/** Patches of a wall are at most this long: the light is worked out at their corners. */
const STEP = 0.45;
export const TRIM: Finish = { s: 'paint', c: '#f6f4ef' };
const SKIRT = 0.085;

interface Hole {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
}

/** Everything the walls of a level need while they are built. */
export interface WallJob {
  solid: MeshBuilder;
  glass: MeshBuilder;
  rows: MaterialRows;
  elev: number;
  height: number;
  /** Number of a wall in the cutaway table. */
  cutOf: (w: Wall) => number;
  /** Number of a room (0 = outside). */
  roomNo: (room: number) => number;
}

const cutsOf = (lo: number, hi: number, step: number, extra: readonly number[]): number[] => {
  const base = [lo, ...extra.filter((e) => e > lo + 1e-4 && e < hi - 1e-4).sort((a, b) => a - b), hi];
  const out: number[] = [lo];
  for (let i = 0; i + 1 < base.length; i++) {
    const n = Math.max(1, Math.ceil((base[i + 1]! - base[i]!) / step - 1e-6));
    for (let k = 1; k <= n; k++) out.push(base[i]! + ((base[i + 1]! - base[i]!) * k) / n);
  }
  return out.filter((v, i) => i === 0 || v - out[i - 1]! > 1e-4);
};

/** The visible surface of one side, with its doors and windows left open. */
function surface(b: MeshBuilder, s: Side, holes: readonly Hole[], y0: number, h: number, tag: Tag): void {
  const w = s.wall;
  const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
  const dx = s.p1[0] - s.p0[0];
  const dz = s.p1[1] - s.p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) return;
  const n: V3 = [-dz / len, 0, dx / len];
  const dir = s.s1 > s.s0 ? 1 : -1;
  const lo = Math.min(s.s0, s.s1);
  const hi = Math.max(s.s0, s.s1);
  const mine = holes.filter((o) => o.s1 > lo && o.s0 < hi);
  const us = cutsOf(lo, hi, STEP, mine.flatMap((o) => [o.s0, o.s1]));
  const vs = cutsOf(0, h, 0.7, mine.flatMap((o) => [o.y0, o.y1]));
  const origin = [s.p0[0] - (dx / len) * dir * s.s0, s.p0[1] - (dz / len) * dir * s.s0] as const;
  const ids = us.map((u) => vs.map((v) => b.vertex([origin[0] + (dx / len) * dir * u, y0 + v, origin[1] + (dz / len) * dir * u], n, dir > 0 ? u : L - u, v, tag)));
  for (let i = 0; i + 1 < us.length; i++) {
    for (let j = 0; j + 1 < vs.length; j++) {
      const u = (us[i]! + us[i + 1]!) / 2;
      const v = (vs[j]! + vs[j + 1]!) / 2;
      if (mine.some((o) => u > o.s0 && u < o.s1 && v > o.y0 && v < o.y1)) continue;
      b.face([ids[i]![j]!, ids[i + 1]![j]!, ids[i + 1]![j + 1]!, ids[i]![j + 1]!], n);
    }
  }
}

export function* buildWalls(plan: Plan, job: WallJob): Steps<void> {
  const { solid, glass, rows, elev } = job;
  const trim = rows.row(TRIM);
  for (const [i, s] of plan.sides.entries()) {
    if (i % 4 === 3) yield;
    const w = s.wall;
    const h = w.h || job.height;
    const room = job.roomNo(s.room);
    const cut = job.cutOf(w);
    const twin = plan.sides[s.twin]!;
    const holes = (plan.openings.get(w.id) ?? []).map((o): Hole => ({ s0: o.at - o.sw / 2, s1: o.at + o.sw / 2, y0: o.y, y1: o.y + o.sh }));
    const f = s.a ? w.fa : w.fb;
    const glassy = w.k === 'glass';
    const b = glassy ? glass : solid;
    if (!glassy || i < s.twin) surface(b, s, holes, elev, h, { mat: rows.row(glassy ? f : f), room, cut });
    const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const ux = (w.bx - w.ax) / L;
    const uz = (w.bz - w.az) / L;
    if (glassy && i < s.twin) {
      const post = rows.row({ s: 'blackmetal', c: '#222426' });
      const tag = { mat: post, room, cut };
      const lo = Math.min(s.s0, s.s1);
      const hi = Math.max(s.s0, s.s1);
      const at = (u: number) => [w.ax + ux * u, w.az + uz * u] as const;
      bar(solid, ...at(lo), ...at(hi), 0.05, elev, elev + 0.05, tag);
      bar(solid, ...at(lo), ...at(hi), 0.05, elev + h - 0.05, elev + h, tag);
      const n = Math.max(1, Math.round((hi - lo) / 1.2));
      for (let k = 0; k <= n; k++) {
        const u = lo + ((hi - lo) * k) / n;
        bar(solid, ...at(Math.max(lo, u - 0.02)), ...at(Math.min(hi, u + 0.02)), 0.05, elev + 0.05, elev + h - 0.05, tag);
      }
      continue;
    }
    if (glassy) continue;
    // the top, half the wall each; seen when the wall is cut down or lower than the room
    const mid = (p: readonly [number, number]) => {
      const q = onSegment(w.ax, w.az, w.bx, w.bz, p[0], p[1]);
      const along = (p[0] - w.ax) * ux + (p[1] - w.az) * uz;
      return [w.ax + ux * along, q ? w.az + uz * along : 0] as const;
    };
    const m0 = mid(s.p0);
    const m1 = mid(s.p1);
    const top = elev + h;
    const cap = { mat: rows.row({ s: 'paint', c: '#e9e6df' }), room, cut };
    solid.quad([s.p0[0], top, s.p0[1]], [s.p1[0], top, s.p1[1]], [m1[0], top, m1[1]], [m0[0], top, m0[1]], [0, 1, 0], cap);
    // the underside: one looks down on it where the wall is cut
    const foot = elev - 0.012;
    solid.quad([s.p0[0], foot, s.p0[1]], [s.p1[0], foot, s.p1[1]], [m1[0], foot, m1[1]], [m0[0], foot, m0[1]], [0, -1, 0], cap);
    // free ends
    if (s.end) {
      const e = twin.p0;
      solid.quad([s.p1[0], elev, s.p1[1]], [e[0], elev, e[1]], [e[0], top, e[1]], [s.p1[0], top, s.p1[1]], [(s.p1[0] - s.p0[0]) / (Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]) || 1), 0, (s.p1[1] - s.p0[1]) / (Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]) || 1)], { mat: rows.row(f), room, cut });
    }
    // reveals: the thickness of the wall seen in an opening, painted like the frame's trim
    if (i < s.twin) {
      const lo = Math.min(s.s0, s.s1, twin.s0, twin.s1);
      const hi = Math.max(s.s0, s.s1, twin.s0, twin.s1);
      const t = w.t / 2;
      for (const o of holes) {
        const c = (o.s0 + o.s1) / 2;
        if (c < lo || c > hi) continue;
        const at = (u: number, side: number, y: number): V3 => [w.ax + ux * u - uz * t * side, elev + y, w.az + uz * u + ux * t * side];
        for (const [half, no] of [[1, job.roomNo(s.a ? s.room : twin.room)], [-1, job.roomNo(s.a ? twin.room : s.room)]] as const) {
          const tag = { mat: trim, room: no, cut };
          const q = (u0: number, y0: number, u1: number, y1: number, n: V3) => solid.quad(at(u0, 0, y0), at(u1, 0, y1), at(u1, half, y1), at(u0, half, y0), n, tag, 0, 0, STEP);
          q(o.s0, o.y0, o.s0, o.y1, [ux, 0, uz]);
          q(o.s1, o.y0, o.s1, o.y1, [-ux, 0, -uz]);
          q(o.s0, o.y1, o.s1, o.y1, [0, -1, 0]);
          if (o.y0 > 0.01) q(o.s0, o.y0, o.s1, o.y0, [0, 1, 0]);
        }
      }
    }
    // skirting board inside
    if (s.room >= 0 && h > 1.8) {
      const lo = Math.min(s.s0, s.s1);
      const hi = Math.max(s.s0, s.s1);
      let runs: [number, number][] = [[lo, hi]];
      for (const o of holes) if (o.y0 < SKIRT) runs = runs.flatMap(([p, q]): [number, number][] => (o.s1 <= p || o.s0 >= q ? [[p, q]] : [[p, o.s0 - 0.06], [o.s1 + 0.06, q]]));
      const side = s.a ? 1 : -1;
      const off = (w.t / 2 + 0.006) * side;
      for (const [p, q] of runs) if (q - p > 0.05) bar(solid, w.ax + ux * p - uz * off, w.az + uz * p + ux * off, w.ax + ux * q - uz * off, w.az + uz * q + ux * off, 0.012, elev, elev + SKIRT, { mat: trim, room, cut }, 'b');
    }
  }
}

// ---- doors and windows ---------------------------------------------------------------------------------------------------

/** A door or window that moves: which leaf turns or slides where (rendering reads it as a table). */
export interface Leaf {
  opening: string;
  /** Hinge on plan. */
  x: number;
  z: number;
  /** Angle when open (radians), or 0. */
  turn: number;
  /** Way when open (metres on plan and up). */
  dx: number;
  dy: number;
  dz: number;
}

export function* buildOpenings(doc: HomeDoc, plan: Plan, job: WallJob, leaves: Leaf[]): Steps<void> {
  const sideOf = (w: Wall, o: Opening, a: boolean) => plan.sides.find((s) => s.wall === w && s.a === a && o.at > Math.min(s.s0, s.s1) - 0.05 && o.at < Math.max(s.s0, s.s1) + 0.05);
  for (const w of doc.walls) {
    if (w.l !== plan.level) continue;
    for (const o of plan.openings.get(w.id) ?? []) {
      const roomA = job.roomNo(sideOf(w, o, true)?.room ?? -1);
      const roomB = job.roomNo(sideOf(w, o, false)?.room ?? -1);
      frame(w, o, job, leaves, roomA, roomB);
      yield;
    }
  }
}

function frame(w: Wall, o: Opening, job: WallJob, leaves: Leaf[], roomA: number, roomB: number): void {
  const d = openingOf(o);
  if (d.fill === 'none' && d.frame === 0) return;
  const { solid, glass, rows, elev } = job;
  const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
  const ux = (w.bx - w.ax) / L;
  const uz = (w.bz - w.az) / L;
  const cut = job.cutOf(w);
  const room = roomA || roomB;
  const fin = rows.row(o.f);
  const y0 = elev + o.y;
  const y1 = y0 + o.sh;
  const s0 = o.at - o.sw / 2;
  const s1 = o.at + o.sw / 2;
  const pt = (u: number, off = 0) => [w.ax + ux * u - uz * off, w.az + uz * u + ux * off] as const;
  const piece = (b: MeshBuilder, u0: number, u1: number, a: number, c: number, thick: number, off: number, tag: Tag) => bar(b, ...pt(u0, off), ...pt(u1, off), thick, a, c, tag);
  const f = d.frame;
  const depth = Math.min(w.t + 0.024, 0.14);
  const fixed: Tag = { mat: fin, room, cut };
  // casing: door frames cover the edge of the wall on both sides, window frames sit in the middle of it
  if (d.group === 'door') {
    for (const [side, no] of [[1, roomA], [-1, roomB]] as const) {
      const off = side * (w.t / 2 + 0.008);
      const tag = { mat: fin, room: no, cut };
      piece(solid, s0 - 0.055, s0 + 0.012, y0, y1 + 0.055, 0.016, off, tag);
      piece(solid, s1 - 0.012, s1 + 0.055, y0, y1 + 0.055, 0.016, off, tag);
      piece(solid, s0 + 0.012, s1 - 0.012, y1 - 0.012, y1 + 0.055, 0.016, off, tag);
    }
  }
  const j = d.group === 'door' ? 0.022 : f;
  piece(solid, s0, s0 + j, y0, y1, depth, 0, fixed);
  piece(solid, s1 - j, s1, y0, y1, depth, 0, fixed);
  piece(solid, s0 + j, s1 - j, y1 - j, y1, depth, 0, fixed);
  if (d.group === 'window') {
    piece(solid, s0 + j, s1 - j, y0, y0 + j, depth, 0, fixed);
    // sill
    for (const [side, no] of [[1, roomA], [-1, roomB]] as const) {
      const wide = no ? 0.16 : 0.06;
      piece(solid, s0 - 0.03, s1 + 0.03, y0 - 0.03, y0, w.t / 2 + wide, side * (w.t / 4 + wide / 2), { mat: rows.row(TRIM), room: no, cut });
    }
  } else if (d.group === 'slide') piece(solid, s0 + j, s1 - j, y0, y0 + 0.02, depth, 0, fixed);

  const inner = s1 - s0 - 2 * j;
  const low = d.group === 'window' ? y0 + j : y0 + (d.group === 'door' ? 0.006 : 0.02);
  const high = y1 - j;
  const n = Math.max(1, d.leaves);
  const lw = inner / n;
  const swapHinge = ((o.flip ?? 0) & 1) === 1;
  const swapSide = ((o.flip ?? 0) & 2) === 2;
  const face = swapSide ? -1 : 1;
  const metal = rows.row({ s: 'blackmetal', c: '#1c1d1f' });
  for (let i = 0; i < n; i++) {
    const a = s0 + j + lw * i;
    const b = a + lw;
    const mirrored = n === 1 ? swapHinge : i >= n / 2;
    const hinge = mirrored ? b : a;
    const moves = d.motion !== 'none' && !(d.motion === 'slide' && n === 4 && (i === 0 || i === 3)) && !(d.motion === 'slide' && n === 2 && i === 0);
    // sliding leaves run side by side in two tracks
    const track = d.motion === 'slide' && n > 1 ? (moves ? 0.026 : -0.026) : d.motion === 'slide' ? face * (w.t / 2 + 0.035) : d.motion === 'lift' ? 0 : 0;
    let leaf = 0;
    if (moves) {
      const [hx, hz] = pt(hinge, 0);
      const go = d.motion === 'slide' ? (n === 1 ? (swapHinge ? 1 : -1) * (lw - 0.02) : (i < n / 2 ? -1 : n === 2 ? -1 : 1) * (lw - 0.04)) : 0;
      leaves.push({ opening: o.id, x: hx, z: hz, turn: d.motion === 'swing' ? (mirrored ? 1 : -1) * face * (d.group === 'window' ? 1.25 : 1.5) : 0, dx: ux * go, dy: d.motion === 'lift' ? o.sh - 0.12 : 0, dz: uz * go });
      leaf = leaves.length;
    }
    const tag: Tag = { mat: fin, room, cut, leaf };
    const thick = d.group === 'door' ? 0.042 : d.group === 'gate' ? 0.05 : 0.045;
    const put = (u0: number, u1: number, p: number, q: number, t = thick, mat = fin, off = 0, b2 = solid) => piece(b2, u0, u1, p, q, t, track + off, { ...tag, mat });
    const g = 0.003;
    if (d.fill === 'flush') {
      put(a + g, b - g, low, high);
    } else if (d.fill === 'panel' && d.group === 'gate') {
      const m = Math.max(3, Math.round((high - low) / 0.55));
      for (let k = 0; k < m; k++) put(a, b, low + ((high - low) * k) / m + 0.004, low + ((high - low) * (k + 1)) / m - 0.004, thick);
      put(a, b, low, high, thick * 0.6);
    } else if (d.fill === 'panel' || d.fill === 'half') {
      const rail = 0.11;
      put(a + g, a + rail, low, high);
      put(b - rail, b - g, low, high);
      const h = high - low;
      const bands = d.fill === 'panel' ? [0, 0.42, 1] : [0, 1];
      for (const t of bands) {
        const y = low + (h - rail) * t;
        put(a + rail, b - rail, y, y + rail);
      }
      if (d.fill === 'panel') put(a + rail, b - rail, low + 0.05, high - 0.05, 0.018);
      else {
        // an entrance: boards and a tall slot of glass
        const split = mirrored ? a + rail + 0.16 : b - rail - 0.16;
        put(mirrored ? split : a + rail, mirrored ? b - rail : split, low + 0.05, high - 0.05, 0.026);
        put(split - 0.012, split + 0.012, low + rail, high - rail, 0.034);
        put(mirrored ? a + rail : split, mirrored ? split : b - rail, low + rail, high - rail, 0.012, rows.row({ s: 'glass', c: '#dfe8ea' }), 0, glass);
      }
    } else {
      const r = d.group === 'window' ? Math.max(0.035, f * 0.75) : f;
      if (moves || n > 1 || d.group === 'door') {
        put(a + g, a + r, low, high);
        put(b - r, b - g, low, high);
        put(a + r, b - r, low, low + r * (d.group === 'door' ? 2.4 : 1));
        put(a + r, b - r, high - r, high);
      }
      const [cols, lines] = d.bars ?? [1, 1];
      for (let c = 1; c < cols; c++) put(a + (lw * c) / cols - 0.009, a + (lw * c) / cols + 0.009, low + r, high - r, 0.03);
      for (let c = 1; c < lines; c++) put(a + r, b - r, low + ((high - low) * c) / lines - 0.009, low + ((high - low) * c) / lines + 0.009, 0.03);
      put(a + r * 0.6, b - r * 0.6, low + r * 0.6, high - r * 0.6, 0.01, rows.row({ s: 'glass', c: '#dfe8ea' }), 0, glass);
    }
    // handles on both faces
    if (d.group === 'door' && d.motion === 'swing') {
      const u = mirrored ? a + 0.06 : b - 0.06;
      const y = elev + 1.02;
      const tall = d.fill === 'half' ? 0.7 : 0;
      for (const s of [1, -1]) {
        put(u - 0.011, u + 0.011, y - 0.05 - tall / 2, y + 0.05 + tall / 2, 0.01, metal, s * (thick / 2 + (tall ? 0.045 : 0.005)));
        if (!tall) {
          put(u - 0.008, u + 0.008, y - 0.008, y + 0.008, 0.045, metal, s * (thick / 2 + 0.027));
          put(mirrored ? u - 0.008 : u - 0.12, mirrored ? u + 0.12 : u + 0.008, y - 0.008, y + 0.008, 0.012, metal, s * (thick / 2 + 0.05));
        }
      }
    } else if (d.motion === 'slide' && moves) {
      const u = i < n / 2 ? b - 0.03 : a + 0.03;
      for (const s of [1, -1]) put(u - 0.01, u + 0.01, elev + 0.85, elev + 1.25, 0.018, metal, s * (thick / 2 + 0.012));
    }
  }
}

// ---- garden walls, fences, railings, hedges --------------------------------------------------------------------------------

export function buildOutdoorWalls(doc: HomeDoc, level: number, job: WallJob): void {
  const list = doc.walls.filter((w) => w.l === level && w.k !== 'wall' && w.k !== 'glass');
  const low = list.filter((w) => w.k === 'low' || w.k === 'hedge');
  const { sides } = joinWalls(low);
  for (const s of sides) {
    const w = s.wall;
    const h = w.h || (w.k === 'hedge' ? 1.4 : 1);
    const f = s.a ? w.fa : w.fb;
    const tag = { mat: job.rows.row(f), room: 0 };
    surface(job.solid, s, [], job.elev, h, tag);
    const t = sides[s.twin]!;
    const top = job.elev + h;
    if (s.a) job.solid.quad([s.p0[0], top, s.p0[1]], [s.p1[0], top, s.p1[1]], [t.p0[0], top, t.p0[1]], [t.p1[0], top, t.p1[1]], [0, 1, 0], tag, 0, 0, 0.6);
    if (s.end) {
      const L = Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]) || 1;
      job.solid.quad([s.p1[0], job.elev, s.p1[1]], [t.p0[0], job.elev, t.p0[1]], [t.p0[0], top, t.p0[1]], [s.p1[0], top, s.p1[1]], [(s.p1[0] - s.p0[0]) / L, 0, (s.p1[1] - s.p0[1]) / L], tag);
    }
  }
  for (const w of list) {
    if (w.k === 'fence') fence(w, job);
    else if (w.k === 'rail') railing(job, [w.ax, w.az], [w.bx, w.bz], job.elev, job.elev, w.h || 1, w.fa.s === 'glass' ? 'glass' : 'bars', 0);
  }
}

function fence(w: Wall, job: WallJob): void {
  const h = w.h || 1.6;
  const L = Math.hypot(w.bx - w.ax, w.bz - w.az);
  const ux = (w.bx - w.ax) / L;
  const uz = (w.bz - w.az) / L;
  const at = (u: number) => [w.ax + ux * u, w.az + uz * u] as const;
  const tag = { mat: job.rows.row(w.fa), room: 0 };
  const posts = Math.max(1, Math.round(L / 1.9));
  for (let i = 0; i <= posts; i++) bar(job.solid, ...at(Math.max(0, (L * i) / posts - 0.045)), ...at(Math.min(L, (L * i) / posts + 0.045)), 0.09, job.elev, job.elev + h + 0.04, tag);
  const boards = Math.max(3, Math.round(h / 0.13));
  for (let i = 0; i < boards; i++) {
    const y = job.elev + 0.06 + ((h - 0.06) * i) / boards;
    bar(job.solid, ...at(0), ...at(L), 0.022, y, y + ((h - 0.06) / boards) * 0.86, tag);
  }
}

/** A railing between two points whose floor may rise (stairs). */
export function railing(job: Pick<WallJob, 'solid' | 'glass' | 'rows'>, a: readonly [number, number], b: readonly [number, number], ya: number, yb: number, h: number, kind: 'glass' | 'bars', room: number): void {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.05) return;
  const metal = job.rows.row({ s: 'blackmetal', c: '#222426' });
  const tag = { mat: metal, room };
  const dir: V3 = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L];
  const n: V3 = [-dir[2], 0, dir[0]];
  const at = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + y, a[1] + (b[1] - a[1]) * t];
  const slope = Math.hypot(L, yb - ya);
  const along: V3 = [(b[0] - a[0]) / slope, (yb - ya) / slope, (b[1] - a[1]) / slope];
  const up: V3 = [n[1] * along[2] - n[2] * along[1], n[2] * along[0] - n[0] * along[2], n[0] * along[1] - n[1] * along[0]];
  const rise: V3 = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up;
  job.solid.box(at(0.5, h), along, rise, n, [slope / 2, 0.014, 0.022], tag);
  if (kind === 'glass') {
    const g = { mat: job.rows.row({ s: 'glass', c: '#dcebec' }), room };
    job.glass.quad(at(0, 0.04), at(1, 0.04), at(1, h - 0.02), at(0, h - 0.02), n, g, 0, 0, 0.6);
    const posts = Math.max(1, Math.round(L / 1.3));
    for (let i = 0; i <= posts; i++) job.solid.box(at(i / posts, h / 2), dir, [0, 1, 0], n, [0.012, h / 2, 0.012], tag);
  } else {
    const m = Math.max(2, Math.round(L / 0.12));
    for (let i = 0; i <= m; i++) job.solid.box(at(i / m, h / 2), dir, [0, 1, 0], n, i % 10 === 0 || i === m ? [0.014, h / 2, 0.014] : [0.006, h / 2, 0.006], tag, 'tb');
    job.solid.box(at(0.5, 0.08), along, rise, n, [slope / 2, 0.01, 0.01], tag);
  }
}
