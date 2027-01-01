import { GRID_COLS, GRID_ROWS, PAIR_LANES } from './meldGrid.ts';
import type { Rect, Rel, TableLayout } from './tableLayout.ts';

/**
 * The table seen from my chair (docs/OKEY-TABLE.md, section 8). Pure numbers: where everything lies in the scene, the two places of the camera, and where a
 * place of the flat table is then seen on the screen, so that fingers, green cells, flames and flying tiles work on both tables with the same code.
 *
 * The cloth of the scene IS the flat table of my turn: one unit is the width of a cell, x = 0 the middle of the screen, z = 0 the upper edge of the field,
 * z grows towards me, y up. With the near camera the lower edge of the field stands exactly where the flat table has it.
 */
export interface Plane { /** Points a unit, across and down the flat table. */ u: number; v: number; cx: number; y0: number }
export interface Cam { /** Looking down, radians. */ pitch: number; dist: number; z: number }
export interface Spot { x: number; y: number }

/** Length and thickness of a tile that is one unit wide. */
export const TILE_L = 1.26;
export const TILE_T = 0.46;
/** Vertical field of view, degrees: a long lens, so that the far rows stay nearly as large as the near ones. */
export const FOV = 20;
const TAN = Math.tan((FOV * Math.PI) / 360);
const RAD = Math.PI / 180;

/** The flat table as a plane. Classic has no cells: a unit is then a third of a thrown tile. */
export function planeOf(flat: TableLayout): Plane {
  const g = flat.grid;
  return g ? { u: g.cellW, v: g.cellH / TILE_L, cx: flat.width / 2, y0: g.y } : { u: flat.indicator.w / 2.6, v: flat.indicator.w / 2.6 / 1.12, cx: flat.width / 2, y0: flat.menu.y };
}
export const onPlane = (p: Plane, x: number, y: number): { x: number; z: number } => ({ x: (x - p.cx) / p.u, z: (y - p.y0) / p.v });

/** A point of the scene on the screen. */
export function seenAt(cam: Cam, w: number, h: number, x: number, y: number, z: number): Spot {
  const s = Math.sin(cam.pitch);
  const c = Math.cos(cam.pitch);
  const d = z - cam.z;
  const away = cam.dist - y * s - d * c;
  const k = h / 2 / TAN / away;
  return { x: w / 2 + x * k, y: h / 2 + (d * s - y * c) * k };
}
/** The place of the cloth seen at this height of the screen. */
function depthAt(cam: Cam, h: number, y: number): number {
  const k = ((y - h / 2) / (h / 2)) * TAN;
  return cam.z + (k * cam.dist) / (Math.sin(cam.pitch) + k * Math.cos(cam.pitch));
}
/** Points a unit at a place of the cloth. */
const scaleAt = (cam: Cam, h: number, z: number): number => h / 2 / TAN / (cam.dist - (z - cam.z) * Math.cos(cam.pitch));

/** The camera at this tilt that sees the cloth from `z1` to `z2` between two lines of the screen. */
function between(pitch: number, h: number, z1: number, z2: number, y1: number, y2: number): Cam {
  const a = (y: number): number => depthAt({ pitch, dist: 1, z: 0 }, h, y);
  const dist = (z2 - z1) / (a(y2) - a(y1));
  return { pitch, dist, z: z2 - dist * a(y2) };
}
/** The tilt is chosen so that a unit is `wide` points at `z2`; where the screen is too high for that the field gets air above and below. */
function fitted(h: number, z1: number, z2: number, y1: number, y2: number, wide: number, least: number, most: number): Cam {
  let [lo, hi] = [least * RAD, most * RAD];
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (scaleAt(between(m, h, z1, z2, y1, y2), h, z2) > wide) lo = m; else hi = m; }
  const first = between(hi, h, z1, z2, y1, y2);
  if (scaleAt(first, h, z2) <= wide * 1.005) return first;
  let [none, all] = [0, (y2 - y1) * 0.45];
  for (let i = 0; i < 40; i++) { const m = (none + all) / 2; if (scaleAt(between(hi, h, z1, z2, y1 + m, y2 - m), h, z2) > wide) none = m; else all = m; }
  return between(hi, h, z1, z2, y1 + all, y2 - all);
}

/** The racks of the three others: middle, how long, and where the tiles on them look (radians about y, 0 = towards me): at their owner, so away from the table. */
export interface FarRack { x: number; z: number; long: number; yaw: number }
export interface Table3 { plane: Plane; width: number; height: number; /** Upper edge of my rack, on the screen. */ rackY: number; /** Where the camera is on my turn, and while another plays. */ near: Cam; far: Cam; racks: Record<1 | 2 | 3, FarRack> | null; /** The table: half its width, its upper and lower edge. */ edge: { x: number; z1: number; z2: number } }

const middle = (p: Plane, r: Rect): { x: number; z: number } => onPlane(p, r.x + r.w / 2, r.y + r.h / 2);

/** `flat`: the flat table on my turn; `wait`: while another plays (the same in classic). */
export function table3(flat: TableLayout, wait: TableLayout): Table3 {
  const plane = planeOf(flat);
  const { width, height } = flat;
  const base = { plane, width, height, rackY: flat.rack.y };
  if (!flat.grid || !wait.names) {
    const z2 = onPlane(plane, 0, flat.rack.y - 8).z;
    const near = fitted(height, 0, z2, flat.menu.y, flat.rack.y - 8, plane.u, 42, 60);
    return { ...base, near, far: near, racks: null, edge: { x: width / 2 / plane.u + 0.5, z1: -3.5, z2: z2 + 8 } };
  }
  const end = GRID_ROWS * TILE_L;
  const near = fitted(height, 0, end, flat.grid.y + 3, flat.grid.y + flat.grid.cellH * GRID_ROWS, plane.u, 40, 66);
  const [right, left] = [middle(plane, flat.discard[1]), middle(plane, flat.discard[2])];
  const low = depthAt(near, height, flat.discard[3].y + flat.discard[3].h) - 1.2;
  const long = low - left.z - 5.6;
  const out = Math.max(-left.x, right.x) + 1.9;
  const room = width / 2 - Math.max(wait.names[3].x + wait.names[3].w, width - wait.names[1].x) - 4;
  const far = fitted(height, -3.9, end, wait.names[2].y + wait.names[2].h + 7, wait.names[0].y - 2, room / out, 36, 62);
  // a little towards me: a rack stands up and would cover the tile behind it
  const mid = (left.z + low) / 2 + 0.7;
  const cloth = { from: onPlane(plane, flat.grid.laneX[0], 0).x, to: onPlane(plane, flat.grid.pairX[0], 0).x + PAIR_LANES * 2 };
  return {
    ...base, near, far, edge: { x: out + 1, z1: -4.6, z2: end + 9 },
    racks: { 1: { x: right.x, z: mid, long, yaw: Math.PI / 2 }, 2: { x: (cloth.from + cloth.to) / 2, z: -2.3, long: 15, yaw: Math.PI }, 3: { x: left.x, z: mid, long, yaw: -Math.PI / 2 } },
  };
}

/** Where a place of the flat table (on its cloth, or `up` units over it) is seen: the smallest upright box round it. */
export function seenRect(t: Table3, cam: Cam, r: Rect, up = TILE_T): Rect {
  const a = onPlane(t.plane, r.x, r.y);
  const b = onPlane(t.plane, r.x + r.w, r.y + r.h);
  const all = [[a.x, a.z], [b.x, a.z], [a.x, b.z], [b.x, b.z]].map(([x, z]) => seenAt(cam, t.width, t.height, x as number, up, z as number));
  const [x1, x2] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
  const [y1, y2] = [Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** A tile that lies beside the cloth has the shape of a tile, whatever box the flat table gives it. */
export function tileOn(t: Table3, r: Rect): { x: number; z: number; size: number } {
  const size = r.w / t.plane.u;
  const m = middle(t.plane, r);
  // the two lower ones stand on the line the flat table gives them: under my buttons, above my rack
  const foot = t.racks && r.y + r.h > t.height / 2 ? Math.min(depthAt(t.near, t.height, r.y + r.h), depthAt(t.far, t.height, t.rackY - 8)) : onPlane(t.plane, 0, r.y + r.h).z;
  return { x: m.x, z: (t.racks ? foot : Math.min(m.z + (size * TILE_L) / 2, foot)) - (size * TILE_L) / 2, size };
}
function seenTile(t: Table3, cam: Cam, r: Rect): Rect {
  const p = tileOn(t, r);
  const { u, v, cx, y0 } = t.plane;
  const [w, h] = [p.size * u, p.size * TILE_L * v];
  return seenRect(t, cam, { x: cx + p.x * u - w / 2, y: y0 + p.z * v - h / 2, w, h }, TILE_T * p.size * 0.8);
}

/** The layout of the flat table with everything that lies on the table moved to where the scene shows it. What hangs over the table (rack, buttons, bars, clock) stays. */
export function seenLayout(t: Table3, flat: TableLayout, now: TableLayout): TableLayout {
  const cam = now.grid && !now.turn ? t.far : t.near;
  const tile = (r: Rect): Rect => seenTile(t, cam, r);
  const on = (r: Rect): Rect => seenRect(t, cam, r, 0);
  const discard = { 0: tile(flat.discard[0]), 1: tile(flat.discard[1]), 2: tile(flat.discard[2]), 3: tile(flat.discard[3]) } satisfies Record<Rel, Rect>;
  // words lie on the table but are written upright and as large as the room between them allows
  const word = (r: Rect | null): Rect | null => { if (!r) return null; const s = on(r); return { ...r, x: s.x + s.w / 2 - r.w / 2, y: s.y + s.h / 2 - r.h / 2 }; };
  const chips = flat.chips?.map((r, _, all) => {
    const s = on(r);
    const step = all[1] ? on(all[1]).y - on(all[0] as Rect).y : s.h;
    const h = Math.min(r.h, step - 1.5);
    return { x: s.x + s.w / 2 - r.w / 2, y: s.y + s.h / 2 - h / 2, w: r.w, h };
  }) ?? null;
  const g = flat.grid;
  return {
    ...now, discard, chips, indicator: tile(flat.indicator), pile: tile(flat.pile),
    drop: { x: discard[0].x - 3, y: discard[0].y - 3, w: discard[0].w + 6, h: discard[0].h + 6 },
    hand: chips?.[3] ?? now.hand,
    indicatorLabel: word(now.indicatorLabel), pileLabel: word(now.pileLabel),
    grid: g && { ...g, seen: (r: Rect) => seenRect(t, cam, r) },
  };
}
export const camOf = (t: Table3, now: TableLayout): Cam => (now.grid && !now.turn ? t.far : t.near);

/** For the scene: the field of the cloth, in units. */
export function fieldOf(t: Table3, flat: TableLayout): { lanes: [number, number]; pairs: [number, number, number]; cols: number; rows: number } | null {
  const g = flat.grid;
  if (!g) return null;
  const x = (v: number): number => onPlane(t.plane, v, 0).x;
  return { lanes: [x(g.laneX[0]), x(g.laneX[1])], pairs: [x(g.pairX[0]), x(g.pairX[1]), x(g.pairX[2])], cols: GRID_COLS, rows: GRID_ROWS };
}
